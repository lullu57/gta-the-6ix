import * as T from "./three.js";

// align with the surveyed building centres. the invisible original footprint
// still supplies the air and vehicle contacts in the simulation.
export function bayLandmarks(batch, height) {
  const { add, lamp } = batch;
  const stone = 0xe0d8c7,
    white = 0xf4f0e7,
    dark = 0x41515a,
    green = 0x76a097,
    concrete = 0xaaa298;
  const landmark = (x, z, angle = 0) => {
    const floor = height(x, z),
      c = Math.cos(angle),
      s = Math.sin(angle);
    return (u, h, v) => new T.Vector3(x + u * c - v * s, floor + h, z + u * s + v * c);
  };
  const berkeley = landmark(-8664.7, -12257.9, 1.3029);
  // sather tower's white shaft, four clocks, open bell gallery and green roof.
  function storey(at, y, w, h, d, colour) {
    add(at(0, y, 0), at(0, y + h, 0), w, d, colour);
  }
  storey(berkeley, -5, 10.3, 68, 10.3, white);
  storey(berkeley, 63, 11.7, 1.8, 11.7, stone);
  storey(berkeley, 75, 12, 2.6, 12, white);
  for (let i = 0; i < 4; i++) {
    const at = landmark(-8664.7, -12257.9, (Math.PI * i) / 2);
    for (const u of [-4.42, -1.47, 1.47, 4.42]) add(at(u, 64, 4.4), at(u, 75, 4.4), 0.96, 0.96, white);
    for (const u of [-2.1, 0, 2.1]) add(at(u, 9, 5.17), at(u, 53, 5.17), 0.46, 0.46, dark);
    for (let n = 0; n < 12; n++) {
      const a = (n * Math.PI) / 6,
        b = a + Math.PI / 6;
      const point = (a, r) => at(r * Math.cos(a), 58 + r * Math.sin(a), 5.29);
      add(point(a, 2.15), point(b, 2.15), 0.24, 0.24, dark);
    }
    lamp(at(0, 56.5, 5.17), at(0, 59.5, 5.17), 3, 0.12);
    add(at(-1.3, 59, 5.4), at(0, 58, 5.4), 0.22, 0.22, dark);
    add(at(0, 58, 5.4), at(1.52, 58.85, 5.4), 0.22, 0.22, dark);
    add(at(4.85, 76, 4.85), at(0, 93, 0), 0.35, 0.35, stone);
  }
  for (let i = 0; i < 32; i++) storey(berkeley, 77 + i * 0.52, 10 - i * 0.305, 0.55, 10 - i * 0.305, green);
  // fluting and the open crown on telegraph hill.
  for (let i = 0; i < 20; i++) {
    const a = (i * Math.PI) / 10,
      at = landmark(-929.4, 778.1, a);
    add(at(0, -4, 5.55), at(0, 50, 4.45), 2.18, 1.04, stone);
    if (!(i % 2)) add(at(0, 49, 5.2), at(0, 63, 5.2), 1.64, 1.5, white);
    for (const y of [48, 51, 60, 63]) add(at(-1.08, y, 5.16), at(1.08, y, 5.16), 1.05, 1.18, white);
  }
  const prison = landmark(-3621.9, 2284, 2.3709);
  add(prison(-38, 4, 0), prison(38, 4, 0), 39, 20, concrete);
  add(prison(-39, 14, 0), prison(39, 14, 0), 40, 1.1, stone);
  for (let s = -1; s <= 1; s++) add(prison(-34, 15, 11 * s), prison(34, 15, 11 * s), 4, 1.4, dark);
  for (const side of [-1, 1])
    for (let n = -34; n <= 34; n += 4)
      add(prison(n, 4, 19.52 * side), prison(n, 11, 19.52 * side), 1.72, 0.4, dark);
  const beacon = landmark(-3580.2, 2228);
  storey(beacon, -4, 4.1, 26, 4.1, white);
  storey(beacon, 22, 5.5, 1.4, 5.5, dark);
  lamp(beacon(0, 23, 0), beacon(0, 25.1, 0), 3, 3);
  storey(beacon, 25, 4.7, 1.1, 4.7, dark);
  const tank = landmark(-3726.6, 2372);
  for (let i = 0; i < 12; i++) {
    const at = landmark(-3726.6, 2372, (i * Math.PI) / 6);
    add(at(-1.9, 23, 6.1), at(1.9, 23, 6.1), 0.55, 10, stone);
    add(at(0, -5, 6.1), at(0, 19, 6.1), 0.48, 0.48, concrete);
    add(at(-1.95, 2, 6), at(1.95, 18, 6), 0.22, 0.22, dark);
  }
  storey(tank, 27.9, 9.6, 0.6, 9.6, concrete);
}
