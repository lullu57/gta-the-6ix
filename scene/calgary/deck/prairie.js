// fixed sprays, stems and grass tussocks. each clump keeps its silhouette as the car turns.
import * as T from "./three.js";

function stream(seed) {
  return () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296;
}

function foliage() {
  const random = stream(52);
  const canvas = document.createElement("canvas");
  canvas.width = 512;
  canvas.height = 512;
  const c = canvas.getContext("2d");
  function stroke(x, y, u, v, width, colour) {
    c.beginPath();
    c.moveTo(x, y);
    c.lineTo(u, v);
    c.lineWidth = width;
    c.strokeStyle = colour;
    c.stroke();
  }
  // feathered spruce bough. branchlets overlap near the stem and thin at the tips.
  stroke(7, 127, 460, 127, 12, "#535441");
  for (let i = 0; i < 90; i++) {
    const x = 12 + i * 5,
      dx = 39 + random() * 14,
      dy = (i % 2 ? 1 : -1) * (48 + random() * 49) * (1 - (0.72 * i) / 90);
    stroke(x, 127, x + dx, 127 + dy, 6, "#80867c");
    for (let j = 0; j < 22; j++) {
      const t = j / 22,
        u = x + dx * t,
        v = 127 + dy * t;
      stroke(u, v, u + random() * 24 - 5, v + dy * 0.15, 4, random() < t ? "#fff" : "#a6ada0");
    }
  }
  // small leaf clusters on spreading stems.
  for (let i = 0; i < 45; i++) {
    const dx = random() * 210 - 105,
      y = 277 + random() * 95 + Math.abs(dx) * 0.42;
    stroke(128, 501, 128 + dx, y, 2, "#686450");
    for (let j = 0; j < 52; j++) {
      const t = random() ** 0.65;
      c.fillStyle = ["#c5c4a6", "#999f78", "#fff", "#858f70"][j % 4];
      c.beginPath();
      c.ellipse(
        112 + t * dx + random() * 32,
        473 + (y - 480) * t + random() * 26,
        3 + 4 * random(),
        2 + 2 * random(),
        random() * Math.PI,
        0,
        2 * Math.PI,
      );
      c.fill();
    }
  }
  const map = new T.CanvasTexture(canvas);
  map.colorSpace = T.SRGBColorSpace;
  return map;
}

// give the meadow a loose edge with individual blades, bent in the same breeze.
function tussock() {
  const positions = [],
    colours = [],
    normals = [],
    random = stream(724);
  for (let i = 0; i < 66; i++) {
    const a = random() * 6.28,
      r = Math.sqrt(random()) * 0.45;
    const x = Math.sin(a) * r,
      z = Math.cos(a) * r;
    const u = 0.011 * Math.sin(i * 2.4),
      v = 0.011 * Math.cos(i * 2.4);
    const h = (0.56 + random() * 0.6) * (1 - r);
    positions.push(x - u, -0.09, z - v, x + u, -0.09, z + v, 1.17 * x + random() * 0.06, h, 1.17 * z + 0.04);
    for (let v = 0; v < 3; v++) normals.push(Math.cos(a), 0.45, Math.sin(a));
    const tint = 0.66 + random() * 0.52;
    colours.push(0.5, 0.42, 0.27, 0.52, 0.49, 0.27, tint * 1.21, tint * 1.17, tint * 1.13);
  }
  const geo = new T.BufferGeometry();
  geo.setAttribute("position", new T.Float32BufferAttribute(positions, 3));
  geo.setAttribute("color", new T.Float32BufferAttribute(colours, 3));
  geo.setAttribute("normal", new T.Float32BufferAttribute(normals, 3));
  return geo;
}

function sprays(kind, branches = 84) {
  const position = [],
    uv = [],
    color = [],
    index = [],
    normal = [];
  const random = stream(135);
  const spruce = kind === "spruce";
  for (let i = 0; i < (spruce ? branches : 5); i++) {
    const a = i * 2.4,
      x = Math.cos(a),
      z = Math.sin(a),
      t = i / branches,
      reach = (1 - t) ** 0.74 * (0.145 + random() * 0.092),
      y = 0.165 + t * 0.84,
      base = position.length / 3;
    for (const [s, v] of [
      [0, 0],
      [1, 0],
      [1, 1],
      [0, 1],
    ]) {
      if (spruce) {
        const along = s * reach,
          cross = (v - 0.5) * reach * (branches < 80 ? 1.32 : 0.84);
        position.push(
          x * along + z * cross,
          y + along * (t - 0.49) + cross * (i % 2 ? 0.92 : -0.92),
          z * along - x * cross,
        );
        uv.push(s, 0.5 + v * 0.5);
      } else {
        const r = (s - 0.5) * (0.73 + i * 0.062),
          spread = (v + 0.7) * 0.125;
        position.push(x * r + z * spread, v * (1 - 0.065 * i), z * r - x * spread);
        uv.push(s * 0.5, v * 0.5);
      }
      const brightness = spruce ? 0.45 + t * 0.43 + s * 0.36 : 0.4 + v * 0.75;
      color.push(brightness, brightness, brightness);
      normal.push(x * 0.6, 0.8, z * 0.6);
    }
    index.push(base, base + 1, base + 2, base, base + 2, base + 3);
  }
  const geo = new T.BufferGeometry();
  for (const [name, values, size] of [
    ["position", position, 3],
    ["normal", normal, 3],
    ["uv", uv, 2],
    ["color", color, 3],
  ]) {
    geo.setAttribute(name, new T.Float32BufferAttribute(values, size));
  }
  geo.setIndex(index);
  return geo;
}

function materials() {
  const map = foliage();
  const leaf = new T.MeshStandardMaterial({
    map,
    alphaTest: 0.32,
    vertexColors: true,
    side: T.DoubleSide,
  });
  const straw = new T.MeshStandardMaterial({ vertexColors: true, side: T.DoubleSide });
  // the normals describe rounded clusters. both sides of a translucent leaf
  // take their light from the same hemisphere, including the backlit edges.
  for (const material of [leaf, straw]) {
    material.onBeforeCompile = (shader) => {
      shader.fragmentShader = shader.fragmentShader.replace(
        "#include <normal_fragment_begin>",
        "#include <normal_fragment_begin>\nnormal *= faceDirection;",
      );
    };
  }
  const wood = new T.MeshStandardMaterial({ color: 0x625242 });
  // the atlas terrain is unlit. add a short soft contact shadow fitted to its slope.
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = 48;
  const c = canvas.getContext("2d");
  const shade = c.createRadialGradient(24, 24, 0, 24, 24, 24);
  shade.addColorStop(0, "#151811aa");
  shade.addColorStop(0.45, "#1b1b1540");
  shade.addColorStop(1, "#17171200");
  c.fillStyle = shade;
  c.fillRect(0, 0, 48, 48);
  const shadow = new T.MeshBasicMaterial({
    map: new T.CanvasTexture(canvas),
    transparent: true,
    depthWrite: false,
  });
  return {
    leaf,
    wood,
    shadow,
    spruce: sprays("spruce"),
    grove: sprays("spruce", 40),
    bush: sprays("bush"),
    grass: tussock(),
    straw,
    trunk: new T.CylinderGeometry(0.003, 0.013, 1, 6).translate(0, 0.5, 0),
    patch: new T.PlaneGeometry(1, 1).rotateX(-Math.PI / 2),
  };
}

// split long ways so only the current stretches of both highways need instances.
function highwayCells(data) {
  const cells = new Map();
  for (const [name, width, layer, oneway, line] of data.roads) {
    if (layer || !oneway || (name !== "Trans-Canada Highway" && name !== "Highway 1A")) continue;
    for (let k = 2; k < line.length; k += 2) {
      const x = line[k - 2],
        z = line[k - 1],
        dx = line[k] - x,
        dz = line[k + 1] - z;
      const length = Math.hypot(dx, dz);
      if (length < 0.5 || Math.max(z, line[k + 1]) < 14300) continue;
      const n = Math.ceil(length / 70);
      for (let i = 0; i < n; i++) {
        const u = x + (dx * (i + 0.5)) / n,
          v = z + (dz * (i + 0.5)) / n;
        const row = Math.floor(u / 236),
          col = Math.floor(v / 236);
        const id = row * 4096 + col;
        if (!cells.has(id))
          cells.set(id, {
            id,
            x: (row + 0.5) * 236,
            z: (col + 0.5) * 236,
            segments: [],
          });
        cells
          .get(id)
          .segments.push({ x: u, z: v, dx: dx / length, dz: dz / length, width, length: length / n });
      }
    }
  }
  return cells.values();
}

export function prairie({ scene, data, roads, height }) {
  const cells = Array.from(highwayCells(data));
  const up = new T.Vector3(0, 1, 0),
    slope = new T.Vector3();
  const dummy = new T.Object3D(),
    tone = new T.Color();
  let kit,
    previousX = Infinity,
    previousZ = Infinity;

  function build(cell) {
    kit ??= materials();
    const random = stream(cell.id);
    const items = { spruce: [], bush: [], grass: [], trunk: [], patch: [] };
    function plant(kind, x, z, h, width, colour) {
      const nearest = roads.nearest(x, z);
      if (nearest.distance < nearest.width / 2 + width * 0.58 + 0.75) return;
      const y = height(x, z) - 0.22;
      dummy.position.set(x, y - h * 0.09, z);
      slope.set(height(x - 1, z) - height(x + 1, z), 2, height(x, z - 1) - height(x, z + 1)).normalize();
      if (kind === "grass") {
        dummy.quaternion.setFromUnitVectors(up, slope);
        dummy.rotateY(random() * 6.28);
      } else dummy.rotation.set(0, random() * 6.28, 0);
      dummy.scale.set(width, h, width);
      dummy.updateMatrix();
      items[kind].push([dummy.matrix.clone(), colour]);
      if (kind === "spruce") {
        dummy.scale.setScalar(h);
        dummy.updateMatrix();
        items.trunk.push([dummy.matrix.clone()]);
      }
      const size = width * (kind === "spruce" ? 0.68 : kind === "grass" ? 0.88 : 1.32);
      dummy.position.y = y + 0.043;
      dummy.quaternion.setFromUnitVectors(up, slope);
      dummy.scale.set(size, 1, size);
      dummy.updateMatrix();
      items.patch.push([dummy.matrix.clone()]);
    }
    for (const { x, z, dx, dz, width, length } of cell.segments) {
      // the right-hand verge faces outward on each carriageway. keep the median open.
      function scatter(kind, along, gap, size, span, colours) {
        const q = gap + width / 2;
        plant(
          kind,
          x + dx * along - dz * q,
          z + dz * along + dx * q,
          size,
          span,
          colours[Math.floor(random() * colours.length)],
        );
      }
      for (let d = random() * 1.1; d < length; d += 1.1) {
        const offset = d - length / 2;
        const patch = 0.63 + 0.17 * Math.sin((z + offset) * 0.17);
        scatter(
          "grass",
          offset,
          2.7 + random() * 2,
          patch * (0.66 + random()),
          2.8,
          [0xceab69, 0xc0a96e, 0xc6b881, 0xa3a565],
        );
        scatter(
          "grass",
          offset,
          6.1 + random() * 3,
          0.48 + random() * 0.52,
          4.8,
          [0x989c52, 0xa39c58, 0xb6a966],
        );
      }
      for (let d = random() * 19; d < length; d += 19) {
        const offset = d - length / 2,
          depth = 9 + random() * 16;
        for (let i = 0; i < 7; i++) {
          const size = 0.75 + random() * 1.32;
          scatter(
            "bush",
            offset + random() * 10 - 5,
            depth + random() * 4,
            size,
            size * 1.7,
            [0x738345, 0x899645, 0xb29846, 0x959448],
          );
        }
      }
      for (let d = random() * 52; d < length; d += 52) {
        const depth = 14 + random() ** 1.4 * 112;
        const scale = 8 + random() * 8;
        for (let i = 0; i < 14; i++) {
          const size = scale * (0.48 + random() * 0.66);
          scatter(
            "spruce",
            d - length / 2 + random() * 35 - 18,
            depth + random() * 19,
            size,
            size * (0.9 + random() * 0.34),
            [0x426350, 0x3e6044, 0x547353, 0x667d4f],
          );
        }
      }
    }
    cell.meshes = [];
    for (const [kind, rows] of Object.entries(items)) {
      if (!rows.length) continue;
      const mat = { patch: kit.shadow, trunk: kit.wood, grass: kit.straw }[kind] ?? kit.leaf;
      const mesh = new T.InstancedMesh(kit[kind], mat, rows.length);
      mesh.name = kind;
      mesh.castShadow = kind === "spruce" || kind === "trunk" || kind === "bush";
      mesh.receiveShadow = kind !== "patch";
      rows.forEach(([matrix, colour], i) => {
        mesh.setMatrixAt(i, matrix);
        if (colour) mesh.setColorAt(i, tone.setHex(colour));
      });
      scene.add(mesh);
      cell.meshes.push(mesh);
    }
  }
  function release(cell) {
    for (const mesh of cell.meshes) {
      scene.remove(mesh);
      mesh.dispose();
    }
    cell.meshes = null;
  }
  return {
    update(p, flight, hour, weather) {
      if (kit) {
        kit.leaf.color.setHex(weather === "snow" ? 0xc5d4e3 : 0xffffff);
        kit.straw.color.setHex(weather === "snow" ? 0xa7b4c2 : 0xffffff);
      }
      if (flight) {
        if (previousX !== Infinity) for (const cell of cells) if (cell.meshes) release(cell);
        previousX = Infinity;
        return;
      }
      if (Math.hypot(p.x - previousX, p.z - previousZ) < 28) return;
      previousX = p.x;
      previousZ = p.z;
      for (const cell of cells) {
        const distance = Math.hypot(p.x - cell.x, p.z - cell.z);
        if (distance < 925 && !cell.meshes) build(cell);
        if (!cell.meshes) continue;
        if (distance > 1130) release(cell);
        else
          for (const mesh of cell.meshes) {
            if (mesh.name === "spruce") mesh.geometry = distance < 410 ? kit.spruce : kit.grove;
            mesh.visible = distance < ({ grass: 325, bush: 525, patch: 405 }[mesh.name] ?? 925);
          }
      }
    },
    dispose() {
      for (const cell of cells) if (cell.meshes) release(cell);
      if (kit) {
        kit.leaf.map.dispose();
        kit.shadow.map.dispose();
        for (const resource of Object.values(kit)) resource.dispose();
      }
    },
  };
}
