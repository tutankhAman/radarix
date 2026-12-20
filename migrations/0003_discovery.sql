CREATE TABLE discovery_sources (
  source TEXT NOT NULL,
  scope TEXT NOT NULL,
  lease TEXT NOT NULL,
  until_ms INTEGER NOT NULL,
  batch TEXT,
  PRIMARY KEY(source, scope)
);
CREATE TABLE discovery_runs (
  owner TEXT NOT NULL,
  request_id TEXT NOT NULL,
  fingerprint TEXT NOT NULL,
  created_ms INTEGER NOT NULL,
  until_ms INTEGER NOT NULL,
  result TEXT,
  PRIMARY KEY(owner, request_id)
);
CREATE INDEX discovery_expiry ON discovery_runs(until_ms);
