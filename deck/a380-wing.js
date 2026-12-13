import * as T from "./three.js";
import { add, consolidate, foil, hull, skin, strut } from "./airliner-mesh.js";
import { emiratesCalligraphy } from "./airliner-middle-east.js";
import { mobile } from "./mobile.js";
import { canvasMap } from "./surfaces.js";

// approximated from airbus a380 airport planning 2-2-0, sheets 1 and 2.
// half-span station, leading and trailing distances aft of the nose, height and section thickness in metres.
export const stations = [
  [0, 16.2, 36, 3.66, 2.65],
  [3.57, 19.24, 36.96, 4.02, 2.39],
  [4.45, 19.97, 37.2, 4.1, 2.27],
  [9.36, 24.05, 38.52, 4.58, 1.74],
  [11.5, 25.82, 39.09, 4.79, 1.56],
  [14.15, 28.01, 40.16, 5.04, 1.42],
  [14.8, 28.5, 40.42, 5.1, 1.38],
  [17.65, 30.6, 41.57, 5.38, 1.25],
  [21.87, 33.73, 43.27, 5.79, 1.06],
  [25.7, 36.57, 44.81, 6.15, 0.92],
  [26.3, 37.01, 45.07, 6.21, 0.89],
  [30.5, 40.1, 46.9, 6.64, 0.74],
  [34.5, 43.05, 48.64, 7.02, 0.59],
  [38.3, 45.85, 50.29, 7.38, 0.44],
  [39, 46.62, 50.6, 7.44, 0.395],
  [39.45, 47.52, 50.79, 7.48, 0.31],
  [39.75, 49.02, 50.95, 7.51, 0.21],
  [39.83, 49.24, 50.95, 7.52, 0.17],
];
const tip = stations.at(-1)[0];
const hinge = 0.774;

export function wingMap() {
  const scale = mobile ? 0.5 : 1;
  return canvasMap(2048 * scale, 768 * scale, (c) => {
    c.scale((2048 * scale) / tip, 768 * scale);
    const surface = c.createLinearGradient(0, 0, 0, 1);
    for (const [t, color] of [
      [0, "#667888"],
      [0.031, "#eff3f6"],
      [0.074, "#aab8c2"],
      [0.079, "#f8fbfd"],
      [0.148, "#dfe6ea"],
      [0.16, "#c6ced5"],
      [0.38, "#b8c3cb"],
      [0.605, "#c5cdd3"],
      [0.61, "#e7ebee"],
      [0.77, "#d4dbe2"],
      [0.78, "#fafcfd"],
      [1, "#bcc6cf"],
    ])
      surface.addColorStop(t, color);
    c.fillStyle = surface;
    c.fillRect(0, 0, tip, 1);
    // metal slats, spoiler panels and three independently hinged trailing sections.
    c.fillStyle = "#445263b0";
    for (const t of [0.08, 0.157, 0.607, hinge, 0.957]) c.fillRect(3, t, tip - 3, 0.005);
    for (const x of [5.3, 8.1, 11.5, 14.15, 17.65, 20.2, 23.1, 26.3, 30.5, 34.5, 38.3]) {
      c.fillRect(x, 0.018, 0.039, 0.141);
      c.fillRect(x, 0.61, 0.06, 0.158);
      c.fillRect(x + 0.16, 0.617, 0.38, 0.014);
    }
    for (const x of [4.45, 11.5, 17.65, 26.3, 30.5, 34.5, 38.3]) c.fillRect(x, hinge, 0.063, 1 - hinge);
    c.fillStyle = "#4b5f7840";
    for (let x = 4; x < tip; x += 1.35) {
      c.fillRect(x, 0.159, 0.024, 0.45);
      for (let t = 0.17; t < 0.61; t += 0.018) c.fillRect(x + 0.06, t, 0.021, 0.003);
    }
    c.fillStyle = "#35414c";
    for (const t of [0.193, 0.57]) c.fillRect(3, t, 24.4, 0.004);
    c.fillRect(27.4, 0.193, 0.04, 0.381);
    const root = c.createLinearGradient(3, 0, 7.8, 0);
    root.addColorStop(0, "#2533477d");
    root.addColorStop(1, "#25334700");
    c.fillStyle = root;
    c.fillRect(0, 0, 8, 1);
  });
}

// the outside of each fence carries white calligraphy. the flag faces the cabin.
export function fenceMap() {
  return canvasMap(512, 256, (c) => {
    c.fillStyle = "#da1026";
    c.fillRect(0, 0, 512, 256);
    emiratesCalligraphy(c, 123, 70, 126, 90, "#ffffff");
    for (const [index, color] of ["#008549", "#ffffff", "#12161c"].entries()) {
      c.fillStyle = color;
      c.beginPath();
      c.moveTo(300, 5 + index * 49);
      c.quadraticCurveTo(378, 56 + index * 53, 520, 35 + index * 60);
      c.lineTo(520, 96 + index * 60);
      c.quadraticCurveTo(378, 110 + index * 53, 300, 55 + index * 49);
      c.closePath();
      c.fill();
    }
  });
}

function fence(wing, side, spec, material) {
  const x = spec.span / 2;
  // each section spans the forward and aft edges, above and below the main wing.
  const rows = [
    [6.35, 50.65, 51.39],
    [7.49, 49, 51.68],
    [7.66, 49.1, 51.72],
    [8.87, 50.13, 52.07],
  ];
  for (const face of [-1, 1]) {
    const outer = face === 1;
    add(
      wing,
      skin(
        3,
        2,
        (s, t) => {
          const [y, front, back] = rows[Math.round(s * 3)];
          const z = front + t * (back - front);
          const u = outer ? (side === 1 ? 1 - t : t) : 1 + t;
          return [
            side * (x - (outer ? 0 : 0.085)),
            y,
            z - spec.length / 2,
            0.008 + 0.492 * u,
            0.99 - 0.98 * s,
          ];
        },
        side * face < 0,
      ),
      material,
    );
  }
}

// the engines and their pylons stay rigid. outboard of the last engine, aerodynamic
// loading gradually bows the wing, including the ailerons, tip lights and fence.
function flexTarget(model, wing) {
  const outer = model.spec.engines.at(-1).x;
  model.flex ??= [];
  wing.traverse((node) => {
    if (!node.isMesh) return;
    const geometry = node.geometry;
    const positions = geometry.attributes.position;
    const delta = new Float32Array(positions.count * 3);
    const origin = node.position.x + node.parent.position.x;
    let bends = false;
    for (let i = 0; i < positions.count; i++) {
      const x = Math.abs(origin + positions.getX(i));
      if (x <= outer) continue;
      delta[i * 3 + 1] = 1.28 * ((x - outer) / (tip - outer)) ** 2;
      bends = true;
    }
    if (!bends) return;
    geometry.morphTargetsRelative = true;
    geometry.morphAttributes.position = [new T.Float32BufferAttribute(delta, 3)];
    node.updateMorphTargets();
    model.flex.push(node.morphTargetInfluences);
  });
}

export function a380Wing(model, side) {
  const { spec, plane, low, controls, m } = model;
  const wing = low ? plane : new T.Object3D();
  if (!low) plane.add(wing);
  const point = ([x, front, back, y, thickness], t, sign) => {
    const chord = back - front;
    const twist = (x / tip - 0.6) * 0.066;
    const camber = chord * t * (0.063 * (1 - t) + twist);
    return new T.Vector3(
      side * x,
      y + camber + thickness * foil(t) * sign,
      front + chord * t - spec.length / 2,
    );
  };
  function panel(rows, start, end, type) {
    const pivot = type ? new T.Object3D() : wing;
    if (type) {
      pivot.position.copy(point(rows[0], start, 0));
      const axis = point(rows.at(-1), start, 0).sub(pivot.position).normalize().multiplyScalar(side);
      controls.push({ pivot, axis, type, side });
      wing.add(pivot);
    }
    const at = (v, t, sign) => {
      const row = rows[Math.round(v * (rows.length - 1))];
      const p = point(row, t, sign).sub(pivot.position);
      return [p.x, p.y, p.z, row[0] / tip, t];
    };
    for (const sign of [1, -1]) {
      add(
        pivot,
        skin(
          low ? 6 : 16,
          rows.length - 1,
          (u, v) => at(v, start + (end - start) * (0.5 - 0.5 * Math.cos(u * Math.PI)), sign),
          side * sign < 0,
        ),
        m.mainWing,
      );
    }
    if (low) return;
    // close both sides of each hinge so deflected flaps reveal a solid spar.
    add(
      pivot,
      skin(1, rows.length - 1, (u, v) => at(v, type ? start : end, 2 * u - 1), side > 0 !== !!type),
      m.mainWing,
    );
    if (type) {
      for (const v of [0, 1])
        add(
          pivot,
          skin(4, 1, (u, k) => at(v, start + (end - start) * u, 1 - 2 * k), (v === 0) !== side < 0),
          m.mainWing,
        );
      consolidate(pivot);
    }
  }
  panel(stations, 0, low ? 1 : hinge);
  if (!low) {
    const breaks = [0, 11.5, 17.65, 26.3, 30.5, 34.5, tip];
    for (let i = 1; i < breaks.length; i++) {
      const part = stations.filter(([x]) => x >= breaks[i - 1] && x <= breaks[i]);
      panel(part, hinge, 1, breaks[i] <= 26.3 ? "flap" : "aileron");
    }
    // the track fairings protrude past the trailing edge, especially on the outer flaps.
    for (const [x, aft] of [
      [9.36, 39.6],
      [13.49, 41],
      [17.65, 43.85],
      [21.87, 45.5],
      [25.97, 46.8],
    ]) {
      const f = aft - spec.length / 2;
      const y = spec.wing[1] + (x * spec.wing[6]) / tip - 0.21;
      const stations = [
        [f - 6.55, 0.025, y, y + 0.05, y - 0.03],
        [f - 4.3, 0.375, y - 0.18, y + 0.23, y - 0.61],
        [f - 2.1, 0.44, y - 0.14, y + 0.19, y - 0.58],
        [f - 0.64, 0.21, y - 0.04, y + 0.085, y - 0.23],
        [f, 0.038, y, y + 0.042, y - 0.05],
      ];
      add(wing, hull(stations, 14), m.white, side * x);
    }
    const z = 49.12 - spec.length / 2;
    const color = side > 0 ? 0x1ad77b : 0xff1a23;
    const light = new T.MeshStandardMaterial({ color, emissive: color, emissiveIntensity: 1.5 });
    strut(wing, [side * 39.74, 7.5, z], [side * 39.74, 7.5, z + 0.32], 0.115, light);
  }
  fence(wing, side, spec, m.fence);
  if (!low) {
    consolidate(wing);
    flexTarget(model, wing);
  }
}

export function a380Outline(spec, side) {
  const points = (i) => stations.map((row) => [side * row[0], row[i] - spec.length / 2]);
  return points(1).concat(points(2).reverse());
}
