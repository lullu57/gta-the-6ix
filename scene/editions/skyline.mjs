// a low-detail oriented box for each surveyed roof keeps the full street
// model out of the air render pass. angles are measured in the x,z plane.
export function skyline(buildings) {
  const array = new Float32Array(buildings.length * 6);
  for (const [i, { points, height }] of buildings.entries()) {
    let angle = 0,
      longest = 0;
    for (let j = 0; j < points.length; j++) {
      const a = points[j],
        b = points[(j + 1) % points.length];
      const dx = b[0] - a[0],
        dz = a[1] - b[1];
      const length = Math.hypot(dx, dz);
      if (length > longest) {
        angle = Math.atan2(dz, dx);
        longest = length;
      }
    }
    const c = Math.cos(angle),
      s = Math.sin(angle);
    const u = points.map(([x, y]) => x * c - y * s);
    const v = points.map(([x, y]) => -x * s - y * c);
    const width = Math.max(...u) - Math.min(...u);
    const depth = Math.max(...v) - Math.min(...v);
    const a = Math.min(...u) + width / 2,
      b = Math.min(...v) + depth / 2;
    array.set([a * c - b * s, a * s + b * c, height, angle, 0.91 * width, 0.91 * depth], 6 * i);
  }
  return array;
}
