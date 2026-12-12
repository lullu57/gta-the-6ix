// the flight resource owns all motion. these instruments only read its published state.
const heading = (angle) => ((Math.round((angle * 180) / Math.PI + 90) % 360) + 360) % 360;
const bearing = (angle) => String(heading(angle) || 360).padStart(3, "0") + "°";

export function flightPose(raw) {
  if (!raw) return null;
  const fields = raw.split(",").map(Number);
  if (fields.length !== 11 || !fields.every(Number.isFinite)) return null;
  const [x, y, z, heading, pitch, bank, speed, throttle, verticalSpeed, state, turnback] = fields;
  return { x, y, z, heading, pitch, bank, speed, throttle, verticalSpeed, state, turnback };
}

export function createInstruments(view) {
  const box = document.createElement("div");
  box.className = "flight-deck";
  box.innerHTML = `
    <div class="flight-bearing"><span class="compass"></span><strong></strong></div>
    <div class="flight-data">
      <div><span>Airspeed</span><strong class="airspeed"></strong> km/h</div>
      <div><span>Altitude</span><strong class="altitude"></strong> m</div>
      <div class="power"><span>Throttle</span><strong></strong>%</div>
      <div class="power-bar"><i></i></div>
    </div>
    <div class="flight-message" role="status"><strong></strong><span></span></div>
    <div class="flight-help"><span><b>W S</b> Throttle</span><span><b>A D</b> Bank</span><span><b>↑ ↓</b> Pitch</span><span><b>Space</b> Brake</span><span><b>C</b> Camera</span></div>`;
  view.append(box);
  const find = (s) => box.querySelector(s);
  const airspeed = find(".airspeed"),
    altitude = find(".altitude"),
    throttle = find(".power strong");
  const compass = find(".flight-bearing strong"),
    card = find(".compass"),
    power = find(".power-bar i");
  const title = find(".flight-message strong"),
    hint = find(".flight-message span");
  const touch = matchMedia("(pointer:coarse)");
  const set = (el, value) => {
    if (el.textContent !== value) el.textContent = value;
  };
  function notice(text, detail = "") {
    set(title, text);
    set(hint, detail);
  }
  return (p) => {
    const direction = heading(p.heading);
    set(airspeed, String(Math.round(p.speed * 3.6)));
    set(altitude, String(Math.round(p.y)));
    set(throttle, String(Math.round(p.throttle * 100)));
    power.style.transform = "scaleX(" + p.throttle + ")";
    set(compass, bearing(p.heading));
    set(card, ["N", "NE", "E", "SE", "S", "SW", "W", "NW"][Math.round(direction / 45) % 8]);
    box.dataset.state = p.state;
    if (p.state === 5)
      return notice(
        "Flight ended",
        touch.matches ? "Tap Reset to fly again" : "Press X to return to the runway",
      );
    if (p.state === 4 && p.throttle < 0.05)
      return notice("Touchdown", p.speed > 0 ? "Brake to a stop" : "Ready to take off again");
    if (p.state === 3)
      return notice(
        "Stall",
        touch.matches ? "Push up on the stick to add power" : "Hold W to recover airspeed",
      );
    if (p.turnback) return notice("Turning back", "Edge of flight area");
    if (p.state === 0)
      return notice(
        "Island runway 36",
        touch.matches ? "Push the stick up to take off" : "Hold W to take off",
      );
    if (p.state === 1 || p.state === 4)
      return notice("Takeoff", p.throttle < 0.6 ? "Increase throttle" : "Liftoff at 83 km/h");
    const inbound = p.x >= 740 && p.x <= 2350 && Math.abs(p.z + 155) < 150 && Math.sin(p.heading) < -0.9;
    const approaching = p.x > 1500 && inbound && p.y < 140;
    if (approaching)
      return notice(
        "Final approach  ·  36",
        touch.matches ? "Hold Brake through touchdown" : "Hold Space through touchdown",
      );
    if (p.y >= 719) return notice("Altitude limit", "720 m");
    if (p.y < 95 && !inbound && p.x < 510)
      return notice("Low altitude", touch.matches ? "Climb to clear the skyline" : "Hold ↑ to climb");
    if (p.y > 20 && p.y < 95 && inbound && p.verticalSpeed > 0)
      return notice("Climbing", touch.matches ? "Use the stick to bank" : "Release W to hold throttle");
    notice("");
  };
}

// the flight chart shares the ground map's cached street texture. the runway is
// beyond its southern boundary, so give the plane its own north-up viewport.
export function flightChart(button, atlas, bounds) {
  const canvas = button.querySelector("canvas"),
    ctx = canvas.getContext("2d");
  const address = button.querySelector(".street");
  const [north, east, south, west] = bounds;
  const airWest = west + 600,
    airNorth = north - 600;
  const airWidth = airWest - east + 600,
    airHeight = 2350 - airNorth;
  const strip = airWest + 155;
  const map = document.createElement("canvas");
  map.width = airWidth / 2;
  map.height = airHeight / 2;
  const g = map.getContext("2d");
  g.scale(0.5, 0.5);
  g.fillStyle = "#142334";
  g.fillRect(0, 0, airWidth, airHeight);
  g.fillStyle = "#174968";
  g.beginPath();
  g.moveTo(0, 1295 - airNorth);
  g.lineTo(airWidth, -270 - airNorth);
  g.lineTo(airWidth, airHeight);
  g.lineTo(0, airHeight);
  g.fill();
  g.drawImage(atlas, airWest - west, north - airNorth, west - east, south - north);
  g.fillStyle = "#2a5657";
  g.beginPath();
  g.roundRect(strip - 145, 670 - airNorth, 280, 900, 130);
  g.fill();
  g.strokeStyle = "#e6bf76";
  g.lineWidth = 10;
  g.setLineDash([32, 28]);
  g.beginPath();
  g.moveTo(strip, 270 - airNorth);
  g.lineTo(strip, 2270 - airNorth);
  g.stroke();
  g.setLineDash([]);
  g.fillStyle = "#f4f9ed";
  g.fillRect(strip - 23, 740 - airNorth, 46, 760);
  g.fillStyle = "#1a2c3c";
  g.fillRect(strip - 6, 760 - airNorth, 12, 720);
  let last;
  return (p, force) => {
    const full = button.ariaExpanded === "true";
    const w = canvas.clientWidth,
      h = canvas.clientHeight;
    if (!w || !h) return;
    if (
      !force &&
      last &&
      last.full === full &&
      last.w === w &&
      last.h === h &&
      Math.hypot(p.x - last.x, p.z - last.z) < 1 &&
      Math.abs(p.heading - last.heading) < 0.01
    )
      return;
    last = { ...p, w, h, full };
    const dpr = Math.min(2, devicePixelRatio);
    if (canvas.width !== Math.round(w * dpr) || canvas.height !== Math.round(h * dpr)) {
      canvas.width = Math.round(w * dpr);
      canvas.height = Math.round(h * dpr);
    }
    const scale = full ? Math.min((w - 10) / airWidth, (h - 10) / airHeight) : w / 3400;
    const left = full ? (w - airWidth * scale) / 2 : w / 2 - (airWest - p.z) * scale;
    const top = full ? (h - airHeight * scale) / 2 : h / 2 - (p.x - airNorth) * scale;
    const X = (z) => left + (airWest - z) * scale,
      Y = (x) => top + (x - airNorth) * scale;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.fillStyle = "#0c1725";
    ctx.fillRect(0, 0, w, h);
    ctx.drawImage(map, left, top, airWidth * scale, airHeight * scale);
    ctx.strokeStyle = "#eabb73";
    ctx.setLineDash([4, 4]);
    ctx.lineWidth = 1;
    ctx.strokeRect(left, top, airWidth * scale, airHeight * scale);
    ctx.setLineDash([]);
    ctx.font = "600 12px system-ui";
    ctx.textAlign = "center";
    ctx.lineWidth = 3;
    ctx.strokeStyle = "#0c1725";
    function label(text, x, y) {
      ctx.strokeText(text, x, y);
      ctx.fillStyle = "#f9fafc";
      ctx.fillText(text, x, y);
    }
    for (const [x, z, text] of [
      [-209, -357, "CN Tower"],
      [-1710, -930, "Eaton Centre"],
      [1120, -155, "Island runway"],
    ]) {
      if (x < 0) {
        ctx.beginPath();
        ctx.arc(X(z), Y(x), 3, 0, Math.PI * 2);
        ctx.fillStyle = "#ffcc70";
        ctx.fill();
      }
      if (full) label(text, X(z) + (x > 0 ? 60 : 0), Y(x) - 8);
    }
    ctx.save();
    ctx.translate(X(p.z), Y(p.x));
    ctx.rotate(p.heading + Math.PI / 2);
    const glyph = new Path2D(
      "M0 -12 Q2 -12 2 -4 L11 1 L11 4 L2 2 L1.5 8 L5 10 L5 12 L0 11 L-5 12 L-5 10 L-1.5 8 L-2 2 L-11 4 L-11 1 L-2 -4 Q-2 -12 0 -12",
    );
    ctx.lineJoin = "round";
    ctx.stroke(glyph);
    ctx.fillStyle = "#75ffda";
    ctx.fill(glyph);
    ctx.restore();
    label("N", w - 14, 16);
    const dist = Math.hypot(1120 - p.x, -155 - p.z);
    const title =
      dist < 392 && Math.abs(p.z + 155) < 60
        ? "Island runway"
        : "RWY  ·  " + bearing(Math.atan2(1120 - p.x, 155 + p.z)) + "  " + (dist / 1000).toFixed(1) + " km";
    if (address.textContent !== title) address.textContent = title;
  };
}
