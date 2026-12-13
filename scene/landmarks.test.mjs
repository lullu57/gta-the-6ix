import { expect, test } from "bun:test";

// read only the glb directory. the position bounds and index counts are
// enough to catch a missing landmark or a batch accidentally split per shop.
const file = Bun.file(new URL("../deck/bremner.glb", import.meta.url));
const header = new DataView(await file.slice(0, 20).arrayBuffer());
const scene = await file.slice(20, 20 + header.getUint32(12, true)).json();

function batch(name) {
  const parts = scene.meshes
    .flatMap((mesh) => mesh.primitives)
    .filter((part) => scene.materials[part.material].name === name);
  expect(parts).toHaveLength(1);
  const [part] = parts;
  const bounds = scene.accessors[part.attributes.POSITION];
  return { ...bounds, triangles: scene.accessors[part.indices].count / 3 };
}

test("the standing sign and reflecting pool share the north edge of the rink", async () => {
  const sign = batch("nathanLights");
  const pool = batch("nathanPool");
  expect(sign.max[1] - sign.min[1]).toBeCloseTo(3, 1);
  expect(sign.max[2] - sign.min[2]).toBeGreaterThan(24);
  expect(pool.max[1]).toBeLessThan(sign.min[1]);
  const { buildings, obstacles } = await Bun.file(new URL("../deck/district.json", import.meta.url)).json();
  const centre = [-1297.45, -640.4];
  expect(obstacles.some(([x, z, r]) => Math.hypot(x - centre[0], z - centre[1]) < r)).toBe(true);
  // the collision outline must follow the actual water, including its rotated corners.
  const edge = buildings.find((ring) =>
    [0, 1].every((axis) => {
      const values = ring.map((p) => p[axis]);
      const i = axis * 2;
      return (
        Math.abs(Math.min(...values) - pool.min[i]) < 1 && Math.abs(Math.max(...values) - pool.max[i]) < 1
      );
    }),
  );
  expect(edge).toBeDefined();
});

test("the curved mall screen faces the fountains across yonge", () => {
  const mall = batch("mallled");
  const jets = batch("sankofawater");
  expect(mall.min[2]).toBeGreaterThan(jets.max[2]);
  expect(mall.max[2] - mall.min[2]).toBeGreaterThan(6);
  expect(mall.min[1]).toBeGreaterThan(20);
  expect(batch("squarescreens").max[1]).toBeGreaterThan(40);
});

test("mapped shop windows and fascias stay batched at street level", () => {
  const shops = batch("shopfront");
  expect(shops.triangles).toBeGreaterThan(8000);
  expect(shops.max[1]).toBeLessThan(4.5);
  expect(shops.min[1]).toBeGreaterThan(0);
});

test("both waterfront beaches have sand, shade and walkable gaps between chairs", async () => {
  const { obstacles } = await Bun.file(new URL("../deck/district.json", import.meta.url)).json();
  const sand = batch("beach");
  expect(sand.min[2]).toBeLessThan(-1980);
  expect(sand.max[2]).toBeGreaterThan(-234);
  for (const [material, west, east, umbrellas, chairs] of [
    ["parasolPink", 1870, 1985, 36, 150],
    ["parasolYellow", 230, 342, 18, 72],
  ]) {
    const canopy = batch(material);
    expect(canopy.max[1]).toBeGreaterThan(2.6);
    const here = obstacles.filter(
      ([x, z]) => -z > west && -z < east && (material === "parasolPink" ? x > -336 && x < -210 : x > 340),
    );
    const poles = here.filter(([, , radius]) => radius === 0.1);
    const seats = here.filter(([, , radius]) => radius === 0.41);
    expect(poles).toHaveLength(umbrellas);
    expect(seats).toHaveLength(chairs);
    for (const [x, z] of seats) {
      const nearest = Math.min(...poles.map(([u, v]) => Math.hypot(u - x, v - z)));
      expect(nearest).toBeGreaterThan(0.9);
      expect(nearest).toBeLessThan(1.5);
    }
  }
});

test("the five ferry booths leave open boarding lanes and both harbours have boats", async () => {
  const { obstacles } = await Bun.file(new URL("../deck/district.json", import.meta.url)).json();
  const booths = obstacles.filter(
    ([x, z, radius]) => x > 16 && x < 52 && z < -1250 && z > -1290 && radius === 1.32,
  );
  expect(booths).toHaveLength(5);
  for (const [i, [x, z, r]] of booths.entries()) {
    for (const [u, v, radius] of booths.slice(i + 1)) {
      expect(Math.hypot(u - x, v - z) - r - radius).toBeGreaterThan(2);
    }
  }
  const boats = batch("boatShadow");
  expect(boats.min[2]).toBeLessThan(-1360);
  expect(boats.max[2]).toBeGreaterThan(-580);
  expect(boats.triangles).toBeGreaterThan(30);
  expect(batch("harbourPanels").max[1]).toBeGreaterThan(11);
});
