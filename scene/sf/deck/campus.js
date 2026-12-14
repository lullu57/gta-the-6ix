// local +z faces the visitor. use the same oriented footprints as the regional
// collision survey, with foundations extending through the sloping campus.
const granite = 0xd8cdb9,
  trim = 0xf5eddb,
  shadow = 0xa49886,
  bronze = 0x376d63,
  patina = 0x73ad97;
const navy = "#003262",
  gold = "#fdb515";

function frame({ face, sign, height }, x, z, angle) {
  const c = Math.cos(angle),
    s = Math.sin(angle),
    floor = height(x, z);
  const at = (u, h, v) => [x + c * u - s * v, floor + h, z + s * u + c * v];
  const grade = (u, v) => {
    const [a, , b] = at(u, 0, v);
    return height(a, b) - floor;
  };
  const ground = (u, h, v) => at(u, grade(u, v) + h, v);
  const panel = (l, r, b, t, v) => [at(l, b, v), at(r, b, v), at(r, t, v), at(l, t, v)];
  function box(u, b, v, w, h, d, color) {
    const l = u - w / 2,
      r = u + w / 2,
      f = v + d / 2,
      k = v - d / 2,
      t = b + h;
    face(...panel(l, r, b, t, f), color);
    face(...panel(r, l, b, t, k), color);
    for (const a of [l, r]) face(at(a, b, k), at(a, b, f), at(a, t, f), at(a, t, k), color);
    face(at(l, t, f), at(r, t, f), at(r, t, k), at(l, t, k), color);
    if (b > 0) face(at(l, b, k), at(r, b, k), at(r, b, f), at(l, b, f), color);
  }
  function lettering(text, u, b, v, width, h, background, ink) {
    sign(...panel(u - width / 2, u + width / 2, b, b + h, v), text, background, ink);
  }
  return { at, grade, ground, panel, box, lettering };
}

function satherGate({ face }, { at, box, lettering }) {
  // four granite piers, globe lanterns and open bronze tracery. the whole
  // central path continues under the arch and over strawberry creek.
  for (const u of [-10, -6, 6, 10]) {
    box(u, -0.6, 0, 1.36, 6.5, 1.36, granite);
    box(u, -0.6, 0, 1.68, 2, 1.68, shadow);
    box(u, 1.35, 0, 1.53, 0.2, 1.53, trim);
    box(u, 4.05, 0, 0.89, 1.34, 1.39, trim);
    box(u, 5.8, 0, 1.66, 0.26, 1.66, trim);
    box(u, 6.06, 0, 1.19, 0.32, 1.19, granite);
    box(u, 6.38, 0, 0.61, 0.24, 0.61, bronze);
    const orb = (i, y, r) => at(u + Math.cos((i * Math.PI) / 4) * r, y, Math.sin((i * Math.PI) / 4) * r);
    for (let i = 0; i < 8; i++)
      for (const [a, r, b, t] of [
        [6.62, 0.22, 7.06, 0.5],
        [7.06, 0.5, 7.51, 0.19],
      ])
        face(orb(i, a, r), orb(i + 1, a, r), orb(i + 1, b, t), orb(i, b, t), 0xfff3cb);
    box(u, 7.5, 0, 0.23, 0.22, 0.23, bronze);
  }
  function ribbon(a, b, y, h, width, color, v = 0.07) {
    face(at(a, y, v), at(b, h, v), at(b, h + width, v), at(a, y + width, v), color);
  }
  for (const side of [-1, 1]) {
    box(8 * side, 4.4, 0, 2.9, 0.48, 0.4, bronze);
    box(8 * side, 4.87, 0, 2.9, 0.13, 0.49, patina);
    for (let i = 0; i < 6; i++) {
      const u = (i * 0.4 + 6.8) * side;
      ribbon(u, u + side * 0.23, 5, 5.32, 0.095, bronze);
      ribbon(u + side * 0.23, u + side * 0.4, 5.32, 5, 0.095, patina);
    }
    for (const d of [4.72, 5.27]) box(d * side, -0.29, 0, 0.14, 5.4, 0.24, bronze);
    for (let i = 0; i < 8; i++) {
      const h = 0.36 + i * 0.55;
      ribbon(side * 4.73, side * 5.25, h, h + 0.55, 0.09, patina);
      ribbon(side * 5.25, side * 4.73, h, h + 0.55, 0.09, bronze);
    }
  }
  const curve = (u) => 6.14 - 0.062 * u * u;
  for (let i = 0; i < 32; i++) {
    const u = -5.3 + (10.6 * i) / 32,
      v = u + 10.6 / 32,
      a = curve(u),
      b = curve(v);
    ribbon(u, v, a, b, 0.16, bronze);
    ribbon(u, v, a + 0.72, b + 0.72, 0.14, patina);
    ribbon(u, v, a + 0.14, b + 0.68, 0.09, patina);
    ribbon(u, v, a + 0.68, b + 0.14, 0.09, bronze);
    face(at(u, a, -0.2), at(v, b, -0.2), at(v, b, 0.2), at(u, a, 0.2), bronze);
  }
  box(0, 6.04, 0, 5.1, 0.57, 0.5, bronze);
  lettering("SATHER GATE", 0, 6.06, 0.27, 4.92, 0.51, "#376d63", "#e4e3bc");
  const star = (i) => {
    const a = (i * Math.PI) / 8,
      r = i % 2 ? 0.42 : 0.86;
    return at(Math.sin(a) * r, 7.37 + r * Math.cos(a), 0.16);
  };
  for (let i = 0; i < 16; i += 2) face(star(i - 1), star(i), star(i + 1), at(0, 7.37, 0.16), patina);
}

// ludwig's fountain, on the west side of the plaza opposite the steps.
function fountain(context) {
  const { face } = context;
  const { at } = frame(context, -8388, -12112.3, 0);
  const ring = (i, y, r) => at(Math.sin((i * Math.PI) / 12) * r, y, Math.cos((i * Math.PI) / 12) * r);
  for (let i = 0; i < 24; i++) {
    face(ring(i, -0.4, 3.55), ring(i + 1, -0.4, 3.55), ring(i + 1, 0.87, 3.55), ring(i, 0.87, 3.55), shadow);
    face(ring(i, 0.87, 3.55), ring(i + 1, 0.87, 3.55), ring(i + 1, 0.87, 3), ring(i, 0.87, 3), granite);
    face(ring(i, 0.87, 3), ring(i + 1, 0.87, 3), ring(i + 1, 0.76, 3), ring(i, 0.76, 3), shadow);
    face(ring(i, 0.76, 3), ring(i + 1, 0.76, 3), at(0, 0.76, 0), at(0, 0.76, 0), 0x5ba5ab);
    if (i % 3 === 0)
      face(
        ring(i, 0.76, 0.7),
        ring(i + 1, 0.76, 0.7),
        ring(i + 1, 2.25, 0.28),
        ring(i, 2.25, 0.28),
        0xd4efee,
      );
  }
}

function sproulPlaza(context) {
  const { face, tree } = context;
  const plaza = frame(context, -8462.7, -12110.2, -1.736);
  const { grade, ground, box, lettering, panel } = plaza;
  // the surveyed axis runs 173 m to bancroft way. narrow the walk on the
  // creek bridge, then widen it to the mario savio steps beside sproul hall.
  for (let i = -9; i < 42; i++) {
    const a = 4 * i,
      b = Math.min(a + 4, 166),
      width = a < 0 ? 5 : 11;
    const strip = (l, r, tint, slot = 0) => {
      face(ground(l, 0.26, b), ground(r, 0.26, b), ground(r, 0.26, a), ground(l, 0.26, a), tint, slot);
    };
    for (const u of [-4, 0]) strip(u, u + 4, i % 3 ? 0xb8785e : 0xc18167, 2);
    for (const dir of [-1, 1]) {
      strip(4 * dir, 4.34 * dir, 0xe4d4b9);
      strip(4.34 * dir, width * dir, 0xbab4a6);
    }
    if (a >= 48 && b <= 104) for (let u = 11; u < 31; u += 4) strip(u, u + 4, 0xb9795f, 2);
  }
  for (const dir of [-1, 1]) {
    for (let i = 18; i < 154; i += 12) {
      if (i >= 66 && i <= 90) continue;
      const [x, , z] = ground(dir * 7.4, 0, i);
      tree(x, z, 8.2 + (i % 5) * 0.55);
    }
    for (let i = 24; i < 166; i += 24) {
      if (i === 72) continue;
      const u = dir * 6.1,
        y = grade(u, i);
      box(u, y - 0.1, i, 0.19, 5.8, 0.19, 0x394242);
      box(u, y + 5.7, i, 0.49, 0.69, 0.49, 0xffeac0);
      box(u, y + 6.39, i, 0.61, 0.14, 0.61, bronze);
      // hang the banners over the walk, clear of the tree canopy.
      const edge = u - dir * 1.6;
      box(u - dir * 0.8, y + 5.42, i, 1.78, 0.07, 0.1, bronze);
      face(...panel(u, edge, y + 2.6, y + 5.42, i), 0x003262);
      for (const h of [2.73, 5.13]) face(...panel(u, edge, y + h, y + h + 0.15, i + 0.02), 0xfdb515);
      lettering("C", u - dir * 0.8, y + 3.19, i + 0.02, 1.48, 1.64, navy, gold);
    }
  }
  const base = grade(10, 161);
  box(10, base - 0.6, 161, 9, 2.72, 1.4, granite);
  box(10, base + 2.12, 161, 9.3, 0.26, 1.65, trim);
  lettering("UC BERKELEY", 10, base + 0.49, 161.74, 8.45, 1.48, navy, gold);
  fountain(context);
  satherGate(context, plaza);
}

// the three classical halls share a stone plinth, pierced wings and portico.
// doe's long colonnade faces the glade, wheeler looks back across the creek.
function hall(context, [x, z, angle, w, d, h, columns, title]) {
  const { face } = context;
  const { at, box, panel, lettering } = frame(context, x, z, angle);
  const front = d / 2,
    top = h - 2.4,
    span = (columns - 1) * 4;
  box(0, -5, 0, w, top + 5, d, granite);
  box(0, -4, 0, w + 0.4, 6.1, d + 0.4, shadow);
  box(0, 2.1, 0, w + 0.68, 0.28, d + 0.68, trim);
  box(0, top - 0.95, 0, w + 0.6, 0.46, d + 0.6, shadow);
  box(0, top - 0.49, 0, w + 1.25, 0.52, d + 1.25, trim);
  for (const side of [-1, 1]) {
    // a shallow red tile hip roof with a central ridge.
    const ridge = w * 0.32;
    face(
      at(-w / 2, top, side * front),
      at(w / 2, top, side * front),
      at(ridge, h, 0),
      at(-ridge, h, 0),
      0xb3664b,
    );
    const apex = at(side * ridge, h, 0);
    face(at((side * w) / 2, top, front), at((side * w) / 2, top, -front), apex, apex, 0x995744);
    for (let level = 0; level < 3; level++) {
      const y = 2.75 + (level * (top - 3.6)) / 3,
        t = y + (top - 3.6) / 3 - 0.86;
      for (let u = side === 1 ? 0 : 1; u * 4 + 1 < w / 2; u++) {
        const a = u * 4 * side;
        const door = level === 0 && Math.abs(a) < 6;
        face(...panel(a - 1, a + 1, door ? 2.36 : y, t, front + 0.05), 0xffffff, door ? 5 : 8 + (u % 8));
        face(...panel(a - 1, a + 1, y, t, -front - 0.05), 0xffffff, 8 + ((u + level) % 8));
      }
      const edge = side * (w / 2 + 0.05);
      for (let v = 2 - front; v < front - 1; v += 4)
        face(
          at(edge, y, v - 1),
          at(edge, y, v + 1),
          at(edge, t, v + 1),
          at(edge, t, v - 1),
          0xffffff,
          8 + ((level + Math.floor(v + front)) % 8),
        );
    }
  }
  for (let i = 0; i < columns; i++) {
    const u = i * 4 - span / 2;
    box(u, 2.4, front + 1.7, 1.76, 0.89, 1.76, granite);
    box(u, top - 2.63, front + 1.7, 1.7, 0.52, 1.7, trim);
    const column = (k, v, r) =>
      at(u + Math.sin((k * Math.PI) / 4) * r, v, front + 1.7 + Math.cos((k * Math.PI) / 4) * r);
    for (let k = 0; k < 8; k++)
      face(
        column(k, 3.29, 0.7),
        column(k + 1, 3.29, 0.7),
        column(k + 1, top - 2.63, 0.56),
        column(k, top - 2.63, 0.56),
        trim,
      );
  }
  box(0, top - 2.15, front + 1.47, span + 3, 1.8, 3, granite);
  box(0, top - 0.35, front + 1.47, span + 4, 0.46, 3.5, trim);
  lettering(title, 0, top - 1.94, front + 3, span * 0.76, 1.31, "#d8cdb9", "#50483d");
  if (columns <= 6) {
    const end = span / 2 + 2,
      peak = at(0, h, front + 3);
    face(at(-end, top, front + 3), at(end, top, front + 3), peak, peak, granite);
    for (const dir of [-1, 1])
      face(
        at(dir * end, top, front + 3.1),
        at(0, h, front + 3.1),
        at(0, h + 0.38, front + 3.1),
        at(dir * end, top + 0.38, front + 3.1),
        trim,
      );
  }
  box(0, -3, front + 1.63, span + 5, 5.4, 3.3, granite);
  for (let i = 0; i < 15; i++)
    box(0, -3, front + 3.45 + i * 0.36, span + 5 + i * 0.3, 5.24 - i * 0.16, 0.37, i % 2 ? granite : trim);
}

function studentUnion(context) {
  const { face } = context;
  const { at, panel, box, lettering } = frame(context, -8335.7, -12094.4, 2.9629);
  box(0, -4, 0, 59, 21.5, 44, 0x364d60);
  for (const side of [-1, 1]) {
    for (let i = -28; i <= 28; i += 4) {
      box(i, -3, side * 23.44, 0.54, 20.75, 0.61, granite);
      for (let y = 1; y < 17; y += 4)
        face(...panel(i - 1.47, i + 1.47, y, y + 3.71, side * 22.04), 0x96b4c3, 8 + ((i / 4 + y + 8) % 8));
    }
    for (let i = -20; i <= 20; i += 4) {
      box(side * 30.56, -3, i, 0.61, 20.75, 0.54, granite);
      const x = side * 29.54;
      for (let y = 1; y < 17; y += 4)
        face(
          at(x, y, i - 1.5),
          at(x, y, i + 1.5),
          at(x, y + 3.71, i + 1.5),
          at(x, y + 3.71, i - 1.5),
          0x96b4c3,
          8 + ((i / 4 + y + 8) % 8),
        );
    }
  }
  for (const y of [5, 13, 17.55]) box(0, y, 0, 63, 0.48, 49, trim);
  box(0, 0, 22.18, 10, 5, 0.29, 0x1f353e);
  for (const u of [-3, -1, 1, 3]) face(...panel(u - 0.94, u + 0.94, 1, 4.9, 22.39), 0xffffff, 5);
  lettering("MLK STUDENT UNION", 0, 4.75, 24.56, 14.5, 1.18, navy, "#ffffff");
}

export function campus(context) {
  sproulPlaza(context);
  studentUnion(context);
  hall(context, [-8390.9, -12171.3, -0.1616, 72, 34.7, 17, 4, "SPROUL HALL"]);
  hall(context, [-8581.2, -12140.3, -1.8502, 56.3, 48.5, 18, 6, "WHEELER HALL"]);
  hall(context, [-8678.3, -12111.5, 1.2837, 65, 78, 20, 12, "THE UNIVERSITY LIBRARY"]);
}
