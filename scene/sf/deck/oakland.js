// local positive depth faces the plaza or telegraph. each quarter turn
// keeps lettering left-to-right when viewed from that side of the building.
function facade({ face, height }, x, z, angle) {
  const y = height(x, z);
  function side(i) {
    const c = Math.cos(angle - (i * Math.PI) / 2),
      s = Math.sin(angle - (i * Math.PI) / 2);
    return (u, h, q) => [x - c * u + s * q, y + h, z - s * u - c * q];
  }
  const at = side(0);
  function box(l, r, back, front, low, high, color, slot = 0) {
    const corners = (h) => [at(l, h, front), at(r, h, front), at(r, h, back), at(l, h, back)];
    const a = corners(low),
      b = corners(high);
    for (let i = 0; i < 4; i++) {
      const j = (i + 1) % 4;
      face(a[i], a[j], b[j], b[i], color, slot);
    }
    face(...b, color);
  }
  return { at, side, box };
}

function panel(at, l, r, low, high, q) {
  return [at(l, low, q), at(r, low, q), at(r, high, q), at(l, high, q)];
}

const stone = 0xe2d7c5,
  cream = 0xfff1d7,
  granite = 0xa79a8a,
  bronze = 0x493f37;

function cityHall(api) {
  const { face, sign } = api;
  const { at, side, box } = facade(api, -1256.7, -10956.9, 0.4604);
  const tier = (u, v, a, b, tint) => box(-u, u, -v, v, a, b, tint);
  box(-28.5, 28.5, -16, 24, -2, 17, stone, 2);
  box(-11, 11, -24, -16, -2, 15, stone, 2);
  box(-29, 29, -16.5, 24.5, 14.8, 15.5, granite);
  box(-29.5, 29.5, -17, 25, 15.5, 16.1, cream);
  box(-9, 9, 10, 24, 16, 25, stone);
  box(-9.6, 9.6, 10, 24.6, 24.5, 25.4, cream);
  tier(15.6, 10.3, 17, 62, stone);
  tier(16.2, 10.8, 24, 25, cream);
  tier(16.4, 11.1, 59, 60, granite);
  tier(17, 11.6, 60, 61, cream);
  tier(10.6, 6.4, 62, 68, stone);
  tier(11.2, 6.9, 68, 68.7, cream);
  tier(6.6, 5.2, 68.7, 74, stone);
  tier(7, 5.7, 74, 74.8, cream);
  tier(4.3, 4.3, 74.8, 92, stone);
  for (const h of [85, 91.7]) tier(4.85, 4.85, h, h + 0.58, cream);
  function arch(p, u, q, base, h, radius) {
    face(...panel(p, u - radius, u + radius, base, h, q), 0x424546);
    const arc = (i) => p(u + radius * Math.cos(i), h + radius * Math.sin(i), q);
    for (let i = 0; i < 8; i++)
      face(arc((i * Math.PI) / 8), arc(((i + 1) * Math.PI) / 8), p(u, h, q), p(u, h, q), 0x424546);
    face(...panel(p, u - 0.12, u + 0.12, base, h + radius, q + 0.05), cream);
    for (const v of [h, (base + h) / 2])
      face(...panel(p, u - radius, u + radius, v, v + 0.22, q + 0.05), cream);
  }
  for (let i = 0; i < 4; i++) {
    const p = side(i);
    const columns = i % 2 ? 2 : 3,
      q = i % 2 ? 15.6 : 10.3;
    for (let j = -columns; j <= columns; j++) {
      const u = j * 4.1;
      face(...panel(p, u - 1.33, u + 1.33, 25, 55, q + 0.05), 0xcdbfaa);
      for (let k = 0; k < 8; k++) {
        const h = 25.6 + k * 3.75;
        face(...panel(p, u - 1.15, u + 1.15, h, h + 2.64, q + 0.1), 0xfff9ec, 8 + ((j + k + 4) % 8));
      }
      face(...panel(p, u - 0.28, u + 0.28, 56, 57.7, q + 0.08), bronze);
    }
    arch(p, 0, 4.35, 75, 82, 1.75);
    for (const s of [-1, 1]) face(...panel(p, s * 3 - 0.53, s * 3 + 0.53, 75, 85, 4.48), cream);
    // circular clock faces, hour marks and two hands on all four sides.
    const clock = (a, r, d) => p(r * Math.sin(a), 88.6 + r * Math.cos(a), d);
    for (let j = 0; j < 12; j++) {
      const a = (j * Math.PI) / 6,
        b = a + Math.PI / 6;
      face(clock(a, 2.65, 4.4), clock(b, 2.65, 4.4), clock(b, 2.43, 4.4), clock(a, 2.43, 4.4), granite);
      face(clock(a, 2.43, 4.4), clock(b, 2.43, 4.4), clock(0, 0, 4.4), clock(0, 0, 4.4), 0xfff9e4);
      face(
        clock(a - 0.05, 2.3, 4.45),
        clock(a + 0.05, 2.3, 4.45),
        clock(a + 0.05, 1.9, 4.45),
        clock(a - 0.05, 1.9, 4.45),
        bronze,
      );
    }
    for (const [a, r] of [
      [-1.06, 1.56],
      [0.94, 1.92],
    ]) {
      const hand = (length, offset) =>
        p(
          length * Math.sin(a) + offset * Math.cos(a),
          88.6 + length * Math.cos(a) - offset * Math.sin(a),
          4.5,
        );
      face(hand(0, -0.14), hand(r, -0.1), hand(r, 0.1), hand(0, 0.14), bronze);
    }
  }
  // open ribs of the lantern, capped by a small gold finial.
  for (let j = 0; j < 8; j++) {
    const a = (Math.PI * j) / 4;
    const rib = (d, r, h) => at(r * Math.cos(a + d), h, r * Math.sin(a + d));
    face(rib(-0.11, 4.3, 92), rib(0.11, 4.3, 92), rib(0.14, 3, 95), rib(-0.14, 3, 95), cream);
    face(rib(-0.14, 3, 95), rib(0.14, 3, 95), rib(0.21, 0.8, 96.4), rib(-0.21, 0.8, 96.4), cream);
  }
  tier(0.78, 0.78, 96, 97, granite);
  tier(0.27, 0.27, 97, 98, 0xd8ae56);

  for (const s of [-1, 1]) {
    for (const u of [12.8, 18.9, 25]) {
      arch(at, s * u, 24.1, 4, 11.7, 2.04);
      face(...panel(at, s * u - 1.8, s * u + 1.8, 1, 3.2, 24.12), cream, 8);
    }
    const p = side(s);
    for (const u of [-12, -5.6, 0.8, 7.2, 13.6, 20]) arch(p, -s * u, 28.61, 3.6, 11.6, 2);
  }
  arch(at, 0, 24.14, 0.5, 18, 4.6);
  for (const u of [-8, -5.2, 5.2, 8]) {
    box(u - 0.55, u + 0.55, 24, 26, 0.6, 14.8, cream);
    for (const h of [0.6, 14]) box(u - 0.82, u + 0.82, 24, 26.3, h, h + 0.8, granite);
  }
  box(-9, 9, 24, 26.5, 14.8, 16.3, cream);
  sign(...panel(at, -4.7, 4.7, 14.91, 16.22, 26.58), "CITY HALL", "#eadfc9", "#4a4238");
  for (let i = 0; i < 3; i++) box(-10, 10, 24, 29 - i * 0.6, 0.21, 0.42 + i * 0.2, granite);
  plaza(api, at);
  // angle the plaza marker toward the westbound approach on 14th street.
  // the entire plinth sits on the lawn between the surveyed walks.
  const [x, , z] = at(-13, 0, 85);
  const marker = facade(api, x, z, 0.74);
  marker.box(-9.5, 9.5, -1, 1, -0.25, 0.88, granite, 2);
  marker.box(-9.65, 9.65, -1.1, 1.1, 0.88, 1.13, stone);
  marker.box(-9.1, 9.1, -0.52, 0.52, 1.13, 5.1, 0x104d3b);
  marker.box(-9.18, 9.18, -0.59, 0.59, 5.1, 5.25, 0xe5ac38);
  for (const s of [-1, 1]) {
    const u = s * 8.78;
    marker.box(u - 0.12, u + 0.12, -0.63, 0.63, 1.13, 5.1, 0xe5ac38);
  }
  for (const p of [marker.at, marker.side(2)])
    sign(...panel(p, -8.58, 8.58, 1.16, 5.07, 0.57), "OAKLAND", "#07533c", "#ffcf45");
}

function plaza({ face, tree, height }, at) {
  const ground = (u, q, h) => {
    const [x, , z] = at(u, 0, q);
    return [x, height(x, z) + h, z];
  };
  for (let u = -32; u < 40; u += 8)
    for (let q = 24; q < (u >= 16 ? 96 : 112); q += 8) {
      const lawn = u > -24 && u < 32 && q >= 56;
      const tint = lawn ? 0x749051 : (u + q) % 16 ? 0xb39e88 : 0xbba790;
      face(
        ground(u, q, 0.18),
        ground(u + 8, q, 0.18),
        ground(u + 8, q + 8, 0.18),
        ground(u, q + 8, 0.18),
        tint,
      );
    }
  // semicircular amphitheatre on the central axis, facing the portico.
  const ring = (i, r, h) =>
    ground(Math.cos((i * Math.PI) / 18) * r, 43 + Math.sin((i * Math.PI) / 18) * r, h);
  for (let j = 0; j < 18; j++) {
    face(
      ring(j, 12, 0.22),
      ring(j + 1, 12, 0.22),
      ring(j + 1, 0, 0.22),
      ring(j, 0, 0.22),
      j % 2 ? stone : 0xb6775e,
    );
    for (let i = 0; i < 4; i++) {
      const r = 12 + i * 1.3,
        h = 0.52 + i * 0.28;
      face(ring(j, r, h), ring(j + 1, r, h), ring(j + 1, r + 1.3, h), ring(j, r + 1.3, h), stone);
      face(ring(j, r, h), ring(j + 1, r, h), ring(j + 1, r, h - 0.31), ring(j, r, h - 0.31), granite);
    }
  }
  for (const [u, q, size] of [
    [16, 72, 14],
    [32, 45, 9],
    [-18, 40, 6],
    [32, 89, 8],
  ]) {
    const [x, , z] = at(u, 0, q);
    tree(x, z, size);
  }
}

function foxTheater(api) {
  const { face, sign } = api;
  const { at, side, box } = facade(api, -1561.3, -11139, 0.1937);
  const brick = 0xb5885c,
    blue = 0x1b5e7b,
    gold = 0xeeaf54,
    red = 0xac2332;
  // a taller auditorium behind the street wings. cut both corners back
  // toward the side streets, following the diagonal storefronts.
  box(-33, 33, -38, 28, -1.5, 13, brick, 2);
  box(-24, 24, -30, 21, 13, 20, 0x926145, 2);
  box(-24.3, 24.3, -30.3, 21.3, 19.5, 20.3, granite);
  box(-24, 24, 28, 38.7, -1.5, 13, brick, 2);
  for (const s of [-1, 1]) {
    const p = side(s);
    const corner = (u, h, offset = 0) => at((24 + u * 9 + offset) * s, h, 38.7 - 10.7 * u + offset);
    face(corner(0, -1), corner(1, -1), corner(1, 13), corner(0, 13), brick, 2);
    face(corner(0, 13), corner(1, 13), at(24 * s, 13, 28), at(24 * s, 13, 28), granite);
    for (let i = 0; i < 3; i++) {
      const l = (i + 0.1) / 3,
        r = (i + 0.9) / 3;
      const pane = (u, h) => corner(u, h, 0.07);
      for (const [a, b] of [
        [0.4, 4.1],
        [5.2, 8],
        [9.1, 11.8],
      ])
        face(pane(l, a), pane(r, a), pane(r, b), pane(l, b), cream, 8 + i);
    }
    for (let i = -5; i <= 6; i++) {
      const u = s * (3 + 5.2 * i);
      for (const h of [1, 5, 9])
        face(...panel(p, u - 1.95, u + 1.95, h, h + 2.9, 33.1), cream, 9 + ((i * i) % 5));
    }
    for (const u of [10.5, 14.2, 17.9, 21.6]) {
      const x = u * s;
      for (const [a, b] of [
        [0.35, 4.25],
        [5.2, 8],
        [9.2, 12],
      ])
        face(...panel(at, x - 1.54, x + 1.54, a, b, 38.8), cream, u < 15 ? 10 : 13);
      face(at(x - 0.85, 8.6, 38.81), at(x, 8.08, 38.81), at(x + 0.85, 8.6, 38.81), at(x, 9.15, 38.81), gold);
      box(x - 0.56, x + 0.56, 38, 39, 12.8, 13.85, brick);
    }
  }
  // blue tile portal with a stepped arch and two flanking pinnacles.
  box(-9, 9, 24, 39.1, -1, 15.2, stone);
  box(-5.7, 5.7, 27, 38, 15, 18.4, cream);
  face(...panel(at, -5.8, 5.8, 4, 14.8, 39.16), blue);
  for (let i = 0; i < 4; i++) {
    const w = 4.65 - i * 0.95;
    face(...panel(at, -w, w, 4 + i * 0.8, 11.3 + i * 0.8, 39.2 + i * 0.03), bronze);
    face(...panel(at, -w, w, 11.3 + i * 0.8, 11.53 + i * 0.8, 39.21 + i * 0.03), gold);
  }
  for (const s of [-1, 1]) {
    const x = s * 7.4;
    box(x - 1.15, x + 1.15, 37, 39.6, 0, 17.2, cream);
    face(...panel(at, x - 0.68, x + 0.68, 11.2, 16.5, 39.66), blue);
    box(x - 1.4, x + 1.4, 36.8, 39.94, 16.9, 17.5, gold);
    box(x - 0.37, x + 0.37, 37.8, 38.6, 17.5, 18.6, gold);
  }
  for (let i = -2; i <= 2; i++)
    face(...panel(at, i * 2.3 - 1.08, i * 2.3 + 1.08, 0.16, 4.24, 39.36), cream, 4);

  // a projecting two-sided neon blade reads along telegraph in both directions.
  box(-0.49, 0.49, 39.1, 44.6, 7.6, 22.6, blue);
  box(-0.47, 0.47, 40.1, 43.6, 22.55, 23.3, red);
  box(-0.33, 0.33, 41.35, 42.35, 23.3, 24.3, gold);
  for (const s of [-1, 1]) {
    const p = side(s),
      u = -41.85 * s;
    face(...panel(p, u - 2.54, u + 2.54, 7.86, 22.39, 0.54), gold);
    face(...panel(p, u - 2.35, u + 2.35, 8, 22.23, 0.59), red);
    for (let i = 0; i < 3; i++) {
      const h = 17.8 - 4.36 * i;
      sign(...panel(p, u - 2.18, u + 2.18, h, h + 4.32, 0.66), "FOX"[i], "#ae1426", "#ffedac");
    }
    sign(...panel(p, u - 2.25, u + 2.25, 8.05, 9.03, 0.66), "OAKLAND", "#105364", "#ffcf5f");
    // sloping marquee boards meet at the point below the blade.
    const board = (v, h, offset) => at(v * s * 8.5, h, 45 - v * 5.5 + offset);
    const strip = (a, b, off = 0) => [board(0, a, off), board(1, a, off), board(1, b, off), board(0, b, off)];
    face(...strip(4.2, 7.8), blue);
    for (const h of [4.34, 7.51]) face(...strip(h, h + 0.15, 0.05), gold);
    const label = (a, b, text, bg, ink) => {
      const [l, r, c, d] = strip(a, b, 0.1);
      sign(...(s === 1 ? [l, r, c, d] : [r, l, d, c]), text, bg, ink);
    };
    label(6.34, 7.44, "OAKLAND", "#ae1426", "#fff0a8");
    label(4.58, 6.29, "LIVE TONIGHT", "#ffefd1", "#1d303c");
    for (const h of [4.2, 7.8]) face(board(0, h, 0), board(1, h, 0), at(8.5 * s, h, 39), at(0, h, 39), blue);
  }
}

export function oakland(context) {
  cityHall(context);
  foxTheater(context);
}
