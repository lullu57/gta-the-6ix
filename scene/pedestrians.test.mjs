import { expect, test } from "bun:test";
import { crowdActivity } from "../deck/activity.js";
import survey from "../deck/activity.json";
import district from "../deck/district.json";
import { footTraffic } from "../deck/foot-traffic.js";
import paths from "../deck/footways.json";
import { createPedestrians, legPose } from "../deck/pedestrians.js";

const parked = { x: 0, z: 0, carX: 120, carZ: 120, carHeading: 0, speed: 0 };
const crossing = { walks: [], crossings: [[[-6, 0], [6, 0], 1.7, 10.3]] };
const sidewalk = {
  walks: [
    [
      [0, 0],
      [80, 0],
    ],
  ],
  crossings: [],
};

test("baked routes have a curb at both ends of each crossing and lie inside the district", () => {
  expect(paths.bounds).toEqual(district.bounds);
  const [north, east, south, west] = paths.bounds;
  const inside = ([x, z]) => x > north && x < south && z > east && z < west;
  expect(paths.walks.every((points) => points.length >= 2 && points.every(inside))).toBe(true);
  expect(
    paths.crossings.every(
      ([a, b, start, end]) =>
        inside(a) && inside(b) && start > 0 && end > start && end < Math.hypot(b[0] - a[0], b[1] - a[1]),
    ),
  ).toBe(true);
  const stale = createPedestrians(null, { bounds: [0, 0, 0, 0] }, null, null, paths);
  expect(stale.update(parked, 0)).toBe(false);
});

test("the opening block has pedestrians by day, fewer after midnight and none in high flight", () => {
  const update = footTraffic(paths, crowdActivity(survey.sites));
  const spawn = { ...parked, x: 21.745, z: -268.604, carX: 21.745, carZ: -268.604 };
  const nearby = update(spawn, 0, null, 14);
  const day = nearby.length;
  expect(nearby.filter((p) => p.distance2 <= 40 ** 2).length).toBeGreaterThanOrEqual(4);
  expect(update(spawn, 0, null, 2).length).toBeLessThan(day);
  expect(update(spawn, 0, { x: spawn.x, z: spawn.z, y: 200 })).toHaveLength(0);
  expect(update(spawn, 0, { x: spawn.x, z: spawn.z, y: 20 })).toHaveLength(day);
});

test("busier pavements get more walkers, with pairs keeping their place as the camera moves", () => {
  const quiet = footTraffic(sidewalk, () => 0.55);
  const busy = footTraffic(sidewalk, () => 1.65);
  const before = busy(parked, 0);
  expect(before.length).toBeGreaterThan(quiet(parked, 0).length);
  expect(
    before.some((a, i) => before.some((b, j) => i !== j && a.phase === b.phase && Math.abs(a.z - b.z) > 0.5)),
  ).toBe(true);
  const positions = new Map(before.map((p) => [p.style, p.x]));
  for (const p of busy({ ...parked, x: 25 }, 1 / 30)) {
    expect(p.y).toBeCloseTo(0.147);
    expect(Math.abs(p.x - positions.get(p.style))).toBeLessThan(0.06);
  }
  const replay = footTraffic(sidewalk, () => 1.65);
  expect(replay(parked, 0).map((p) => p.style)).toEqual([...positions.keys()]);
});

test("walkers wait on a raised pavement, descend onto the crossing and yield to an approaching car", () => {
  const update = footTraffic(crossing);
  let waited = false,
    crossed = false,
    departure;
  for (let i = 0; i < 60 * 60; i++) {
    const [p] = update(parked, 1 / 60);
    if (!p.moving && p.y > 0.14) waited = true;
    if (p.moving && p.y < 0.03) crossed = true;
    if (waited && crossed && p.moving && p.s < 0.1 && Math.sin(p.yaw) > 0) {
      departure = p;
      break;
    }
  }
  expect(departure).toBeDefined();
  const car = { ...parked, carX: departure.x, carZ: 8, speed: 9 };
  const start = departure.x;
  for (let i = 0; i < 60; i++) update(car, 1 / 60);
  expect(departure.x - start).toBeLessThan(0.2);
  expect(departure.walking).toBeLessThan(0.05);
  for (let i = 0; i < 120; i++) update(parked, 1 / 60);
  expect(departure.x - start).toBeGreaterThan(2);
  expect(departure.y).toBeCloseTo(0.022);
});

test("a pedestrian sidesteps, looks at the car and resumes walking once it passes", () => {
  const update = footTraffic(sidewalk);
  const walker = update(parked, 0).find((p) => p.x > 10 && p.x < 35 && p.z > 0);
  const lane = walker.z;
  const car = { ...parked, carZ: 8, carX: walker.x, speed: 8 };
  for (let i = 0; i < 20; i++) update(car, 1 / 60);
  expect(walker.z).toBeLessThan(lane - 0.5);
  expect(Math.abs(walker.look)).toBeGreaterThan(0.4);
  expect(walker.pace).toBeGreaterThan(1.35);
  for (let i = 0; i < 60; i++) update(parked, 1 / 60);
  expect(walker.z).toBeCloseTo(lane);
  expect(walker.look).toBeCloseTo(0);
  expect(walker.pace).toBeCloseTo(1);
});

test("the knee links reach the ankle while the planted foot counters forward motion", () => {
  for (let frame = 0; frame < 60; frame++) {
    const phase = (frame / 60) * 2 * Math.PI;
    const { hip, z, lift, upper, lower } = legPose(phase, 1);
    expect(-0.424 * (Math.sin(upper) + Math.sin(lower))).toBeCloseTo(z, 5);
    expect(hip - 0.424 * (Math.cos(upper) + Math.cos(lower))).toBeCloseTo(0.087 + lift, 5);
    if (frame <= 30) {
      expect(lift).toBeCloseTo(0);
      expect(z + (frame * 0.655) / 30).toBeCloseTo(0.655 / 2);
    } else {
      expect(lift).toBeGreaterThan(0);
      expect(legPose(phase + Math.PI, 1).lift).toBeCloseTo(0);
    }
  }
});
