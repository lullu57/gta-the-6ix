import { expect, test } from "bun:test";
import { gunzipSync } from "node:zlib";
import { join } from "node:path";

const file = (path) => Bun.file(join(import.meta.dir, path));
const binary = await file("deck/motorways.bin").arrayBuffer();
const header = new Int32Array(binary, 0, 8);
const [, count, meters, north, east, rows, columns, offsetCount] = header;
const records = new Float32Array(binary, 32, count * 10);
const offsets = new Uint32Array(binary, 32 + records.byteLength, offsetCount);
const indices = new Uint32Array(binary, offsets.byteOffset + offsets.byteLength);
const { roads } = JSON.parse(gunzipSync(await file("region/world.json.gz").arrayBuffer()));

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
