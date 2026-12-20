CREATE TABLE demo_usage (
  feature TEXT PRIMARY KEY,
  used INTEGER NOT NULL CHECK (used >= 0)
);
