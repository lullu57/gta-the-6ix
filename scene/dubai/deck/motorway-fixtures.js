// a whole number of periods on each mapped way keeps the pools continuous
// at tile seams. wide carriageways get two staggered rows.
export function lightingPlan(length, halfWidth, link) {
  const paired = halfWidth >= 8;
  const pitch = paired ? 46 : link ? 32 : 37;
  const spacing = length / Math.max(1, Math.round(length / pitch));
  return { spacing, paired, mast: paired ? 13.2 : link ? 9.4 : 10.8 };
}

// half-open intervals ensure a fixture on a tile boundary occurs only once.
export function nextFixture(distance, spacing, fraction = 0.5) {
  return Math.max(0, (Math.ceil((distance - 1e-8) / spacing - fraction) + fraction) * spacing - distance);
}

// reuse the simulation's spatial index at tile creation. a pole cannot pass
// through an upper deck, and a gore shared with a slip lane must stay clear.
export function poleClearance(buffer) {
  const [, count, size, north, east, rows, columns, offsetCount] = new Int32Array(buffer, 0, 8);
  const segments = new Float32Array(buffer, 32, count * 10);
  const offsets = new Uint32Array(buffer, 32 + segments.byteLength, offsetCount);
  const ids = new Uint32Array(buffer, offsets.byteOffset + offsets.byteLength);
  return (x, z, level, mast, road) => {
    const i = Math.floor(x / size) - north,
      j = Math.floor(z / size) - east;
    if (i < 0 || j < 0 || i >= rows || j >= columns) return false;
    const cell = i * columns + j;
    for (let n = offsets[cell]; n < offsets[cell + 1]; n++) {
      const k = ids[n] * 10;
      if (segments[k + 8] === road) continue;
      const dx = segments[k + 2] - segments[k],
        dz = segments[k + 3] - segments[k + 1];
      const a = x - segments[k],
        b = z - segments[k + 1];
      const t = Math.min(1, Math.max(0, (a * dx + b * dz) / (dx * dx + dz * dz)));
      const gap = segments[k + 4] + t * (segments[k + 5] - segments[k + 4]) - level;
      if (gap < -1.5 || gap > mast + 1.8) continue;
      const reach = segments[k + 6] * 0.5 + (gap > 1.5 ? 3.6 : 0.1);
      if ((a - dx * t) ** 2 + (b - dz * t) ** 2 < reach * reach) return false;
    }
    return true;
  };
}
