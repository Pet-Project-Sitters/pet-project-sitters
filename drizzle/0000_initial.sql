CREATE TABLE IF NOT EXISTS members (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  username TEXT
);

CREATE TABLE IF NOT EXISTS enrollment (
  round TEXT NOT NULL,
  member_id TEXT NOT NULL REFERENCES members(id),
  PRIMARY KEY (round, member_id)
);

CREATE TABLE IF NOT EXISTS rounds (
  id TEXT PRIMARY KEY,
  draw_id TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS results (
  round TEXT NOT NULL REFERENCES rounds(id),
  member_id TEXT NOT NULL REFERENCES members(id),
  partner_id TEXT REFERENCES members(id),
  delivered_at INTEGER,
  retry_at INTEGER NOT NULL DEFAULT 0,
  attempts INTEGER NOT NULL DEFAULT 0,
  PRIMARY KEY (round, member_id)
);

CREATE INDEX IF NOT EXISTS results_delivery ON results(delivered_at, retry_at);

CREATE TABLE IF NOT EXISTS login_tokens (
  code_hash TEXT PRIMARY KEY,
  member_id TEXT NOT NULL REFERENCES members(id),
  expires_at INTEGER NOT NULL,
  session_hash TEXT UNIQUE,
  session_expires_at INTEGER
);
