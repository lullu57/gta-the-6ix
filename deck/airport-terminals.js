import * as T from "./three.js";
import { canvasMap, randomStream } from "./surfaces.js";
import { mobile } from "./mobile.js";
import { axis, layer } from "./airport-geometry.js";

// reflections share the scene environment. each module covers eight curtain-wall bays.
function facade() {
  const random = randomStream(894);
  const map = canvasMap(512, 256, (ctx, w, h) => {
    const gradient = ctx.createLinearGradient(0, 0, 0, h);
    gradient.addColorStop(0, "#476680");
    gradient.addColorStop(0.57, "#88acc1");
    gradient.addColorStop(0.75, "#416071");
    gradient.addColorStop(1, "#233039");
    ctx.fillStyle = gradient;
    ctx.fillRect(0, 0, w, h);
    for (let col = 0; col < 8; col++) {
      const x = col * 64;
      ctx.fillStyle = "rgba(20,32,40," + random() * 0.32 + ")";
      ctx.fillRect(x, 0, 64, h);
      ctx.fillStyle = "#142236";
      ctx.fillRect(x, 0, 4, h);
      ctx.fillStyle = "#bcd0da";
      ctx.fillRect(x, 0, 1.6, h);
      for (let y = 0; y < h; y += 64) {
        ctx.fillStyle = "#263543";
        ctx.fillRect(x, y, 64, 3);
        ctx.fillStyle = "#dee1de";
        ctx.fillRect(x, y + 2, 64, 0.9);
      }
    }
    ctx.fillStyle = "#d1d5d3";
    ctx.fillRect(0, 0, w, 10);
    ctx.fillRect(0, h - 9, w, 9);
  });
  const glow = canvasMap(512, 256, (ctx) => {
    ctx.fillStyle = "#101316";
    ctx.fillRect(0, 0, 512, 256);
    for (let n = 0; n < 8; n++) {
      ctx.fillStyle = random() > 0.15 ? "#e8c999" : "#406687";
      ctx.fillRect(5 + n * 64, 16, 56, 227);
      ctx.fillStyle = "#fffcd8";
      ctx.fillRect(14 + n * 64, 31, 40, 6);
      ctx.fillStyle = "#111d2d";
      ctx.fillRect(n * 64, 63, 64, 4);
      ctx.fillRect(n * 64, 128, 64, 4);
      ctx.fillRect(n * 64, 192, 64, 4);
    }
  });
  return new T.MeshStandardMaterial({
    map,
    roughness: 0.23,
    metalness: 0.48,
    side: T.DoubleSide,
    emissiveMap: glow,
    emissive: 0xffffff,
  });
}

function tower(group, scene, { box, light }, point, major) {
  const [x, z] = point;
  const h = major ? 53 : 20;
  const r = major ? 8.8 : 5.6;
  const concrete = scene.getObjectByName("concrete").material;
  const glass = scene.getObjectByName("glass").material;
  function section(y, height, bottom, top, material) {
    const mesh = new T.Mesh(new T.CylinderGeometry(top, bottom, height, 12), material);
    mesh.position.set(x, y + height / 2, z);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    group.add(mesh);
  }
  section(0, h, r * 0.69, r * 0.54, concrete);
  section(h - 6, 3, r * 0.6, r, concrete);
  section(h - 3, 2, r, r, glass);
  section(h - 1, 1.2, r * 1.17, r * 1.17, concrete);
  section(h, 4.6, r * 0.83, r * 1.09, glass);
  section(h + 4.6, 0.62, r * 1.16, r * 1.16, concrete);
  section(h + 5.22, 1.3, r * 0.99, r * 0.58, concrete);
  for (let j = 0; j < 12; j++) {
    const a = (j * Math.PI) / 6;
    const pt = [x + Math.sin(a) * r * 0.6, z + Math.cos(a) * r * 0.6];
    box(pt, h * 0.46, 0.35, h * 0.92, 0.45, 0x657484, a);
    if (j % 2 === 0) box(pt, h + 7.74, 0.12, 4.5, 0.12, 0x798083, a);
  }
  box(point, h + 11, 0.28, 10, 0.28, 0xd5d9db);
  light(point, h + 16.1, 0xff281c, 0.98);
}

// terminal 1's main roof fans out across the curved check-in hall.
// use a sweep so each skylight follows the wing and meets the glass at the curb.
function pearsonHall(group, parts, windows) {
  const { box, light } = parts;
  const metal = new T.MeshStandardMaterial({
    color: 0xe1e4e5,
    metalness: 0.24,
    roughness: 0.54,
    side: T.DoubleSide,
  });
  const skylight = new T.MeshStandardMaterial({
    color: 0x598699,
    metalness: 0.6,
    roughness: 0.2,
    side: T.DoubleSide,
  });
  const positions = [[], []];
  function point(a, r) {
    return [-4721 + r * Math.cos(a), 17710 + r * Math.sin(a)];
  }
  function roof(a, t) {
    const [x, z] = point(a, 188 + 103 * t);
    return [x, 19 + 11.8 * Math.sin(t * Math.PI) + 3.4 * t, z];
  }
  const steps = 60;
  for (let j = 0; j < steps; j++) {
    const a = -0.75 + (j * 1.51) / steps,
      b = a + 1.51 / steps;
    for (let k = 0; k < 16; k++) {
      const t = k / 16,
        u = (k + 1) / 16;
      const p = roof(a, t),
        q = roof(b, t),
        r = roof(b, u),
        s = roof(a, u);
      positions[j % 5 === 2 && k > 1 && k < 14 ? 1 : 0].push(...p, ...q, ...s, ...q, ...r, ...s);
    }
    windows.wall(point(a, 205), point(b, 205), 14.6, 25, (Math.abs(b - a) * 205) / 14, 2);
    windows.wall(point(a, 280), point(b, 280), 14.6, 26.4, (Math.abs(b - a) * 280) / 14, 2);
    // stacked curbsides, raised express road, balustrades and columns
    const mid = (a + b) / 2;
    for (const y of [3.5, 10.3]) {
      box(point(mid, 178), y, 31, 1.1, 5.1, 0x818789, -mid);
      box(point(mid, 163), y + 0.8, 0.48, 1.2, 5, 0xd5d5d1, -mid);
    }
    if (j % 2 === 0) {
      box(point(mid, 172), 5.15, 1.39, 10.3, 1.46, 0x9a9f9f, -mid);
      box(point(mid, 199), 10.6, 0.94, 21.2, 1.17, 0xd9dddf, -mid);
      light(point(mid, 193), 17.9, 0xfff1cb, 0.8);
    }
  }
  for (const [a, b] of [
    [0, metal],
    [1, skylight],
  ]) {
    const geo = new T.BufferGeometry();
    geo.setAttribute("position", new T.Float32BufferAttribute(positions[a], 3));
    geo.computeVertexNormals();
    const mesh = new T.Mesh(geo, b);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    group.add(mesh);
  }
  // translucent ridges on the long centre pier and the adjacent hammerheads.
  for (const [from, to, w, h] of [
    [[-4352, 17717], [-4006, 17725], 24, 15.1],
    [[-4542, 17989], [-4299, 18143], 20, 15.1],
    [[-4426, 17581], [-4240, 17374], 15, 15.1],
    [[-4994, 18513], [-4898, 18709], 9, 23.25],
    [[-4925, 18330], [-4614, 18402], 12, 23.25],
  ]) {
    const { point: p, length, angle } = axis(from, to);
    for (let i = 0; i < length - 10; i += 12) {
      box(p(i + 6), h, w, 0.86, 11.6, 0x78949e, angle);
      for (const sign of [-1, 1]) box(p(i + 6, sign * w * 0.34), h + 0.53, 0.42, 0.36, 12, 0xd8dcde, angle);
    }
  }
}

function gates(group, airport, { box, light }, gold) {
  const major = airport.code === "YYZ";
  for (const { points } of airport.parking) {
    for (let i = 1; i < points.length; i++) {
      const line = axis(points[i - 1], points[i]);
      gold.strip(line, 0, 0, line.length, 0.23);
      if (i === points.length - 1) gold.strip(line, line.length - 0.3, 0, 0.25, 6.4);
    }
  }

  // a single atlas for every boarding stand, including shared domestic/international gates.
  const signs = major ? airport.bridges : airport.gates;
  const rows = mobile ? Math.max(1, Math.ceil(signs.length / 8)) : 16;
  const map = canvasMap(1024, rows * 64, (ctx, w, h) => {
    ctx.fillStyle = "#13212e";
    ctx.fillRect(0, 0, w, h);
    ctx.textAlign = "center";
    signs.forEach(({ name }, i) => {
      const x = (i % 8) * 128,
        y = Math.floor(i / 8) * 64;
      ctx.fillStyle = "#ffca38";
      ctx.fillRect(x + 3, y + 3, 122, 58);
      ctx.fillStyle = "#110f0e";
      ctx.font = "bold 50px Arial";
      ctx.fillText(name, x + 64, y + 49, 114);
    });
  });
  const boards = layer(
    group,
    new T.MeshStandardMaterial({ map, emissiveMap: map, emissive: 0xffffff, emissiveIntensity: 0.43 }),
    0,
  );
  function board(line, s, h, i) {
    const p = line.point;
    box(p(s), h, 4.53, 2.17, 0.43, 0x172532, line.angle);
    box(p(s), h - 1.39, 0.23, 1.7, 0.23, 0x73828b, line.angle);
    boards.wall(
      p(s - 0.23, -2.18),
      p(s - 0.23, 2.18),
      h - 1.02,
      h + 1.02,
      1 / 8,
      1 / rows,
      (i % 8) / 8,
      Math.floor(i / 8) / rows,
    );
  }
  for (const [i, { points }] of airport.bridges.entries()) {
    const line = axis(points[0], points.at(-1));
    board(line, line.length * 0.88, 9, i);
    for (let j = 1; j < points.length; j++) {
      const { point: p, length, angle } = axis(points[j - 1], points[j]);
      if (length < 0.1) continue;
      const mid = p(length / 2);
      box(mid, 5.72, 3.35, 2.98, length + 0.15, 0xadb7bd, angle);
      box(mid, 5.83, 3.51, 1.21, length, 0x365267, angle);
      box(mid, 7.21, 3.71, 0.38, length + 0.39, 0xebeeee, angle);
      for (let k = 3; k < length; k += 4.5) box(p(k), 5.75, 3.62, 2.89, 0.16, 0xdde0de, angle);
      box(p(length), 5.81, 4, 3.4, 3.9, 0xd9dbd9, angle);
      box(p(length), 2.1, 0.9, 4.2, 0.85, 0x505a5f, angle);
      box(p(length), 0.54, 3.2, 1, 1.01, 0x303338, angle);
    }
  }
  airport.gates.forEach(({ x, z }, i) => {
    const pt = [x, z];
    if (!major) board(axis([x + 8, z - 2.72], pt), 5.2, 15.58, i);
    const a = major ? i * 0.78 : 0.33;
    const line = axis(pt, [x + Math.cos(a), z + Math.sin(a)]);
    if (i % (major ? 4 : 3) === 0) {
      const point = line.point(0, major ? 4 : 5);
      const h = major ? 19 : 16;
      box(point, h / 2, 0.31, h, 0.31, 0x697178, a);
      box(point, h, 3.98, 0.44, 1.32, 0x252b34, a);
      light(point, h - 0.35, 0xfff4dc, 1.65);
    }
    // parked tugs and baggage trains staged beside each boarding point.
    const p = line.point,
      angle = line.angle;
    if (i % 2 === 0) {
      const v = major ? 9 : 4;
      box(p(5, v), 0.73, 1.83, 1.08, 3.3, 0xe0decf, angle);
      box(p(5.5, v), 1.48, 1.72, 0.76, 1.48, 0x263839, angle);
      box(p(5.5, v), 1.91, 1.79, 0.16, 1.62, 0xf1df97, angle);
      for (const n of [4, 6, 8.2, 10.9, 13.6]) {
        box(p(n, v), 0.32, 1.82, 0.56, 0.52, 0x282623, angle);
        if (n > 6) box(p(n, v), 0.87, 1.57, 1.07, 2.26, n > 12 ? 0x3483a8 : 0x9ba1a9, angle);
      }
    }
  });
  boards.finish();
}

export function buildTerminals(group, scene, airport, parts, gold) {
  const { box, light } = parts;
  const random = randomStream(441);
  const windows = layer(group, facade(), 0, 1, true);
  const cement = scene.getObjectByName("concrete").material.clone();
  const walls = layer(group, cement, 0, 9, true);
  const roof = layer(
    group,
    new T.MeshStandardMaterial({ side: T.DoubleSide, map: cement.map, color: 0xc5cad0, roughness: 0.67 }),
    0,
    26,
    true,
  );
  const major = airport.code === "YYZ";
  for (const { points, name, height, kind } of airport.buildings) {
    // the generic building height is too tall for small unmanned utility sheds.
    const shed =
      kind === "service" ||
      (!name && points.every((p) => Math.hypot(p[0] - points[0][0], p[1] - points[0][1]) < 12));
    const h = shed ? Math.min(height, 3.6) : height;
    const terminal = kind === "terminal";
    const garage = kind === "parking";
    const hangar = kind === "hangar";
    const accent = terminal
      ? name === "Terminal 3"
        ? 0x506e7e
        : 0xdbe3e3
      : random() < 0.5
        ? 0x276084
        : 0xa23e32;
    roof.polygon(points, h);
    for (let j = 0; j < points.length; j++) {
      const a = points[j],
        b = points[(j + 1) % points.length];
      const { point: p, length, angle } = axis(a, b);
      if (length < 0.02) continue;
      const mid = p(length / 2);
      const glass = terminal || garage;
      const base = glass ? Math.min(4, h * 0.28) : h;
      walls.wall(a, b, 0, base, length / 9, base / 9);
      if (glass) windows.wall(a, b, base, h, length / 13, Math.max(1, Math.round((h - base) / 5)));
      if (length > 3) {
        box(mid, h, 0.92, 0.65, length + 0.25, 0xc4cacc, angle);
        if (glass || hangar) box(mid, h - 1.14, 0.5, 0.91, length, accent, angle);
      }
      if (garage) {
        for (let y = 2; y < h; y += 3.6) box(mid, y, 1.41, 0.91, length, 0xbcc1c4, angle);
      }
      if (hangar && length > 26) {
        const w = length * 0.82;
        box(mid, h * 0.416, 0.53, h * 0.82, w, 0x84929b, angle);
        box(mid, h * 0.603, 0.69, 1.4, w, 0x2a454e, angle);
        for (let k = -w / 2; k < w / 2; k += 5)
          box(p(length / 2 + k), h * 0.41, 0.86, h * 0.82, 0.21, 0xb7bfc4, angle);
      }
      if (length > 23) {
        if (length > 65) light(mid, h + 0.63, 0xf67353, 0.5);
        for (let k = 6; k < length; k += terminal ? 10 : 21) {
          if (glass) box(p(k), h * 0.51, 0.85, h, 0.7, 0xccd3d5, angle);
          if (k % 3 === 0) light(p(k), h - 0.75, 0xffeacc, 0.42);
        }
      }
    }
    // place mechanical units just inboard of long exterior roof edges.
    const area = points.reduce((sum, [x, z], i) => {
      const [u, v] = points[(i + 1) % points.length];
      return sum + x * v - u * z;
    }, 0);
    if (Math.abs(area) < 1300) continue;
    for (let i = 1; i < points.length; i++) {
      const { point: p, length, angle } = axis(points[i - 1], points[i]);
      for (let k = 14; k < length - 8; k += 25) {
        const pt = p(k, Math.sign(area) * 8);
        box(pt, h + 0.63, 4, 1.26, 6, 0x858c90, angle);
        box(pt, h + 1.31, 3.39, 0.16, 4.72, 0x586067, angle);
      }
    }
  }
  if (major) pearsonHall(group, parts, windows);
  // the airside pavilions carry local airport identification.
  const sign = canvasMap(1024, 128, (ctx, w, h) => {
    ctx.fillStyle = "#102b44";
    ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = "#f9fcff";
    ctx.font = "bold 79px Arial";
    ctx.textAlign = "center";
    ctx.fillText(major ? "Toronto Pearson" : "Billy Bishop Toronto City", 512, 91, 959);
    ctx.fillStyle = "#8eb8d0";
    ctx.fillRect(0, 119, w, 9);
  });
  const fascia = layer(
    group,
    new T.MeshStandardMaterial({ map: sign, emissiveMap: sign, emissive: 0xffffff, emissiveIntensity: 0.35 }),
    0,
  );
  for (const [a, b, h] of major
    ? [
        [[-4189, 17790], [-4189, 17742], 14.8],
        [[-4193, 17654], [-4193, 17701], 14.8],
        [[-4757, 18472], [-4741, 18421], 23],
      ]
    : [[[1112, 287], [1054, 307], 14]]) {
    const { point: p, length, angle } = axis(a, b);
    const w = major ? 37 : 29;
    box(p(length), h + 2, w + 0.48, 4.42, 0.49, 0x243f58, angle);
    fascia.wall(p(length - 0.26, -w / 2), p(length - 0.26, w / 2), h + 0.21, h + 3.91);
  }
  fascia.finish();
  gates(group, airport, parts, gold);
  tower(group, scene, parts, airport.tower, major);
  walls.finish();
  roof.finish();
  windows.finish();
  return (dark) => {
    windows.material.emissiveIntensity = 0.66 * dark;
  };
}
