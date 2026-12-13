import * as T from "./three.js";
import { canvasMap } from "./surfaces.js";
import { mobile } from "./mobile.js";

export function cockpit(plane) {
  const enclosure = new T.Object3D();
  enclosure.visible = false;
  plane.add(enclosure);
  const dark = new T.MeshStandardMaterial({ color: 0x222a35, roughness: 0.75 });
  const bars = [];
  function post(a, b, width) {
    const start = new T.Vector3(...a),
      end = new T.Vector3(...b);
    const mid = start.clone().lerp(end, 0.5);
    const q = new T.Quaternion().setFromUnitVectors(
      new T.Vector3(0, 1, 0),
      end.clone().sub(start).normalize(),
    );
    bars.push(
      new T.BoxGeometry(width, start.distanceTo(end), width)
        .applyQuaternion(q)
        .translate(mid.x, mid.y, mid.z),
    );
  }
  for (const s of [-1, 1]) {
    post([1.32 * s, -0.27, -0.57], [1.12 * s, 0.67, -0.25], 0.119);
    post([1.32 * s, -0.27, -0.57], [1.085 * s, -0.27, -1.18], 0.096);
    post([1.12 * s, 0.67, -0.25], [1.031 * s, 0.58, -0.761], 0.131);
    post([1.085 * s, -0.27, -1.18], [1.031 * s, 0.58, -0.761], 0.075);
    bars.push(new T.BoxGeometry(0.193, 1.02, 2.46).translate(s * 1.31, -0.76, 0.217));
  }
  post([0, -0.27, -1.22], [0, 0.578, -0.733], 0.078);
  bars.push(new T.BoxGeometry(2.44, 0.175, 2.2).translate(0, 0.732, 0.29));
  bars.push(new T.BoxGeometry(2.64, 1.15, 0.51).translate(0, -0.857, -1.19));
  bars.push(new T.BoxGeometry(2.61, 0.17, 2.41).translate(0, -1.29, -0.26));
  bars.push(new T.BoxGeometry(2.48, 0.059, 0.577).translate(0, -0.295, -1.159));
  enclosure.add(new T.Mesh(T.mergeGeometries(bars), dark));
  const width = mobile ? 1280 : 1920;
  const map = canvasMap(width, width / 4, () => {});
  if (mobile) {
    // the panel fills the foreground and is repainted twenty times a second.
    map.generateMipmaps = false;
    map.minFilter = T.LinearFilter;
    map.anisotropy = 1;
  }
  map.flipY = true;
  const panel = new T.Mesh(
    new T.PlaneGeometry(2.375, 0.594),
    new T.MeshBasicMaterial({ map, toneMapped: false }),
  );
  panel.position.set(0, -0.613, -0.927);
  enclosure.add(panel);
  const c = map.image.getContext("2d");
  c.scale(width / 1920, width / 1920);
  let since = 1;
  return (visible, pose, dt, spec) => {
    enclosure.visible = visible;
    since += dt;
    if (!visible || since < 1 / 20) return;
    since = 0;
    enclosure.position.set(0, spec.center + (spec.cockpitHeight ?? 0.723), -spec.length / 2 + spec.cockpit);
    instruments(c, pose, spec.engines?.length === 2);
    map.needsUpdate = true;
  };
}
function instruments(c, pose, quad) {
  c.fillStyle = "#303b49";
  c.fillRect(0, 0, 1920, 480);
  const { speed, bank, pitch, heading, jet, verticalSpeed, throttle, y } = pose;
  const degrees = (((90 + (heading * 180) / Math.PI) % 360) + 360) % 360;
  const knots = Math.round(speed * 1.94384),
    feet = Math.round(y * 3.28084);
  const bearing = String(Math.round(degrees) % 360 || 360).padStart(3, "0");
  const green = "#72ffab",
    white = "#e9f4ff",
    blue = "#87e9ff",
    slate = "#0b121b";
  const rect = (x, y, w, h, color) => {
    c.fillStyle = color;
    c.fillRect(x, y, w, h);
  };
  const label = (x, y, text, size, color = white) => {
    c.fillStyle = color;
    c.font = "bold " + size + "px monospace";
    c.textAlign = "center";
    c.fillText(text, x, y);
  };
  const arc = (x, y, r, a, b, color, width) => {
    c.beginPath();
    c.arc(x, y, r, a, b);
    c.lineWidth = width;
    c.strokeStyle = color;
    c.stroke();
  };
  const base = c.createLinearGradient(0, 0, 0, 480);
  base.addColorStop(0, "#43505f");
  base.addColorStop(0.25, jet ? "#252e3b" : "#2a3442");
  base.addColorStop(1, "#101821");
  rect(0, 0, 1920, 480, base);
  const values = [
    "VOR 1",
    "IAS  " + knots,
    "HDG  " + bearing,
    "ALT  " + feet,
    jet ? pose.airline.model : "Q400",
    "V/S  " + Math.round(verticalSpeed * 196.85),
    "HDG  " + bearing,
    "IAS  " + knots,
    "VOR 2",
  ];
  c.save();
  c.translate(0, 9);
  for (let x = 82; x < 1870; x += 218) {
    rect(x - 63, 7, 126, 43, "#202833");
    rect(x - 60, 10, 120, 36, "#060e17");

    const text = values[(x - 82) / 218];
    label(x, 36, text, Math.min(21, 184 / text.length), "#b3e9fd");
    const knob = x + 108;
    arc(knob, 32, 17, 0, 6.29, "#101722", 15);
    arc(knob, 30, 10, 0, 6.29, "#637589", 15);
    rect(knob - 2, 14, 4, 14, white);
    for (const side of [-1, 1]) rect(knob + side * 30, 15, 6, 8, "#84f5b2");
  }
  c.restore();
  for (let i = 0; i < 5; i++) {
    c.save();
    c.translate(220 + i * 370, 228);
    rect(-181, -165, 362, 356, "#101a20");
    rect(-176, -160, 352, 346, "#4d5663");
    rect(-173, -157, 346, 340, "#060a0f");
    rect(-158, -142, 316, 291, slate);
    for (let k = -4; k <= 4; k++) rect(k * 31 - 10, 159, 20, 13, "#2b3747");
    for (const x of [-164, 164]) for (const t of [-149, 174]) arc(x, t, 2, 0, 6.29, "#7d8896", 4);
    if (i === 1 || i === 3) {
      c.save();
      c.beginPath();
      c.rect(-101, -112, 202, 219);
      c.clip();
      c.rotate(-bank);
      c.translate(0, pitch * 260);
      rect(-250, -350, 500, 350, "#298acf");
      rect(-250, 0, 500, 350, "#99552c");
      rect(-245, -2, 490, 4, white);
      for (let j = -6; j <= 6; j++) {
        const w = j % 2 ? 17 : 35;
        rect(-w, j * 23, w * 2, 2, white);
        if (j !== 0 && j % 2 === 0) label(w + 18, j * 23 + 6, Math.abs(j * 5), 14);
      }
      c.restore();
      rect(-77, -3, 55, 6, "#ffde39");
      rect(21, -3, 55, 6, "#ffde39");
      rect(-5, -5, 10, 10, "#ffde39");
      label(0, -121, "FD      " + bearing + "°      ALT", 16, green);
      for (const dir of [-1, 1]) {
        const v = dir < 0 ? knots : feet,
          d = dir < 0 ? 10 : 100;
        rect(dir * 126 - 26, -110, 52, 218, "#344355");
        for (let t = -3; t <= 3; t++) {
          const tick = Math.floor(v / d + t) * d;
          const pos = ((v - tick) / d) * 36;
          if (tick >= 0 && Math.abs(pos) < 98) label(dir * 126, pos + 6, tick, 15);
        }
        rect(dir * 125 - 34, -16, 68, 33, white);
        rect(dir * 125 - 32, -14, 64, 29, slate);
        label(dir * 125, 8, v, 23, green);
      }
      label(0, 133, "KT       1013       FT", 19, blue);
    } else if (i === 2) {
      label(0, -116, jet ? "ENG    N1" : "ENG    TRQ", 18, blue);
      const count = quad ? 4 : 2;
      const radius = quad ? 29 : 52;
      for (let engine = 0; engine < count; engine++) {
        const x = ((engine + 0.5) / count - 0.5) * 308;
        if (quad) label(x, -79, engine + 1, 16, blue);
        arc(x, -31, radius, -3.48, 0.35, white, 4);
        arc(x, -31, radius, -3.48, -3.48 + 3.82 * throttle, green, quad ? 4 : 6);
        label(x, -13, Math.round(throttle * 100) + "%", quad ? 19 : 24, green);
      }
      label(0, 64, Math.round(verticalSpeed * 196.85), 21);
      label(0, 113, "V/S   FT/MIN", 16, blue);
    } else {
      label(0, -119, "GS  " + knots + "    " + bearing + "°    TRK", 19, green);
      c.save();
      c.beginPath();
      c.rect(-154, -107, 308, 212);
      c.clip();
      c.translate(0, 52);
      for (const r of [50, 100, 126]) arc(0, 0, r, -3.432, 0.29, "#627688", 2);
      c.save();
      c.rotate((-degrees * Math.PI) / 180);
      for (let j = 0; j < 72; j++) {
        rect(-1, -125, 2, j % 2 ? 6 : 13, white);
        if (j % 6 === 0) label(0, -133, String(j / 2).padStart(2, "0"), 15);
        c.rotate(Math.PI / 36);
      }
      c.restore();
      rect(-2, -107, 4, 100, "#ef63ff");
      rect(-2, -18, 4, 56, "#ffdb5c");
      rect(-21, 2, 42, 4, "#ffdb5c");
      rect(-9, 28, 18, 4, "#ffdb5c");
      c.restore();
      label(0, 131, "HDG  " + bearing + "°", 20, blue);
    }
    c.restore();
  }
}
