import * as THREE from "three";
import { coordinates, rings, triangles } from "./land-data/earth.json";

const radians = Math.PI / 18000;
const meadow = new THREE.Color(0x87cd67);
const grass = new THREE.Color(0xb9df72);
const dune = new THREE.Color(0xffebac);
const bluff = new THREE.Color(0x83b884);
const ice = new THREE.Color(0xf0fbff);
const glacier = new THREE.Color(0xa6ddea);

export function makeLand() {
  const points = [];
  const positions = [];
  const normals = [];
  const colors = [];
  const indices = triangles.slice();
  const color = new THREE.Color();

  for (let i = 0; i < coordinates.length; i += 2) {
    const lon = coordinates[i] * radians;
    const lat = coordinates[i + 1] * radians;
    const up = new THREE.Vector3(Math.cos(lat) * Math.sin(lon), Math.sin(lat), Math.cos(lat) * Math.cos(lon));
    points.push(up);
    positions.push(up.x * 1.019, up.y * 1.019, up.z * 1.019);
    normals.push(up.x, up.y, up.z);
    const warmth = 0.38 + 0.2 * Math.cos(6 * lat) + 0.16 * Math.sin(12 * up.z + 8 * up.x) + 0.06 * Math.cos(15 * up.y);
    color.lerpColors(meadow, grass, warmth);
    if (lat < -Math.PI / 3) color.copy(ice);
    colors.push(color.r, color.g, color.b);
  }

  // coast vertices run with land on the left. stay in 3d across the date line.
  const before = new THREE.Vector3();
  const after = new THREE.Vector3();
  const outward = new THREE.Vector3();
  const normal = new THREE.Vector3();
  const pos = new THREE.Vector3();
  function shoreVertex(up, height, width, tilt, tint) {
    pos.copy(up).multiplyScalar(height).addScaledVector(outward, width);
    normal.copy(up).lerp(outward, tilt).normalize();
    positions.push(pos.x, pos.y, pos.z);
    normals.push(normal.x, normal.y, normal.z);
    colors.push(tint.r, tint.g, tint.b);
  }

  for (const ring of rings) {
    const first = positions.length / 3;
    const count = ring.length;
    for (let i = 0; i < count; i++) {
      const next = (i + 1) % count;
      const prev = (i + count - 1) % count;
      const up = points[ring[i]];
      const frozen = up.y < -0.866;
      before.subVectors(up, points[ring[prev]]);
      after.subVectors(points[ring[next]], up);
      const shorter = Math.min(before.length(), after.length());
      outward.addVectors(before.normalize(), after.normalize()).cross(up).normalize();

      // taper the bevel along short edges to prevent folds at narrow inlets.
      const width = Math.min(0.006, 0.4 * shorter);
      color.fromArray(colors, ring[i] * 3).lerp(frozen ? ice : dune, 0.4);
      shoreVertex(up, 1.0175, width * 0.67, 0.4, color);
      shoreVertex(up, 1.013, width, 0.88, frozen ? ice : dune);
      shoreVertex(up, 0.994, width, 1, frozen ? glacier : bluff);

      const a = first + i * 3;
      const b = first + next * 3;
      indices.push(ring[i], a, b, ring[i], b, ring[next]);
      for (let j = 0; j < 2; j++) {
        indices.push(a + j, a + j + 1, b + j + 1, a + j, b + j + 1, b + j);
      }
    }
  }

  const geometry = new THREE.BufferGeometry();
  geometry.setIndex(indices);
  geometry.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
  geometry.setAttribute("normal", new THREE.Float32BufferAttribute(normals, 3));
  geometry.setAttribute("color", new THREE.Float32BufferAttribute(colors, 3));
  const land = new THREE.Mesh(geometry, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.89 }));
  land.receiveShadow = true;
  return new THREE.Group().add(land);
}
