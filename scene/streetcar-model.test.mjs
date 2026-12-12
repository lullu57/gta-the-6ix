import { expect, test } from "bun:test";
import { buildStreetcarBody, doors, hinges } from "../deck/streetcar-body.js";
import { placeSections } from "../deck/streetcar.js";

test("rigid Flexity sections preserve their length as the four gangways turn", () => {
  const section = new Float32Array(20);
  const radius = 12;
  const sample = (d) => ({
    x: 184 + radius * (1 - Math.cos(d / radius)),
    z: -1310 - radius * Math.sin(d / radius),
  });
  const origin = sample(0);
  placeSections(sample, origin, section);
  let last;
  for (let i = 0; i < 5; i++) {
    const [x, z, c, s] = section.subarray(4 * i, 4 * i + 4);
    expect(c * c + s * s).toBeCloseTo(1, 6);
    const project = (d) => ({ x: origin.x + x + d * s, z: origin.z + z + d * c });
    const front = project(hinges[i]),
      rear = project(hinges[i + 1]);
    expect(Math.hypot(front.x - rear.x, front.z - rear.z)).toBeCloseTo(hinges[i + 1] - hinges[i], 5);
    if (last) expect(Math.hypot(front.x - last.x, front.z - last.z)).toBeLessThan(0.1);
    last = rear;
  }
});

test("Flexity door leaves stay on the right, and the pantograph reaches the wire", () => {
  const batches = buildStreetcarBody();
  expect(batches).toHaveLength(3);
  const [paint, glass] = batches;
  const leaves = doors.map(() => new Set());
  for (const g of batches) {
    for (const attr of Object.values(g.attributes)) expect(attr.array.every(Number.isFinite)).toBeTrue();
    if (g !== paint && g !== glass) continue;
    const { position, joint } = g.attributes;
    for (let i = 0; i < position.count; i++) {
      const travel = joint.getZ(i);
      if (!travel) continue;
      if (position.getX(i) < 1.2) throw Error("door on wrong side");
      const d = doors.findIndex(
        ([center, width]) => Math.abs(position.getZ(i) - center) <= width / 2 + 0.001,
      );
      if (d < 0) throw Error("moving panel outside its doorway");
      leaves[d].add(travel);
    }
  }
  expect(leaves.map((d) => d.size)).toEqual([1, 2, 2, 1]);
  paint.computeBoundingBox();
  expect(paint.boundingBox.max.y).toBeCloseTo(5.6, 3);
  expect(paint.boundingBox.max.z - paint.boundingBox.min.z).toBeCloseTo(30.2, 1);
  for (const g of batches) g.dispose();
});
