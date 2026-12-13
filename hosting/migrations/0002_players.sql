-- saves and room membership refer to an independent game id, never a submitted email.
CREATE TABLE players (
  id TEXT PRIMARY KEY NOT NULL,
  auth_user_id TEXT NOT NULL UNIQUE REFERENCES user(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  created_at INTEGER NOT NULL DEFAULT (unixepoch())
);

-- one cooldown per destination, even across ip addresses.
CREATE TABLE code_limits (
  bucket TEXT PRIMARY KEY NOT NULL,
  sent_at INTEGER NOT NULL
);
CREATE INDEX code_limits_age ON code_limits(sent_at);
