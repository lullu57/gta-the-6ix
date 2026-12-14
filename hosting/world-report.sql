WITH worlds(world) AS (
  VALUES ('toronto'), ('new-york'), ('san-francisco'), ('dubai'), ('beirut'), ('calgary')
), registrations AS (
  SELECT signup_world, COUNT(*) AS signups
  FROM "user"
  WHERE "emailVerified" = 1 AND signup_world IS NOT NULL
  GROUP BY signup_world
), plays AS (
  SELECT w.world, COUNT(*) AS players, SUM(w.launches) AS launches,
    COUNT(*) FILTER (WHERE u.signup_world = w.world) AS signed_up_and_played_here
  FROM world_plays w JOIN players p ON p.id = w.player_id JOIN "user" u ON u.id = p.auth_user_id
  GROUP BY w.world
)
SELECT worlds.world, COALESCE(signups, 0) AS signups, COALESCE(players, 0) AS players,
  COALESCE(signed_up_and_played_here, 0) AS signed_up_and_played_here, COALESCE(launches, 0) AS launches
FROM worlds LEFT JOIN registrations ON signup_world = worlds.world LEFT JOIN plays ON plays.world = worlds.world
ORDER BY worlds.world;
