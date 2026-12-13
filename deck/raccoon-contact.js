import { advanceImpact, gravity, sweepImpact, tick } from "./walker-impacts.js";

export function strikeRaccoon(a, oldX, oldZ, sweep) {
  if (a.fall) return false;
  const hit = sweepImpact(a, oldX, oldZ, sweep, 0.19);
  if (!hit) return false;
  const { nx, nz, closing } = hit;
  const force = Math.min(1, closing / 20);
  // deflect towards the nearest flank. use the animal's stable seed for
  // dead-centre contacts so it can roll clear even if the driver brakes.
  const side = Math.sign(sweep.vx * nz - sweep.vz * nx) || (a.style & 1 ? 1 : -1);
  const vx = 0.68 * closing * nx + 0.18 * sweep.vx - 0.25 * side * sweep.vz;
  const vz = 0.68 * closing * nz + 0.18 * sweep.vz + 0.25 * side * sweep.vx;
  const limit = Math.min(1, 10 / Math.hypot(vx, vz));
  const vy = 1.2 + 3.4 * force;
  const turn = Math.atan2(vx, vz) - a.yaw;
  a.fall = {
    vx: vx * limit, vz: vz * limit, vy, normal: { x: 0, z: 0 },
    height: 0.26 * a.scale, maxLift: 4, pitch: 0, roll: 0, yaw: a.yaw,
    turn: Math.atan2(Math.sin(turn), Math.cos(turn)), side, force,
    airtime: (vy + Math.sqrt(vy * vy + 2 * gravity * 0.11 * a.scale)) / gravity,
    age: 0, remainder: 0, still: 0,
  };
  a.motion = a.sniff = a.alert = 0;
  return true;
}

export function tumbleRaccoon(a, dt, ground, clearance, car) {
  const f = a.fall;
  f.remainder += dt;
  while (f.remainder + 1e-10 >= tick) {
    f.remainder -= tick;
    f.age += tick;
    // a wedged animal can slip out from under the car's curved edge.
    if (!f.still) advanceImpact(a, ground, clearance, f.age < 2 ? car : null, 0.15 * a.scale);
    if (f.grounded && !f.vx && !f.vz && f.age >= f.airtime) f.still += tick;
  }
  const t = Math.min(1, f.age / f.airtime);
  const rise = Math.min(1, Math.max(0, (f.still - 0.16) / 0.31));
  const upright = rise * rise * (3 - 2 * rise);
  a.yaw = f.yaw + f.turn * t;
  f.pitch = -0.38 * Math.sin(2 * Math.PI * t);
  f.roll = f.side * (1.45 * t * (1 - upright) + (f.force > 0.65 ? 2 * Math.PI * t : 0));
  if (f.still) f.height = (0.15 + upright * 0.11) * a.scale;
  if (rise === 1) {
    a.alert = 1;
    a.fall = null;
  }
}
