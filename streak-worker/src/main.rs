mod jobs;

use std::env;

use anyhow::{Context, Result};
use sqlx::mysql::MySqlPoolOptions;

#[derive(Debug, Clone, Copy)]
enum Job {
    RecomputeStreaks,
    AggregateWords,
    EnqueueReminders,
}

impl Job {
    fn parse(arg: &str) -> Option<Self> {
        match arg {
            "recompute-streaks" => Some(Self::RecomputeStreaks),
            "aggregate-words" => Some(Self::AggregateWords),
            "enqueue-reminders" => Some(Self::EnqueueReminders),
            _ => None,
        }
    }
}

#[derive(Debug, Clone)]
struct Config {
    database_url: String,
    max_day: i32,
}

fn load_config() -> Result<Config> {
    let database_url = env::var("DATABASE_URL").context("DATABASE_URL must be set (mysql://...)")?;
    let max_day = match env::var("STREAK_WORKER_DAYS") {
        Ok(raw) => raw
            .trim()
            .parse::<i32>()
            .context("STREAK_WORKER_DAYS must be an integer")?,
        Err(env::VarError::NotPresent) => 40,
        Err(err) => return Err(err).context("STREAK_WORKER_DAYS is not valid UTF-8"),
    };
    Ok(Config {
        database_url,
        max_day,
    })
}

const USAGE: &str = "usage: streak-worker <recompute-streaks|aggregate-words|enqueue-reminders>";

#[tokio::main]
async fn main() {
    if let Err(err) = run().await {
        eprintln!("error: {err:#}");
        std::process::exit(1);
    }
}

async fn run() -> Result<()> {
    let job = env::args()
        .nth(1)
        .as_deref()
        .and_then(Job::parse)
        .ok_or_else(|| anyhow::anyhow!("{}", USAGE))?;

    let config = load_config()?;
    let pool = MySqlPoolOptions::new()
        .max_connections(4)
        .connect(&config.database_url)
        .await
        .context("failed to connect to MySQL via DATABASE_URL")?;

    match job {
        Job::RecomputeStreaks => {
            let n = jobs::recompute_streaks(&pool, config.max_day).await?;
            println!("recomputed {n} mentees");
        }
        Job::AggregateWords => {
            let n = jobs::aggregate_words(&pool).await?;
            println!("aggregated words for {n} mentees");
        }
        Job::EnqueueReminders => {
            let n = jobs::enqueue_reminders(&pool, config.max_day).await?;
            println!("enqueued {n} reminders");
        }
    }

    pool.close().await;
    Ok(())
}

#[cfg(test)]
mod tests {
    use super::*;
    use std::collections::HashSet;

    use chrono::NaiveDate;

    fn days(list: &[i32]) -> HashSet<i32> {
        list.iter().copied().collect()
    }

    #[test]
    fn parses_job_names() {
        assert!(Job::parse("recompute-streaks").is_some());
        assert!(Job::parse("aggregate-words").is_some());
        assert!(Job::parse("enqueue-reminders").is_some());
        assert!(Job::parse("nope").is_none());
    }

    #[test]
    fn counts_consecutive_run() {
        let d = days(&[0, 1, 2, 5, 6]);
        let s = jobs::compute_streaks(&d, None, NaiveDate::from_ymd_opt(2026, 1, 1).unwrap(), 40);
        assert_eq!(s.days_done, 5);
        assert_eq!(s.best_streak, 3);
    }

    #[test]
    fn today_missing_keeps_streak_alive() {
        let start = NaiveDate::from_ymd_opt(2026, 1, 1).unwrap();
        let today = NaiveDate::from_ymd_opt(2026, 1, 4).unwrap(); // day 3 in progress
        let d = days(&[0, 1, 2]);
        let s = jobs::compute_streaks(&d, Some(start), today, 40);
        assert_eq!(s.current_streak, 3);
        assert!(!s.broken);
    }

    #[test]
    fn missing_past_day_breaks_streak() {
        let start = NaiveDate::from_ymd_opt(2026, 1, 1).unwrap();
        let today = NaiveDate::from_ymd_opt(2026, 1, 4).unwrap();
        let d = days(&[0, 2]);
        let s = jobs::compute_streaks(&d, Some(start), today, 40);
        assert_eq!(s.current_streak, 0);
        assert!(s.broken);
    }

    #[test]
    fn future_days_are_not_broken() {
        let start = NaiveDate::from_ymd_opt(2026, 1, 1).unwrap();
        let today = NaiveDate::from_ymd_opt(2026, 1, 2).unwrap();
        let d = days(&[0]);
        let s = jobs::compute_streaks(&d, Some(start), today, 40);
        assert_eq!(s.current_streak, 1);
        assert!(!s.broken);
    }
}
