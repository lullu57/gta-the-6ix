import * as T from "./three.js";
import { canvasMap } from "./surfaces.js";
import { sunlight } from "./time.js";

const stride = 10;
const tile = 320;
const cell = (x) => Math.floor(x / tile);
const key = (a, b) => a * 1024 + b;
const clamp = (x) => Math.max(0, Math.min(1, x));
const destinations = [
  ["Abu Dhabi", "أبو ظبي"],
  ["Dubai", "دبي"],
  ["Dubai Marina", "مرسى دبي"],
  ["Hessa St", "شارع حصة"],
  ["Umm Suqeim St", "شارع أم سقيم"],
  ["Jebel Ali", "جبل علي"],
  ["Al Meydan St", "شارع الميدان"],
  ["Jumeirah", "جميرا"],
];

function gantries() {
  return canvasMap(1536, 1024, (ctx) => {
    destinations.forEach(([name, arabic], index) => {
      ctx.save();
      ctx.translate((index % 2) * 768, (index >> 1) * 256);
      ctx.fillStyle = index < 2 ? "#04458c" : "#00715e";
      ctx.fillRect(0, 0, 768, 256);
      ctx.fillStyle = ctx.strokeStyle = "#fcfbeb";
      ctx.lineWidth = 5;
      ctx.strokeRect(9, 9, 750, 238);
      ctx.textAlign = "center";
      ctx.font = "bold 66px Arial";
      ctx.fillText(arabic, 457, 89, 533);
      ctx.font = "bold 61px Arial";
      ctx.fillText(name, 457, 158, 533);
      if (index < 2) {
        ctx.fillRect(46, 40, 106, 112);
        ctx.fillStyle = "#115093";
        ctx.font = "bold 33px Arial";
        ctx.fillText("E", 99, 79);
        ctx.font = "bold 67px Arial";
        ctx.fillText("11", 99, 140);
      } else {
        ctx.font = "bold 36px Arial";
        ctx.fillText("مخرج", 100, 88);
        ctx.fillText("EXIT", 100, 136);
      }
      ctx.lineWidth = 12;
      for (const x of index < 2 ? [113, 384, 655] : [647]) {
        ctx.save();
        ctx.translate(x, 205);
        if (index > 1) ctx.rotate(-2.36);
        ctx.beginPath();
        ctx.moveTo(0, -26);
        ctx.lineTo(0, 22);
        ctx.moveTo(-23, 0);
        ctx.lineTo(0, 22);
        ctx.lineTo(23, 0);
        ctx.stroke();
        ctx.restore();
      }
      ctx.restore();
    });
  });
}

// field order matches region/motorways.py and the physics module. every group
// of subdivisions has equal length along one edge of the regional road graph.
function network(buffer) {
  const header = new Uint32Array(buffer, 0, 8);
  if (header[0] !== 0x31425844) throw new Error("Unknown Dubai road profile");
  const rows = new Float32Array(buffer, 32, header[1] * stride);
  const edges = new Map(),
    chunks = new Map();
  const phase = new Float32Array(header[1]);
  let distance = 0;
  for (let i = 0; i < rows.length; i += stride) {
    const r = rows[i + 8],
      k = rows[i + 9];
    if (!edges.has(r)) {
      edges.set(r, []);
      distance = 0;
    }
    const way = edges.get(r);
    if (way[k] == null) way[k] = i;
    way[k + 1] = i + stride;
    phase[i / stride] = distance;
    distance += Math.hypot(rows[i + 2] - rows[i], rows[i + 3] - rows[i + 1]);
    const a = cell(rows[i]),
      b = cell(rows[i + 1]),
      id = key(a, b);
    if (!chunks.has(id)) chunks.set(id, { a, b, segments: [] });
    chunks.get(id).segments.push(i);
  }
  function rise(r, k, t) {
    const way = edges.get(r);
    if (!way || way[k] == null) return;
    const s = (clamp(t) * (way[k + 1] - way[k])) / stride;
    const i = Math.min(way[k + 1] - stride, way[k] + Math.floor(s) * stride);
    return rows[i + 4] + (s - (i - way[k]) / stride) * (rows[i + 5] - rows[i + 4]);
  }
  return { chunks, rows, phase, rise, replaces: (r) => edges.has(r) };
}

function meshTile(chunk, profile, height, materials, data, roads) {
  const { rows: list, phase } = profile;
  const group = new T.Group();
  const surfaces = materials.map(() => ({ points: [], uv: [], colors: [], indices: [] }));
  const color = new T.Color();
  function quad(batch, a, b, c, d, tint, uv) {
    const { points, colors, indices, uv: tex } = surfaces[batch];
    const i = points.length / 3;
    points.push(...a, ...b, ...c, ...d);
    indices.push(i, i + 1, i + 2, i, i + 2, i + 3);
    if (tint != null) {
      color.setHex(tint);
      for (let j = 0; j < 4; j++) colors.push(color.r, color.g, color.b);
    }
    if (uv) tex.push(...uv);
  }
  const concrete = 0xc6beb0,
    shade = 0x837f77,
    steel = 0x89969c,
    stripe = 0xf9f7ed;
  function box(a, b, y, w, d, h, dx, dz, color, batch = 1) {
    const p = (s, t, u) => [a + dx * t - dz * s, y + u, b + dz * t + dx * s];
    const base = [p(-w, -d, 0), p(w, -d, 0), p(w, d, 0), p(-w, d, 0)];
    const top = [p(-w, -d, h), p(w, -d, h), p(w, d, h), p(-w, d, h)];
    for (let i = 0; i < 4; i++) {
      const j = (i + 1) % 4;
      quad(batch, base[i], base[j], top[j], top[i], color);
    }
    quad(batch, ...top, color);
    quad(batch, ...base, color);
  }

  for (const i of chunk.segments) {
    const x = list[i],
      z = list[i + 1],
      u = list[i + 2],
      v = list[i + 3];
    const len = Math.hypot(u - x, v - z),
      dx = (u - x) / len,
      dz = (v - z) / len;
    const y = list[i + 4],
      end = list[i + 5],
      w = list[i + 6] / 2;
    const flags = list[i + 7],
      lanes = flags & 15,
      link = flags & 16,
      e11 = flags >> 5 === 1 && !link;
    const s = phase[i / stride],
      at = (step, offset = 0) => Math.floor((s + len + offset) / step) > Math.floor((s + offset) / step);
    // mitred edges keep guardrails continuous around tight ramps.
    function join(j) {
      if (j < 0 || j >= list.length || list[j + 8] !== list[i + 8]) return [-dz, dx];
      const a = list[j + 2] - list[j],
        b = list[j + 3] - list[j + 1],
        l = Math.hypot(a, b);
      const scale = Math.max(1.5, 1 + (dx * a + dz * b) / l);
      return [(-dz - b / l) / scale, (dx + a / l) / scale];
    }
    const left = join(i - stride),
      right = join(i + stride);
    function point(t, side, h) {
      const a = x + (u - x) * t + (left[0] + (right[0] - left[0]) * t) * side;
      const b = z + (v - z) * t + (left[1] + (right[1] - left[1]) * t) * side;
      return [a, height(a, b) + 0.12 + y + (end - y) * t + h, b];
    }
    function strip(a, b, h, tint, top = h, from = 0, to = 1) {
      quad(1, point(from, a, h), point(from, b, top), point(to, b, top), point(to, a, h), tint);
    }
    const ext = Math.min(0.16 / len, 0.12);
    const corners = [point(-ext, -w, 0), point(-ext, w, 0), point(1 + ext, w, 0), point(1 + ext, -w, 0)];
    quad(
      0,
      ...corners,
      null,
      corners.flatMap(([a, , b]) => [a / 7, b / 7]),
    );
    // ramp centrelines commonly begin inside a through carriageway. let the
    // through lanes carry their own markings until the ramps diverge.
    if (link && merging(roads, data, x, z, y, dx, dz, w)) continue;
    const road = w - (link ? 0.56 : 0.86);
    const elevated = (y + end) / 2 > 1.2;
    for (const side of [-1, 1]) {
      const a = road * side,
        b = w * side;
      strip(a - 0.09, a + 0.09, 0.036, side < 0 ? 0xffbe19 : stripe);
      if (elevated || (e11 && side < 0)) {
        strip(b - side * 0.18, b, 0, concrete, 0.87);
        strip(b, b + side * 0.23, 0.87, 0xebe2d1);
        strip(b + side * 0.23, b + side * 0.23, 0.87, concrete, elevated ? -0.91 : -0.1);
        strip(b - side * 0.16, b - side * 0.42, 0.022, 0x342f2c);
        if (elevated) strip(b + side * 0.23, b * 0.61, -0.91, shade, -1.42);
      }
    }
    if (elevated) strip(-w * 0.61, w * 0.61, -1.42, shade);
    for (let lane = 1; lane < lanes; lane++) {
      const center = road * ((2 * lane) / lanes - 1);
      for (let m = -s % 10; m < len; m += 10) {
        if (m + 4 < 0) continue;
        strip(center - 0.08, center + 0.08, 0.041, stripe, 0.041, clamp(m / len), clamp((m + 4) / len));
      }
    }
    const floor = height(x, z);
    const block = (q, h, width, depth, top, color, material) =>
      box(x - dz * q, z + dx * q, floor + h, width / 2, depth / 2, top, dx, dz, color, material);
    if (y > 4 && at(38) && !overRoad(roads, data, x, z, y)) {
      block(0, -0.3, 2.1, 1.65, y - 1.64, concrete);
      block(0, y - 2.08, w * 1.1, 2.28, 0.86, shade);
    }
    if (at(e11 ? 54 : 72) && (e11 || elevated)) {
      const side = e11 ? -1 : 1;
      block(side * w, y, 0.17, 0.17, 10.5, steel);
      block(side * (w - 1.45), y + 10.31, 3.1, 0.17, 0.18, steel);
      block(side * (w - 2.65), y + 10.22, 1.1, 0.35, 0.13, null, 3);
    }
    if (!e11 || lanes < 5 || !at(720, 610)) continue;
    // paired arabic / english through and exit panels, facing approaching traffic.
    const exit = x < 4700 ? 6 : x < 9700 ? 4 : x < 12300 ? 3 : x < 17900 ? 2 : 5;
    for (const q of [-w, w]) block(q, y, 0.32, 0.54, 8.15, steel);
    for (const h of [5.84, 7.96]) block(0, y + h, 2 * w + 0.58, 0.44, 0.33, steel);
    for (const [panel, a, b] of [
      [dx > 0 ? 0 : 1, -w + 0.55, 2],
      [exit, 2.18, w - 0.55],
    ]) {
      const l = (panel % 2) / 2,
        top = (panel >> 1) / 4;
      block((a + b) / 2, y + 5.4, b - a, 0.24, 3.02, 0x636b6c);
      function face(side, h) {
        return [x - dz * side - dx * 0.28, floor + y + h, z + dx * side - dz * 0.28];
      }
      quad(2, face(a, 8.42), face(b, 8.42), face(b, 5.4), face(a, 5.4), null, [
        l,
        top,
        l + 0.5,
        top,
        l + 0.5,
        top + 0.25,
        l,
        top + 0.25,
      ]);
    }
  }
  for (const [i, { points, indices, colors, uv }] of surfaces.entries()) {
    if (!points.length) continue;
    const geometry = new T.BufferGeometry();
    geometry.setIndex(indices);
    geometry.setAttribute("position", new T.Float32BufferAttribute(points, 3));
    if (colors.length) geometry.setAttribute("color", new T.Float32BufferAttribute(colors, 3));
    if (uv.length) geometry.setAttribute("uv", new T.Float32BufferAttribute(uv, 2));
    geometry.computeVertexNormals();
    const mesh = new T.Mesh(geometry, materials[i]);
    mesh.receiveShadow = true;
    mesh.castShadow = i === 0 || i === 1;
    group.add(mesh);
  }
  return group;
}

function merging(roads, data, x, z, y, dx, dz, half) {
  const refs = roads.chunks.get(Math.floor(x / 560) * 4096 + Math.floor(z / 560))?.refs || [];
  for (let i = 0; i < refs.length; i += 2) {
    const r = refs[i],
      k = refs[i + 1],
      [, width, , , p] = data.roads[r];
    if (width <= 2 * half) continue;
    const a = p[k + 2] - p[k],
      b = p[k + 3] - p[k + 1];
    const length = Math.hypot(a, b);
    if ((a * dx + b * dz) / length < 0.76) continue;
    const t = clamp(((x - p[k]) * a + (z - p[k + 1]) * b) / (length * length));
    if (
      Math.hypot(x - p[k] - a * t, z - p[k + 1] - b * t) < width / 2 + half - 0.8 &&
      Math.abs(roads.rise(r, k, t) - y) < 0.65
    )
      return true;
  }
  return false;
}

// keep bridge piers off the carriageways below them.
function overRoad(roads, data, x, z, rise) {
  const refs = roads.chunks.get(Math.floor(x / 560) * 4096 + Math.floor(z / 560))?.refs || [];
  for (let i = 0; i < refs.length; i += 2) {
    const r = refs[i],
      k = refs[i + 1],
      [, width, , , p] = data.roads[r];
    const dx = p[k + 2] - p[k],
      dz = p[k + 3] - p[k + 1];
    const t = clamp(((x - p[k]) * dx + (z - p[k + 1]) * dz) / (dx * dx + dz * dz));
    if (
      (x - p[k] - t * dx) ** 2 + (z - p[k + 1] - t * dz) ** 2 < (width / 2 + 2) ** 2 &&
      roads.rise(r, k, t) < rise - 2
    )
      return true;
  }
  return false;
}

export async function motorways({ scene, data, height, roads, signal }) {
  const response = await fetch(new URL("./motorways.bin", import.meta.url), { signal });
  if (!response.ok) throw new Error("Dubai motorway data missing");
  const profile = network(await response.arrayBuffer());
  const asphalt = await new T.TextureLoader().loadAsync(
    new URL("materials/asphalt_02_Diffuse.jpg", import.meta.url).href,
  );
  asphalt.wrapS = asphalt.wrapT = T.RepeatWrapping;
  asphalt.colorSpace = T.SRGBColorSpace;
  asphalt.anisotropy = 8;
  const signs = gantries();
  const materials = [
    new T.MeshStandardMaterial({ map: asphalt, color: 0x999fa4, side: T.DoubleSide, roughness: 0.73 }),
    new T.MeshStandardMaterial({ vertexColors: true, side: T.DoubleSide, roughness: 0.78 }),
    new T.MeshBasicMaterial({ map: signs, side: T.DoubleSide, toneMapped: false }),
    new T.MeshBasicMaterial({ color: 0xffedbe, toneMapped: false }),
  ];
  // select the actual flyover at a stacked intersection. a general search for
  // the longest flat launch would otherwise prefer the street underneath it.
  const launches = [
    ["E11 · Marina interchange", 14055, 13807, 12101],
    ["E11 · Hessa Street", 9842, 9435, 12110],
    ["D67 · Three-level flyover", 3742, 4144, 30831],
    ["Hessa · Loop ramp", 10413, 9604, 4409],
    ["D67 · Skyline descent", 4083.6, 4409.7, 37863],
  ].map(([name, x, z, r]) => {
    const [, width, , , p] = data.roads[r];
    let best = Infinity,
      point;
    for (let k = 0; k + 3 < p.length; k += 2) {
      const dx = p[k + 2] - p[k],
        dz = p[k + 3] - p[k + 1];
      const t = clamp(((x - p[k]) * dx + (z - p[k + 1]) * dz) / (dx * dx + dz * dz));
      const a = p[k] + t * dx,
        b = p[k + 1] + t * dz;
      const d = Math.hypot(a - x, b - z);
      if (d >= best) continue;
      best = d;
      point = { x: a, z: b, heading: Math.atan2(dx, -dz) };
    }
    if (best > 10) throw new Error("Dubai launch no longer matches " + name);
    data.places.push([name, point.x, point.z]);
    return { ...point, offset: Math.round((width - 1.8) / 3.5) % 2 ? 0 : 1.75 };
  });
  function arrival(p) {
    const launch = launches.find((a) => Math.hypot(a.x - p.x, a.z - p.z) < 0.3);
    if (!launch) return;
    const { x, z, heading, offset } = launch;
    return { x: x + Math.cos(heading) * offset, z: z + Math.sin(heading) * offset, heading };
  }
  function position(pose, hit) {
    if (!profile.replaces(hit.r) || pose.walking || pose.replay) return false;
    // an unselected overpass is above the moving car. the simulation publishes
    // a separate carriageway pose once the tyres actually climb a ramp.
    if (hit.rise < 0.35 || Math.abs(pose.speed) < 0.3) return false;
    pose.roadY = height(pose.x, pose.z) + 0.12;
    const dx = Math.sin(pose.heading) * 2,
      dz = -Math.cos(pose.heading) * 2;
    pose.roadPitch = Math.atan2(height(pose.x + dx, pose.z + dz) - height(pose.x - dx, pose.z - dz), 4);
    return true;
  }
  const loaded = new Map();
  function drop(id, tile) {
    tile.removeFromParent();
    for (const mesh of tile.children) mesh.geometry.dispose();
    loaded.delete(id);
  }
  function update(p, flight, weather, hour) {
    const i = cell(p.x),
      j = cell(p.z);
    const range = flight && flight.y > 900 ? -1 : flight ? 2 : 3;
    materials[0].roughness = weather === "rain" ? 0.39 : 0.73;
    materials[3].color.setScalar(1.8 - 1.25 * sunlight(hour).day);
    for (const [id, tile] of loaded) {
      const { a, b } = profile.chunks.get(id);
      if (range < 0 || Math.max(Math.abs(a - i), Math.abs(b - j)) > range + 1) drop(id, tile);
    }
    const start = performance.now();
    for (let n = 0; n <= range; n++) {
      for (let a = i - n; a <= i + n; a++)
        for (let b = j - n; b <= j + n; b++) {
          const id = key(a, b),
            chunk = profile.chunks.get(id);
          if (!chunk || loaded.has(id)) continue;
          const tile = meshTile(chunk, profile, height, materials, data, roads);
          loaded.set(id, tile);
          scene.add(tile);
          if (n > 0 && performance.now() - start > 3) return;
        }
    }
  }
  function dispose() {
    for (const [id, tile] of loaded) drop(id, tile);
    for (const m of materials) m.dispose();
    signs.dispose();
    asphalt.dispose();
  }
  return { update, dispose, arrival, position, rise: profile.rise, replaces: profile.replaces };
}
