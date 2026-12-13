import { expect, test } from "bun:test";
import { createRaccoons } from "../deck/raccoons.js";
import * as T from "../deck/three.js";

const adult = {
  x: 2, y: 0.145, z: 3, yaw: 0, scale: 1, style: 13,
  time: 0, gait: 0, motion: 0, alert: 0, sniff: 0,
};

function fixture() {
  const scene = new T.Scene();
  const previous = globalThis.document;
  const ctx = { fillRect() {}, beginPath() {}, moveTo() {}, lineTo() {}, stroke() {} };
  try {
    globalThis.document = { createElement: () => ({ getContext: () => ctx }) };
    const rig = createRaccoons(scene);
    return { scene, rig, group: scene.getObjectByName("raccoons") };
  } finally {
    if (previous) globalThis.document = previous;
    else delete globalThis.document;
  }
}

function lowest(mesh) {
  const positions = mesh.geometry.attributes.position.array;
  const m = mesh.instanceMatrix.array;
  let min = Infinity;
  for (let j = 0; j < mesh.count * 16; j += 16) {
    for (let k = 0; k < positions.length; k += 3) {
      const y = m[j + 1] * positions[k] + m[j + 5] * positions[k + 1] + m[j + 9] * positions[k + 2] + m[j + 13];
      min = Math.min(y, min);
    }
  }
  return min;
}

test("a full block shares one instance batch per part and clears when unloaded", () => {
  const { scene, rig, group } = fixture();
  rig.draw(Array.from({ length: 40 }, (_, i) => ({ ...adult, style: i, x: i })));
  expect(group.children).toHaveLength(6);
  for (const mesh of group.children) {
    expect(mesh.isInstancedMesh).toBe(true);
    expect(mesh.count).toBe(mesh.instanceMatrix.count);
    expect(mesh.instanceMatrix.array.every(Number.isFinite)).toBe(true);
  }
  rig.draw([]);
  expect(group.children.every((mesh) => !mesh.visible && !mesh.count)).toBe(true);
  rig.dispose();
  expect(scene.children).toHaveLength(0);
});

test("a raccoon lowers its muzzle to sniff and keeps its paws planted during a trot", () => {
  const { rig, group } = fixture();
  const face = group.getObjectByName("raccoon-face");
  const paws = group.getObjectByName("raccoon-paw");
  rig.draw([{ ...adult, alert: 1 }]);
  const high = lowest(face);
  rig.draw([{ ...adult, sniff: 1 }]);
  expect(high - lowest(face)).toBeGreaterThan(0.15);
  expect(lowest(face)).toBeGreaterThan(adult.y);
  for (let i = 0; i < 60; i++) {
    rig.draw([{ ...adult, gait: i * Math.PI / 30, motion: 1, time: i / 60, scale: 0.85 }]);
    expect(lowest(paws)).toBeCloseTo(adult.y, 5);
  }
  rig.dispose();
});

test("a raccoon rolls upright without burying its tail, feet or face in the sidewalk", () => {
  const { rig, group } = fixture();
  for (const side of [-1, 1]) {
    for (let i = 0; i <= 40; i++) {
      const t = i / 40;
      const fall = { height: 0.15 + 0.11 * t, pitch: 0, roll: side * 1.45 * (1 - t) };
      rig.draw([{ ...adult, time: i, fall }]);
      for (const mesh of group.children) expect(lowest(mesh)).toBeGreaterThan(adult.y - 0.0001);
      expect(lowest(group.getObjectByName("raccoon-shadow"))).toBeCloseTo(adult.y + 0.008, 5);
    }
  }
  rig.dispose();
});
