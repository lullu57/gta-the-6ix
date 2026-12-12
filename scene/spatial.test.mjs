import { test, expect } from "bun:test";
import { spatialGrid, surfaceHeight } from "../deck/spatial.js";
import * as T from "../deck/three.js";
test("a camera arm sees candidates across cell boundaries in all quadrants", () => {
  const grid = spatialGrid(32);
  grid.add(-33, -1, -32, 0, "wall");
  grid.add(28, 16, 37, 45, "tree");
  expect(grid.at(-32, 0)).toContain("wall");
  expect(grid.at(-33, -1)).toContain("wall");
  expect(grid.at(500, -900)).toEqual([]);
  expect([...new Set(grid.overlap(-37, -4, 44, 47))]).toEqual(["wall", "tree"]);
});
test("indexed curb heights match downward rays on overlapping and sloped paths", () => {
  const scene = new T.Scene();
  const geometry = new T.BufferGeometry();
  geometry.setAttribute(
    "position",
    new T.Float32BufferAttribute(
      [
        -18, 0.02, 20, 21, 0.1, 4, -5, 0.15, -22, -8, 0.15, -12, 16, 0.23, 6, 1, 0.24, 16, -5, 0, 0, -5, 0.1,
        3, -5, 0.1, 1,
      ],
      3,
    ),
  );
  geometry.setIndex([0, 1, 2, 3, 4, 5, 6, 7, 8]);
  const path = new T.Mesh(geometry, new T.MeshBasicMaterial({ side: T.DoubleSide }));
  path.name = "path";
  scene.add(path);
  const sample = surfaceHeight(scene);
  expect(surfaceHeight(scene)).toBe(sample);
  const ray = new T.Raycaster(new T.Vector3(), new T.Vector3(0, -1, 0));
  for (const top of [0.2, 0.25]) {
    ray.far = top;
    for (let x = -20.21; x < 25; x += 1.2)
      for (let z = -23.11; z < 23; z += 1.8) {
        ray.ray.origin.set(x, top, z);
        const expected = ray.intersectObject(path, false)[0]?.point.y ?? 0;
        expect(sample(x, z, top)).toBeCloseTo(expected, 6);
      }
  }
});
