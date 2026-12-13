// local coordinates are metres south and west. yaw is clockwise from north.
const clamp = (value, min, max) => Math.min(max, Math.max(min, value));
const damp = (value, target, rate, dt) => value + (target - value) * (1 - Math.exp(-rate * dt));

export function depart(point, height) {
  const { x, z, yaw } = point;
  return {
    x,
    z,
    yaw,
    y: height(x, z) + (point.altitude ?? 2200),
    speed: 152,
    throttle: 0.56,
    verticalSpeed: 0,
    pitch: 0,
    bank: 0,
    jet: true,
    gear: 0,
    state: 2,
    heading: yaw - Math.PI / 2,
  };
}

export function cruise(p, keys, dt, height, bounds) {
  const axis = (a, b) => Number(keys.has(a)) - Number(keys.has(b));
  const turn = clamp(axis("KeyD", "KeyA") + axis("ArrowRight", "ArrowLeft"), -1, 1);
  const climb = axis("ArrowUp", "ArrowDown");
  p.throttle = clamp(p.throttle + axis("KeyW", "KeyS") * dt * 0.52, 0, 1);
  p.speed = damp(p.speed, 74 + 156 * p.throttle, 0.8, dt);
  p.bank = damp(p.bank, turn * 0.74, 3.1, dt);
  p.yaw += 0.39 * Math.sin(p.bank) * dt;
  p.heading = p.yaw - Math.PI / 2;
  const dx = -Math.cos(p.yaw),
    dz = -Math.sin(p.yaw);
  const travel = Math.cos(p.pitch) * p.speed * dt * (keys.has("ShiftLeft") || keys.has("ShiftRight") ? 4 : 1);
  p.x += dx * travel;
  p.z += dz * travel;
  // keep the far edges of the data outside the visible horizon.
  const [north, east, south, west] = bounds;
  const margin = 44000;
  if (p.x < north + margin || p.z < east + margin || p.x > south - margin || p.z > west - margin) {
    p.yaw = Math.atan2(p.z, p.x);
    p.heading = p.yaw - Math.PI / 2;
    p.x = clamp(p.x, north + margin, south - margin);
    p.z = clamp(p.z, east + margin, west - margin);
  }
  // anticipate ridges instead of snapping to the next elevation sample.
  let floor = height(p.x, p.z) + 310;
  for (let d = 120; d <= 1440; d += 120) {
    floor = Math.max(floor, height(p.x + dx * d, p.z + dz * d) + 310 - d * 0.27);
  }
  const correction = clamp((floor + 160 - p.y) / 430, 0, 0.44);
  const target = correction > 0 ? Math.max(climb * 0.42, correction) : climb * 0.42;
  p.pitch = damp(p.pitch, p.y >= 9700 ? Math.min(target, 0) : target, 2.7, dt);
  const prev = p.y;
  p.y = clamp(p.y + Math.tan(p.pitch) * travel, floor, 10000);
  p.verticalSpeed = (p.y - prev) / Math.max(dt, 0.001);
}
