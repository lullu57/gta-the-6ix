const red = "#db1d35",
  green = "#007450",
  blue = "#1475b4",
  gold = "#b78b38",
  white = "#fbfcff";

function fill(c, color, path) {
  c.fillStyle = color;
  c.fill(new Path2D(path));
}

// coordinates are relative to the bottom of the cedar, including the flared trunk.
function cedar(c, x, y, size) {
  c.save();
  c.translate(x, y);
  c.scale(size / 300, size / 300);
  fill(c, green, "M-127 0 Q-23 -2 -16 -20 L-4 -265 L5 -266 L15 -21 Q20 -4 122 0 Z");
  for (let j = 0; j < 11; j++) {
    const width = 37 + 14.5 * j + 6 * Math.sin(2.3 * j);
    for (const side of [-1, 1]) {
      c.save();
      c.scale(side, 1);
      c.translate(0, -288 + 19.5 * j + side * 3);
      // branch fans alternate length to break up the silhouette at flying distance.
      const tip = width + 5 * Math.sin(1.3 * j + side);
      c.fillStyle = green;
      c.beginPath();
      c.moveTo(0, 0);
      for (let i = 1; i <= 9; i++) c.lineTo((tip * i) / 9, i * 3 + ((i + j) % 3) * 5);
      c.lineTo(tip + 3, 40);
      for (let i = 8; i >= 0; i--) c.lineTo((tip * i) / 9, 39 - (i % 2) * 8 + Math.sin(j + i) * 4);
      c.fill();
      c.restore();
    }
  }
  c.restore();
}

export function meaFin(c) {
  c.fillStyle = white;
  c.fillRect(0, 0, 768, 640);
  fill(c, red, "M350 48 Q588 15 780 18 L780 112 Q552 104 355 140 Z");
  fill(c, red, "M0 654 Q493 545 780 465 V654 Z");
  cedar(c, 502, 439, 288);
}

export function meaBody(c, side) {
  // the thin secondary ribbon changes colour across the two sides of the aircraft.
  const [front, rear] = side > 0 ? [green, blue] : [blue, green];
  fill(
    c,
    red,
    "M2.1 0.73 C9.2 -2.25 17.4 0.86 25 -0.11 C29 -0.59 32 -2.08 36 -3.15 L36 -1.39 C31 -1.38 27.6 0.62 20.7 0.31 C14 0.02 8.4 -1.13 2.1 0.73",
  );
  fill(c, front, "M3.4 0.7 C9 -0.82 12.9 -0.06 20.8 0.38 C14 0.32 9 -0.53 3.4 0.7");
  fill(c, rear, "M15.3 -0.41 Q23.6 0.49 29.8 -1.51 Q24.2 0.19 15.3 -0.41");
}

function meaMark(c, side, x, y, height) {
  c.save();
  c.translate(x, y);
  c.scale((-side * height) / 100, height / 100);
  c.font = "bold 144px Georgia, 'Times New Roman', serif";
  c.textAlign = "center";
  c.scale(1.87, 1);
  for (const [index, color] of [red, green, blue].entries()) {
    c.fillStyle = color;
    c.fillText("MEA"[index], (index - 1) * 111, 0);
  }
  c.restore();
}

export function meaTitles(c, side, stencil) {
  meaMark(c, side, 8.11, 1.14, 0.76);
  stencil(c, 22.96, -0.91, side, "MIDDLE EAST AIRLINES", 0.21, 5.54, "#45585d");
  stencil(c, 26.92, 0.53, side, "AIRBUS A320", 0.15, 1.51, "#203044", true);
}

export function emiratesFin(c) {
  c.fillStyle = white;
  c.fillRect(0, 0, 768, 640);
  fill(c, green, "M0 0 H788 V60 C602 53 509 201 210 298 L0 280 Z");
  fill(c, "#12171d", "M0 544 C432 489 520 221 778 195 V345 C555 337 457 610 0 650 Z");
  fill(c, "#dc122a", "M0 0 L479 0 C298 257 444 440 708 544 L768 674 H0 Z");
  const fold = c.createLinearGradient(350, 130, 742, 470);
  fold.addColorStop(0, "#00000000");
  fold.addColorStop(0.35, "#23334929");
  fold.addColorStop(0.53, "#ffffff18");
  fold.addColorStop(1, "#00000010");
  c.fillStyle = fold;
  c.fillRect(0, 0, 768, 640);
}

export function emiratesBody(c, side, low, cargo, stencil) {
  c.fillStyle = "#d91029";
  c.fillRect(8.2, 2.42, 50, low - 2.41);
  if (side > 0) {
    c.save();
    c.translate(33.2, low + 1.63);
    stencil(c, 0, 0, -1, "Emirates", 3.67, 31, white, true, "Georgia, serif");
    c.restore();
  }
  if (cargo && side < 0) {
    c.strokeStyle = "#758496";
    c.lineWidth = 0.077;
    c.beginPath();
    c.roundRect(49.7, -2.52, 4.1, 3.53, 0.24);
    c.stroke();
    c.fillStyle = "#687688";
    for (let i = 0; i < 6; i++) c.fillRect(50 + i * 0.61, -2.52, 0.3, 0.09);
  }
}

export function emiratesTitles(c, side, cargo, stencil) {
  const font = "Georgia, 'Times New Roman', serif";
  stencil(c, 16, -2.73, side, "الإمارات", 0.96, 6.2, gold, true);
  stencil(c, 16, -0.85, side, "Emirates", 1.83, 14.38, gold, true, font);
  if (cargo) stencil(c, 34.4, -0.12, side, "SkyCargo", 2.12, 16.95, "#d71933", true, font);
  stencil(c, 15.77, 0.83, side, cargo ? "emirates.com/skycargo" : "www.emirates.com", 0.34, 5.49, "#293648");
  c.fillStyle = red;
  c.fillRect(53.5, -1.53, 0.23, 0.52);
  c.fillStyle = green;
  c.fillRect(53.73, -1.53, 0.78, 0.174);
  c.fillStyle = "#12171d";
  c.fillRect(53.73, -1.18, 0.78, 0.17);
}

export function engineMark(c, side, id, stencil) {
  if (id === "mea") {
    cedar(c, 487, -1, 78);
    meaMark(c, side, 487, 33, 27);
  } else {
    stencil(c, 464, 21, side, "الإمارات", 77, 349, gold, true);
  }
}
