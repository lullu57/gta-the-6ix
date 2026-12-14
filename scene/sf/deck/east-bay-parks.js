import * as T from "./three.js";

const landmarks = [
  ["Oakland City Hall", -1256.7, -10956.9],
  ["Sather Gate", -8462.7, -12110.2],
  ["Sproul Hall", -8390.9, -12171.3],
  ["MLK Student Union", -8335.7, -12094.4],
  ["Wheeler Hall", -8581.2, -12140.3],
  ["Doe Library", -8678.3, -12111.5],
];

// index the survey once. the same paths appear in the street map and underfoot,
// without adding pedestrian paths to the driving graph.
export function parks(detail, tile, size, height) {
  const features = [];
  function register(kind, path, width = 0, mapOnly = false) {
    let x0 = Infinity,
      x1 = -Infinity,
      z0 = Infinity,
      z1 = -Infinity;
    for (let i = 0; i < path.length; i += 2) {
      x0 = Math.min(x0, path[i] - width);
      x1 = Math.max(x1, path[i] + width);
      z0 = Math.min(z0, path[i + 1] - width);
      z1 = Math.max(z1, path[i + 1] + width);
    }
    const feature = { kind, path, width, x0, x1, z0, z1 };
    features.push(feature);
    if (mapOnly) return feature;
    for (let x = Math.floor(x0 / size); x <= Math.floor(x1 / size); x++)
      for (let z = Math.floor(z0 / size); z <= Math.floor(z1 / size); z++)
        (tile(x * size, z * size).park ??= []).push(feature);
  }
  const shoreline = register("lake", detail.lake, 0, true);
  for (const lawn of detail.lawns) register("grass", lawn);
  // the campus mesh supplies the actual brick paving through sather gate.
  register("path", [-8298.5, -12137.5, -8462.7, -12110.2, -8498, -12104], 8, true);
  for (const [width, line] of detail.paths) register("path", line, width);
  const ground = { lake: "#1c5467", grass: "#527041", path: "#a79e8b" };
  const chart = { lake: "#174867", grass: "#22483f", path: "#9eb6a2" };
  function draw(ctx, list, colors) {
    ctx.lineJoin = ctx.lineCap = "round";
    for (const { kind, path, width } of list) {
      ctx.beginPath();
      for (let i = 0; i < path.length; i += 2) ctx.lineTo(-path[i + 1], path[i]);
      if (kind === "path") {
        ctx.lineWidth = width;
        ctx.strokeStyle = colors.path;
        ctx.stroke();
      } else {
        ctx.closePath();
        ctx.fillStyle = colors[kind];
        ctx.fill();
        if (kind === "lake") {
          ctx.lineWidth = 2.2;
          ctx.strokeStyle = colors.path;
          ctx.stroke();
        }
      }
    }
  }
  function drawMap(ctx, north, west, w, h, scale, labels) {
    const visible = features.filter(
      ({ x0, x1, z0, z1, width }) =>
        x1 >= north && x0 <= north + h && z0 <= west && z1 >= west - w && (!width || scale >= 0.32),
    );
    if (!visible.length) return;
    ctx.save();
    ctx.setTransform(scale, 0, 0, scale, west * scale, -north * scale);
    draw(ctx, visible, chart);
    if (scale >= 0.7) {
      for (const [name, x, z] of landmarks)
        labels.push({ name, x, z, angle: 0, length: 150, priority: 5000 });
    }
    if (scale > 0.26) {
      for (const [x, z, span, depth, , angle, style] of detail.lots) {
        if (x < north - 150 || x > north + h + 150 || z > west + 150 || z < west - w - 150) continue;
        ctx.save();
        ctx.translate(-z, x);
        ctx.rotate(angle + Math.PI / 2);
        ctx.fillStyle = style ? "#52687975" : "#ad936c";
        ctx.fillRect(-span / 2, -depth / 2, span, depth);
        ctx.restore();
      }
    }
    ctx.restore();
  }
  function surface(north, west, span, scale, items, offset) {
    const canvas = document.createElement("canvas");
    canvas.width = canvas.height = span * scale;
    const ctx = canvas.getContext("2d");
    ctx.setTransform(scale, 0, 0, scale, west * scale, -north * scale);
    draw(ctx, items, ground);
    const map = new T.CanvasTexture(canvas);
    map.colorSpace = T.SRGBColorSpace;
    map.anisotropy = 4;
    // keep the exact 40 m spacing and diagonal of the elevation grid.
    const divisions = span / 40;
    const geometry = new T.PlaneGeometry(span, span, divisions, divisions);
    const positions = geometry.getAttribute("position");
    for (let row = 0; row <= divisions; row++)
      for (let col = 0; col <= divisions; col++) {
        const x = north + row * 40,
          z = west - col * 40;
        positions.setXYZ(row * (divisions + 1) + col, x, height(x, z) + offset, z);
      }
    geometry.computeVertexNormals();
    const mesh = new T.Mesh(geometry, new T.MeshStandardMaterial({ map, alphaTest: 0.4 }));
    mesh.receiveShadow = true;
    return mesh;
  }
  // draw the lake in a single patch so its colour is continuous all the
  // way across the water even as the closer land tiles stream in and out.
  let lake;
  return {
    drawMap,
    patch: (b) => surface(b.x - size / 2, b.z + size / 2, size, 3, b.park, 0.025),
    update(scene, p, flight) {
      const near = Math.hypot(p.x + 1116, p.z + 12314) < (flight ? 4400 : 1850);
      if (near && !lake) {
        lake = surface(-1920, -11600, 1600, 1, [shoreline], -0.08);
        scene.add(lake);
      }
      if (lake) lake.visible = near;
    },
    dispose() {
      if (!lake) return;
      lake.removeFromParent();
      lake.geometry.dispose();
      lake.material.map.dispose();
      lake.material.dispose();
    },
  };
}

// draped strings between shoreline standards trace the necklace of lights.
export function necklace({ add, lamp }, ring, height) {
  const shore = [];
  for (let i = 0; i < ring.length; i += 2) shore.push(new T.Vector3(ring[i], 0, ring[i + 1]));
  shore.push(shore[0]);
  const length = [0];
  for (let i = 1; i < shore.length; i++) length.push(length[i - 1] + shore[i - 1].distanceTo(shore[i]));
  let edge = 1,
    last;
  const up = new T.Vector3(0, 1, 0);
  for (let i = 0; i <= 176; i++) {
    const s = (i / 176) * length.at(-1);
    while (length[edge] < s) edge++;
    const t = (s - length[edge - 1]) / (length[edge] - length[edge - 1]);
    const foot = shore[edge - 1].clone().lerp(shore[edge], t);
    foot.y = height(foot.x, foot.z) - 0.3;
    const top = foot.clone().addScaledVector(up, 5.8);
    if (last) {
      add(foot, top, 0.17, 0.17, 0x384540);
      add(foot, foot.clone().addScaledVector(up, 1.2), 0.41, 0.41, 0x606e64);
      lamp(top, top.clone().addScaledVector(up, 0.55), 0.46, 0.46);
      let prev = last;
      for (let j = 1; j <= 24; j++) {
        const f = j / 24;
        const p = last
          .clone()
          .lerp(top, f)
          .addScaledVector(up, -4.8 * f * (1 - f));
        if (j % 4 === 0) {
          add(prev, p, 0.046, 0.046, 0x384540);
          prev = p;
        }
        if (j < 24) lamp(p, p.clone().addScaledVector(up, -0.16), 0.15, 0.15);
      }
    }
    last = top;
  }
}
