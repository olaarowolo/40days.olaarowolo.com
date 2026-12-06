use std::collections::{HashMap, HashSet};

use anyhow::{Context, Result};
use chrono::{Duration, Local, NaiveDate};
use serde_json::json;
use sqlx::MySqlPool;

#[derive(Debug, sqlx::FromRow)]
struct Mentee {
    mentee_id: String,
    start_date: Option<NaiveDate>,
    name: Option<String>,
    email: Option<String>,
}

#[derive(Debug, sqlx::FromRow)]
struct ResponseText {
    mentee_id: String,
    q1: Option<String>,
    q2: Option<String>,
    q3: Option<String>,
    other_reflections: Option<String>,
}

#[derive(Debug, Default, PartialEq, Eq)]
pub struct Streaks {
    pub days_done: i32,
    pub current_streak: i32,
    pub best_streak: i32,
    pub broken: bool,
}

/// Mirrors the PHP streak semantics: days are indexed from 0 and the date of
/// day `c` is `start_date + c days`. A missing day strictly before today resets
/// the current streak and marks the mentee broken; a missing today does not,
/// because the day is still in progress.
pub fn compute_streaks(
    days: &HashSet<i32>,
    start_date: Option<NaiveDate>,
    today: NaiveDate,
    max_day: i32,
) -> Streaks {
    let mut streaks = Streaks {
        days_done: days.len() as i32,
        ..Streaks::default()
    };

    let mut run = 0i32;
    for day in 0..=max_day {
        if days.contains(&day) {
            run += 1;
            streaks.best_streak = streaks.best_streak.max(run);
        } else {
            run = 0;
        }
    }

    if let Some(start) = start_date {
        for day in 0..=max_day {
            let date = start + Duration::days(day as i64);
            if date > today {
                break;
            }
            if days.contains(&day) {
                streaks.current_streak += 1;
            } else if date < today {
                streaks.current_streak = 0;
                streaks.broken = true;
                break;
            }
        }
    }

    streaks
}

async fn load_day_sets(pool: &MySqlPool) -> Result<HashMap<String, HashSet<i32>>> {
    let rows: Vec<(String, i32)> =
        sqlx::query_as("SELECT mentee_id, day FROM responses")
            .fetch_all(pool)
            .await
            .context("failed to load responses")?;

    let mut day_sets: HashMap<String, HashSet<i32>> = HashMap::new();
    for (mentee_id, day) in rows {
        day_sets.entry(mentee_id).or_default().insert(day);
    }
    Ok(day_sets)
}

pub async fn recompute_streaks(pool: &MySqlPool, max_day: i32) -> Result<usize> {
    let mentees: Vec<Mentee> =
        sqlx::query_as("SELECT mentee_id, start_date, name, email FROM mentees")
            .fetch_all(pool)
            .await
            .context("failed to load mentees")?;
    let day_sets = load_day_sets(pool).await?;

    let today = Local::now().date_naive();
    let empty = HashSet::new();
    let mut tx = pool.begin().await.context("failed to begin transaction")?;

    for mentee in &mentees {
        let days = day_sets.get(&mentee.mentee_id).unwrap_or(&empty);
        let s = compute_streaks(days, mentee.start_date, today, max_day);
        sqlx::query(
            "INSERT INTO streak_stats
                (mentee_id, days_done, current_streak, best_streak, broken, words_total, computed_at)
             VALUES (?, ?, ?, ?, ?, 0, NOW())
             ON DUPLICATE KEY UPDATE
                days_done = VALUES(days_done),
                current_streak = VALUES(current_streak),
                best_streak = VALUES(best_streak),
                broken = VALUES(broken),
                computed_at = NOW()",
        )
        .bind(&mentee.mentee_id)
        .bind(s.days_done)
        .bind(s.current_streak)
        .bind(s.best_streak)
        .bind(s.broken)
        .execute(&mut *tx)
        .await
        .with_context(|| format!("failed to upsert streak_stats for {}", mentee.mentee_id))?;
    }

    tx.commit().await.context("failed to commit streak_stats")?;
    Ok(mentees.len())
}

pub async fn aggregate_words(pool: &MySqlPool) -> Result<usize> {
    let responses: Vec<ResponseText> =
        sqlx::query_as("SELECT mentee_id, q1, q2, q3, other_reflections FROM responses")
            .fetch_all(pool)
            .await
            .context("failed to load responses")?;

    let mut totals: HashMap<String, i64> = HashMap::new();
    for r in &responses {
        let words: i64 = [&r.q1, &r.q2, &r.q3, &r.other_reflections]
            .into_iter()
            .flatten()
            .map(|text| text.split_whitespace().count() as i64)
            .sum();
        *totals.entry(r.mentee_id.clone()).or_default() += words;
    }

    let mut tx = pool.begin().await.context("failed to begin transaction")?;
    for (mentee_id, words_total) in &totals {
        sqlx::query(
            "INSERT INTO streak_stats
                (mentee_id, days_done, current_streak, best_streak, broken, words_total, computed_at)
             VALUES (?, 0, 0, 0, 0, ?, NOW())
             ON DUPLICATE KEY UPDATE
                words_total = VALUES(words_total),
                computed_at = NOW()",
        )
        .bind(mentee_id)
        .bind(words_total)
        .execute(&mut *tx)
        .await
        .with_context(|| format!("failed to upsert words_total for {mentee_id}"))?;
    }

    tx.commit().await.context("failed to commit words_total")?;
    Ok(totals.len())
}

pub async fn enqueue_reminders(pool: &MySqlPool, max_day: i32) -> Result<usize> {
    let mentees: Vec<Mentee> =
        sqlx::query_as("SELECT mentee_id, start_date, name, email FROM mentees")
            .fetch_all(pool)
            .await
            .context("failed to load mentees")?;
    let day_sets = load_day_sets(pool).await?;

    let today = Local::now().date_naive();
    let empty = HashSet::new();
    let mut tx = pool.begin().await.context("failed to begin transaction")?;

    let mut queued = 0usize;
    for mentee in &mentees {
        let Some(email) = mentee.email.as_deref().filter(|e| !e.is_empty()) else {
            continue;
        };
        let days = day_sets.get(&mentee.mentee_id).unwrap_or(&empty);
        if compute_streaks(days, mentee.start_date, today, max_day).broken {
            continue;
        }

        let payload = json!({ "email": email, "name": mentee.name });
        sqlx::query(
            "INSERT INTO outbound_emails (kind, to_email, payload, created_at)
             VALUES ('daily_reminder', ?, ?, NOW())",
        )
        .bind(email)
        .bind(payload.to_string())
        .execute(&mut *tx)
        .await
        .with_context(|| format!("failed to enqueue reminder for {}", mentee.mentee_id))?;
        queued += 1;
    }

    tx.commit().await.context("failed to commit reminders")?;
    Ok(queued)
}
