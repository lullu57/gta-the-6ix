import { expect, test } from "bun:test";
import { loadScenery, streamTiles } from "../deck/scenery.js";

function city(xs, { mobile = false, mb = 1 } = {}) {
  const events = new AbortController();
  const loads = [], attached = [], released = [], stats = {};
  const tiles = xs.map(x => ({ x, z: -1, bytes: mb * 1024 * 1024, file: x + ".glb" }));
  const update = streamTiles({ cellSize: 512, tiles }, {
    signal: events.signal, mobile,
    load(tile, signal) {
      return new Promise((resolve, reject) => loads.push({ x: tile.x, signal, resolve, reject }));
    },
    attach: detail => attached.push(detail),
    release: detail => released.push(detail),
    report: (resident, pending, bytes, errors) => Object.assign(stats, { resident, pending, bytes, errors }),
  });
  return { move: (x, y = 0) => update({ x, y, z: -250 }), loads, attached, released, stats, events };
}

test("nearby requests are bounded, prioritized and cancelled across a map jump", async () => {
  const c = city([-2, -1, 0, 1, 2, 9]);
  c.move(16);
  expect(c.loads.map(load => load.x)).toEqual([0, -1, 1]);
  c.move(17);
  expect(c.loads).toHaveLength(3);
  c.loads[0].resolve("home");
  await Bun.sleep(0);
  expect(c.attached).toEqual(["home"]);
  expect(c.loads[3].x).toBe(-2);
  c.move(4777);
  expect(c.released).toEqual(["home"]);
  expect(c.loads.slice(1, 4).every(r => r.signal.aborted)).toBe(true);
  for (const request of c.loads.slice(1, 4)) request.resolve("obsolete");
  await Bun.sleep(0);
  expect(c.loads[4].x).toBe(9);
  expect(c.released.filter(name => name === "obsolete")).toHaveLength(3);
  expect(c.attached).toEqual(["home"]);
  c.loads[4].resolve("arrival");
  await Bun.sleep(0);
  expect(c.stats).toEqual({ resident: 1, pending: 0, bytes: 1048576, errors: 0 });
  c.events.abort();
  expect(c.released.at(-1)).toBe("arrival");
});

test("mobile budget holds the nearest cells, with hysteresis and altitude eviction", async () => {
  const c = city([-1, 0, 1], { mobile: true, mb: 8 });
  c.move(240);
  expect(c.loads.map(r => r.x)).toEqual([0, -1]);
  for (const load of c.loads) load.resolve(load.x);
  await Bun.sleep(0);
  expect(c.stats.bytes).toBe(16 * 1024 * 1024);
  c.move(275);
  expect(c.loads).toHaveLength(2);
  c.move(475);
  expect(c.loads[2].x).toBe(1);
  expect(c.released).toEqual([-1]);
  c.move(470, 990);
  expect(c.stats.resident).toBe(0);
  expect(c.loads[2].signal.aborted).toBe(true);
  c.loads[2].resolve("late");
  await Bun.sleep(0);
  expect(c.released).toEqual([-1, 0, "late"]);
  c.move(470, 600);
  expect(c.loads).toHaveLength(5);
  c.events.abort();
  expect(c.loads[4].signal.aborted).toBe(true);
});

test("a failed tile is retried even at a stationary spawn", async () => {
  const c = city([0]);
  try {
    c.move(15);
    c.loads[0].reject(Error("simulated network interruption"));
    await Bun.sleep(0);
    expect(c.stats.errors).toBe(1);
    expect(c.stats.pending).toBe(0);
    for (let i = 0; i < 50 && c.loads.length === 1; i++) await Bun.sleep(50);
    expect(c.loads).toHaveLength(2);
    c.loads[1].resolve("recovered");
    await Bun.sleep(0);
    expect(c.stats.errors).toBe(0);
    expect(c.attached).toEqual(["recovered"]);
  } finally {
    c.events.abort();
  }
});

test("the standalone exact build still uses the original model", async () => {
  const loader = { loadAsync: async url => url };
  expect(await loadScenery(loader, false)).toEndWith("/deck/bremner.glb");
});
