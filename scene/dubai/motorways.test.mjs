import { expect, test } from "bun:test";
import { gunzipSync } from "node:zlib";
import { join } from "node:path";
import { lightingPlan, nextFixture, poleClearance } from "./deck/motorway-fixtures.js";

const file = (path) => Bun.file(join(import.meta.dir, path));
const binary = await file("deck/motorways.bin").arrayBuffer();
const header = new Int32Array(binary, 0, 8);
const [, count, meters, north, east, rows, columns, offsetCount] = header;
const records = new Float32Array(binary, 32, count * 10);
const offsets = new Uint32Array(binary, 32 + records.byteLength, offsetCount);
const indices = new Uint32Array(binary, offsets.byteOffset + offsets.byteLength);
const { roads } = JSON.parse(gunzipSync(await file("region/world.json.gz").arrayBuffer()));

test("fixture spacing follows the whole carriageway across mesh cuts", () => {
  const { paired, spacing } = lightingPlan(187.5, 11, false);
  expect(paired).toBe(true);
  expect(187.5 / spacing).toBe(4);
  expect(lightingPlan(90, 4, true)).toMatchObject({ paired: false, spacing: 30 });
  const positions = [];
  for (let start = 0; start < 90; start += 15) {
    const m = nextFixture(start, 30);
    if (m < 15) positions.push(start + m);
  }
  expect(positions).toEqual([15, 45, 75]);
  expect(nextFixture(0, spacing, 0.75) - nextFixture(0, spacing, 0.25)).toBeCloseTo(spacing / 2);
});

test("masts avoid ramps above them and traffic in an overlapping lane", () => {
  // one road rising through a single 128 m cell, 8 m across at 7 m elevation.
  const buffer = new ArrayBuffer(32 + 40 + 8 + 4);
  new Int32Array(buffer, 0, 8).set([0x31425844, 1, 128, 0, -1, 1, 1, 2]);
  new Float32Array(buffer, 32, 10).set([20, -64, 40, -64, 6, 8, 8, 1, 35, 0]);
  new Uint32Array(buffer, 72, 3).set([0, 1, 0]);
  const clear = poleClearance(buffer);
  expect(clear(30, -64, 0, 10, 1)).toBe(false);
  expect(clear(30, -58, 0, 10, 1)).toBe(false); // cantilever arm under the bridge
  expect(clear(30, -54, 0, 10, 1)).toBe(true);
  expect(clear(30, -64, 7, 10, 1)).toBe(false);
  expect(clear(30, -64, 7, 10, 35)).toBe(true);
  expect(clear(30, -64, 14, 10, 1)).toBe(true);
  expect(clear(30, -64, -8, 10, 1)).toBe(true);
});

test("the highway index covers both ends and shoulders of every sampled segment", () => {
  expect(header[0]).toBe(0x31425844);
  expect(offsetCount).toBe(rows * columns + 1);
  expect(offsets.at(-1)).toBe(indices.length);
  const missing = new Set();
  for (let i = 0; i < count; i++) {
    const [x, z, u, v, , , width] = records.subarray(i * 10);
    for (const [a, b] of [
      [x, z],
      [u, v],
    ]) {
      for (const sign of [-1, 1]) {
        const row = Math.floor((a + (sign * width) / 2) / meters) - north;
        const col = Math.floor((b - (sign * width) / 2) / meters) - east;
        const cell = row * columns + col;
        if (!indices.subarray(offsets[cell], offsets[cell + 1]).includes(i)) missing.add(i);
      }
    }
  }
  expect(missing.size).toBe(0);
});

test("ways use the distributed road graph, share elevations and return to grade", () => {
  const nodes = new Map(),
    ways = new Set(),
    links = new Set();
  let length = 0,
    grade = 0,
    summit = 0;
  for (let i = 0; i < records.length; i += 10) {
    const [x, z, u, v, h, end, width, flags, r, k] = records.subarray(i);
    const [, , , one, p] = roads[r];
    if (!one || !Number.isFinite(p[k + 3]) || Math.abs(roads[r][1] - width) > 0.001)
      throw Error("stale highway profile for road " + r);
    if (!ways.has(r) && Math.hypot(x - p[0], z - p[1]) > 0.01) throw Error("shifted highway " + r);
    ways.add(r);
    if (flags & 16) links.add(r);
    const d = Math.hypot(u - x, v - z);
    grade = Math.max(grade, Math.abs(end - h) / d);
    length += d;
    summit = Math.max(summit, h);
    for (const [a, b, y] of [
      [x, z, h],
      [u, v, end],
    ]) {
      const id = a + "," + b;
      const node = nodes.get(id) ?? { y, count: 0 };
      if (node.y !== y) throw Error("discontinuous ramp at " + id);
      node.count++;
      nodes.set(id, node);
    }
  }
  for (const [id, { count, y }] of nodes) if (count === 1 && y !== 0) throw Error("floating endpoint " + id);
  expect(grade).toBeLessThan(0.09);
  expect(length).toBeGreaterThan(450000);
  expect(ways.size).toBeGreaterThan(1100);
  expect(links.size).toBeGreaterThan(700);
  expect(summit).toBeGreaterThan(21);
});
