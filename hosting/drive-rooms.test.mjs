import { afterAll, afterEach, beforeAll, expect, test } from "bun:test";
import { copyFile, mkdir, mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";

const sockets = new Set();
const pose = {
  x: 21.745, z: -268.604, heading: -0.47884, carX: 21.745, carZ: -268.604, carHeading: -0.47884,
  walking: false, speed: 18.23, steering: -0.2, slip: 0.13, impact: 0, rpm: 4800, gear: 2,
  throttle: 0.8, brake: 0, roadY: 11.35, roadPitch: -0.056,
};
let dir, worker, base;

beforeAll(async () => {
  dir = await mkdtemp(join(tmpdir(), "drive-rooms-"));
  const reservation = Bun.serve({ hostname: "127.0.0.1", port: 0, fetch: () => new Response() });
  const port = String(reservation.port);
  base = "http://127.0.0.1:" + port;
  await reservation.stop(true);
  await mkdir(join(dir, "hosting"));
  await mkdir(join(dir, "deck"));
  for (const path of ["hosting/drive-rooms.js", "deck/vehicle-options.js"]) {
    await copyFile(join(import.meta.dir, "..", path), join(dir, path));
  }
  // only this loopback fixture accepts identity headers directly and can advance deadlines.
  await Bun.write(join(dir, "fixture.mjs"), `
    import { DriveRooms as Relay } from "./hosting/drive-rooms.js";
    export class DriveRooms extends Relay {
      async fetch(req) {
        const path = new URL(req.url).pathname;
        if (path === "/idle" || path === "/refresh") {
          for (const driver of this.clients.values()) {
            if (driver.account === req.headers.get("X-Player-Id")) driver[path.slice(1)] = Date.now() - 1;
          }
          await this.alarm();
          return new Response(null, { status: 204 });
        }
        if (path === "/restore") {
          const restored = new Relay(this.ctx, this.env);
          this.clients = restored.clients;
          this.rooms = restored.rooms;
          return new Response(null, { status: 204 });
        }
        return super.fetch(req);
      }
    }
    export default { fetch(req, env) {
      if (new URL(req.url).pathname === "/ready") return new Response("ready");
      return env.DRIVES.getByName(req.headers.get("X-Test-Shard") || "test").fetch(req);
    }};
  `);
  await Bun.write(join(dir, "wrangler.json"), JSON.stringify({
    name: "drive-rooms-test", main: "fixture.mjs", compatibility_date: "2026-06-01",
    durable_objects: { bindings: [{ name: "DRIVES", class_name: "DriveRooms" }] },
    migrations: [{ tag: "v1", new_sqlite_classes: ["DriveRooms"] }],
  }));
  worker = Bun.spawn([
    join(import.meta.dir, "node_modules/.bin/wrangler"), "dev", "--local",
    "--ip", "127.0.0.1", "--port", port, "--inspector-port", "0",
    "--show-interactive-dev-session=false", "--log-level", "error",
  ], {
    cwd: dir, env: { ...process.env, WRANGLER_SEND_METRICS: "false" },
    stdout: "ignore", stderr: "inherit",
  });
  for (let i = 0; i < 450 && worker.exitCode === null; i++) {
    const ready = await fetch(base + "/ready").catch(() => null);
    if (ready && await ready.text() === "ready") return;
    await Bun.sleep(100);
  }
  throw Error("local drives worker did not start");
}, 50000);

afterEach(() => {
  for (const socket of sockets) socket.close();
  sockets.clear();
});

afterAll(async () => {
  if (worker) {
    worker.kill();
    await worker.exited;
  }
  if (dir) await rm(dir, { recursive: true, force: true });
});

function shard() {
  const id = crypto.randomUUID();
  async function open(name, account = crypto.randomUUID(), path = "/drive") {
    const headers = { "X-Player-Id": account, "X-Driver-Name": name, "X-Test-Shard": id };
    const socket = new WebSocket(base.replace("http:", "ws:") + path, { headers });
    sockets.add(socket);
    const messages = new ReadableStream({
      start(controller) {
        socket.onmessage = ({ data }) => controller.enqueue(JSON.parse(data));
        socket.onclose = ({ code }) => {
          controller.enqueue({ type: "close-event", code });
          controller.close();
        };
      },
    }).getReader();
    await new Promise((resolve, reject) => {
      socket.onopen = resolve;
      socket.onerror = () => reject(Error("upgrade denied"));
    });
    const next = async () => (await messages.read()).value;
    const welcome = await next();
    expect(welcome.type).toBe("welcome");
    expect(JSON.stringify(welcome)).not.toContain(account);
    return {
      account, welcome, next, socket,
      send: (type, data) => socket.send(JSON.stringify({ type, ...data })),
      post: async path => (await fetch(base + path, { method: "POST", headers })).status,
    };
  }
  return open;
}

test("only a trusted identity can upgrade, with no room selection or private fields", async () => {
  const open = shard();
  await expect(open("Pilot", "")).rejects.toThrow("upgrade denied");
  await expect(open("Pilot", "guest")).rejects.toThrow("upgrade denied");
  await expect(open("player@example.com")).rejects.toThrow("upgrade denied");
  await expect(open("Pilot", undefined, "/drive?room=1")).rejects.toThrow("upgrade denied");
  const a = await open("Harbour-42");
  const b = await open("Yonge 73");
  const players = b.welcome.players;
  expect(players).toHaveLength(2);
  expect(Object.keys(players[0]).sort()).toEqual(["color", "id", "name"]);
  expect(players[0].id).toBe(a.welcome.me);
  expect(players[0].name).toBe("Harbour-42");
  expect(await a.next()).toEqual({ type: "state", players });
  a.send("pose", { id: b.welcome.me, pose: { ...pose, name: "spoof", email: "private" } });
  const move = await b.next();
  expect(move).toEqual({ type: "pose", id: a.welcome.me, pose, timestamp: expect.any(Number) });
  a.send("ping", { echo: 55.5 });
  expect(await a.next()).toEqual({ type: "pong", echo: 55.5, now: expect.any(Number) });
  expect(await a.post("/restore")).toBe(204);
  const c = await open("Dundas");
  expect(c.welcome.poses).toEqual([{ id: a.welcome.me, pose, timestamp: move.timestamp }]);
  expect((await a.next()).type).toBe("state");
  a.send("away");
  expect(await c.next()).toEqual({ type: "away", id: a.welcome.me });
  const d = await open("York");
  expect(d.welcome.poses).toEqual([]);
  a.send("pose", { pose: { ...pose, walking: true, x: 30 } });
  expect((await d.next()).pose.walking).toBe(true);
});

test("garage changes reach both rosters and persist through late joins, restore and refresh", async () => {
  const open = shard();
  const a = await open("Harbour");
  const b = await open("York");
  const car = { ...pose, vehicle: "gt", track: false, paint: "#dc283a" };
  expect(b.welcome.players.map(p => p.color)).toEqual([car.paint, "#2852db"]);
  await a.next();
  a.send("pose", { pose: { ...car, owned: true, credits: 5000 } });
  expect((await b.next()).pose).toEqual(car);

  // an explicit choice can match another driver's paint.
  const track = { ...car, track: true, paint: "#2852db" };
  a.send("pose", { pose: track });
  const roster = await a.next();
  expect(roster.type).toBe("state");
  expect(roster.players.map(p => p.color)).toEqual([track.paint, track.paint]);
  expect(await b.next()).toEqual(roster);
  const changed = await b.next();
  expect(changed).toEqual({ type: "pose", id: a.welcome.me, pose: track, timestamp: expect.any(Number) });

  expect(await a.post("/restore")).toBe(204);
  const c = await open("King");
  expect(c.welcome.players.find(p => p.id === a.welcome.me).color).toBe(track.paint);
  expect(c.welcome.players.find(p => p.id === c.welcome.me).color).toBe(car.paint);
  const snapshot = [{ id: a.welcome.me, pose: track, timestamp: changed.timestamp }];
  expect(c.welcome.poses).toEqual(snapshot);
  const fresh = await open("Harbour", a.account);
  expect(fresh.welcome.poses).toEqual(snapshot);
  expect(fresh.welcome.players.find(p => p.id === fresh.welcome.me).color).toBe(track.paint);

  // a model change alone needs no duplicate roster update.
  for (const vehicle of ["sedan", "trail"]) {
    const next = { ...track, vehicle, track: false };
    fresh.send("pose", { pose: next });
    expect((await c.next()).pose).toEqual(next);
  }
});

test("groups of eight stay isolated and refresh in place even when full", async () => {
  const open = shard();
  const a = await open("Driver0");
  let eighth;
  for (let i = 1; i < 8; i++) {
    eighth = await open("Driver" + i);
    expect(eighth.welcome.room).toBe(a.welcome.room);
    expect((await a.next()).players).toHaveLength(i + 1);
  }
  expect(new Set(eighth.welcome.players.map(p => p.color)).size).toBe(8);
  const ninth = await open("Driver8");
  expect(ninth.welcome.room).not.toBe(a.welcome.room);
  expect(ninth.welcome.players).toHaveLength(1);
  a.send("pose", { pose });
  expect((await eighth.next()).pose).toEqual(pose);
  ninth.send("ping", { echo: 3 });
  expect((await ninth.next()).type).toBe("pong");
  const fresh = await open("Driver0", a.account);
  expect(await a.next()).toEqual({ type: "close-event", code: 4002 });
  expect(fresh.welcome.me).toBe(a.welcome.me);
  expect(fresh.welcome.room).toBe(a.welcome.room);
  expect(fresh.welcome.players).toHaveLength(8);
  expect(fresh.welcome.poses[0].pose).toEqual(pose);
  expect(await fresh.post("/leave")).toBe(204);
  expect((await eighth.next()).players).toHaveLength(7);
  expect(await fresh.next()).toEqual({ type: "closed", code: 4001 });
  expect(await fresh.post("/leave")).toBe(204);
  const replacement = await open("Driver9");
  expect(replacement.welcome.room).toBe(a.welcome.room);
  expect(replacement.welcome.poses).toHaveLength(0);
});

test("idle, session deadline, voluntary leave and socket close clear the seat", async () => {
  const open = shard();
  const a = await open("Observer");
  for (const [action, code] of [["/idle", 4000], ["/refresh", 4003], ["leave", 1000], ["close", 1000]]) {
    const b = await open("Friend");
    expect((await a.next()).players).toHaveLength(2);
    if (action === "leave") b.send("leave");
    else if (action === "close") b.socket.close(1000);
    else expect(await b.post(action)).toBe(204);
    expect(await a.next()).toEqual({ type: "state", players: a.welcome.players });
    if (action.startsWith("/")) expect(await b.next()).toEqual({ type: "closed", code });
  }
});

test("rapid reconnections are bounded without evicting the active seat", async () => {
  const open = shard();
  const first = await open("Harbour");
  let active = first;
  for (let i = 0; i < 9; i++) active = await open("Harbour", first.account);
  await expect(open("Harbour", first.account)).rejects.toThrow("upgrade denied");
  active.send("ping", { echo: 4 });
  expect((await active.next()).type).toBe("pong");
  expect(active.welcome.me).toBe(first.welcome.me);
  expect(active.welcome.players).toHaveLength(1);
});

test("invalid, excessive or non-driving data cannot be broadcast", async () => {
  const open = shard();
  const a = await open("Observer");
  const car = { vehicle: "gt", track: false, paint: "#dc283a" };
  for (const data of [
    "invalid", "x".repeat(769), new Uint8Array([0]), JSON.stringify({ type: "chat", text: "hello" }),
    ...[
      { x: -8000 }, { x: 24 }, { heading: null }, { rpm: 1e9 }, { roadPitch: 23 }, { gear: "1" },
      { vehicle: "gt" }, { paint: car.paint }, { ...car, track: 1 }, { ...car, paint: "#123456" },
      { ...car, vehicle: "track" }, { ...car, vehicle: "sedan", track: true }, { ...car, vehicle: "unknown" },
    ]
      .map(fields => JSON.stringify({ type: "pose", pose: { ...pose, ...fields } })),
  ]) {
    const b = await open("Driver");
    expect((await a.next()).players).toHaveLength(2);
    b.socket.send(data);
    expect(await b.next()).toEqual({ type: "close-event", code: 1008 });
    expect(await a.next()).toEqual({ type: "state", players: a.welcome.players });
  }
  const b = await open("Driver");
  for (let i = 0; i < 32; i++) b.send("away");
  expect(await b.next()).toEqual({ type: "close-event", code: 1008 });
});
