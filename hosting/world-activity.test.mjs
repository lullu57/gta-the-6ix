import { expect, test } from "bun:test";
import { Database } from "bun:sqlite";
import { recordPlay, signupWorld } from "./world-activity.js";
import { regions } from "./worlds.js";

const read = file => Bun.file(import.meta.dir + "/" + file).text();
const worlds = ["toronto", ...Object.keys(regions)];

test("signup worlds follow only the canonical game entry routes", () => {
  for (const path of ["/play/", "/play/?start=flight", "/controller/"]) expect(signupWorld(path)).toBe("toronto");
  for (const world of worlds.slice(1)) expect(signupWorld("/worlds/" + world + "/")).toBe(world);
  for (const path of [null, undefined, "/cities/", "/worlds/toronto/", "/worlds/london/", "/worlds/beirut/?x=1",
    "/worlds/new-york/deck", "//other.test/worlds/dubai/", "https://other.test/worlds/calgary/"]) {
    expect(signupWorld(path)).toBeNull();
  }
});

test("one account can play several cities without losing its original signup or counting reloads twice", async () => {
  using db = new Database(":memory:");
  db.exec("PRAGMA foreign_keys = ON");
  let now = 1000;
  db.function("unixepoch", () => now);
  for (const migration of ["0001_better_auth", "0002_players", "0003_driver_profiles"]) {
    db.exec(await read("migrations/" + migration + ".sql"));
  }
  db.run("INSERT INTO user(id, name, email, emailVerified, createdAt, updatedAt) VALUES ('old','Old','old@example.invalid',1,1,1)");
  db.exec(await read("migrations/0005_world_activity.sql"));
  expect(db.query("SELECT signup_world FROM user WHERE id='old'").get().signup_world).toBeNull();
  const create = db.prepare(`
    INSERT INTO user(id, name, email, emailVerified, createdAt, updatedAt, signup_world) VALUES (?,?,?,1,1,1,?)
  `);
  for (const [id, city] of [["driver", "dubai"], ["visitor", "new-york"], ["waiting", "calgary"]]) {
    create.run(id, id, id + "@example.invalid", city);
  }
  for (const id of ["old", "driver", "visitor"]) {
    db.run("INSERT INTO players (id, name, auth_user_id) VALUES (?,?,?)", id, id, id);
  }
  const env = { PLAYERS: { prepare(sql) {
    return { bind: (...args) => ({ run: () => db.run(sql, ...args) }) };
  } } };
  const play = (id, city) => recordPlay(env, { id }, city);
  await expect(play("driver", "elsewhere")).rejects.toThrow();
  await expect(play("missing", "beirut")).rejects.toThrow();
  await expect(recordPlay(env, null, "calgary")).rejects.toThrow();
  await play("driver", "dubai");
  await play("driver", "san-francisco");
  await play("visitor", "dubai");
  await play("old", "toronto");
  now += 9;
  await play("driver", "dubai");
  now += 1;
  await play("driver", "dubai");
  expect(db.query("SELECT * FROM world_plays WHERE player_id='driver' AND world='dubai'").get()).toEqual({
    player_id: "driver", world: "dubai", first_played_at: 1000, last_played_at: 1010, launches: 2,
  });

  const query = db.query(await read("world-report.sql"));
  const report = () => Object.fromEntries(query.all().map(({ world, ...counts }) => [world, counts]));
  const totals = report();
  expect(Object.keys(totals)).toEqual(worlds.toSorted());
  expect(totals.dubai).toEqual({ signups: 1, players: 2, signed_up_and_played_here: 1, launches: 3 });
  expect(totals.calgary).toEqual({ signups: 1, players: 0, signed_up_and_played_here: 0, launches: 0 });
  expect(totals.toronto).toEqual({ signups: 0, players: 1, signed_up_and_played_here: 0, launches: 1 });
  expect(totals.beirut).toEqual({ signups: 0, players: 0, signed_up_and_played_here: 0, launches: 0 });
  expect(totals["san-francisco"].players).toBe(1);
  db.run("DELETE FROM user WHERE id='driver'");
  expect(report().dubai).toEqual({ signups: 0, players: 1, signed_up_and_played_here: 0, launches: 1 });
  expect(report()["san-francisco"].players).toBe(0);
});
