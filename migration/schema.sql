-- 40 Days Tracker — MySQL schema (Phase 1: Sheets -> MySQL)
-- Run once on the target database.

CREATE TABLE IF NOT EXISTS mentees (
  mentee_id     VARCHAR(64) PRIMARY KEY,
  name          VARCHAR(120) NOT NULL,
  email         VARCHAR(190) NOT NULL UNIQUE,
  mentor_email  VARCHAR(190) NOT NULL,
  pin_hash      VARCHAR(255) NOT NULL,
  salt          VARCHAR(64)  NOT NULL,
  start_date    DATE,
  created_at    DATETIME NOT NULL,
  last_access_at DATETIME,
  INDEX idx_mentor (mentor_email)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS mentors (
  mentor_id     VARCHAR(64) PRIMARY KEY,
  name          VARCHAR(120) NOT NULL,
  email         VARCHAR(190) NOT NULL UNIQUE,
  pin_hash      VARCHAR(255) NOT NULL,
  salt          VARCHAR(64)  NOT NULL,
  created_at    DATETIME NOT NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS responses (
  response_id   VARCHAR(64) PRIMARY KEY,
  mentee_id     VARCHAR(64) NOT NULL,
  day           INT NOT NULL,
  q1            TEXT,
  q2            TEXT,
  q3            TEXT,
  other_reflections TEXT,
  remarks       TEXT,
  submitted_at  DATETIME NOT NULL,
  updated_at    DATETIME NOT NULL,
  UNIQUE KEY uq_mentee_day (mentee_id, day),
  INDEX idx_mentee (mentee_id),
  FOREIGN KEY (mentee_id) REFERENCES mentees(mentee_id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS black_page (
  post_id       VARCHAR(64) PRIMARY KEY,
  mentee_id     VARCHAR(64) NOT NULL,
  day           INT NOT NULL,
  third_question TEXT NOT NULL,
  created_at    DATETIME NOT NULL,
  INDEX idx_created (created_at)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS mentor_comments (
  comment_id    VARCHAR(64) PRIMARY KEY,
  mentee_id     VARCHAR(64) NOT NULL,
  mentor_email  VARCHAR(190) NOT NULL,
  day           INT NOT NULL,
  text          TEXT NOT NULL,
  created_at    DATETIME NOT NULL,
  INDEX idx_mentee_day (mentee_id, day)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS invites (
  invite_id     VARCHAR(64) PRIMARY KEY,
  token         VARCHAR(64) NOT NULL UNIQUE,
  name          VARCHAR(120) NOT NULL,
  email         VARCHAR(190) NOT NULL,
  mentor_email  VARCHAR(190) NOT NULL,
  type          VARCHAR(20) NOT NULL,
  start_date    DATE,
  created_at    DATETIME NOT NULL,
  expires_at    DATETIME NOT NULL,
  used          VARCHAR(3) NOT NULL DEFAULT 'no',
  INDEX idx_token (token)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS backdate_approvals (
  approval_id   VARCHAR(64) PRIMARY KEY,
  mentee_id     VARCHAR(64) NOT NULL,
  mentor_email  VARCHAR(190) NOT NULL,
  day           INT NOT NULL,
  created_at    DATETIME NOT NULL,
  used          VARCHAR(3) NOT NULL DEFAULT 'no',
  INDEX idx_mentee_day (mentee_id, day, used)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS submission_approvals (
  approval_id   VARCHAR(64) PRIMARY KEY,
  mentee_id     VARCHAR(64) NOT NULL,
  mentor_email  VARCHAR(190) NOT NULL,
  day           INT NOT NULL,
  created_at    DATETIME NOT NULL,
  approved      VARCHAR(3) NOT NULL DEFAULT 'no',
  INDEX idx_mentee_day (mentee_id, day, approved)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS messages (
  message_id    VARCHAR(64) PRIMARY KEY,
  from_email    VARCHAR(190) NOT NULL,
  to_email      VARCHAR(190) NOT NULL,
  mentee_id     VARCHAR(64),
  body          TEXT NOT NULL,
  created_at    DATETIME NOT NULL,
  read_flag     VARCHAR(3) NOT NULL DEFAULT 'no',
  INDEX idx_to (to_email, read_flag)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS responses_archive (
  archive_id    VARCHAR(64) PRIMARY KEY,
  mentee_id     VARCHAR(64) NOT NULL,
  day           INT NOT NULL,
  q1            TEXT,
  q2            TEXT,
  q3            TEXT,
  other_reflections TEXT,
  remarks       TEXT,
  submitted_at  DATETIME,
  archived_at   DATETIME NOT NULL,
  INDEX idx_mentee (mentee_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS sessions (
  id            VARCHAR(128) PRIMARY KEY,
  user_id       VARCHAR(64) NOT NULL,
  role          VARCHAR(20) NOT NULL,
  ip            VARCHAR(45),
  user_agent    VARCHAR(255),
  last_activity DATETIME NOT NULL,
  payload       TEXT
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;