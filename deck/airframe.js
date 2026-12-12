import * as T from "./three.js";
import { canvasMap } from "./surfaces.js";

const tau = 2 * Math.PI;
const red = "#e62c13",
  white = "#f4f7fb",
  ink = "#13273d";
const paint = (color, props) =>
  new T.MeshStandardMaterial({
    color,
    metalness: 0.22,
    roughness: 0.31,
    envMapIntensity: 1.35,
    ...props,
  });

// loft a regular grid with independent paint coordinates for every curved panel.
function skin(rows, cols, point, reverse = false) {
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

// stations run nose to tail, with independent upper and lower radii.
function hull(stations) {
  return skin(stations.length - 1, 48, (s, t) => {
    const [z, r, mid, top, bottom] = stations[Math.round(s * (stations.length - 1))];
    const h = Math.cos(t * tau);
    return [
      r * Math.sin(t * tau),
      mid + h * (h > 0 ? top - mid : mid - bottom),
      z,
      (z - stations[0][0]) / (stations.at(-1)[0] - stations[0][0]),
      t,
    ];
  });
}
function stripe(ctx, colour, points) {
  ctx.fillStyle = colour;
  ctx.beginPath();
  for (const [x, y] of points) ctx.lineTo(x, y);
  ctx.closePath();
  ctx.fill();
}

function livery() {
  return canvasMap(2048, 1024, (c, w, h) => {
    c.fillStyle = white;
    c.fillRect(0, 0, w, h);
    for (const side of [1, -1]) {
      c.save();
      if (side < 0) {
        c.translate(0, h);
        c.scale(1, -1);
      }
      stripe(c, red, [
        [0, 300],
        [790, 319],
        [1220, 261],
        [w, 38],
        [w, 233],
        [1170, 335],
        [280, 364],
        [0, 349],
      ]);
      stripe(c, ink, [
        [0, 361],
        [920, 361],
        [w, 254],
        [w, 300],
        [770, 381],
        [0, 384],
      ]);
      stripe(c, "#f87223", [
        [800, 306],
        [1210, 249],
        [w, 0],
        [w, 21],
        [1210, 255],
      ]);
      c.fillStyle = ink;
      c.textAlign = "center";
      c.font = "italic bold 72px Arial";
      c.translate(1160, 214);
      if (side === 1) c.scale(-1, 1);
      c.fillText("C-GXTO", 0, 0);
      c.restore();
    }
    c.fillStyle = "#627287";
    c.fillRect(39, 0, 3, h);
    c.fillRect(318, 0, 2, h);
    c.fillStyle = ink;
    c.fillRect(0, 0, 382, 72);
    c.fillRect(0, h - 72, 382, 72);
  });
}

function wingPaint(side, tail) {
  return canvasMap(1536, 512, (c, w, h) => {
    c.fillStyle = white;
    c.fillRect(0, 0, w, h);
    c.fillStyle = "#9aa5ae";
    const pitch = tail ? 370 : 197;
    for (let x = 85; x < w; x += pitch) {
      c.fillRect(x, 12, 1, h - 12);
      for (let y = 20; y < h; y += 16) c.fillRect(x + 4, y, 2, 2);
    }
    c.fillRect(0, 66, w, 1);
    c.fillStyle = "#313d4a";
    c.fillRect(0, 379, w, 5);
    stripe(c, red, [
      [w * 0.77, 0],
      [w, 0],
      [w, h],
      [w * 0.87, h],
    ]);
    stripe(c, ink, [
      [w * 0.72, 0],
      [w * 0.75, 0],
      [w * 0.85, h],
      [w * 0.82, h],
    ]);
    stripe(c, "#ff7220", [
      [w * 0.68, 0],
      [w * 0.7, 0],
      [w * 0.8, h],
      [w * 0.79, h],
    ]);
    if (tail) return;
    c.fillStyle = ink;
    c.fillRect(97, 225, 90, h - 225);
    c.fillStyle = "#8b9bab";
    c.beginPath();
    c.arc(306, 146, 17, 0, tau);
    c.fill();
    c.fillStyle = "#465365";
    c.fillRect(295, 142, 22, 8);
    c.fillRect(870, 380, 4, h - 380);
    if (side < 0) {
      c.save();
      c.translate(820, 279);
      c.scale(-1, 1);
      c.font = "bold italic 139px Arial";
      c.fillStyle = ink;
      c.textAlign = "center";
      c.fillText("C-GXTO", 0, 0);
      c.restore();
    }
  });
}

function finPaint(side) {
  return canvasMap(512, 512, (c, w, h) => {
    c.fillStyle = red;
    c.fillRect(0, 0, w, h);
    stripe(c, white, [
      [0, 438],
      [w, 294],
      [w, h],
      [0, h],
    ]);
    stripe(c, ink, [
      [0, 406],
      [w, 252],
      [w, 270],
      [0, 422],
    ]);
    c.fillStyle = white;
    c.fillRect(0, 35, w, 17);
    c.fillStyle = "#901608";
    c.fillRect(370, 0, 3, h);
    c.translate(215, 213);
    c.transform(1, 0.06, side * 0.22, 1, 0, 0);
    stripe(c, white, [
      [0, -100],
      [18, -67],
      [35, -76],
      [28, -18],
      [59, -51],
      [65, -35],
      [97, -38],
      [88, -8],
      [103, -3],
      [51, 36],
      [58, 53],
      [4, 47],
      [5, 83],
      [-5, 83],
      [-4, 47],
      [-58, 53],
      [-51, 36],
      [-103, -3],
      [-88, -8],
      [-97, -38],
      [-65, -35],
      [-59, -51],
      [-28, -18],
      [-35, -76],
      [-18, -67],
    ]);
  });
}

// the rounded leading edge transitions to a fine trailing edge. split the rear
// quarter of each main wing so the ailerons and flaps rotate around their spars.
function foil(t) {
  return Math.sqrt(t) * (1 - t) * (1.5 - 0.67 * t);
}

function add(parent, geometry, material, x = 0, y = 0, z = 0) {
  const part = new T.Mesh(geometry, material);
  part.position.set(x, y, z);
  part.receiveShadow = true;
  parent.add(part);
  return part;
}

function strut(group, from, to, radius, material, end = radius) {
  const a = new T.Vector3(...from),
    b = new T.Vector3(...to);
  const mesh = add(group, new T.CylinderGeometry(end, radius, a.distanceTo(b), 12), material);
  mesh.position.lerpVectors(a, b, 0.5);
  mesh.quaternion.setFromUnitVectors(new T.Vector3(0, 1, 0), b.sub(a).normalize());
  return mesh;
}

// combine static pieces sharing a finish, preserving moving groups.
function consolidate(group) {
  const batches = new Map();
  for (const part of group.children) {
    if (!part.isMesh) continue;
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

function wings(group, side, controls) {
  for (const tail of [false, true]) {
    const mat = paint(0xffffff, { map: wingPaint(side, tail) });
    const length = tail ? 1.89 : 5.54;
    const height = tail ? 1.47 : 0.96;
    const root = tail ? 3.32 : -0.91;
    const sweep = tail ? 0.56 : 0.59;
    const rise = tail ? 0.09 : 0.39;
    const chord = tail ? 1.27 : 1.88;
    const taper = tail ? 0.53 : 0.76;
    const hinge = 0.745;
    function panel(a, b, start, end, control) {
      const mid = (a + b) / 2;
      const pivot = control ? new T.Object3D() : group;
      if (control) {
        pivot.position.set(
          side * length * mid,
          height + rise * mid,
          root + sweep * mid + hinge * (chord - taper * mid),
        );
        group.add(pivot);
        controls.push({ pivot, side, control });
      }
      for (const sign of [1, -1]) {
        const geo = skin(
          8,
          24,
          (v, u) => {
            const s = a + u * (b - a);
            const t = start + ((end - start) * (1 - Math.cos(v * Math.PI))) / 2;
            const size = chord - taper * s;
            const thickness = (tail ? 0.079 : 0.115) * foil(t) * sign;
            const lift = size * (thickness + 0.044 * t * (1 - t));
            return [
              side * length * s - pivot.position.x,
              height + rise * s + lift - pivot.position.y,
              root + sweep * s + size * t - pivot.position.z,
              s,
              t,
            ];
          },
          side * sign < 0,
        );
        add(pivot, geo, mat);
      }
      if (control) consolidate(pivot);
    }
    if (tail) {
      panel(0, 1, 0, 0.743);
      panel(0, 1, 0.749, 1, "elevator");
    } else {
      panel(0, 1, 0, 0.743);
      panel(0, 0.565, 0.749, 1, "flap");
      panel(0.569, 0.984, 0.749, 1, "aileron");
      panel(0.984, 1, 0.743, 1);
    }
    // close the section at the swept tip.
    add(
      group,
      skin(
        24,
        1,
        (t, k) => {
          const size = chord - taper;
          return [
            side * length,
            height + rise + size * ((tail ? 0.079 : 0.115) * foil(t) * (1 - 2 * k) + 0.044 * t * (1 - t)),
            root + sweep + size * t,
            1,
            t,
          ];
        },
        side < 0,
      ),
      mat,
    );
  }
  const fin = paint(0xffffff, { map: finPaint(side) });
  add(
    group,
    skin(
      12,
      32,
      (s, t) => {
        const width = 0.11 * (1 - 0.72 * s) * foil(t) * 2;
        return [
          side * width,
          1.48 + 1.7 * s,
          2.81 + 1.24 * Math.pow(s, 0.64) + (1.76 - 1.08 * s) * t,
          t,
          1 - s,
        ];
      },
      side < 0,
    ),
    fin,
  );
}

function shadowMap() {
  const map = canvasMap(768, 576, (c, w, h) => {
    c.translate(w / 2, h * 0.43);
    c.scale(54, 54);
    c.filter = "blur(5px)";
    stripe(c, "#000", [
      [-5.6, -0.19],
      [-0.7, -0.85],
      [-0.32, -2.85],
      [0.32, -2.85],
      [0.7, -0.85],
      [5.6, -0.19],
      [5.6, 0.83],
      [0.63, 0.96],
      [0.19, 3.48],
      [1.9, 3.88],
      [1.9, 4.62],
      [-1.9, 4.62],
      [-1.9, 3.88],
      [-0.19, 3.48],
      [-0.63, 0.96],
      [-5.6, 0.83],
    ]);
  });
  map.flipY = true;
  return map;
}

export function makeAirframe(scene) {
  const plane = new T.Object3D();
  const controls = [],
    wheels = [];
  const whitePaint = paint(white),
    redPaint = paint(red),
    trim = paint(ink);
  const steel = paint(0xb8c2c7, { metalness: 0.72, roughness: 0.22 });
  const rubber = paint(0x131920, { metalness: 0, roughness: 0.83 });
  const glass = paint(0x1b3d58, { metalness: 0.61, roughness: 0.12, envMapIntensity: 1.46 });
  const cabin = new T.Object3D();
  plane.add(cabin);
  const body = add(
    plane,
    hull([
      [-2.87, 0.18, 1.28, 1.46, 1.08],
      [-2.84, 0.33, 1.28, 1.57, 0.96],
      [-2.72, 0.46, 1.28, 1.64, 0.89],
      [-2.49, 0.51, 1.28, 1.68, 0.84],
      [-1.78, 0.56, 1.27, 1.72, 0.74],
      [-1.2, 0.62, 1.29, 1.76, 0.68],
      [-0.54, 0.67, 1.3, 1.76, 0.62],
      [0.25, 0.68, 1.29, 1.75, 0.61],
      [0.98, 0.62, 1.31, 1.74, 0.68],
      [1.64, 0.54, 1.32, 1.74, 0.85],
      [2.45, 0.395, 1.37, 1.74, 1.02],
      [3.42, 0.244, 1.42, 1.7, 1.19],
      [4.22, 0.135, 1.47, 1.62, 1.32],
      [4.61, 0.016, 1.47, 1.51, 1.43],
    ]),
    paint(0xffffff, { map: livery() }),
  );
  add(
    cabin,
    hull([
      [-1.64, 0.21, 1.57, 1.69, 1.49],
      [-1.36, 0.48, 1.61, 1.86, 1.49],
      [-0.85, 0.595, 1.56, 2.19, 1.43],
      [-0.57, 0.641, 1.55, 2.31, 1.41],
      [-0.23, 0.656, 1.55, 2.36, 1.39],
      [0.26, 0.645, 1.56, 2.37, 1.41],
      [0.62, 0.622, 1.57, 2.33, 1.43],
      [0.91, 0.595, 1.58, 2.24, 1.48],
      [1.47, 0.5, 1.61, 1.99, 1.52],
      [1.98, 0.34, 1.61, 1.76, 1.54],
      [2.09, 0.12, 1.61, 1.69, 1.54],
    ]),
    glass,
  );
  for (const [z, r, h] of [
    [-0.57, 0.645, 2.318],
    [0.62, 0.627, 2.34],
  ]) {
    add(
      cabin,
      hull([
        [z - 0.036, r, 1.55, h, 1.41],
        [z + 0.036, r, 1.55, h, 1.41],
      ]),
      whitePaint,
    );
  }
  add(cabin, new T.BoxGeometry(0.092, 0.036, 1.1), whitePaint, 0, 2.36, -0.03);
  strut(cabin, [0, 2.38, 0.32], [0, 2.66, 0.56], 0.024, trim, 0.01);
  add(
    plane,
    hull([
      [-3.32, 0.008, 1.28, 1.288, 1.272],
      [-3.27, 0.102, 1.28, 1.38, 1.18],
      [-3.15, 0.17, 1.28, 1.45, 1.11],
      [-2.93, 0.201, 1.28, 1.48, 1.08],
    ]),
    redPaint,
  );
  for (const side of [-1, 1]) {
    wings(plane, side, controls);
    strut(plane, [0.54 * side, 0.85, 0.28], [1.29 * side, 0.19, 0.52], 0.078, whitePaint, 0.049);
    strut(plane, [0.39 * side, 0.86, -2.18], [0.465 * side, 0.76, -1.85], 0.063, steel);
    strut(plane, [0.22 * side, 1.34, -2.79], [0.36 * side, 1.34, -2.78], 0.092, trim);
    const lamp = paint(side < 0 ? 0xcc1625 : 0x10be91, {
      emissive: side < 0 ? 0xff1524 : 0x12ff98,
      emissiveIntensity: 1.7,
    });
    strut(plane, [5.54 * side, 1.35, -0.2], [5.54 * side, 1.35, 0.05], 0.058, lamp);
  }
  strut(plane, [0, 0.84, -2.2], [0, 0.17, -2.05], 0.057, steel);
  for (const [x, z, r] of [
    [-1.29, 0.52, 0.2],
    [1.29, 0.52, 0.2],
    [0, -2.05, 0.157],
  ]) {
    const wheel = new T.Object3D();
    wheel.position.set(x, r, z);
    wheels.push(wheel);
    plane.add(wheel);
    strut(wheel, [-0.069, 0, 0], [0.069, 0, 0], r, rubber);
    strut(wheel, [-0.073, 0, 0], [0.073, 0, 0], r * 0.54, steel);
    strut(wheel, [-0.074, r * 0.23, 0], [0.074, r * 0.23, 0], r * 0.09, trim);
    // streamlined wheel fairing.
    add(
      plane,
      hull([
        [-0.34, 0.014, 0.04, 0.08, 0],
        [-0.23, 0.102, 0.04, 0.179, -0.04],
        [0, 0.12, 0.055, 0.228, -0.062],
        [0.22, 0.081, 0.06, 0.146, -0.027],
        [0.39, 0.006, 0.077, 0.09, 0.06],
      ]),
      whitePaint,
      x,
      r,
      z,
    );
  }
  const beacon = paint(red, { emissive: 0xff1004 });
  strut(plane, [0, 3.16, 4.39], [0, 3.228, 4.39], 0.043, beacon);

  const cap = skin(32, 1, (t, k) => [0.11 * 0.28 * foil(t) * 2 * (2 * k - 1), 3.18, 4.05 + 0.68 * t, t, 0]);
  add(plane, cap, redPaint);
  const prop = new T.Object3D();
  plane.add(prop);
  prop.position.set(0, 1.28, -2.908);
  for (let i = 0; i < 3; i++) {
    const blade = new T.Object3D();
    blade.rotation.z = (tau * i) / 3;
    prop.add(blade);
    const bladeShape = (a, b) =>
      skin(14, 12, (r, t) => {
        const k = a + r * (b - a);
        const width = 0.027 + 0.049 * Math.sin(k * 2.48);
        const dx = width * Math.cos(t * tau),
          dz = 0.014 * Math.sin(t * tau);
        const twist = 0.67 - 0.48 * k;
        return [
          0.094 * k * k + dx * Math.cos(twist) - dz * Math.sin(twist),
          k,
          dx * Math.sin(twist) + dz * Math.cos(twist),
        ];
      });
    add(blade, bladeShape(0.1, 0.979), trim);
    add(blade, bladeShape(0.979, 1.068), whitePaint);
  }
  const discMap = canvasMap(256, 256, (c) => {
    const g = c.createRadialGradient(128, 128, 0, 128, 128, 127);
    for (const [r, alpha] of [
      [0, 0],
      [0.2, 0.28],
      [0.75, 0.09],
      [0.91, 0.075],
      [0.92, 0.17],
      [0.98, 0.11],
      [1, 0],
    ]) {
      g.addColorStop(r, "rgba(" + (r > 0.91 ? "240,241,235" : "22,27,33") + "," + alpha + ")");
    }
    c.fillStyle = g;
    c.fillRect(0, 0, 256, 256);
  });
  const disc = add(
    plane,
    new T.PlaneGeometry(2.14, 2.14),
    new T.MeshBasicMaterial({
      map: discMap,
      side: T.DoubleSide,
      transparent: true,
      depthWrite: false,
    }),
    0,
    1.28,
    -2.909,
  );
  consolidate(plane);
  consolidate(cabin);
  const shadow = add(
    scene,
    new T.PlaneGeometry(14.2, 10.67).rotateX(-Math.PI / 2),
    new T.MeshBasicMaterial({ map: shadowMap(), transparent: true, depthWrite: false }),
  );
  const contact = add(
    scene,
    new T.PlaneGeometry(4.5, 4.5).rotateX(-Math.PI / 2),
    new T.MeshBasicMaterial({
      map: canvasMap(256, 256, (c) => {
        for (const wheel of wheels) {
          const x = 128 + wheel.position.x * 57,
            z = 128 - (wheel.position.z + 0.76) * 57;
          const dark = c.createRadialGradient(x, z, 0, x, z, 23);
          dark.addColorStop(0, "#000f");
          dark.addColorStop(0.31, "#0008");
          dark.addColorStop(1, "#0000");
          c.fillStyle = dark;
          c.fillRect(x - 23, z - 23, 46, 46);
        }
      }),
      transparent: true,
      depthWrite: false,
    }),
  );
  scene.add(plane);
  plane.visible = shadow.visible = contact.visible = false;
  const pivotOffset = new T.Vector3();
  let time = 0;
  function update(pose, dt, inside) {
    const { x, y, z, heading, bank, pitch, state, speed, throttle } = pose;
    time += dt;
    cabin.visible = !inside;
    plane.visible = true;
    // end the pilot's cowling in front of the instrument panel.
    body.geometry.setDrawRange(0, inside ? 5 * 48 * 6 : Infinity);
    plane.rotation.set(pitch, -heading, -bank, "YXZ");
    pivotOffset.set(0, 1.27, 0).applyQuaternion(plane.quaternion);
    plane.position.set(x, y + 1.27, z).sub(pivotOffset);
    for (const wheel of wheels) wheel.rotation.x -= (speed * dt) / (wheel.position.y * (1 + y * 0.8));
    for (const { pivot, control, side } of controls) {
      pivot.rotation.x =
        control === "aileron"
          ? -side * bank * 0.25
          : control === "elevator"
            ? -pitch * 0.52
            : 0.29 * Math.max(0, 1 - speed / 34);
    }
    beacon.emissiveIntensity = time % 1.1 < 0.11 ? 4 : 0.08;
    if (state !== 5) prop.rotation.z = (prop.rotation.z + dt * (9 + throttle * 138)) % tau;
    prop.visible = state === 5 || throttle < 0.17;
    disc.visible = !prop.visible;
    contact.visible = y < 0.7;
    contact.position.set(x + 0.76 * Math.sin(heading), 0.059, z - 0.76 * Math.cos(heading));
    contact.rotation.y = -heading;
    contact.material.opacity = 0.92 * Math.max(0, 1 - y / 0.7);
    shadow.visible = y < 20;
    if (shadow.visible) {
      shadow.rotation.y = -heading;
      shadow.position.set(x - 1.45 - y * 1.39, 0.063, z + 0.44 + y * 0.41);
      shadow.material.opacity = 0.55 * (1 - y / 20);
    }
  }
  function hide() {
    plane.visible = shadow.visible = contact.visible = false;
  }
  return { plane, update, hide };
}
