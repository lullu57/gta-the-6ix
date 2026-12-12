// a fictional island strip aligned with local north. the pavement is at wheel height zero.
import * as T from "./three.js";
import { canvasMap, randomStream } from "./surfaces.js";
import { plantTrees } from "./trees.js";
import { horizon } from "./horizon.js";

// distant canopies use cutouts, while the runway uses the full branch models.
function canopy() {
  const random = randomStream(417);
  const map = canvasMap(256, 256, (ctx) => {
    ctx.fillStyle = "#665644";
    ctx.fillRect(122, 170, 12, 86);
    for (let i = 0; i < 1700; i++) {
      const angle = random() * Math.PI * 2;
      const r = Math.sqrt(random()) * (0.85 + 0.085 * Math.sin(angle * 11) + 0.065 * Math.sin(angle * 7));
      const x = 128 + 112 * r * Math.cos(angle),
        y = 106 + 95 * r * Math.sin(angle);
      const tint = 202 + random() * 55 - y * 0.36;
      ctx.fillStyle = "rgb(" + tint + " " + tint + " " + tint + ")";
      ctx.beginPath();
      ctx.arc(x, y, 3 + random() * 9, 0, Math.PI * 2);
      ctx.fill();
    }
  });
  map.flipY = true;
  return new T.MeshBasicMaterial({ map, side: T.DoubleSide, alphaTest: 0.42 });
}

function batches(group) {
  const boxes = [],
    lamps = [],
    trees = [];
  const add = (list, x, y, z, w, h, d, colour, angle = 0) => list.push([x, y, z, w, h, d, colour, angle]);
  const box = (...data) => add(boxes, ...data);
  const light = (...data) => add(lamps, ...data);
  const crown = (...data) => add(trees, ...data);
  function instances(data, geometry, material, shadow) {
    const mesh = new T.InstancedMesh(geometry, material, data.length);
    const temp = new T.Object3D();
    data.forEach(([x, y, z, w, h, d, colour, angle], i) => {
      temp.position.set(x, y, z);
      temp.scale.set(w, h, d);
      temp.rotation.y = angle;
      temp.updateMatrix();
      mesh.setMatrixAt(i, temp.matrix);
      mesh.setColorAt(i, new T.Color(colour));
    });
    mesh.castShadow = shadow;
    mesh.receiveShadow = shadow;
    group.add(mesh);
  }
  function finish() {
    const cube = new T.BoxGeometry();
    instances(boxes, cube, new T.MeshStandardMaterial({ roughness: 0.73 }), true);
    instances(lamps, cube, new T.MeshBasicMaterial({ toneMapped: false }), false);
    instances(
      trees,
      T.mergeGeometries([
        new T.PlaneGeometry(),
        new T.PlaneGeometry().rotateY(Math.PI / 2),
        new T.PlaneGeometry().rotateX(-Math.PI / 2),
      ]),
      canopy(),
      false,
    );
  }
  return { box, light, crown, finish };
}

function surface(group, material, x, y, z, w, d, repeat = 0) {
  const geometry = new T.PlaneGeometry(w, d).rotateX(-Math.PI / 2);
  if (repeat) {
    const uv = geometry.attributes.uv;
    for (let i = 0; i < uv.count; i++) uv.setXY(i, (uv.getX(i) * w) / repeat, (uv.getY(i) * d) / repeat);
  }
  const layer = new T.Mesh(geometry, material);
  layer.position.set(x, y, z);
  layer.receiveShadow = true;
  group.add(layer);
  return layer;
}

function island(group, scene, parts, maps) {
  const localTrees = [];
  const random = randomStream(423);
  const points = [],
    uv = [],
    colours = [];
  function vertex(x, y, z, c) {
    points.push(x, y, z);
    uv.push(x / 24 + z / 80, z / 26 - x / 80);
    colours.push(c, c, c);
  }
  // continuous sloped shoreline with a protected central strip for the runway.
  function spit(x, z, length, span, angle, airport = false) {
    const slice = (t) => {
      const distance = t * length * 0.5;
      const radius = (1 - Math.abs(t) ** (airport ? 8 : 2)) ** 0.5 * span * 0.5;
      const translate = (side) => {
        const sideZ = side * radius * (airport ? 0.92 + random() * 0.08 : 0.77 + random() * 0.22);
        return [
          x + distance * Math.cos(angle) - sideZ * Math.sin(angle),
          z + distance * Math.sin(angle) + sideZ * Math.cos(angle),
        ];
      };
      return [translate(-1), translate(1)];
    };
    let [left, right] = slice(-1);
    const steps = Math.round(length / 25);
    for (let i = 1; i <= steps; i++) {
      const [a, b] = slice((i / steps) * 2 - 1);
      const shade = 0.82 + random() * 0.18;
      const y = -0.095;
      for (const [u, v] of [left, right, b, b, a, left]) vertex(u, y, v, shade);
      for (const [start, end, side] of [
        [left, a, -1],
        [right, b, 1],
      ]) {
        const edge = (p, top) =>
          vertex(
            p[0] + (top ? 0 : -side * 4 * Math.sin(angle)),
            top ? y : -1.4,
            p[1] + (top ? 0 : side * 4 * Math.cos(angle)),
            top ? 0.53 : 0.25,
          );
        edge(start, true);
        edge(start, false);
        edge(end, false);
        edge(end, false);
        edge(end, true);
        edge(start, true);
      }
      for (let j = 0; j < (airport ? 6 : 13); j++) {
        const f = 0.02 + random() * 0.96;
        const px = a[0] * f + b[0] * (1 - f) + random() * 15 - 7;
        const pz = a[1] * f + b[1] * (1 - f) + random() * 7 - 3.5;
        if (airport && (Math.abs(pz + 155) < 61 || (pz < -155 && px > 865 && px < 1460))) continue;
        if (airport && maps) {
          localTrees.push([px, pz]);
          continue;
        }
        const h = 6 + random() * 10;
        parts.crown(
          px,
          h * 0.51,
          pz,
          h * 0.76,
          h,
          h * 0.74,
          [0x537647, 0x2a4a30, 0x395d39, 0x6d8449][j % 4],
          random(),
        );
      }
      left = a;
      right = b;
    }
  }
  spit(1120, -155, 964, 336, 0, true);
  spit(1950, -873, 1230, 285, -0.2);
  spit(1820, -1580, 1110, 470, 0.42);
  spit(2230, -1670, 780, 246, 0.66);
  spit(2720, -1350, 1350, 498, 0.62);
  spit(2420, -310, 1170, 397, 0.51);
  spit(2135, 265, 960, 480, 0.44);
  const geo = new T.BufferGeometry();
  for (const [key, arr, n] of [
    ["position", points, 3],
    ["uv", uv, 2],
    ["color", colours, 3],
  ])
    geo.setAttribute(key, new T.Float32BufferAttribute(arr, n));
  geo.computeVertexNormals();
  const grass = scene.getObjectByName("grass").material.clone();
  grass.vertexColors = true;
  const land = new T.Mesh(geo, grass);
  land.receiveShadow = true;
  group.add(land);
  return maps ? plantTrees(group, localTrees, maps) : null;
}

function markings(number) {
  const random = randomStream(61);
  const map = canvasMap(512, 4096, (ctx, w, h) => {
    ctx.scale(w / 46, h / 380);
    ctx.translate(23, 380);
    const stripe = (x, s, width, length) => ctx.fillRect(x - width / 2, -s - length, width, length);
    ctx.fillStyle = "#07091122";
    for (let i = 0; i < 1500; i++) {
      const side = random() < 0.5 ? -1 : 1;
      const x = side * (0.45 + random() ** 2 * 3.5);
      stripe(x, 10 + random() * 348, 0.04 + random() * 0.17, random() * 23);
    }
    ctx.fillStyle = "#090a0c65";
    for (let i = -4; i <= 4; i++) stripe(i * 5.5, 0, 0.066, 380);
    ctx.fillStyle = "#f8f6e9eb";
    stripe(0, 4, 44, 1.35);
    for (const side of [-1, 1]) {
      stripe(side * 21.3, 5, 0.46, 375);
      for (let i = 0; i < 6; i++) stripe(side * (2.95 + i * 3.09), 10, 1.66, 31);
      stripe(side * 10.8, 166, 5, 31);
      for (let i = 0; i < 2; i++) stripe(side * (9.5 + i * 2.7), 283, 1.58, 21);
    }
    for (let s = 115; s < 380; s += 44) stripe(0, s, 0.66, Math.min(25, 380 - s));
    ctx.save();
    ctx.scale(1, 2.08);
    ctx.font = "bold 13px Arial";
    ctx.textAlign = "center";
    ctx.fillText(number, 0, -39, 19);
    ctx.restore();
    ctx.globalCompositeOperation = "destination-out";
    ctx.fillStyle = "#0005";
    for (let i = 0; i < 5000; i++)
      stripe(random() * 46 - 23, random() * 380, 0.07 + random() * 0.1, random() * 0.62);
  });
  map.flipY = true;
  return new T.MeshBasicMaterial({
    map,
    transparent: true,
    depthWrite: false,
    polygonOffset: true,
    polygonOffsetFactor: -1,
    polygonOffsetUnits: -2,
  });
}

function pavement(group, scene, { box, light }) {
  const pavement = scene.getObjectByName("asphalt").material.clone();
  pavement.roughness = 0.81;
  pavement.polygonOffset = true;
  pavement.polygonOffsetFactor = -0.5;
  surface(group, pavement, 1120, 0, -155, 760, 46, 11);
  for (const side of [-1, 1]) {
    const paint = surface(group, markings(side === 1 ? "36" : "18"), 1120 + side * 190, 0.012, -155, 46, 380);
    paint.rotation.y = (side * Math.PI) / 2;
    for (let x = 740; x <= 1500; x += 20) {
      box(x, 0.12, -155 + side * 23.4, 0.34, 0.31, 0.34, 0x444548);
      light(x, 0.375, -155 + side * 23.4, 0.28, 0.24, 0.28, 0xfff7d6);
    }
    const end = 1120 + 380 * side;
    for (let n = -10; n <= 10; n++) {
      box(end, 0.08, -155 + n * 2, 0.45, 0.16, 0.54, 0x294146);
      light(end, 0.19, -155 + n * 2, 0.36, 0.12, 0.36, 0x3fffa0);
    }
    for (let n = 0; n < 6; n++) {
      box(end + side * (10 + n * 8), 0.09, -155, 0.31, 0.28, 2.3, 0xfaf4c8);
      light(end + side * (10 + n * 8), 0.34, -155, 0.27, 0.22, 2.3, 0xffed8c);
    }
  }
  const taxi = scene.getObjectByName("asphalt").material.clone();
  taxi.color.setHex(0xb7b7b6);
  const gold = new T.MeshBasicMaterial({ color: 0xe4ac2b, polygonOffset: true, polygonOffsetFactor: -1 });
  surface(group, taxi, 1110, -0.012, -202, 674, 14, 10);
  surface(group, gold, 1110, 0.011, -202, 657, 0.21);
  for (const x of [780, 1087, 1440]) {
    surface(group, taxi, x, -0.012, -186.5, 14, 17, 10);
    surface(group, gold, x, 0.018, -193, 0.22, 18);
    for (const s of [-1, 1]) {
      light(x + 7.35 * s, 0.24, -189, 0.34, 0.34, 0.34, 0x58bbfc);
      box(x + 13 * s, 0.59, -184, 0.34, 1.12, 3.8, 0x9c2717);
      box(x + 13 * s, 0.13, -184, 0.6, 0.26, 4.1, 0x50565a);
    }
  }
  surface(group, taxi, 1200, -0.012, -239, 422, 60, 12);
  for (let i = 0; i < 10; i++) {
    const x = 1012 + i * 42;
    surface(group, gold, x, 0.01, -227, 0.2, 36);
    surface(group, gold, x, 0.01, -245, 9, 0.2);
  }
}

function buildings(group, scene, { box, light }) {
  const glass = scene.getObjectByName("glass").material;
  for (let i = 0; i < 5; i++) {
    const x = 1016 + 64 * i;
    box(x, 5.7, -266, 57, 11.4, 32, 0xabc0c5);
    box(x, 11.68, -266, 58, 0.56, 34, 0xe8ece9);
    box(x, 5, -249.84, 48, 10, 0.38, 0x627984);
    for (let j = -3; j <= 3; j++) {
      box(x + j * 7, 4.91, -249.59, 0.14, 9.75, 0.25, 0x354756);
      box(x + j * 7, 8.61, -249.48, 6.63, 1.3, 0.16, 0x213946);
    }
    box(x, 10.83, -249.5, 57, 0.71, 0.68, i % 2 ? 0xb12d23 : 0x183f59);
    for (let j = -2; j <= 2; j++) box(x + j * 10, 12.4, -266, 3.7, 1.03, 2, 0x96aaaf);
  }
  const x = 1342,
    z = -249;
  box(x, 4.3, z, 44, 8.6, 25, 0xd3d8d4);
  box(x, 4.9, z + 12.6, 43, 4.24, 0.35, 0x233544);
  box(x, 8.52, z, 46, 0.53, 27, 0x56616c);
  for (let i = -6; i <= 6; i++) box(x + 3.2 * i, 4.9, z + 12.89, 0.24, 5, 0.69, 0xcbd5db);
  box(x, 13, z, 8, 26, 9, 0xb8c8ca);
  box(x, 23, z, 14, 1, 14, 0xe9e5da);
  const cab = new T.Mesh(new T.CylinderGeometry(7.3, 5.97, 5, 8), glass);
  cab.position.set(x, 26, z);
  cab.castShadow = true;
  group.add(cab);
  box(x, 28.66, z, 14, 0.86, 14, 0xe9e5da);
  box(x, 29.28, z, 11, 0.58, 11, 0xa84034);
  box(x, 32.2, z, 0.31, 6, 0.31, 0xe5e1db);
  light(x, 35.37, z, 0.6, 0.47, 0.6, 0xff3927);
  for (let i = 0; i < 14; i++) {
    const px = 949 + i * 36;
    box(px, 5.2, -225, 0.25, 10.4, 0.25, 0x3c414c);
    box(px, 10.49, -225, 2.3, 0.32, 0.79, 0x394655);
    light(px, 10.33, -224.8, 2.07, 0.13, 0.68, 0xfff3dc);
  }
}

function marina({ box }) {
  // fishing launches and short finger piers along the western breakwater.
  const random = randomStream(12);
  box(702, -0.32, 26, 4, 0.65, 143, 0x8c7461);
  box(716, -0.5, 63, 29, 0.58, 3, 0x8c7461);
  for (let i = 0; i < 6; i++) {
    const z = 23 + i * 13;
    box(693, -0.51, z, 15, 0.5, 1.1, 0x987e66);
    for (const x of [686, 700]) box(x, -0.55, z, 0.47, 2.3, 0.47, 0x675d52);
    for (const side of [-1, 1]) {
      if (random() > 0.76) continue;
      const x = 693,
        p = z + side * 3.1;
      box(x, -0.93, p, 12, 1.1, 3.8, i % 2 ? 0x253950 : 0x803827);
      box(x, -0.23, p, 12, 0.44, 3.85, 0xf7f6e6);
      box(x + 1, 0.55, p, 5.2, 1.1, 3.25, 0x2f4d5a);
      box(x + 1, 1.21, p, 5.5, 0.22, 3.41, 0xeeeee7);
      box(x + 2, 2.56, p, 0.12, 2.67, 0.12, 0xdddada);
    }
  }
}

function wind(group, { box }) {
  const socks = [];
  const cloth = [0xe5431e, 0xf9f6e5].map(
    (color) => new T.MeshStandardMaterial({ color, side: T.DoubleSide }),
  );
  for (const [x, z] of [
    [1371, -116],
    [817, -115],
  ]) {
    box(x, 0.31, z, 2, 0.68, 2, 0x454c51);
    for (let i = 0; i < 6; i++) box(x, i + 1, z, 0.17, 1, 0.17, i % 2 ? 0xec4c28 : 0xecece8);
    const sock = new T.Object3D();
    sock.position.set(x, 6.43, z);
    for (let i = 0; i < 5; i++) {
      const ring = new T.Mesh(
        new T.CylinderGeometry(0.66 - 0.081 * (i + 1), 0.66 - 0.081 * i, 0.87, 16, 1, true),
        cloth[i % 2],
      );
      ring.rotation.z = -Math.PI / 2;
      ring.position.x = (i + 0.5) * 0.87;
      ring.castShadow = true;
      sock.add(ring);
    }
    socks.push(sock);
    group.add(sock);
  }
  let time = 0;
  return (dt) => {
    time += dt;
    socks.forEach((sock, i) => {
      sock.rotation.set(
        0,
        -0.84 + Math.sin(time * 1.23 + i) * 0.08,
        -0.16 + Math.sin(time * 3 + i) * 0.049,
        "YXZ",
      );
    });
  };
}

export function createAirfield(scene, district, maps) {
  const lake = scene.getObjectByName("lake");
  const group = new T.Object3D();
  group.visible = false;
  group.name = "Island runway";
  scene.add(group);
  let animate;
  return (pose, dt) => {
    group.visible = Boolean(pose);
    lake.visible = !pose;
    if (!pose) return;
    if (!animate) {
      const parts = batches(group);
      const trees = island(group, scene, parts, maps);
      pavement(group, scene, parts);
      buildings(group, scene, parts);
      marina(parts);
      const flutter = wind(group, parts);
      parts.finish();
      const waves = horizon(group, scene, district);
      animate = (p, t) => {
        trees?.(p);
        flutter(t);
        waves(t);
      };
    }
    animate(pose, dt);
  };
}
