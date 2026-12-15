import { test, expect } from "bun:test";
import * as T from "../deck/three.js";
import { buildSkyline } from "../deck/georgian-skyline.js";

test("the same rooftop faces both window walks one storey apart", () => {
  // Exercise the actual meshes without creating the two browser canvases.
  const city = buildSkyline(
    () => null,
    () => 0.5,
  );
  const street = city.group.children.find((mesh) => mesh.geometry.attributes.color);
  const { position, uv } = street.geometry.attributes;
  expect(uv.count).toBe(position.count);
  expect(uv.array.every((n) => n >= 0 && n <= 1)).toBe(true);

  // Find the near edge of the roof across the avenue. Both floor plans use
  // a local eye height of 1.58 m but the cafe windows face the opposite way.
  const roof = new T.Vector3();
  for (let i = 0; i < position.count; i++) {
    if (
      position.getZ(i) < -60 &&
      position.getZ(i) > -90 &&
      position.getX(i) > 0 &&
      position.getX(i) < 24 &&
      position.getY(i) > roof.y
    )
      roof.fromBufferAttribute(position, i);
  }
  city.show(1);
  const fromPlants = city.group.localToWorld(roof.clone());
  expect(fromPlants.z).toBeLessThan(-6.5);
  expect(fromPlants.y).toBeLessThan(1.58);
  city.show(2);
  const fromCafe = city.group.localToWorld(roof.clone());
  expect(fromCafe.z).toBeGreaterThan(6.5);
  expect(fromPlants.y - fromCafe.y).toBeCloseTo(3.5);
  city.show(0);
  expect(city.group.localToWorld(roof.clone()).y).toBeGreaterThan(40);
  city.show(1);
  expect(city.group.localToWorld(roof.clone()).distanceTo(fromPlants)).toBeCloseTo(0);
});
