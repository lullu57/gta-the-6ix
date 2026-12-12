// index static footprints once. the grid is local to this district in metres.
export function spatialGrid(size) {
  const cells = new Map(),
    none = [];
  const key = (x, z) => x * 65536 + z;
  const cell = (value) => Math.floor(value / size);
  return {
    add(x0, z0, x1, z1, item) {
      for (let x = cell(x0); x <= cell(x1); x++)
        for (let z = cell(z0); z <= cell(z1); z++) {
          const id = key(x, z);
          let items = cells.get(id);
          if (!items) cells.set(id, (items = []));
          items.push(item);
        }
    },
    at(x, z) {
      return cells.get(key(cell(x), cell(z))) ?? none;
    },
    // duplicate candidates on a cell boundary are safe for minimum-distance queries.
    *overlap(x0, z0, x1, z1) {
      for (let x = cell(x0); x <= cell(x1); x++)
        for (let z = cell(z0); z <= cell(z1); z++) {
          const items = cells.get(key(x, z));
          if (items) yield* items;
        }
    },
  };
}

const groundCache = new WeakMap();
// sample the actual sidewalk triangles. geometry is exported in world space.
export function surfaceHeight(scene) {
  if (groundCache.has(scene)) return groundCache.get(scene);
  const path = scene.getObjectByName("path");
  if (!path) return () => 0;
  const {
    index,
    attributes: { position: p },
  } = path.geometry;
  const tiles = spatialGrid(16);
  const vertex = (i) => (index ? index.getX(i) : i);
  for (let n = 0; n < (index?.count ?? p.count); n += 3) {
    const a = vertex(n),
      b = vertex(n + 1),
      c = vertex(n + 2);
    const x = p.getX(a),
      z = p.getZ(a),
      y = p.getY(a);
    const u = p.getX(b),
      v = p.getZ(b),
      s = p.getX(c),
      t = p.getZ(c);
    const det = (u - x) * (t - z) - (s - x) * (v - z);
    if (Math.abs(det) < 1e-10) continue;
    tiles.add(Math.min(x, u, s), Math.min(z, v, t), Math.max(x, u, s), Math.max(z, v, t), {
      x,
      y,
      z,
      ux: (t - z) / det,
      uz: (x - s) / det,
      vx: (z - v) / det,
      vz: (u - x) / det,
      dy: p.getY(b) - y,
      ey: p.getY(c) - y,
    });
  }
  function height(x, z, top = 0.2) {
    let floor = 0;
    for (const t of tiles.at(x, z)) {
      const dx = x - t.x,
        dz = z - t.z;
      const u = t.ux * dx + t.uz * dz,
        v = t.vx * dx + t.vz * dz;
      if (u < 0 || v < 0 || u + v > 1) continue;
      const y = t.y + t.dy * u + t.ey * v;
      if (y > floor && y <= top) floor = y;
    }
    return floor;
  }
  groundCache.set(scene, height);
  return height;
}
