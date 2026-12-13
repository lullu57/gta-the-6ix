import { expect, test } from "bun:test";
import { playerLenses } from "../deck/lenses.js";
import * as T from "../deck/three.js";

test("the four light halos follow the active body and stay out of daylight", () => {
  const car = new T.Object3D();
  const update = playerLenses(car);
  const glow = car.getObjectByName("player-lenses");
  expect(glow.visible).toBe(false);
  expect(glow.count).toBe(4);
  const matrix = new T.Matrix4();
  const position = (index) => {
    glow.getMatrixAt(index, matrix);
    return new T.Vector3().setFromMatrixPosition(matrix);
  };
  for (const [name, front, back] of [
    ["gt", 1.99, -1.84],
    ["sedan", 2.22, -2.19],
    ["trail", 2.01, -2],
  ]) {
    update(name, 0.5);
    expect(glow.visible).toBe(true);
    expect(glow.material.uniforms.brightness.value).toBe(0.5);
    for (const [index, z] of [[0, front], [2, back]]) {
      const left = position(index);
      const right = position(index + 1);
      expect(left.z).toBeCloseTo(z);
      expect(right.z).toBeCloseTo(z);
      expect(left.y).toBeCloseTo(right.y);
      expect(left.x).toBeCloseTo(-right.x);
      expect(left.x).toBeLessThan(0);
    }
    const version = glow.instanceMatrix.version;
    update(name, 1);
    expect(glow.instanceMatrix.version).toBe(version);
    expect(glow.material.uniforms.brightness.value).toBe(1);
    update(name, 0);
    expect(glow.visible).toBe(false);
  }
  expect(car.children).toHaveLength(1);
});
