import * as T from "./three.js";

const tau = 2 * Math.PI;

// loft a regular grid with independent paint coordinates for every curved panel.
export function skin(rows, cols, point, reverse = false) {
  const positions = [],
    texels = [],
    indices = [];
  for (let i = 0; i <= rows; i++) {
    for (let j = 0; j <= cols; j++) {
      const [x, y, z, u, v] = point(i / rows, j / cols);
      positions.push(x, y, z);
      texels.push(u, v);
      if (i === rows || j === cols) continue;
      const a = i * (cols + 1) + j,
        b = a + cols + 1;
      if (reverse) indices.push(a, a + 1, b, b, a + 1, b + 1);
      else indices.push(a, b, a + 1, b, b + 1, a + 1);
    }
  }
  const mesh = new T.BufferGeometry();
  mesh.setAttribute("position", new T.Float32BufferAttribute(positions, 3));
  mesh.setAttribute("uv", new T.Float32BufferAttribute(texels, 2));
  mesh.setIndex(indices);
  mesh.computeVertexNormals();
  return mesh;
}

// stations run nose to tail, with independent upper and lower radii and optional belly fairing.
export function hull(stations, segments = 40, floor = -Infinity) {
  return skin(stations.length - 1, segments, (s, t) => {
    const [z, r, mid, top, bottom, flare = 0] = stations[Math.round(s * (stations.length - 1))];
    const h = Math.cos(t * tau);
    return [
      r * Math.sin(t * tau) * (1 + flare * Math.min(h, 0) ** 2),
      Math.max(floor, mid + h * (h > 0 ? top - mid : mid - bottom)),
      z,
      (z - stations[0][0]) / (stations.at(-1)[0] - stations[0][0]),
      t,
    ];
  });
}
export function foil(t) {
  return Math.sqrt(t) * (1 - t) * (1.5 - 0.67 * t);
}

export function add(parent, geometry, material, x = 0, y = 0, z = 0) {
  const part = new T.Mesh(geometry, material);
  part.position.set(x, y, z);
  part.receiveShadow = true;
  parent.add(part);
  return part;
}

export function strut(group, from, to, radius, material, end = radius) {
  const a = new T.Vector3(...from),
    b = new T.Vector3(...to);
  const mesh = add(group, new T.CylinderGeometry(end, radius, a.distanceTo(b), 12), material);
  mesh.position.lerpVectors(a, b, 0.5);
  mesh.quaternion.setFromUnitVectors(new T.Vector3(0, 1, 0), b.sub(a).normalize());
  return mesh;
}

// combine static pieces sharing a finish, preserving moving groups.
export function consolidate(group) {
  const batches = new Map();
  for (const part of group.children) {
    if (!part.isMesh || part.material.transparent) continue;
    if (!batches.has(part.material)) batches.set(part.material, []);
    batches.get(part.material).push(part);
  }
  for (const [material, parts] of batches) {
    if (parts.length < 2) continue;
    const geometries = parts.map((part) => {
      part.updateMatrix();
      group.remove(part);
      return part.geometry.applyMatrix4(part.matrix);
    });
    add(group, T.mergeGeometries(geometries), material);
    for (const geo of geometries) geo.dispose();
  }
}
