import * as THREE from "three";

const red = 0xff332d;
const cream = 0xfff4d3;
const gold = 0xffb51c;
const charcoal = 0x213047;

// bake the painted parts of each rigid object into one draw call.
function batch() {
  const positions = [], normals = [], colors = [];
  const color = new THREE.Color();
  return {
    add(shape, paint, x = 0, y = 0, z = 0) {
      const { position, normal } = shape.attributes;
      for (let i = 0; i < shape.index.count; i++) {
        const j = shape.index.getX(i);
        if (i % 3 === 0) color.set(typeof paint === "function" ? paint(i / 3) : paint);
        positions.push(position.getX(j) + x, position.getY(j) + y, position.getZ(j) + z);
        normals.push(normal.getX(j), normal.getY(j), normal.getZ(j));
        colors.push(color.r, color.g, color.b);
      }
    },
    mesh() {
      const geometry = new THREE.BufferGeometry();
      geometry.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
      geometry.setAttribute("normal", new THREE.Float32BufferAttribute(normals, 3));
      geometry.setAttribute("color", new THREE.Float32BufferAttribute(colors, 3));
      return new THREE.Mesh(geometry, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .67 }));
    },
  };
}

function oval(x, y, z) {
  return new THREE.SphereGeometry(1, 16, 10).scale(x, y, z);
}

// each station gives the distance along the axis and the radius at that point.
function lathe(stations, sides = 16) {
  return new THREE.LatheGeometry(stations.map(([s, r]) => new THREE.Vector2(r, s)), sides);
}

// a lathe produces two triangles between successive profile stations.
function bands(...colors) {
  return face => colors[Math.floor(face / 2) % colors.length];
}

function wings(stations) {
  const mirrored = stations.slice(1).reverse().map(([s, r]) => [-s, r]);
  return lathe([...mirrored, ...stations], 12).rotateX(Math.PI / 2).scale(1, .245, 1);
}

export function makePlane() {
  const plane = new THREE.Group();
  const body = batch();
  const hull = [
    [-.5, 0], [-.492, .024], [-.455, .038], [-.34, .06], [-.17, .101],
    [.03, .146], [.173, .158], [.265, .149], [.341, .124], [.36, 0],
  ];
  body.add(lathe(hull, 24).rotateZ(-Math.PI / 2), face => {
    const stripe = Math.floor(face / (2 * (hull.length - 1)));
    return stripe === 0 || stripe === 11 ? cream : red;
  });

  // engine cowling, gold trim and curved lip.
  const cowl = [[.249, .144], [.255, .159], [.274, .163], [.352, .163], [.393, .151],
    [.408, .132], [.408, .109], [.388, .097], [.385, 0]];
  const paint = bands(red, gold, red, red, cream, cream, charcoal, charcoal);
  body.add(lathe(cowl, 24).rotateZ(-Math.PI / 2), paint);

  // a domed windshield with a cream mounting ring and a slim brass arch.
  body.add(oval(.167, .052, .11), cream, -.004, .116);
  body.add(oval(.148, .119, .096), 0x165672, -.005, .127);
  const arch = new THREE.TorusGeometry(.099, .007, 6, 20, Math.PI)
    .scale(1, 1.19, 1).rotateY(Math.PI / 2);
  body.add(arch, gold, -.01, .127);
  body.add(oval(.027, .013, .009).rotateZ(-.3).rotateX(-.75), 0xe8ffff, .051, .202, .055);

  // round the tips and paint two cream stripes across the main wing.
  const wing = wings([[0, .148], [.17, .144], [.35, .13], [.407, .123],
    [.46, .113], [.496, .095], [.52, .054], [.525, 0]]);
  const panel = wing.attributes.position;
  for (let i = 0; i < panel.count; i++) panel.setY(i, panel.getY(i) + .12 * panel.getZ(i) ** 2);
  body.add(wing, face => [4, 9].includes(Math.floor(face / 2) % 14) ? cream : red, .067, -.051);
  body.add(wings([[0, .09], [.134, .087], [.187, .068], [.207, .035], [.21, 0]]), red, -.396);
  const fin = lathe([[0, .105], [.098, .089], [.15, .073], [.194, .054], [.212, .031], [.215, 0]], 12);
  const points = fin.attributes.position;
  for (let i = 0; i < points.count; i++) points.setX(i, points.getX(i) - .33 * points.getY(i));
  body.add(fin.scale(1, 1, .32), bands(red, cream, red, red, red), -.373);

  for (const side of [-1, 1]) {
    body.add(new THREE.CylinderGeometry(.014, .012, .13, 8).rotateX(-side * .44), charcoal, .147, -.149, side * .088);
    body.add(oval(.063, .063, .033), charcoal, .147, -.213, side * .118);
    body.add(oval(.031, .031, .014), gold, .147, -.213, side * .145);
  }

  const propeller = new THREE.Group();
  propeller.name = "propeller";
  propeller.position.x = .435;
  const rotor = batch();
  rotor.add(lathe([[-.056, .031], [.002, .054], [.036, .047], [.057, .026], [.065, 0]])
    .rotateZ(-Math.PI / 2), gold);
  for (const sign of [-1, 1]) {
    const blade = lathe([[.021, .022], [.126, .038], [.193, .033], [.237, .026], [.249, 0]], 10);
    blade.scale(.38, 1, 1).rotateX(sign > 0 ? 0 : Math.PI);
    rotor.add(blade, bands(charcoal, charcoal, gold, gold));
  }
  propeller.add(rotor.mesh());
  plane.add(body.mesh(), propeller);
  return plane;
}

export function makeCloud(seed = 0) {
  const cloud = new THREE.Group();
  const puffs = batch();
  const shift = .074 * Math.cos(seed * 2.4);
  const side = Math.sin(seed * 3.6);
  function puff(x, y, z, w, h, d) {
    const shape = oval(w, h, d).translate(x, y, z);
    const { normal, position } = shape.attributes;
    // share some curvature across the lobes so their seams stay soft.
    for (let i = 0; i < normal.count; i++) {
      normal.setXYZ(i, normal.getX(i) + position.getX(i) * 2,
        normal.getY(i) + position.getY(i) * 4 + .2, normal.getZ(i) + position.getZ(i) * 4);
    }
    shape.normalizeNormals();
    puffs.add(shape, 0xf6fbff);
  }
  puff(0, -.085, 0, .445, .108, .176);
  puff(-.313, -.037 + .021 * side, 0, .187, .135, .156);
  puff(.294, -.031 - .018 * side, 0, .206, .15, .173);
  puff(shift, .035, -.011, .235, .196 + .018 * side, .219);
  puff(-shift * 1.4, -.064, .116, .156, .119, .114);
  cloud.add(puffs.mesh());
  return cloud;
}

export function makeBoat() {
  const boat = new THREE.Group();
  const parts = batch();
  const white = 0xfffdf6;
  const timber = 0xa64a28;

  // taper the bow and sweep the white gunwale up at both ends.
  const hull = lathe([[-.085, 0], [-.056, .318], [.027, .423], [.099, .474],
    [.104, .494], [.131, .5], [.147, .484], [.147, .433], [.12, .414], [.12, 0]], 24);
  const points = hull.attributes.position;
  for (let i = 0; i < points.count; i++) {
    const x = points.getX(i);
    points.setY(i, points.getY(i) + x * x * (.17 + .16 * x));
    points.setZ(i, points.getZ(i) * (.396 - .247 * x));
  }
  hull.computeVertexNormals();
  parts.add(hull, bands(timber, timber, 0xde642f, white, white, white, white, white, 0xf8b660));
  parts.add(new THREE.CylinderGeometry(.013, .018, .845, 10), timber, .041, .542);
  parts.add(oval(.025, .025, .025), gold, .041, .975);

  // each section gives the height and the two edges of the billowing cloth.
  function sail(rows, paint) {
    const cloth = lathe(rows.map(([y, left, right]) => [y, (right - left) / 2]), 16);
    const vertices = cloth.attributes.position;
    for (let i = 0; i < vertices.count; i++) {
      const [y, left, right] = rows[i % rows.length];
      const x = vertices.getX(i) + (right + left) / 2;
      const curve = (x - left) * (right - x);
      vertices.setXYZ(i, x, y, curve + .16 * vertices.getZ(i));
    }
    cloth.computeVertexNormals();
    parts.add(cloth, paint);
  }
  sail([[.22, -.383, -.01], [.231, -.426, .01], [.292, -.411, .011],
    [.343, -.39, .011], [.56, -.263, .011], [.838, -.016, .011], [.856, .004, .004]],
    bands(gold, gold, white, 0xffc518, 0xffc518, 0xffc518));
  sail([[.224, .104, .365], [.239, .076, .417], [.322, .077, .38],
    [.518, .078, .249], [.755, .085, .085]], white);
  const pennant = lathe([[-.22, 0], [-.096, .038], [0, .058]], 10)
    .rotateZ(-Math.PI / 2).scale(1, 1, .29);
  parts.add(pennant, 0xff432c, .041, .921);
  boat.add(parts.mesh());
  return boat;
}
