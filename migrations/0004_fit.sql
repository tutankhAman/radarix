CREATE TABLE discovery_fit (
  digest TEXT PRIMARY KEY,
  scope TEXT NOT NULL,
  checked_at TEXT NOT NULL,
  listing TEXT NOT NULL,
  ticket TEXT UNIQUE,
  until_ms INTEGER NOT NULL,
  result TEXT
);
