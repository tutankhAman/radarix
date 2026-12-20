CREATE TABLE student_profiles (
  owner_hash TEXT PRIMARY KEY NOT NULL,
  revision TEXT NOT NULL,
  profile TEXT NOT NULL,
  expires_at INTEGER NOT NULL
);
CREATE INDEX student_profiles_expiry ON student_profiles(expires_at);
