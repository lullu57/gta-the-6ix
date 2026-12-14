import { worldPages } from "./worlds.js";

const worlds = new Set(["toronto", ...worldPages.values()]);

// only the canonical destination selected by the account gate can supply a city.
export function signupWorld(next) {
  if (next === "/play/" || next === "/controller/" || next?.startsWith("/play/?start=")) return "toronto";
  return worldPages.get(next) ?? null;
}

// caller authenticates the player and waits for the game to signal readiness.
// collapse retries atomically, including simultaneous posts from multiple tabs.
export async function recordPlay(env, player, world) {
  if (!player?.id || !worlds.has(world)) throw new TypeError("invalid player or world");
  return env.PLAYERS.prepare(`
    INSERT INTO world_plays (player_id, world) VALUES (?, ?)
    ON CONFLICT(player_id, world) DO UPDATE SET
      last_played_at = excluded.last_played_at, launches = world_plays.launches + 1
    WHERE excluded.last_played_at >= world_plays.last_played_at + 10
  `).bind(player.id, world).run();
}
