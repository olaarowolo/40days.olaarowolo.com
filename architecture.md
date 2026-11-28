```mermaid
flowchart TD
    User([User]) --> App[Apps Script Web App index.html]
    App -->|Mentee tab| MenteeAuth[Request login link]
    App -->|Mentor tab| MentorAuth[Request login link]
    MenteeAuth --> Email[MailApp sends one-time login link]
    MentorAuth --> Email
    Email --> Claim[Claim login token 15 min TTL]
    Claim -->|mentee| MenteeSession[Mentee session token ~6h]
    Claim -->|mentor| MentorSession[Mentor session token ~6h]

    MenteeSession --> MenteeDash[40-Day Tracker]
    MenteeDash --> SaveDay[Save reflection Q1 Q2 Q3 + remarks]
    MenteeDash --> ShareBP[Share step to Black Page]
    MenteeDash --> Streaks[Streaks and progress ring]
    SaveDay --> CalendarCheck[Calendar streak check]
    CalendarCheck -->|missed >=2 days| Halt[Streak broken dialog]
    Halt --> RestartJourney[Restart journey]
    RestartJourney --> MenteeDash
    CalendarCheck -->|ok| Streaks
    ShareBP --> Sheets
    Streaks --> Sheets

    SaveDay --> NotifyMentor[Notify assigned mentor]
    ShareBP --> NotifyMentor
    NotifyMentor --> Email

    MentorSession --> MentorDash[Mentor Dashboard]
    MentorDash --> Invite[Invite mentee name + email]
    Invite --> InviteEmail[Email one-time join link 7d]
    InviteEmail --> ClaimInvite[Open signup pre-filled]
    ClaimInvite --> CreateMentee[Set PIN -> assigned to inviting mentor]
    CreateMentee --> Sheets
    MentorDash --> ListMentees[Assigned mentees progress and streaks]
    MentorDash --> OpenRecord[Open mentee record all daily answers]
    MentorDash --> AddComment[Add comment per day]
    MentorDash --> Reassign[Reassign mentee mentor]
    ListMentees --> Sheets
    OpenRecord --> Sheets
    AddComment --> Sheets
    Reassign --> Sheets

    Sheets --> Tabs["Mentees Mentors Responses BlackPage MentorComments"]
    DailyTrigger[Daily trigger 08:00] --> Reminders[sendDailyReminders streak stats + login link]
    Reminders --> Email

    App -->|standalone preview| LocalStore[localStorage multi-mentee store]
```
