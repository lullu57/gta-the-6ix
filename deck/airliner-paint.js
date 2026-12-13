import { place } from "./location.js";
import { canvasMap } from "./surfaces.js";
import { mobile } from "./mobile.js";

// keep the artwork in its original coordinates while drawing directly into a smaller texture.
function paintMap(width, height, draw) {
  if (!mobile) return canvasMap(width, height, draw);
  return canvasMap(width / 2, height / 2, (c) => {
    c.scale(0.5, 0.5);
    draw(c, width, height);
  });
}

const ink = "#14181c",
  navy = "#0b1d45",
  white = "#f8fafc",
  red = "#ee142a";
const tau = Math.PI * 2;
export function shape(c, color, points) {
  c.fillStyle = color;
  c.beginPath();
  for (const [x, y] of points) c.lineTo(x, y);
  c.closePath();
  c.fill();
}
function maple(c, x, y, r, ground) {
  c.save();
  c.translate(x, y);
  c.scale(r, r);
  c.beginPath();
  c.arc(0, 0, 1, 0, tau);
  if (place.regional) {
    if (place.badge) place.badge(c, 0, 0, 1);
    else {
      c.fillStyle = place.city === "Dubai" ? "#c99443" : "#21639d";
      c.fill();
      shape(c, white, [
        [-0.76, 0.53],
        [0.05, -0.77],
        [0.81, 0.49],
        [0.06, -0.04],
      ]);
      shape(c, white, [
        [-0.36, 0.59],
        [0.06, 0.18],
        [0.51, 0.59],
      ]);
    }
    c.restore();
    return;
  }
  c.fillStyle = red;
  c.fill();
  const half = [
    [0, -0.94],
    [0.17, -0.61],
    [0.32, -0.7],
    [0.25, -0.16],
    [0.5, -0.43],
    [0.53, -0.32],
    [0.82, -0.38],
    [0.74, -0.09],
    [0.86, -0.04],
    [0.41, 0.34],
    [0.46, 0.49],
    [0.035, 0.44],
    [0.045, 0.86],
  ];
  shape(c, ground, half.concat(half.map(([x, y]) => [-x, y]).reverse()));
  c.restore();
}
function stencil(c, x, y, side, label, height, width, colour, bold = false) {
  c.save();
  c.translate(x, y);
  c.scale(-side, 1);
  c.font = (bold ? "bold " : "") + "120px Arial";
  c.textAlign = "center";
  c.fillStyle = colour;
  c.scale(width / c.measureText(label).width, height / 86);
  c.fillText(label, 0, 0);
  c.restore();
}
function rounded(c, x, y, w, h, r, fill, outline, lw = 0.018) {
  c.beginPath();
  c.roundRect(x, y, w, h, r);
  c.fillStyle = fill;
  c.fill();
  if (outline) {
    c.lineWidth = lw;
    c.strokeStyle = outline;
    c.stroke();
  }
}

// coordinates in metres along and around the fuselage, measured from the nose.
export function fuselagePaint(jet, length) {
  const radius = jet ? 1.85 : 1.35,
    girth = tau * radius;
  return paintMap(4096, 1024, (c, w, h) => {
    c.fillStyle = white;
    c.fillRect(0, 0, w, h);
    for (const side of [-1, 1]) {
      c.save();
      c.translate(0, side > 0 ? h * 0.25 : h * 0.75);
      c.scale(w / length, (side * h) / girth);
      const low = girth / 4;
      if (jet) {
        shape(c, ink, [
          [0, low],
          [0, low - 0.06],
          [3, 1.7],
          [7, 1.12],
          [12, 0.94],
          [26, 0.94],
          [31, 1.05],
          [36, 1.53],
          [length, low - 0.05],
          [length, low + 0.02],
          [0, low + 0.02],
        ]);
      } else {
        for (let i = 0; i < 3; i++) {
          c.fillStyle = ["#9dabb8", "#5b6b80", "#273851"][i];
          c.fillRect(0.3, 0.84 + 0.086 * i, length - 5, 0.044);
        }
      }
      // panel joins, pressure doors, service hatches and cabin glazing.
      c.fillStyle = "#4454682a";
      for (let x = 1.25; x < length; x += 2.05) c.fillRect(x, -low, 0.008, girth / 2);
      const door = (x, y, h, w) => {
        rounded(c, x - w / 2, y - h / 2, w, h, 0.12, white, "#768292", 0.035);
        rounded(c, x - 0.125, y - 0.34, 0.25, 0.29, 0.09, "#183048", "#b3b6b8");
        c.fillStyle = "#566277";
        c.fillRect(x - 0.15, y + 0.04, 0.3, 0.047);
        c.fillStyle = red;
        c.fillRect(x - 0.1, y + 0.15, 0.15, 0.017);
        c.fillStyle = "#959da5";
        c.fillRect(x - w / 2, y + h / 2 - 0.08, w, 0.05);
      };
      if (jet) {
        door(5, -0.06, 2.15, 0.91);
        door(32.15, -0.06, 2.15, 0.91);
        door(19.6, -0.21, 1.31, 0.78);
      } else {
        door(5.12, -0.06, 1.84, 0.84);
        door(6.78, -0.06, 1.56, 0.59);
        door(22.2, -0.1, 1.8, 0.82);
        if (side < 0) rounded(c, 23.04, -0.72, 1.51, 1.55, 0.08, white, "#738192");
      }
      const glass = c.createLinearGradient(0, -0.61, 0, 0.02);
      glass.addColorStop(0, "#6295b5");
      glass.addColorStop(0.42, "#263e5a");
      glass.addColorStop(1, "#091628");
      for (let i = 0; i < (jet ? 34 : 26); i++) {
        const x = jet ? 6.12 + i * 0.74 + (i >= 18 ? 0.85 : 0) : 7.83 + i * 0.539;
        const width = jet ? 0.343 : 0.275;
        rounded(c, x - width / 2 - 0.022, -0.57, width + 0.044, 0.474, 0.13, "#c1c6cb", "#9aa6b3");
        rounded(c, x - width / 2, -0.548, width, 0.431, 0.11, glass, "#ebeff4", 0.022);
      }
      if (jet) {
        maple(c, 6.72, -1.27, 0.585, white);
        stencil(c, 12.23, -0.885, side, place.airline ?? "AIR CANADA", 0.83, 9.12, ink, true);
        stencil(c, 29.9, 0.21, side, place.registration ?? "C-GROV", 0.31, 1.88, ink);
        stencil(c, 3.95, 0.185, side, "A220-300", 0.15, 0.88, ink);
      } else {
        stencil(c, 9.13, 0.55, side, place.airline ?? "porter", 0.67, 2.83, navy);
        stencil(c, 3.54, 0.05, side, place.airline ?? "porter", 0.18, 0.78, navy);
        stencil(c, 26.15, -0.455, side, place.registration ?? "C-GLQK", 0.35, 1.92, navy);
      }
      const flag = jet ? 30.99 : 27.26;
      c.fillStyle = red;
      c.fillRect(flag, -0.12, 0.115, 0.29);
      c.fillRect(flag + 0.44, -0.12, 0.115, 0.29);
      maple(c, flag + 0.278, 0.025, 0.104, white);
      c.restore();
    }
    // wrap the visor continuously over the curved nose, leaving a central post.
    for (const side of [-1, 1]) {
      c.save();
      c.translate(0, side > 0 ? 0 : h);
      c.scale((w / length) * (jet ? 1 : 0.92), ((side * h) / girth) * (jet ? 1 : 0.78));
      if (jet)
        shape(c, "#0c121a", [
          [1.94, -0.04],
          [2.29, 1.29],
          [2.94, 2.48],
          [4.05, 2.38],
          [4.3, 1.93],
          [3.92, 1.48],
          [3.03, 1.03],
          [2.9, -0.04],
        ]);
      const glass = c.createLinearGradient(2.2, 0, 3.4, 2.34);
      glass.addColorStop(0, "#324e64");
      glass.addColorStop(0.6, "#142336");
      glass.addColorStop(1, "#304e64");
      for (const outline of [
        [
          [2.09, 0.057],
          [2.44, 1.19],
          [2.97, 1.19],
          [2.82, 0.057],
        ],
        [
          [2.49, 1.27],
          [2.99, 2.17],
          [3.38, 2.13],
          [3.38, 1.5],
          [3.035, 1.27],
        ],
        [
          [3.48, 1.55],
          [3.48, 2.13],
          [3.99, 2.04],
          [3.99, 1.74],
        ],
      ]) {
        shape(c, glass, outline);
        c.lineWidth = 0.035;
        c.strokeStyle = jet ? "#616e76" : "#303941";
        c.stroke();
      }
      c.restore();
    }
  });
}

export function finPaint(jet) {
  return paintMap(768, 640, (c, w, h) => {
    c.fillStyle = jet ? ink : navy;
    c.fillRect(0, 0, w, h);
    if (jet) maple(c, 499, 342, 151, ink);
    else {
      c.save();
      c.translate(w / 2, h / 2);
      c.rotate(-0.71);
      for (let j = -8; j <= 8; j++)
        for (let i = -4; i <= 4; i++)
          stencil(
            c,
            i * 247 + (j % 2) * 96,
            j * 81,
            -1,
            place.airline ?? "porter",
            58,
            217,
            (i + j) % 3 === 0 ? "#fbffff" : "#9baeca",
          );
      c.restore();
    }
    shape(c, "#040d1aa6", [
      [638, 0],
      [650, 0],
      [581, h],
      [574, h],
    ]);
    c.fillStyle = "#d4e0e933";
    for (let y = 52; y < h; y += 98) c.fillRect(0, y, w, 1);
  });
}

export function wingPaint(jet) {
  return paintMap(1536, 512, (c, w, h) => {
    const g = c.createLinearGradient(0, 0, 0, h);
    for (const [t, color] of [
      [0, "#768693"],
      [0.031, "#f8fbff"],
      [0.084, "#b0bcc4"],
      [0.085, "#ecf2f7"],
      [0.24, "#e1e6ea"],
      [0.6, "#cbd1d9"],
      [0.73, "#eff4f9"],
      [1, "#cbd7e1"],
    ])
      g.addColorStop(t, color);
    c.fillStyle = g;
    c.fillRect(0, 0, w, h);
    c.fillStyle = "#4b617399";
    for (let x = 91; x < w; x += 105) {
      c.fillRect(x, 8, 1, 501);
      for (let y = 22; y < h; y += 13) c.fillRect(x + 5, y, 2, 2);
    }
    c.fillStyle = "#56657b";
    for (const d of [65, 260, 378]) c.fillRect(0, d, w, d === 378 ? 5 : 1);
    for (let x = 229; x < 1360; x += 198) {
      c.fillRect(x, 261, 3, h - 261);
      stencil(c, x + 38, 348, -1, "NO STEP", 10, 61, "#67778b");
    }
    if (!jet) c.fillRect(0, 3, w, 22);
    c.fillStyle = "#b92b27";
    c.fillRect(240, 99, 490, 3);
    c.fillRect(730, 99, 3, 146);
    c.fillRect(240, 245, 493, 3);
  });
}

export function nacellePaint() {
  return paintMap(1024, 512, (c, w, h) => {
    c.fillStyle = white;
    c.fillRect(0, 0, w, h);
    for (const side of [-1, 1]) {
      c.save();
      c.translate(0, side > 0 ? h / 4 : h * 0.75);
      c.scale(1, side);
      stencil(c, 354, -2, side, place.airline ?? "www.flyporter.com", 28, 304, navy);
      c.fillStyle = "#a3b2c0";
      c.fillRect(0, 33, w, 6);
      c.fillStyle = "#66788a";
      c.fillRect(0, 44, w, 5);
      c.fillStyle = navy;
      c.fillRect(0, 54, w, 5);
      c.restore();
    }
    c.fillStyle = "#758697";
    for (const x of [37, 242, 610, 843]) c.fillRect(x, 0, 2, h);
  });
}
