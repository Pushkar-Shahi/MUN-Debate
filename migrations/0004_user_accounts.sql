-- Migration 0004: server accounts, and personal data per account

CREATE TABLE users (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  email TEXT NOT NULL UNIQUE,
  password_hash TEXT NOT NULL,
  password_salt TEXT NOT NULL,
  role TEXT NOT NULL DEFAULT 'user' CHECK (role IN ('user', 'admin')),
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE sessions (
  token_hash TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  expires_at TEXT NOT NULL,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX idx_sessions_user ON sessions(user_id);

-- The old saved list had no owner. It is kept under another name, not deleted.
ALTER TABLE saved_events RENAME TO saved_events_legacy;

CREATE TABLE saved_events (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  event_id TEXT NOT NULL REFERENCES events(id) ON DELETE CASCADE,
  status TEXT NOT NULL DEFAULT 'interested',
  personal_notes TEXT,
  team_members TEXT,
  preparation_checklist TEXT,
  registration_reference TEXT,
  personal_priority INTEGER NOT NULL DEFAULT 3,
  estimated_cost REAL,
  application_date TEXT,
  outcome TEXT,
  award_details TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now')),
  UNIQUE(user_id, event_id)
);
CREATE INDEX idx_saved_events_by_event ON saved_events(event_id);

-- Notifications without an owner are no longer shown to anyone.
ALTER TABLE notifications ADD COLUMN user_id TEXT REFERENCES users(id) ON DELETE CASCADE;
CREATE INDEX idx_notifications_user ON notifications(user_id, is_read);

-- user_preferences already has a text primary key: it now holds one row per user id.
