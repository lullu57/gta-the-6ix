import * as T from "./three.js";

const blades = [
  "Hyde",
  "Steiner",
  "Filbert",
  "Lombard",
  "Hayes",
  "Wisconsin",
  "Fillmore",
  "Chestnut",
  "Francisco",
  "Taylor",
  "Jones",
  "Grove",
];

// crossed canopies use irregular clusters, with smaller highlights at the
// upper left. the same cutout sheet carries the street names and stop signs.
export function streetMaterial() {
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = 1024;
  const ctx = canvas.getContext("2d");
  let seed = 123;
  const random = () => (seed = (Math.imul(1664525, seed) + 1013904223) >>> 0) / 4294967296;
  for (let i = 0; i < 16; i++) {
    ctx.setTransform(1, 0, 0, 1, (i % 4) * 256, Math.floor(i / 4) * 256);
    if (i < 3) {
      ctx.fillStyle = "#5c4c39";
      ctx.beginPath();
      ctx.moveTo(120, 254);
      ctx.lineTo(128, 72);
      ctx.lineTo(137, 254);
      ctx.fill();
      for (let k = 0; k < 12; k++) {
        ctx.beginPath();
        ctx.strokeStyle = "#514233";
        ctx.lineWidth = 3 + random() * 3;
        ctx.moveTo(128, 205 - random() * 33);
        ctx.lineTo(128 + (random() - 0.5) * 99, 115);
        ctx.stroke();
      }
      for (let n = 0; n < 84; n++) {
        const angle = n * 2.4,
          radius = Math.sqrt(random());
        const x = 128 + Math.cos(angle) * radius * 91,
          y = 102 + Math.sin(angle) * radius * 67;
        const r = 15 + random() * 18;
        const sun = 0.85 - y / 210 + random() * 0.36;
        for (let leaf = 0; leaf < 130; leaf++) {
          const a = random() * 6.28,
            d = r * Math.sqrt(random());
          const u = Math.cos(a) * d,
            v = Math.sin(a) * d;
          const light = 16 + sun * 18 - (9 * v) / r + random() * 9;
          ctx.fillStyle =
            "hsl(" + (i === 1 ? 88 : i === 2 ? 108 : 79) + " " + (26 + random() * 18) + "% " + light + "%)";
          ctx.beginPath();
          ctx.ellipse(x + u, y + v, 2 + random() * 4, 1 + random() * 3, a, 0, 6.29);
          ctx.fill();
        }
      }
    } else if (i === 3) {
      ctx.beginPath();
      for (let j = 0; j < 8; j++)
        ctx.lineTo(
          128 + 131 * Math.cos(((j + 0.5) * Math.PI) / 4),
          128 + 131 * Math.sin(((j + 0.5) * Math.PI) / 4),
        );
      ctx.closePath();
      ctx.lineWidth = 8;
      ctx.strokeStyle = "#fff";
      ctx.stroke();
      ctx.fillStyle = "#c12221";
      ctx.fill();
      ctx.font = "bold 73px Arial";
      ctx.textAlign = "center";
      ctx.fillStyle = "#fff";
      ctx.fillText("STOP", 128, 154, 208);
    } else {
      ctx.fillStyle = "#f8f8ed";
      ctx.fillRect(0, 0, 256, 256);
      ctx.lineWidth = 5;
      ctx.strokeStyle = "#3b3e38";
      ctx.strokeRect(6, 8, 244, 240);
      ctx.setTransform(1, 0, 0, 3, (i % 4) * 256, Math.floor(i / 4) * 256);
      ctx.fillStyle = "#202328";
      ctx.font = "bold 39px Arial";
      ctx.textAlign = "center";
      ctx.fillText(blades[i - 4].toUpperCase() + " ST", 128, 57, 225);
    }
  }
  const map = new T.CanvasTexture(canvas);
  map.colorSpace = T.SRGBColorSpace;
  return new T.MeshBasicMaterial({
    map,
    side: T.DoubleSide,
    vertexColors: true,
    alphaTest: 0.44,
    toneMapped: false,
  });
}

const white = 0xffffff;
export function tree(face, x, y, z, scale, angle) {
  for (let i = 0; i < 3; i++) {
    const a = angle + (i * Math.PI) / 3;
    const dx = Math.cos(a) * scale * 0.37,
      dz = Math.sin(a) * scale * 0.37;
    face(
      [x - dx, y, z - dz],
      [x + dx, y, z + dz],
      [x + dx, y + scale, z + dz],
      [x - dx, y + scale, z - dz],
      white,
      i,
    );
  }
}

function post(face, x, y, z, h, r, color) {
  for (let i = 0; i < 5; i++) {
    const a = (i * 2 * Math.PI) / 5,
      b = ((i + 1) * 2 * Math.PI) / 5;
    const at = (u, v) => [x + r * Math.cos(u), y + v, z + r * Math.sin(u)];
    face(at(a, 0), at(b, 0), at(b, h), at(a, h), color);
  }
}

export function streetDetails(solid, cutout, height, [a, b, c, d, half, left, right, name]) {
  const length = Math.hypot(c - a, d - b);
  if (length < 28) return;
  const dx = (c - a) / length,
    dz = (d - b) / length;
  const at = (p, q, h) => {
    const x = a + dx * p - dz * q,
      z = b + dz * p + dx * q;
    return [x, height(x, z) + h, z];
  };
  const index = blades.indexOf(name.split(" ")[0]);
  const n = Math.abs(Math.floor(a * 73 + b * 7));
  const hyde = name === "Hyde Street";
  const park = name === "Steiner Street" && a >= 1935 && a < 2142;
  if (park) {
    // the lawn on the far side of steiner rises toward alamo square.
    for (let u = 7; u < length - 7; u += 4)
      for (let q = 9; q < 81; q += 4) {
        const v = Math.min(u + 4, length - 7);
        solid(at(u, q, 0.082), at(v, q, 0.082), at(v, q + 4, 0.082), at(u, q + 4, 0.082), 0x87925b);
      }
    for (let k = 0; k < 22; k++) {
      const [x, y, z] = at(14 + ((k * 71) % 75), 14 + ((k * 37) % 61), 0.03);
      tree(cutout, x, y, z, 7 + (k % 6), k);
    }
  }
  for (let dir of [-1, 1]) {
    const off = dir * (half + 1.05);
    for (let u = 14 + ((n + (dir + 1) * 5) % 13); u < length - 9; u += 20 + (n % 8)) {
      const [x, y, z] = at(u, off, 0.2);
      if (Math.abs(x + 900) < 22 && z > 1843 && z < 2002) continue;
      const h = (park || hyde ? 4.15 : 4.85) + Math.abs(Math.sin(u * 0.38)) * 1.8;
      // leave the views across the plaza and the lake open. the campus
      // survey supplies its own trees on the approach to sather gate.
      if (
        z < -10000 &&
        ((name === "Lakeside Drive" && dir > 0) ||
          (name === "14th Street" && x < -1100 && x > -1300) ||
          (name === "Telegraph Avenue" && (x < -8190 || (x > -1710 && x < -1450))))
      )
        continue;
      // soil and iron edging anchor each trunk in the sidewalk.
      const grate = (i, j) => at(u + i, off + j, 0.326);
      solid(grate(-0.74, -0.61), grate(0.74, -0.61), grate(0.74, 0.61), grate(-0.74, 0.61), 0x574d44);
      tree(cutout, x, y, z, h, u);
    }
    if (index < 0 || !(dir === 1 ? right : left)) continue;
    const [x, y, z] = at(dir === 1 ? length - 7.25 : 7.25, dir * (half + 1.18), 0.2);
    post(solid, x, y, z, 3.67, 0.042, 0x6a6a66);
    const board = (u, h) => [x - dx * dir * 0.075 - dz * u * dir, y + h, z - dz * dir * 0.075 + dx * u * dir];
    const blade = (u, h) => [x - dx * u * dir, y + h, z - dz * u * dir];
    if (!hyde) cutout(board(-0.37, 2.1), board(0.37, 2.1), board(0.37, 2.84), board(-0.37, 2.84), white, 3);
    cutout(blade(-0.62, 3.19), blade(0.62, 3.19), blade(0.62, 3.46), blade(-0.62, 3.46), white, 4 + index);
  }
  if (name === "Filbert Street" || name === "Wisconsin Street" || name === "Fillmore Street") {
    const steps = Math.ceil(length / 44),
      side = half + 1.83;
    for (let i = 0; i <= steps; i++) {
      const pos = 8 + (i * (length - 16)) / steps;
      const [x, y, z] = at(pos, side, 0);
      post(solid, x, y, z, 9.25, 0.12, 0x6c5742);
      if (i === steps) break;
      const end = 8 + ((i + 1) * (length - 16)) / steps;
      for (const q of [-0.42, 0.42]) {
        const cable = (t, h) => at(pos + (end - pos) * t, side + q, 9 - 2.6 * t * (1 - t) + h);
        for (let j = 0; j < 6; j++) {
          const t = j / 6,
            u = (j + 1) / 6;
          solid(cable(t, 0), cable(u, 0), cable(u, 0.032), cable(t, 0.032), 0x323231);
        }
        solid(
          at(pos - 0.08, side, 8.86),
          at(pos - 0.08, side + q, 8.86),
          at(pos - 0.08, side + q, 9.02),
          at(pos - 0.08, side, 9.02),
          0x534738,
        );
      }
    }
  }
}
