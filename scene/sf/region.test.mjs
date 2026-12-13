import { expect, test } from "bun:test";

const binary = (path) => Bun.file(import.meta.dir + "/" + path);
const world = JSON.parse(
  new TextDecoder().decode(Bun.gunzipSync(await binary("region/world.json.gz").bytes())),
);
const terrain = new Int16Array(await binary("region/world.bin").arrayBuffer());
const spans = new Float32Array(await binary("deck/bridges.bin").arrayBuffer());

function elevation(x, z) {
  return terrain[Math.round((x - world.bounds[0]) / 40) * 1025 + Math.round((world.bounds[3] - z) / 40)];
}

test("bay terrain keeps the peaks, island and east bay hills above sea level", () => {
  expect(world.bounds).toEqual([-18000, -23000, 22960, 17960]);
  expect(terrain.length).toBe(1025 ** 2);
  expect(elevation(4382, 4425)).toBeGreaterThan(230);
  expect(elevation(-3650, 2280)).toBeGreaterThan(18);
  expect(elevation(-8665, -12258)).toBeGreaterThan(45);
  expect(elevation(-2520, 7160)).toBeLessThan(2);
  expect(world.flyovers.map((p) => p[0])).toEqual(["Alcatraz Island", "Angel Island"]);
  expect(world.airports.map((a) => [a.id, a.runways.length])).toEqual([
    ["SFO", 4],
    ["OAK", 4],
  ]);
  expect(world.transit).toHaveLength(9);
});

test("the waterfront connects to both coasts and all named road destinations in both directions", () => {
  const keys = new Map();
  const node = (x, z) => {
    const key = Math.round(x * 10) * 1000000 + Math.round(z * 10);
    if (!keys.has(key)) keys.set(key, { out: [], back: [] });
    return keys.get(key);
  };
  for (const [, , , one, p] of world.roads) {
    let prev = node(p[0], p[1]);
    for (let k = 2; k < p.length; k += 2) {
      const next = node(p[k], p[k + 1]);
      prev.out.push(next);
      next.back.push(prev);
      if (!one) {
        prev.back.push(next);
        next.out.push(prev);
      }
      prev = next;
    }
  }
  for (const dir of ["out", "back"]) {
    const seen = new Set([node(44.5, -423.6)]);
    for (const current of seen) for (const adjacent of current[dir]) seen.add(adjacent);
    for (const [name, x, z] of world.places) {
      if (/Bridge|Golden Gate south/.test(name)) continue;
      expect(seen.has(node(x, z)), name + " " + dir).toBe(true);
    }
    // bridge launches can be between osm nodes, so check the extent of each direction.
    for (const [name, , , , p] of world.roads) {
      if (name !== "Golden Gate Bridge" && name !== "Bay Bridge") continue;
      expect(seen.has(node(p[0], p[1])), name + " " + dir).toBe(true);
    }
  }
});

test("four bridge profiles reference mapped roads and stay below a highway grade of 8 percent", () => {
  const lengths = [0, 0, 0, 0],
    peaks = [0, 0, 0, 0];
  for (let j = 0; j < spans.length; j += 12) {
    const [x, z, y, u, v, h, w, id, r, k, i, num] = spans.subarray(j, j + 12);
    const [name, , , , path] = world.roads[r];
    const d = Math.hypot(u - x, v - z);
    expect(name).toBe(id <= 2 ? "Golden Gate Bridge" : "Bay Bridge");
    expect(w).toBeGreaterThan(4.4);
    expect(Math.abs((y - h) / d)).toBeLessThan(0.08);
    expect(x).toBeCloseTo(path[k] + ((path[k + 2] - path[k]) * i) / num, 2);
    expect(z).toBeCloseTo(path[k + 1] + ((path[k + 3] - path[k + 1]) * i) / num, 2);
    lengths[id - 1] += d;
    peaks[id - 1] = Math.max(peaks[id - 1], y);
  }
  lengths.forEach((length, i) => expect(length).toBeGreaterThan(i < 2 ? 2600 : 7000));
  peaks.forEach((peak, i) => expect(peak).toBeGreaterThan([76, 76, 57, 68][i]));
});

test("the regional skyline and the detailed mesh leave both bridge decks open", async () => {
  const district = await binary("sf.json").json();
  expect(district.buildings.some((b) => b.id === 192328863)).toBe(false);
  // sample every deck against nearby oriented footprints, including towers that
  // were incorrectly imported as solid office buildings on the first survey.
  const blocks = world.buildings.filter(
    ([x, z]) => x > -4500 && x < 1150 && ((z > -6400 && z < -300) || (z > 6700 && z < 7700)),
  );
  const blocked = [];
  for (let j = 0; j < spans.length; j += 12) {
    const x = spans[j],
      z = spans[j + 1],
      radius = spans[j + 6];
    for (const [cx, cz, w, d, , angle] of blocks) {
      const dx = x - cx,
        dz = z - cz;
      if (Math.abs(dx) + Math.abs(dz) > w + d + 2 * radius) continue;
      const c = Math.cos(angle),
        s = Math.sin(angle);
      const u = Math.max(0, Math.abs(dx * c + dz * s) - w / 2);
      const v = Math.max(0, Math.abs(dz * c - dx * s) - d / 2);
      if (u * u + v * v < radius * radius) blocked.push([cx, cz]);
    }
  }
  expect(blocked).toEqual([]);
});

test("hill streets keep the seven painted houses, the block alignments and connected drive starts", () => {
  const { homes, links } = world.hills;
  expect(homes.length).toBeGreaterThan(3000);
  const row = homes.filter((b) => b[6]).sort((a, b) => a[0] - b[0]);
  expect(row.map((lot) => lot[6])).toEqual([1, 2, 3, 4, 5, 6, 7]);
  for (let i = 1; i < row.length; i++) {
    expect(row[i][0] - row[i - 1][0]).toBeGreaterThan(6.5);
    expect(Math.abs(row[i][5] - row[i - 1][5])).toBeLessThan(0.02);
  }
  const segments = links.map(([r, k]) => {
    const [name, width, layer, one, p] = world.roads[r];
    const [x, z, u, v] = p.slice(k, k + 4);
    return { x, z, u, v, name, width, layer, one };
  });
  expect(segments.every((s) => Number.isFinite(s.v) && s.layer === 0)).toBe(true);
  expect(
    segments.filter((s) => s.name === "Lombard Street" && s.one && s.z > 1848 && s.z < 1994),
  ).toHaveLength(27);
  expect(Object.keys(world.driveStarts)).toHaveLength(6);
  for (const [label, [a, b, heading]] of Object.entries(world.driveStarts)) {
    const dx = Math.sin(heading),
      dz = -Math.cos(heading);
    const connected = segments.some(({ x, z, u, v, width, one }) => {
      const l = Math.hypot(u - x, v - z),
        t = ((a - x) * (u - x) + (b - z) * (v - z)) / (l * l);
      if (t < 0 || t > 1 || Math.hypot(x + (u - x) * t - a, z + (v - z) * t - b) > width / 2 - 1)
        return false;
      const alignment = ((u - x) * dx + (v - z) * dz) / l;
      return (one ? alignment : Math.abs(alignment)) > 0.999;
    });
    expect(connected, label + " is off the road or facing oncoming traffic").toBe(true);
    expect(world.places.some(([name]) => name === label)).toBe(true);
    for (const [x, z, w, d, , angle] of homes) {
      if (Math.abs(a - x) + Math.abs(b - z) > 50) continue;
      const c = Math.cos(angle),
        s = Math.sin(angle);
      const separated =
        Math.abs((a - x) * c + (b - z) * s) > w / 2 + 2.5 ||
        Math.abs((b - z) * c - (a - x) * s) > d / 2 + 2.5;
      expect(separated, label + " overlaps a residence").toBe(true);
    }
  }
});
