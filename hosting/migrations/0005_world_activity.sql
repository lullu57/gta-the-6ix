-- older accounts and signups from the general city picker have no attributed world.
ALTER TABLE "user" ADD COLUMN signup_world TEXT
  CHECK (signup_world IN ('toronto', 'new-york', 'san-francisco', 'dubai', 'beirut', 'calgary'));

CREATE TRIGGER immutable_signup_world BEFORE UPDATE OF signup_world ON "user"
WHEN OLD.signup_world IS NOT NEW.signup_world
BEGIN
  SELECT RAISE(ABORT, 'signup world cannot change');
END;

-- store one summary per player and world, never a movement or event history.
CREATE TABLE world_plays (
  player_id TEXT NOT NULL REFERENCES players(id) ON DELETE CASCADE,
  world TEXT NOT NULL CHECK (world IN ('toronto', 'new-york', 'san-francisco', 'dubai', 'beirut', 'calgary')),
  first_played_at INTEGER NOT NULL DEFAULT (unixepoch()),
  last_played_at INTEGER NOT NULL DEFAULT (unixepoch()),
  launches INTEGER NOT NULL DEFAULT 1 CHECK (launches >= 1),
  PRIMARY KEY (player_id, world)
);
