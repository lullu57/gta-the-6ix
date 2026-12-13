import { expect, test } from "bun:test";
import { depart, cruise } from "./cruise.js";
import { skyline } from "../editions/skyline.mjs";

const bounds = [-184320, -230400, 184320, 138240];
const sea = () => 0;
function fly(p, input, seconds, terrain = sea) {
  const keys = new Set(input);
  for (let i = 0; i < 60 * seconds; i++) cruise(p, keys, 1 / 60, terrain, bounds);
}

test("departures face true north and commands turn clockwise through east", () => {
  const p = depart({ x: 0, z: 0, yaw: 0 }, sea);
  fly(p, [], 1);
  expect(p.x).toBeLessThan(-145);
  expect(p.z).toBeCloseTo(0);
  fly(p, ["KeyD", "ArrowUp", "KeyW"], 6);
  expect(p.z).toBeLessThan(-500);
  expect(p.y).toBeGreaterThan(2450);
  expect(p.speed).toBeGreaterThan(200);
  expect(p.heading + Math.PI / 2).toBeCloseTo(p.yaw);
  fly(p, ["KeyS"], 7);
  expect(Math.abs(p.bank)).toBeLessThan(0.001);
  expect(p.speed).toBeLessThan(80);
});

test("accelerated flight clears steep terrain even during a commanded descent", () => {
  const mountain = (x, z) => Math.max(0, 3060 - Math.hypot(x + 6300, z) * 0.56);
  const p = depart({ x: 0, z: 0, yaw: 0, altitude: 650 }, mountain);
  const keys = new Set(["ShiftRight", "ArrowDown"]);
  let closest = Infinity,
    highest = 0;
  for (let i = 0; i < 600; i++) {
    cruise(p, keys, 1 / 30, mountain, bounds);
    closest = Math.min(closest, p.y - mountain(p.x, p.z));
    highest = Math.max(highest, p.y);
  }
  expect(closest).toBeGreaterThanOrEqual(309.9);
  expect(highest).toBeGreaterThan(3300);
});

test("return from the atlas perimeter keeps distant tile edges out of sight", () => {
  for (const yaw of [0, Math.PI, Math.PI / 2, -Math.PI / 2]) {
    const p = depart({ x: -Math.cos(yaw) * 300000, z: -Math.sin(yaw) * 300000, yaw }, sea);
    fly(p, ["ShiftLeft"], 10);
    expect(p.x).toBeGreaterThanOrEqual(bounds[0] + 44000);
    expect(p.z).toBeGreaterThanOrEqual(bounds[1] + 44000);
    expect(p.x).toBeLessThanOrEqual(bounds[2] - 44000);
    expect(p.z).toBeLessThanOrEqual(bounds[3] - 44000);
    expect(Math.cos(p.yaw) * p.x + Math.sin(p.yaw) * p.z).toBeGreaterThan(0);
  }
});

test("aerial buildings retain surveyed heights and switch east to west", () => {
  const [x, z, h, angle, w, d] = skyline([
    {
      height: 31,
      points: [
        [10, 34],
        [30, 34],
        [30, 42],
        [10, 42],
      ],
    },
  ]);
  expect([x, z, h]).toEqual([20, -38, 31]);
  expect(angle).toBeCloseTo(0);
  expect(w).toBeGreaterThan(d);
});
