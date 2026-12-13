import { test, expect } from "bun:test";
import { startTrial } from "./world/trial.js";
import { driveArrival } from "./world/arrival.js";

const path = {
  points: [
    [10, 20],
    [130, 20],
  ],
  remaining: [120, 0],
};
const at = (x, speed = 12) => ({ x, z: 20, speed });

test("a standing start waits for movement and a slower run keeps the record for this city only", () => {
  const data = new Map();
  const store = { getItem: (k) => data.get(k), setItem: (k, v) => data.set(k, v) };
  function race(city, ms) {
    const tick = startTrial(city, path, at(10), store);
    expect(tick(at(10, 0), 120, 0, 0).timer).toBe("Ready");
    expect(tick(at(11), 119, 0, 4000).timer).toBe("0:00.0");
    expect(tick(at(65), 65, 0, 9000).timer).toBe("0:05.0");
    expect(tick(at(110), 20, 25, 10000).title).toBeUndefined();
    return tick(at(123), 7, 0, 4000 + ms);
  }
  expect(race("beirut", 64200)).toEqual({ title: "Finish · 1:04.2", detail: "New personal best" });
  expect(race("beirut", 65600).detail).toBe("Best · 1:04.2");
  expect(race("dubai", 72000).detail).toBe("New personal best");
  expect(data.size).toBe(2);
});

test("walking, teleporting, or skipping the course cannot record a finish", () => {
  for (const car of [at(129), { ...at(11), walking: true }, at(13)]) {
    const tick = startTrial("nyc", path, at(10), null);
    tick(at(11), 119, 0, 10);
    expect(tick(car, 0, 0, 10000).title).toBe("Run ended");
  }
});

test("a blocked storage origin can still finish a race", () => {
  const tick = startTrial("nyc", path, at(10), {
    getItem() {
      throw Error("private");
    },
  });
  tick(at(40), 90, 0, 500);
  tick(at(80), 50, 0, 1000);
  expect(tick(at(130), 0, 0, 7500)).toEqual({ title: "Finish · 0:07.0", detail: "Storage unavailable" });
});

test("driving arrivals face along a one-way street and leave room to accelerate", () => {
  const roads = [["Waterfront", 8, 0, true, [0, 0, 100, 0]]];
  const chunks = new Map([[0, { blocks: [], refs: [0, 0] }]]);
  const p = driveArrival({ roads }, { chunks, rise: () => 0 }, { x: 98, z: 0 });
  expect(p.heading).toBeCloseTo(Math.PI / 2);
  expect(100 - p.x).toBeGreaterThanOrEqual(60);
});
