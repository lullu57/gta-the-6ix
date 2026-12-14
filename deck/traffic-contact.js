const halfLength = (car) => car.style % 4 === 3 ? 1.99 : 2.18;

// Send only the small neighbourhood needed by a pedestrian or someone
// slowing to get out. The exit test reaches up to 3 m from the car centre.
export function streetFootprints(pose, streets) {
  if (pose.spectating || pose.replay || pose.room || pose.roadY != null ||
      (!pose.walking && Math.abs(pose.speed) > 4)) return "";
  let packet = "";
  for (const car of streets) {
    if ((car.x - pose.x) ** 2 + (car.z - pose.z) ** 2 > 8 ** 2) continue;
    const heading = Math.atan2(car.dx, -car.dz);
    if (packet) packet += ";";
    packet += [car.x.toFixed(3), car.z.toFixed(3), heading.toFixed(5), halfLength(car)].join(",");
  }
  return packet;
}

// project both car footprints onto their longitudinal and lateral axes.
// the smallest overlap gives a stable normal even in a glancing collision.
export function contact(p, car) {
  const x = car.x - p.carX,
    z = car.z - p.carZ;
  if (p.walking || p.spectating || p.roadY != null || x * x + z * z > 26) return;
  const dx = Math.sin(p.carHeading),
    dz = -Math.cos(p.carHeading);
  const a = car.dx,
    b = car.dz;
  const playerLength = p.vehicle === "trail" ? 1.99 : 2.18;
  const length = halfLength(car);
  let depth = Infinity,
    nx,
    nz;
  for (const [u, v] of [
    [dx, dz],
    [-dz, dx],
    [a, b],
    [-b, a],
  ]) {
    const span =
      playerLength * Math.abs(dx * u + dz * v) +
      0.94 * Math.abs(dx * v - dz * u) +
      length * Math.abs(a * u + b * v) +
      0.94 * Math.abs(a * v - b * u);
    const offset = x * u + z * v;
    const penetration = span - Math.abs(offset);
    if (penetration <= 0) return;
    if (penetration < depth) {
      depth = penetration;
      nx = offset < 0 ? -u : u;
      nz = offset < 0 ? -v : v;
    }
  }
  const vx = a * car.speed,
    vz = b * car.speed;
  const closing = (dx * p.speed - vx) * nx + (dz * p.speed - vz) * nz;
  return { depth, nx, nz, vx, vz, closing };
}

// add the equal and opposite reaction to the lane simulation. longitudinal
// speed stays on the route and a damped offset lets a struck car regain its lane.
export function transfer(pose, fleet, dt, report) {
  let hardest = 0,
    hit;
  for (const car of fleet) {
    const c = pose && contact(pose, car);
    if (c && !car.recovery?.cooldown && c.closing > 0.2 && c.closing > hardest) {
      hardest = c.closing;
      hit = { car, c };
    }
    const s = car.recovery;
    if (!s) continue;
    s.cooldown = Math.max(0, s.cooldown - dt);
    for (const axis of ["x", "z"]) {
      const key = "v" + axis;
      s[key] -= (3.7 * s[key] + 2.7 * s[axis]) * dt;
      s[axis] += s[key] * dt;
      car[axis] += s[axis];
    }
    if (!s.cooldown && Math.hypot(s.x, s.z, s.vx, s.vz) < 0.025) delete car.recovery;
  }
  if (!hit) return;
  const {
    car,
    c: { nx, nz, vx, vz, closing },
  } = hit;
  const mass = pose.track ? 0.89 : pose.vehicle === "gt" ? 0.93 : pose.vehicle === "trail" ? 1.29 : 1;
  const push = (1.12 * closing * mass) / (1 + mass);
  const along = nx * car.dx + nz * car.dz;
  const change = Math.min(22 - car.speed, Math.max(-car.speed, along * push));
  car.speed += change;
  const state = (car.recovery ??= { x: 0, z: 0 });
  state.vx = Math.max(-9, Math.min(9, nx * push - change * car.dx));
  state.vz = Math.max(-9, Math.min(9, nz * push - change * car.dz));
  state.cooldown = 0.18;
  report([car.x, car.z, nx, nz, vx, vz]);
}
