-- the hub can display a public driver profile but cannot authenticate gameplay.
-- a one-time ticket is atomically replaced by a separate cookie digest.
CREATE TABLE hub_profiles (
  digest TEXT PRIMARY KEY NOT NULL,
  session_id TEXT NOT NULL REFERENCES session(id) ON DELETE CASCADE,
  pending INTEGER NOT NULL CHECK (pending IN (0, 1)),
  expires_at INTEGER NOT NULL,
  destination TEXT
);
CREATE INDEX hub_profiles_expiry ON hub_profiles(expires_at);
CREATE INDEX hub_profiles_session ON hub_profiles(session_id);
