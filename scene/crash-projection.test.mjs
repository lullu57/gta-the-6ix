import { test } from "bun:test";
import assert from "node:assert/strict";
import { crashCamera, projectSkid } from "../deck/crash-projection.js";

test("runway slide stops without reversing and follows the aircraft heading", () => {
  const pose = { speed: 30, heading: 0 };
  assert.equal(projectSkid(pose, 1).dz, -22.5);
  assert.equal(projectSkid(pose).dz, -30);
  assert.deepEqual(projectSkid(pose, 10), projectSkid(pose, 2));
  const east = projectSkid({ ...pose, heading: Math.PI / 2 });
  assert.equal(east.dx, 30);
  assert.ok(Math.abs(east.dz) < 1e-10);
});

test("a projection from a later pose gives the same stopping point", () => {
  const start = { speed: 42, heading: -1.1 };
  const finish = projectSkid(start);
  assert.ok(Math.abs(finish.distance - 58.8) < 1e-10);
  const move = projectSkid(start, 0.8);
  const rest = projectSkid({ ...start, speed: 30 });
  assert.ok(Math.hypot(move.dx + rest.dx - finish.dx, move.dz + rest.dz - finish.dz) < 1e-10);
});

test("chase view leads moving wreckage, settles at rest and resets on impact", () => {
  const pose = { speed: 30, heading: 0 };
  const initial = crashCamera(pose, 0);
  assert.equal(Math.abs(initial.yaw) + Math.abs(initial.leadZ), 0);
  const slide = crashCamera(pose, 1);
  assert.ok(slide.leadZ < 0 && slide.leadZ > -8);
  const stopped = { ...pose, speed: 0 };
  const end = crashCamera(stopped, 3);
  assert.deepEqual(end, crashCamera(stopped, 60));
  assert.ok(initial.elevation > 1 && initial.elevation > slide.elevation && slide.elevation > end.elevation);
  assert.ok(end.yaw < slide.yaw && slide.yaw < 0);
  assert.equal(Math.hypot(end.leadX, end.leadZ), 0);
});
