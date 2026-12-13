-- a player's public number survives name changes and is never reissued after deletion.
CREATE TABLE driver_profiles (
  number INTEGER PRIMARY KEY AUTOINCREMENT,
  player_id TEXT NOT NULL UNIQUE REFERENCES players(id) ON DELETE CASCADE,
  username TEXT COLLATE NOCASE UNIQUE
    CHECK (length(username) BETWEEN 3 AND 16 AND username NOT GLOB '*[^a-zA-Z0-9_]*')
);

-- preserve the order of verified players, using insertion order to break ties.
INSERT INTO driver_profiles (player_id)
SELECT id FROM players ORDER BY created_at, rowid;

-- allocate in the same write as the player, including during a rolling deployment.
CREATE TRIGGER new_driver_profile AFTER INSERT ON players
BEGIN
  INSERT INTO driver_profiles (player_id) VALUES (NEW.id);
END;
