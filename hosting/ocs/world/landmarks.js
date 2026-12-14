import * as THREE from 'three';

const cream = 0xfff3d9;
const white = 0xfffcf5;
const marine = 0x185377;
const sky = 0x71d8ec;
const coral = 0xff4b31;
const gold = 0xffbd33;
const jade = 0x149667;
const up = new THREE.Vector3(0, 1, 0);
const point = ([x, y, z]) => new THREE.Vector3(x, y, z);

// bake the parts into a single mesh, keeping the original normals at hard edges.
function sculpt() {
  const positions = [], normals = [], colors = [], indices = [];

  function add(geometry, tint, x = 0, y = 0, z = 0, tilt = 0) {
    if (tilt) geometry.rotateZ(tilt);
    const base = positions.length / 3;
    const color = new THREE.Color(tint);
    const { position, normal } = geometry.attributes;
    for (let i = 0; i < position.count; i++) {
      const height = position.getY(i) + y;
      const light = 0.74 + 0.26 * THREE.MathUtils.smoothstep(height, 0, 0.24);
      positions.push(position.getX(i) + x, height, position.getZ(i) + z);
      normals.push(normal.getX(i), normal.getY(i), normal.getZ(i));
      colors.push(color.r * light, color.g * light, color.b * light);
    }
    if (geometry.index) {
      for (const index of geometry.index.array) indices.push(base + index);
    } else {
      for (let i = 0; i < position.count; i++) indices.push(base + i);
    }
  }

  function box(color, x, y, z, width, height, depth, bevel = 0.014, tilt = 0) {
    const n = bevel ? 3 : 1;
    const geometry = new THREE.BoxGeometry(width, height, depth, n, n, n);
    if (bevel) {
      const edge = Math.min(bevel, width * 0.4, height * 0.4, depth * 0.4);
      const { position, normal } = geometry.attributes;
      const p = new THREE.Vector3();
      const axis = new THREE.Vector3();
      // the outer grid points form the rounded corners of a smaller solid.
      for (let i = 0; i < position.count; i++) {
        p.fromBufferAttribute(position, i);
        axis.set(
          Math.abs(p.x) > width / 3 ? Math.sign(p.x) : 0,
          Math.abs(p.y) > height / 3 ? Math.sign(p.y) : 0,
          Math.abs(p.z) > depth / 3 ? Math.sign(p.z) : 0,
        ).normalize();
        position.setXYZ(i,
          Math.sign(p.x) * (width / 2 - edge) + edge * axis.x,
          Math.sign(p.y) * (height / 2 - edge) + edge * axis.y,
          Math.sign(p.z) * (depth / 2 - edge) + edge * axis.z,
        );
        normal.setXYZ(i, axis.x, axis.y, axis.z);
      }
    }
    add(geometry, color, x, y, z, tilt);
  }

  function oval(color, x, y, z, rx, ry, rz) {
    add(new THREE.SphereGeometry(1, 14, 9).scale(rx, ry, rz), color, x, y, z);
  }

  function column(color, x, z, bottom, top, lower, upper = lower, sides = 18, depth = 1) {
    const shape = new THREE.CylinderGeometry(upper, lower, top - bottom, sides);
    add(shape.scale(1, 1, depth), color, x, (bottom + top) / 2, z);
  }

  function beam(color, from, to, radius, tip = radius) {
    const a = point(from), b = point(to);
    const direction = b.clone().sub(a);
    const rod = new THREE.CylinderGeometry(tip, radius, direction.length(), 8);
    rod.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(up, direction.normalize()));
    add(rod, color, ...a.lerp(b, 0.5).toArray());
  }

  function curve(color, a, b, c, radius) {
    const path = new THREE.QuadraticBezierCurve3(point(a), point(b), point(c));
    add(new THREE.TubeGeometry(path, 16, radius, 6), color);
  }

  function profile(color, points, z, depth, bevel = 0.01) {
    const shape = new THREE.Shape(points.map(([x, y]) => new THREE.Vector2(x, y)));
    add(new THREE.ExtrudeGeometry(shape, {
      depth, bevelSegments: 1, bevelSize: bevel, bevelThickness: bevel, bevelEnabled: bevel > 0,
    }), color, 0, 0, z - depth / 2);
  }

  function block(x, z, width, height, color, glass = marine, floors = 3, base = 0) {
    const depth = width * 0.8;
    box(color, x, base + height / 2, z, width, height, depth);
    box(cream, x, base + height, z, width * 1.05, 0.035, depth * 1.05);
    for (let i = 0; i < floors; i++) {
      const y = base + (i + 0.62) * (height - 0.025) / floors;
      box(glass, x, y, z + depth / 2, width * 0.73, 0.035, 0.008, 0);
      box(glass, x, y, z, width + 0.006, 0.035, depth * 0.65, 0);
    }
  }

  function pine(x, z, h) {
    column(0x994821, x, z, 0, h * 0.45, h * 0.08, h * 0.08, 7);
    column(0x087252, x, z, h * 0.2, h * 0.79, h * 0.29, 0, 9);
    column(jade, x, z, h * 0.47, h, h * 0.22, 0, 9);
  }

  function finish() {
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
    geometry.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3));
    geometry.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
    geometry.setIndex(indices);
    const material = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.68 });
    return new THREE.Mesh(geometry, material);
  }

  return { box, oval, column, beam, curve, profile, block, pine, finish };
}

function toronto({ box, oval, column, beam, block, pine }) {
  block(-0.43, -0.1, 0.18, 0.42, 0xff935b);
  block(-0.285, -0.18, 0.16, 0.57, gold, 0xa3483e, 4);
  block(0.09, -0.18, 0.21, 0.48, 0x24a9c6, 0xffe6a9);
  block(0.325, -0.175, 0.18, 0.355, 0xff8562);

  // the tower's three flared concrete ribs meet below the observation deck.
  const x = -0.102, z = 0.03;
  column(white, x, z, 0, 0.84, 0.085, 0.044);
  for (let i = 0; i < 3; i++) {
    const angle = i * Math.PI * 2 / 3;
    const rib = (r, y) => [x + r * Math.cos(angle), y, z + r * Math.sin(angle)];
    beam(0xddd2bd, rib(0.098, 0.015), rib(0.036, 0.8), 0.035, 0.011);
  }
  const ring = (color, a, b, r, s) => column(color, x, z, a, b, r, s);
  ring(white, 0.75, 0.825, 0.051, 0.145);
  ring(coral, 0.822, 0.854, 0.145, 0.159);
  ring(marine, 0.853, 0.919, 0.157, 0.144);
  ring(cream, 0.918, 0.949, 0.149, 0.115);
  ring(coral, 0.945, 0.965, 0.096, 0.064);
  ring(white, 0.957, 1.125, 0.042, 0.026);
  ring(marine, 1.09, 1.132, 0.047, 0.04);
  ring(coral, 1.13, 1.386, 0.024, 0.009);
  ring(white, 1.195, 1.25, 0.021, 0.019);
  oval(coral, x, 1.382, z, 0.014, 0.014, 0.014);

  // stadium and a red streetcar at the base of the tower.
  column(cream, 0.293, 0.064, 0, 0.095, 0.276, 0.287, 24, 0.85);
  column(marine, 0.293, 0.064, 0.07, 0.121, 0.293, 0.297, 24, 0.85);
  oval(white, 0.293, 0.185, 0.064, 0.264, 0.139, 0.224);
  column(white, 0.293, 0.064, 0.121, 0.184, 0.295, 0.268, 24, 0.85);
  box(coral, -0.212, 0.073, 0.226, 0.441, 0.138, 0.135, 0.032);
  box(cream, -0.212, 0.126, 0.226, 0.426, 0.046, 0.129);
  for (let i = 0; i < 4; i++) {
    box(marine, -0.362 + i * 0.1, 0.089, 0.226, 0.082, 0.053, 0.141, 0.009);
  }
  pine(-0.493, 0.09, 0.24);
}

function newYork({ box, beam, oval, column, block, pine }) {
  block(-0.421, -0.163, 0.225, 0.396, 0xff8858, marine);
  block(0.413, -0.15, 0.21, 0.506, 0x559bc3, cream);
  block(0.413, -0.15, 0.13, 0.15, 0xffcc80, marine, 1, 0.505);
  column(cream, 0.413, -0.15, 0.64, 0.828, 0.043, 0.006, 8);
  const copper = 0x46c69e, patina = 0x158276, mint = 0x8edfb0;
  box(0xcd8655, 0, 0.055, 0, 0.478, 0.11, 0.41, 0.022);
  box(0xffc077, 0, 0.186, 0, 0.38, 0.16, 0.35, 0.015);
  box(cream, 0, 0.272, 0, 0.452, 0.067, 0.404, 0.012);

  column(copper, 0, 0, 0.302, 0.815, 0.185, 0.106, 10);
  for (const a of [-1, -0.5, 0, 0.5, 1]) {
    beam(copper, [0.167 * Math.sin(a), 0.317, 0.158 * Math.cos(a)], [0.033, 0.777, 0.075], 0.029, 0.017);
  }
  oval(copper, 0, 0.772, 0, 0.183, 0.122, 0.129);
  beam(mint, [-0.135, 0.812, 0.061], [0.111, 0.633, 0.095], 0.052, 0.026);
  beam(patina, [-0.111, 0.738, 0.072], [0.115, 0.534, 0.102], 0.037, 0.024);
  box(patina, 0.164, 0.707, 0.085, 0.145, 0.235, 0.076, 0.009, -0.28);
  oval(copper, 0.176, 0.625, 0.114, 0.076, 0.061, 0.054);
  oval(patina, 0, 0.96, -0.025, 0.133, 0.15, 0.119);
  oval(copper, 0, 0.954, 0.036, 0.1, 0.117, 0.095);
  column(mint, 0, 0, 1.01, 1.06, 0.146, 0.135);
  for (let i = -3; i <= 3; i++) {
    const angle = 0.475 * i;
    beam(copper, [0, 1.005, 0], [0.235 * Math.sin(angle), 1.005 + 0.213 * Math.cos(angle), 0], 0.064, 0.003);
  }

  beam(copper, [-0.111, 0.777, 0], [-0.31, 1.102, 0.014], 0.079, 0.044);
  oval(copper, -0.31, 1.105, 0.015, 0.053, 0.054, 0.051);
  column(patina, -0.31, 0.015, 1.076, 1.184, 0.023, 0.03);
  column(gold, -0.31, 0.015, 1.172, 1.223, 0.036, 0.087);
  oval(0xff921c, -0.31, 1.273, 0.015, 0.063, 0.082, 0.061);
  beam(gold, [-0.314, 1.273, 0.015], [-0.27, 1.393, 0.015], 0.058, 0.003);
  pine(-0.384, 0.087, 0.254);
  pine(0.304, 0.098, 0.314);
}

function sanFrancisco({ box, curve, beam }) {
  const red = 0xe8381e;
  box(red, 0, 0.328, 0, 1.182, 0.09, 0.352);
  box(0x244366, 0, 0.37, 0, 1.164, 0.024, 0.255, 0.005);
  for (const sign of [-1, 1]) {
    const x = sign * 0.324;
    box(0xcc9469, x, 0.046, 0, 0.18, 0.092, 0.465);
    for (const z of [-0.166, 0.166]) {
      box(red, x, 0.574, z, 0.092, 1.01, 0.074);
      box(coral, x, 1.083, z, 0.072, 0.071, 0.058, 0.01);
      curve(coral, [x, 1.04, z], [sign * 0.494, 0.476, z], [sign * 0.58, 0.342, z], 0.015);
      beam(red, [sign * 0.463, 0.35, z], [sign * 0.463, 0.606, z], 0.009);
    }
    for (const y of [0.166, 0.566, 0.76, 0.954]) {
      box(red, x, y, 0, 0.071, 0.064, 0.33, 0.009);
    }
  }
  for (const z of [-0.166, 0.166]) {
    curve(coral, [-0.324, 1.04, z], [0, -0.09, z], [0.324, 1.04, z], 0.019);
    for (let i = -3; i <= 3; i++) {
      const x = i * 0.076;
      beam(red, [x, 0.317, z], [x, 0.475 + 0.565 * (x / 0.324) ** 2, z], 0.009);
    }
  }
  for (const x of [-0.435, -0.145, 0.145, 0.435]) box(cream, x, 0.382, 0, 0.132, 0.008, 0.015, 0);
  for (const [x, z, color] of [[-0.133, 0.06, gold], [0.164, -0.059, sky]]) {
    box(color, x, 0.411, z, 0.164, 0.06, 0.078);
    box(marine, x, 0.448, z, 0.087, 0.036, 0.068, 0.012);
  }
}

function calgary({ column, profile, block, pine }) {
  function peak(x, h, width, z, color) {
    const slope = (points) => points.map(([a, b]) => [x + a * width, b * h + 0.011]);
    profile(color, slope([[-0.5, 0], [0, 1], [0.5, 0]]), z, 0.133);
    profile(white, slope([
      [-0.205, 0.605], [0, 1.012], [0.203, 0.609], [0.083, 0.66],
      [0.036, 0.551], [-0.055, 0.69],
    ]), z, 0.156);
  }
  peak(-0.259, 0.92, 0.62, -0.174, 0x767eb4);
  peak(0.319, 0.72, 0.499, -0.187, 0x749cc3);
  peak(-0.072, 0.643, 0.572, -0.031, 0x5a9aad);
  block(-0.331, 0.139, 0.171, 0.281, 0xf59b51, 0x953d35);
  block(0.385, 0.066, 0.17, 0.395, gold, marine);

  const tower = (color, a, b, r, s) => column(color, 0.13, 0.124, a, b, r, s);
  tower(cream, 0, 0.8, 0.108, 0.055);
  tower(coral, 0.763, 0.916, 0.054, 0.162);
  tower(marine, 0.915, 0.992, 0.162, 0.171);
  tower(coral, 0.988, 1.043, 0.172, 0.168);
  tower(white, 1.04, 1.096, 0.168, 0.078);
  tower(gold, 1.09, 1.139, 0.078, 0.055);
  tower(coral, 1.124, 1.358, 0.022, 0.008);
  tower(cream, 1.21, 1.255, 0.019, 0.016);
  pine(-0.507, 0.082, 0.309);
  pine(-0.131, 0.188, 0.434);
  pine(0.324, 0.204, 0.247);
  pine(0.514, 0.138, 0.241);
}

function beirut({ profile, column, box, oval, pine }) {
  // limestone arch with a smaller sea stack and a band of pale stone.
  profile(0xe6a05a, [
    [-0.585, 0.017], [-0.548, 0.315], [-0.466, 0.539], [-0.352, 0.667],
    [-0.229, 0.627], [-0.079, 0.494], [-0.034, 0.306], [-0.014, 0.018],
    [-0.177, 0.018], [-0.189, 0.181], [-0.25, 0.317], [-0.314, 0.34],
    [-0.384, 0.298], [-0.436, 0.147], [-0.445, 0.018],
  ], 0.087, 0.24, 0.014);
  profile(0xffda92, [
    [-0.526, 0.395], [-0.455, 0.566], [-0.354, 0.671], [-0.231, 0.631],
    [-0.079, 0.496], [-0.066, 0.429], [-0.213, 0.49], [-0.377, 0.475],
  ], 0.087, 0.263);
  profile(0xffbd6b, [
    [0.018, 0.013], [0.053, 0.334], [0.133, 0.48],
    [0.213, 0.341], [0.269, 0.01],
  ], 0.178, 0.191);

  // a broad, layered cedar and a small apartment house facing the sea.
  column(0x9f5629, -0.097, -0.17, 0, 1.048, 0.074, 0.036, 10);
  for (const [x, y, w, color] of [
    [-0.098, 0.677, 0.341, 0x096b55], [-0.147, 0.809, 0.297, jade],
    [-0.064, 0.954, 0.231, 0x169f63], [-0.085, 1.087, 0.15, 0x42be5e],
  ]) oval(color, x, y, -0.16, w, 0.081, 0.147);

  box(0xffb072, 0.353, 0.361, -0.093, 0.37, 0.721, 0.324);
  for (const y of [0.139, 0.366, 0.592]) {
    for (const x of [0.253, 0.35, 0.447]) {
      box(marine, x, y - 0.012, 0.065, 0.068, 0.126, 0.027);
      oval(marine, x, y + 0.043, 0.067, 0.034, 0.041, 0.012);
    }
    box(white, 0.353, y - 0.071, -0.058, 0.398, 0.039, 0.421);
    box(0x38b6b1, 0.353, y - 0.029, 0.142, 0.394, 0.048, 0.027, 0.006);
  }
  profile(coral, [[0.142, 0.716], [0.261, 0.84], [0.447, 0.84], [0.564, 0.716]], -0.093, 0.359);
  pine(0.452, 0.194, 0.361);
}

function dubai({ box, column, oval, profile, curve, beam, block }) {
  // receding tiers and a stepped steel spire.
  for (let i = 0; i < 7; i++) {
    const x = -0.224 + i * 0.019;
    const y = 0.366 + 0.134 * i;
    const base = i === 0 ? 0 : y - 0.135;
    const radius = 0.166 - i * 0.019;
    column(i % 2 ? 0x6dccde : 0x359ccc, x, -0.034, base, y - 0.03, radius, radius * 0.94);
    column(cream, x, -0.034, y - 0.031, y, radius, radius * 0.98);
    beam(white, [x, base + 0.01, radius - 0.034], [x, y - 0.016, radius * 0.94 - 0.034], 0.009);
  }
  column(white, -0.095, -0.034, 1.151, 1.39, 0.024, 0.006);
  block(-0.46, 0.107, 0.174, 0.382, 0xffad53);
  block(-0.043, 0.174, 0.162, 0.253, 0xff8d56, marine, 2);
  block(0.121, -0.163, 0.155, 0.435, gold);

  // the curved hotel sail, diagonal external columns and projecting helipad.
  profile(0x40bddb, [
    [0.212, 0.011], [0.177, 0.185], [0.192, 0.358], [0.24, 0.512],
    [0.34, 0.686], [0.445, 0.789], [0.45, 0.01],
  ], 0.069, 0.225);
  for (const z of [-0.063, 0.199]) {
    curve(white, [0.217, 0.025, z], [0.067, 0.422, z], [0.434, 0.8, z], 0.033);
    beam(white, [0.487, 0.013, z], [0.421, 0.897, z], 0.03, 0.01);
    beam(cream, [0.19, 0.099, z], [0.451, 0.657, z], 0.016);
  }
  for (const [y, x] of [[0.244, 0.18], [0.45, 0.205], [0.627, 0.307]]) {
    box(cream, (0.45 + x) / 2, y, 0.07, 0.45 - x, 0.026, 0.27, 0.006);
  }
  column(white, 0.402, 0.067, 0.616, 0.944, 0.047, 0.012);
  oval(cream, 0.467, 0.727, 0.07, 0.121, 0.031, 0.101);
  oval(jade, 0.467, 0.748, 0.07, 0.086, 0.015, 0.081);
}

const cities = { toronto, 'new-york': newYork, 'san-francisco': sanFrancisco, calgary, beirut, dubai };

export function makeLandmark(slug) {
  const parts = sculpt();
  cities[slug](parts);
  const group = new THREE.Group();
  group.name = slug;
  group.add(parts.finish());
  return group;
}
