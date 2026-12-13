const deltaBlue = "#12264e",
  unitedBlue = "#0054c9",
  southwestBlue = "#294bb1",
  gold = "#ffbf27",
  red = "#ed232f",
  silver = "#eef1f4";

function fill(c, color, path) {
  c.fillStyle = color;
  c.fill(new Path2D(path));
}

function unitedFin(c) {
  const blue = c.createLinearGradient(370, 334, 685, 0);
  blue.addColorStop(0, "#051c54");
  blue.addColorStop(0.6, unitedBlue);
  blue.addColorStop(1, "#60baf6");
  c.fillStyle = blue;
  c.fillRect(0, 0, 768, 640);

  // the pole sits forward of the leading edge. taper the meridians toward it.
  const globe = new Path2D("M0 110 C425 80 686 235 735 586 L735 650 H0 Z");
  const sky = "#71c9fc";
  c.fillStyle = unitedBlue;
  c.fill(globe);
  c.save();
  c.clip(globe);
  c.translate(227, 227);
  for (let i = 0; i < 13; i++) {
    fill(c, sky, "M0 0 Q275 18 650 105 L650 175 Q290 51 0 0");
    c.rotate(0.211);
  }
  c.restore();
  c.save();
  c.clip(globe);
  for (const arc of [
    "M64 360 C307 425 408 243 231 174",
    "M-25 474 C442 573 558 251 277 167",
    "M-18 572 C539 708 690 304 320 156",
    "M199 678 C589 708 765 320 365 163",
    "M412 689 C695 610 774 294 413 181",
  ]) {
    const ring = new Path2D(arc);
    c.strokeStyle = unitedBlue;
    c.lineWidth = 22;
    c.stroke(ring);
    c.strokeStyle = sky;
    c.lineWidth = 9;
    c.stroke(ring);
  }
  c.restore();
  c.strokeStyle = sky;
  c.lineWidth = 13;
  c.stroke(globe);
}

// fin coordinates run from the leading edge at the root to the swept tip.
export function usFin(c, id, w, h) {
  c.save();
  c.scale(w / 768, h / 640);
  if (id === "united") {
    unitedFin(c);
  } else if (id === "delta") {
    c.fillStyle = deltaBlue;
    c.fillRect(0, 0, 768, 640);
    fill(c, "#a80731", "M191 285 L336 162 H768 L528 404 L499 640 H387 Z");
    fill(c, "#e51939", "M236 227 L322 162 H768 V244 L528 404 Z");
    fill(c, "#ae0a32", "M590 442 L768 512 V640 H557 Z");
    fill(c, "#e51b3a", "M590 442 L768 316 V535 Z");
  } else {
    c.fillStyle = southwestBlue;
    c.fillRect(0, 0, 768, 640);
    fill(c, silver, "M0 0 H768 V348 Q655 538 486 640 H0 Z");
    fill(c, red, "M0 0 H768 V319 Q629 539 444 640 H0 Z");
    fill(c, silver, "M0 0 H708 Q435 415 166 640 H0 Z");
    fill(c, gold, "M0 0 H677 Q400 417 120 640 H0 Z");
  }
  c.restore();
}

function title(c, x, y, side, label, width, height, color, spacing = 0) {
  c.save();
  c.translate(x, y);
  c.scale(-side, 1);
  c.font = "bold 120px Arial, sans-serif";
  c.fillStyle = color;
  c.textAlign = "left";
  const span = c.measureText(label).width + (label.length - 1) * spacing;
  c.scale(width / span, height / 86);
  c.translate(-span / 2, 0);
  if (spacing) {
    for (const letter of label) {
      c.fillText(letter, 0, 0);
      c.translate(c.measureText(letter).width + spacing, 0);
    }
  } else c.fillText(label, 0, 0);
  c.restore();
}

function southwestBody(c, length, low) {
  c.fillStyle = southwestBlue;
  c.fillRect(0, -low, length, 2 * low);
  c.save();
  c.translate(length, 0);
  c.scale(1, low / 3);
  // keep the sweep anchored to the tail cone if the body length changes.
  fill(c, silver, "M-16 3 Q-10 1.6 -8.4 -3 H-1.9 Q-4.2 1.1 -10 3 Z");
  fill(c, red, "M-15.7 3 Q-9.9 1.6 -8.2 -3 H-2.1 Q-4.5 1.1 -10.5 3 Z");
  fill(c, silver, "M-15.7 3 Q-9.9 1.6 -8.2 -3 H-5 Q-7.4 1.9 -13.1 3 Z");
  fill(c, gold, "M-15.7 3 Q-9.9 1.6 -8.2 -3 H-5.2 Q-7.6 1.9 -13.5 3 Z");
  c.restore();
}

// united and southwest lettering sits behind the cabin windows.
export function usBody(c, id, side, length, low) {
  c.save();
  if (id === "southwest") {
    southwestBody(c, length, low);
    title(c, 11.12, 0.22, side, "Southwest", 9.96, 1.66, "#ffffff");
  } else {
    c.scale(length / 39, low / 3);
    if (id === "united") {
      const belly = new Path2D("M1 3 C5 -1.1 19 2.49 26 1.77 Q34 1.34 39 -0.2");
      c.fillStyle = "#b8bfca";
      const underside = new Path2D(belly);
      underside.lineTo(39, 3);
      c.fill(underside);
      c.strokeStyle = "#122f70";
      c.lineWidth = 0.135;
      c.stroke(belly);
      title(c, 11.74, -0.04, side, "UNITED", 10.17, 1.31, unitedBlue, 19);
    } else {
      fill(c, deltaBlue, "M1.9 3 C7 0.06 24 -0.44 31.3 3 Z");
    }
  }
  c.restore();
}

function bellyHeart(c, low) {
  // draw across the shared belly seam once, with the point facing aft.
  c.translate(8.6, low);
  c.rotate(-Math.PI / 2);
  const heart = new Path2D("M0 -0.82 C-1.43 -1.65 -2.42 -0.14 0 1.17 C2.42 -0.14 1.43 -1.65 0 -0.82");
  const bands = c.createLinearGradient(0, -0.85, -0.75, 0.4);
  bands.addColorStop(0, gold);
  bands.addColorStop(0, silver);
  bands.addColorStop(0.04, silver);
  bands.addColorStop(0.04, red);
  bands.addColorStop(0.86, red);
  bands.addColorStop(0.86, silver);
  bands.addColorStop(0.9, silver);
  bands.addColorStop(0.9, southwestBlue);
  c.fillStyle = bands;
  c.fill(heart);
  c.strokeStyle = silver;
  c.lineWidth = 0.065;
  c.stroke(heart);
}

export function usTitles(c, id, side, length, low) {
  c.save();
  if (id === "delta") {
    title(c, 8.99 - side * 0.61, -0.75, side, "DELTA", 4.1, 0.75, deltaBlue, 30);
    c.translate(8.99 + side * 2.26, -0.73);
    c.scale(-side, 1);
    fill(c, "#e51939", "M-0.54 -0.08 L0 -0.87 L0.54 -0.08 L0 -0.31 Z M-0.54 0 L0 -0.22 L0.54 0 Z");
    fill(c, "#a80731", "M0 -0.87 L0.54 -0.08 L0 -0.31 Z M0 0 V-0.22 L0.54 0 Z");
  } else if (id === "southwest" && side === 1) {
    bellyHeart(c, low);
  }
  c.restore();
}
