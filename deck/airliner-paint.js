import { usBody, usFin, usTitles } from "./airliner-us.js";
import {
  a380Body,
  a380Cabin,
  a380Fin,
  a380Visor,
  meaBody,
  meaFin,
  meaTitles,
  emiratesBody,
  emiratesFin,
  emiratesTitles,
  engineMark,
} from "./airliner-middle-east.js";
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
const pacific = "#007e89", indigo = "#122758";

// the classic westjet fin and winglets share the same angled teal and navy panels.
function westJetFin(c, w, h) {
  c.fillStyle = pacific;
  c.fillRect(0, 0, w, h);
  shape(c, white, [[0, h * 0.62], [w, h * 0.38], [w * 0.56, h], [0, h]]);
  shape(c, indigo, [[0, h * 0.66], [w * 0.8, h * 0.51], [w * 0.54, h], [0, h]]);
}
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
  c.fillStyle = red;
  c.fill();
  mapleLeaf(c, ground);
  c.restore();
}
function mapleLeaf(c, color) {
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
  shape(c, color, half.concat(half.map(([x, y]) => [-x, y]).reverse()));
}
function stencil(c, x, y, side, label, height, width, colour, bold = false, font = "Arial") {
  c.save();
  c.translate(x, y);
  c.scale(-side, 1);
  c.font = (bold ? "bold " : "") + "120px " + font;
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
export function fuselagePaint(profile, spec) {
  const { id, jet, type, registration, cargo } = profile;
  const us = ["delta", "southwest", "united"].includes(id);
  const emirates = id === "emirates" || id === "skycargo";
  const a380 = type === "A380-800";
  const length = spec.body.at(-1)[0] - spec.body[0][0];
  const radius = spec.fuselageRadius,
    girth = tau * radius;
  return paintMap(4096, 1024, (c, w, h) => {
    c.fillStyle = white;
    c.fillRect(0, 0, w, h);
    for (const side of [-1, 1]) {
      c.save();
      c.translate(0, side > 0 ? h * 0.25 : h * 0.75);
      c.scale(w / length, (side * h) / girth);
      const low = girth / 4;
      if (a380) a380Body(c, side, low, registration, stencil);
      else if (us) usBody(c, id, side, length, low);
      else if (id === "mea") meaBody(c, side);
      else if (id === "westjet") {
        shape(c, indigo, [[27.9, -low], [34.3, -low], [35.7, -low + 0.19], [31.1, -low + 0.3]]);
      }
      else if (emirates) emiratesBody(c, side, low, cargo, stencil);
      else if (id === "canada") {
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
        rounded(
          c,
          x - w / 2,
          y - h / 2,
          w,
          h,
          0.12,
          "transparent",
          id === "southwest" ? white : "#768292",
          0.035,
        );
        rounded(c, x - 0.125, y - 0.34, 0.25, 0.29, 0.09, "#183048", "#b3b6b8");
        c.fillStyle = "#566277";
        c.fillRect(x - 0.15, y + 0.04, 0.3, 0.047);
        c.fillStyle = red;
        c.fillRect(x - 0.1, y + 0.15, 0.15, 0.017);
        c.fillStyle = "#959da5";
        c.fillRect(x - w / 2, y + h / 2 - 0.08, w, 0.05);
      };
      if (a380) {
        a380Cabin(c, side, door, rounded);
        c.restore();
        continue;
      }
      const doors = {
        "A220-300": [5, 19.6, 32.15],
        "A320-200": [5, 16.68, 17.65, 29.88],
        "737-800": [5.17, 17.97, 18.93, 32.92],
        "777-300ER": cargo ? [7.38] : [7.38, 23.8, 36.61, 49.1, 61.74],
        "Dash 8-400": [5.12, 6.78, 22.2],
      }[type];
      if (jet) {
        for (const x of doors) {
          const overwing = !emirates && x > 10 && x < 26;
          if (overwing) door(x, -0.21, 1.31, 0.78);
          else door(x, -0.06, 2.15, emirates ? 1.18 : 0.91);
        }
      } else {
        door(doors[0], -0.06, 1.84, 0.84);
        door(doors[1], -0.06, 1.56, 0.59);
        door(doors[2], -0.1, 1.8, 0.82);
        if (side < 0) rounded(c, 23.04, -0.72, 1.51, 1.55, 0.08, white, "#738192");
      }
      const glass = c.createLinearGradient(0, -0.61, 0, 0.02);
      glass.addColorStop(0, "#6295b5");
      glass.addColorStop(0.42, "#263e5a");
      glass.addColorStop(1, "#091628");
      const pitch = type === "A220-300" ? 0.74 : jet ? 0.535 : 0.539;
      for (let x = doors[0] + 1.12; x < doors.at(-1) - 0.78; x += pitch) {
        if (doors.some((d) => Math.abs(d - x) < 0.77)) continue;
        const width = jet ? 0.343 : 0.275;
        rounded(c, x - width / 2 - 0.022, -0.57, width + 0.044, 0.474, 0.13, "#c1c6cb", "#9aa6b3");
        rounded(c, x - width / 2, -0.548, width, 0.431, 0.11, glass, "#ebeff4", 0.022);
      }
      if (us) {
        usTitles(c, id, side, length, low);
        stencil(c, 30, -0.8, side, registration, 0.31, 1.94, navy, true);
        c.fillStyle = "#fff";
        c.fillRect(28.25, -1.11, 0.57, 0.32);
        c.fillStyle = "#bb2030";
        for (let i = 0; i < 7; i++) c.fillRect(28.25, -1.11 + 0.049 * i, 0.57, 0.025);
        c.fillStyle = navy;
        c.fillRect(side < 0 ? 28.25 : 28.57, -1.11, 0.25, 0.177);
      } else if (id === "westjet") {
        c.save();
        c.translate(12.8, -0.98);
        c.transform(1, 0, side * 0.6, 1, 0, 0);
        stencil(c, side * 2.41, 0, side, "WEST", 0.75, 7.15, indigo, true);
        stencil(c, -side * 3.28, 0, side, "JET", 0.75, 4.16, pacific, true);
        c.restore();
        stencil(c, 34.5, -0.84, side, registration, 0.31, 1.84, indigo, true);
        for (const x of [29.95, 30.61]) rounded(c, x, -1.36, 0.22, 0.47, 0, red);
        c.save();
        c.translate(30.39, -1.125);
        c.scale(0.21, 0.21);
        mapleLeaf(c, red);
        c.restore();
      } else if (id === "mea") {
        meaTitles(c, side, stencil);
        stencil(c, 31.52, -0.01, side, registration, 0.32, 1.57, ink, true);
      } else if (emirates) {
        emiratesTitles(c, side, cargo, stencil);
        if (registration) stencil(c, 56.1, -1.01, side, registration, 0.43, 2.51, ink);
      } else if (id === "canada") {
        maple(c, 6.72, -1.27, 0.585, white);
        stencil(c, 12.23, -0.885, side, "AIR CANADA", 0.83, 9.12, ink, true);
        stencil(c, 29.9, 0.33, side, registration, 0.31, 1.88, ink);
        stencil(c, 3.95, 0.185, side, type, 0.15, 0.88, ink);
      } else if (id === "porter") {
        stencil(c, 9.13, 0.55, side, "porter", 0.67, 2.83, navy);
        stencil(c, 3.54, 0.05, side, "porter", 0.18, 0.78, navy);
        stencil(c, 26.15, -0.455, side, registration, 0.35, 1.92, navy);
      }
      if (id === "canada" || id === "porter") {
        const flag = jet ? 30.99 : 27.26;
        c.fillStyle = red;
        c.fillRect(flag, 0.02, 0.115, 0.29);
        c.fillRect(flag + 0.44, 0.02, 0.115, 0.29);
        maple(c, flag + 0.278, 0.165, 0.104, white);
      }
      c.restore();
    }
    // wrap the visor continuously over the curved nose, leaving a central post.
    for (const side of [-1, 1]) {
      c.save();
      c.translate(0, side > 0 ? 0 : h);
      if (a380) {
        c.scale(w / length, (side * h) / girth);
        a380Visor(c);
        c.restore();
        continue;
      }
      c.scale(
        (w / length) * (jet ? spec.cockpit / 3.65 : 0.92),
        ((side * h) / girth) * (jet ? radius / 1.85 : 0.78),
      );
      if (type === "A220-300")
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

export function finPaint({ id, jet, type }) {
  return paintMap(768, 640, (c, w, h) => {
    c.fillStyle = jet ? ink : navy;
    c.fillRect(0, 0, w, h);
    if (type === "A380-800") a380Fin(c);
    else if (id === "canada") maple(c, 499, 342, 151, ink);
    else if (id === "westjet") westJetFin(c, w, h);
    else if (id === "mea") meaFin(c);
    else if (id === "emirates" || id === "skycargo") emiratesFin(c);
    else if (["delta", "united", "southwest"].includes(id)) usFin(c, id, w, h);
    else if (id === "porter") {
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
            "porter",
            58,
            217,
            (i + j) % 3 === 0 ? "#fbffff" : "#9baeca",
          );
      c.restore();
    } else {
      shape(c, "#5296ba", [
        [0, 445],
        [w, 65],
        [w, 222],
        [0, 607],
      ]);
      shape(c, white, [
        [0, 428],
        [w, 48],
        [w, 75],
        [0, 455],
      ]);
    }
    if (type === "A380-800") {
      shape(c, "#040d1a33", [
        [697, 0],
        [701, 0],
        [454, h],
        [451, h],
      ]);
    } else {
      shape(c, "#040d1a56", [
        [638, 0],
        [650, 0],
        [581, h],
        [574, h],
      ]);
    }
    c.fillStyle = "#d4e0e933";
    for (let y = 52; y < h; y += 98) c.fillRect(0, y, w, 1);
  });
}

export function wingletPaint(id) {
  return paintMap(128, 256, (c, w, h) => {
    if (id === "westjet") return westJetFin(c, w, h);
    if (id === "mea") {
      c.fillStyle = white;
      c.fillRect(0, 0, w, h);
      for (const [i, colour] of ["#1475b4", "#db1d35", "#007450"].entries()) {
        c.fillStyle = colour;
        c.fillRect(0.13 * w, (0.03 + i * 0.327) * h, 0.87 * w, 0.278 * h);
      }
    } else {
      c.fillStyle = "#294bb1";
      c.fillRect(0, 0, w, h);
      shape(c, "#ffbf27", [
        [0, h * 0.68],
        [w, h * 0.86],
        [w, h],
        [0, h],
      ]);
      shape(c, "#ed232f", [
        [0, h * 0.46],
        [w, h * 0.68],
        [w, h * 0.84],
        [0, h * 0.66],
      ]);
    }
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

export function nacellePaint({ id, jet }) {
  return paintMap(1024, 512, (c, w, h) => {
    c.fillStyle = white;
    c.fillRect(0, 0, w, h);
    for (const side of [-1, 1]) {
      c.save();
      c.translate(0, side > 0 ? h / 4 : h * 0.75);
      c.scale(1, side);
      if (jet) {
        engineMark(c, side, id, stencil);
        c.restore();
        continue;
      }
      if (id === "porter") stencil(c, 354, -2, side, "www.flyporter.com", 28, 304, navy);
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
