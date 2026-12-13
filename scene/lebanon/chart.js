// town coordinates from openstreetmap. the summit comes from the elevation grid.
const destinations = [
  ["Beirut", 33.89592, 35.47843, -1, 64],
  ["Tripoli", 34.43736, 35.83486, -1, 130],
  ["Baalbek", 34.00965, 36.21171, 1, 240],
  ["Tyre", 33.27212, 35.1964, -1, 38],
  ["Sidon", 33.56423, 35.37532, -1, 25],
  ["Byblos", 34.1237, 35.64936, -1, 135],
  ["Zahle", 33.84771, 35.9025, 1, 310],
  ["Qurnat as Sawda", 34.30046, 36.11577, 1, 232],
  ["Hermel", 34.39733, 36.38896, 1, 215],
  ["Qaraoun", 33.56324, 35.72039, 1, 355],
  ["Nabatieh", 33.3812, 35.48253, 1, 315],
  ["Batroun", 34.25489, 35.65886, -1, 95],
  ["Jounieh", 33.97415, 35.62006, -1, 130],
  ["Anjar", 33.72822, 35.93141, 1, 302],
  ["Akkar", 34.52486, 36.2418, 1, 210],
  ["Bsharri", 34.25072, 36.00999, -1, 78],
  ["Jeita", 33.95095, 35.64475, 1, 330],
  ["Aley", 33.80827, 35.60612, -1, 270],
].map(([name, lat, lon, side, angle]) => ({
  name,
  x: (33.8938 - lat) * 111100,
  z: (35.5018 - lon) * 92350,
  side,
  yaw: (angle * Math.PI) / 180,
}));
const nearest = (p) => {
  let best = Infinity,
    name = "";
  for (const d of destinations) {
    const m = Math.hypot(d.x - p.x, d.z - p.z);
    if (m < best) {
      best = m;
      name = d.name;
    }
  }
  return best < 6000 ? name : Math.round(best / 1000) + " km from " + name;
};

export function flightChart(container, terrain, teleport, signal) {
  const sheet = document.createElement("link");
  sheet.rel = "stylesheet";
  sheet.href = new URL("chart.css", import.meta.url).href;
  document.head.append(sheet);
  const root = document.createElement("div");
  root.className = "lb-chart";
  root.innerHTML = `
  <button class="lb-chart-mini" type="button" aria-label="Open flight map" aria-expanded="false">
   <canvas aria-hidden="true"></canvas><span class="lb-chart-north">N</span>
   <span class="lb-chart-hint"><kbd>M</kbd><span>Flight map</span></span>
  </button>
  <aside class="lb-chart-panel" hidden aria-label="Flight map">
   <header><div><b>Lebanon</b><span>Choose a place or any point to fly there</span></div>
    <button type="button" aria-label="Close flight map" data-action="close">×</button>
   </header>
   <div class="lb-chart-map"><canvas aria-hidden="true"></canvas><div class="lb-chart-points"></div>
     <svg viewBox="-15 -15 30 30" aria-label="You" class="lb-chart-plane"><path d="M0 -13L9 11L0 7L-9 11Z"/></svg>
     <div class="lb-chart-tools">
      <button type="button" aria-label="Zoom in" data-action="in">+</button>
      <button type="button" aria-label="Zoom out" data-action="out">−</button>
      <button type="button" aria-label="Fit Lebanon" data-action="fit"><svg viewBox="0 0 24 24"><path d="M9 4H4V9M15 4H20V9M4 15V20H9M15 20H20V15"/></svg></button>
     </div>
     <a href="${new URL("terrain-sources.txt", import.meta.url).href}" target="_blank" rel="noopener">© OpenStreetMap contributors · ESA WorldCover · Credits</a>
   </div>
  </aside>`;
  container.append(root);
  // keep map gestures from rotating or steering the aircraft underneath.
  for (const type of ["pointerdown", "pointermove", "pointerup", "click", "wheel"]) {
    root.addEventListener(type, (event) => event.stopPropagation(), { signal });
  }
  const el = (s) => root.querySelector(s);
  const mini = el(".lb-chart-mini"),
    small = mini.querySelector("canvas"),
    local = el(".lb-chart-hint span"),
    panel = el(".lb-chart-panel"),
    map = el(".lb-chart-map"),
    canvas = map.querySelector("canvas"),
    plane = el(".lb-chart-plane");
  const [north, east, south, west] = terrain.bounds;
  const country = { x: 3800, z: -25400 };
  let pose = { x: 0, z: 0, yaw: 0 },
    centre = country,
    halfWidth = 0,
    halfHeight = 0,
    zoom = 1,
    drag = null,
    last = 0,
    scale = 1;
  const cx = (z) => halfWidth + (centre.z - z) * scale,
    cy = (x) => halfHeight + (x - centre.x) * scale;
  const markers = destinations.map((d) => {
    const pin = document.createElement("button");
    pin.type = "button";
    pin.className = "lb-chart-pin";
    pin.setAttribute("aria-label", d.name);
    pin.addEventListener("click", () => jump(d), { signal });
    el(".lb-chart-points").append(pin);
    return { ...d, pin };
  });

  function jump({ x, z, yaw = pose.yaw, name }) {
    toggle(false);
    teleport({ x, z, yaw, name: name ?? nearest({ x, z }) });
  }
  function toggle(open = panel.hidden) {
    panel.hidden = !open;
    mini.hidden = open;
    mini.setAttribute("aria-expanded", String(open));
    container.classList.toggle("lb-chart-open", open);
    drag = null;
    if (open) {
      fit();
      el('[data-action="close"]').focus({ preventScroll: true });
    } else {
      last = 0;
      update(pose);
    }
  }

  function atlas(target, origin, s) {
    const w = target.clientWidth,
      h = target.clientHeight;
    if (!w || !h) return;
    const ratio = Math.min(devicePixelRatio || 1, 2);
    const width = Math.round(w * ratio),
      height = Math.round(h * ratio);
    if (target.width !== width || target.height !== height) {
      target.width = width;
      target.height = height;
    }
    const pen = target.getContext("2d");
    pen.setTransform(width / w, 0, 0, height / h, 0, 0);
    pen.fillStyle = "#0c222d";
    pen.fillRect(0, 0, w, h);
    pen.drawImage(
      terrain.image,
      w / 2 + (origin.z - west) * s,
      h / 2 + (north - origin.x) * s,
      (west - east) * s,
      (south - north) * s,
    );
    return pen;
  }

  function draw() {
    if (panel.hidden) return;
    const w = map.clientWidth,
      h = map.clientHeight;
    halfWidth = w / 2;
    halfHeight = h / 2;
    scale = Math.min(w / 185000, h / 218000) * zoom;
    const pen = atlas(canvas, centre, scale);
    if (!pen) return;
    const outline = new Path2D();
    const [inland, coast, ...islands] = terrain.border;
    for (const line of [[...inland, ...coast.toReversed()], ...islands]) {
      for (const [i, [x, z]] of line.entries()) outline[i ? "lineTo" : "moveTo"](cx(z), cy(x));
      outline.closePath();
    }
    pen.lineWidth = 1.45;
    pen.strokeStyle = "#e0fff1ca";
    pen.stroke(outline);
    outline.rect(0, 0, w, h);
    pen.fillStyle = "#07182698";
    pen.fill(outline, "evenodd");
    const boxes = [
      [w - 51, 0, w, 139],
      [0, h - 28, w, h],
    ];
    pen.font = "600 12px system-ui";
    for (const { pin, side, x, z, name } of markers) {
      const px = cx(z),
        py = cy(x);
      const label = w < 357 && name === "Qurnat as Sawda" ? "Qurnat" : name;
      pin.textContent = label;
      const width = Math.ceil(pen.measureText(label).width) + 25;
      pin.hidden = true;
      for (const dir of [side, -side]) {
        const left = dir < 0 ? px - width + 9 : px - 9,
          right = left + width;
        if (left < 1 || right > w - 1 || py < 12 || py > h - 12) continue;
        if (boxes.some(([a, b, c, d]) => right > a && left < c && py + 11 > b && py - 11 < d)) continue;
        pin.style.left = left + "px";
        pin.style.top = py + "px";
        pin.style.width = width + "px";
        pin.classList.toggle("lb-chart-west", dir < 0);
        pin.hidden = false;
        boxes.push([left, py - 12, right, py + 12]);
        break;
      }
    }
    indicator();
  }
  function indicator() {
    plane.style.transform =
      "translate(" + cx(pose.z) + "px," + cy(pose.x) + "px) rotate(" + pose.yaw + "rad)";
  }
  function fit() {
    zoom = 1;
    centre = country;
    draw();
  }
  function point(dx, dy) {
    return {
      x: centre.x + (dy - halfHeight) / scale,
      z: centre.z - (dx - halfWidth) / scale,
    };
  }
  function move(x, z) {
    centre = { x: Math.max(north, Math.min(south, x)), z: Math.max(east, Math.min(west, z)) };
    draw();
  }
  function magnify(factor, anchor = centre) {
    const next = Math.min(12, Math.max(1, zoom * factor));
    if (next === 1) return fit();
    const ratio = zoom / next;
    zoom = next;
    move(anchor.x + (centre.x - anchor.x) * ratio, anchor.z + (centre.z - anchor.z) * ratio);
  }
  mini.addEventListener("click", () => toggle(true), { signal });
  for (const button of root.querySelectorAll("[data-action]")) {
    button.addEventListener(
      "click",
      () => {
        const action = button.dataset.action;
        if (action === "close") toggle(false);
        else if (action === "fit") fit();
        else magnify(action === "in" ? 1.65 : 1 / 1.65);
      },
      { signal },
    );
  }
  canvas.addEventListener(
    "wheel",
    (e) => {
      e.preventDefault();
      magnify(Math.exp(-e.deltaY * 0.0018), point(e.offsetX, e.offsetY));
    },
    { passive: false, signal },
  );
  canvas.addEventListener(
    "pointerdown",
    (e) => {
      if (!e.isPrimary || e.button !== 0) return;
      canvas.setPointerCapture(e.pointerId);
      drag = { x: e.clientX, y: e.clientY, centre, moved: false };
    },
    { signal },
  );
  canvas.addEventListener(
    "pointermove",
    (e) => {
      if (!drag || !e.isPrimary) return;
      const dx = e.clientX - drag.x,
        dy = e.clientY - drag.y;
      if (Math.hypot(dx, dy) > 5) drag.moved = true;
      if (drag.moved) move(drag.centre.x - dy / scale, drag.centre.z + dx / scale);
    },
    { signal },
  );
  canvas.addEventListener(
    "pointerup",
    (e) => {
      if (!drag || !e.isPrimary) return;
      const p = point(e.offsetX, e.offsetY);
      if (!drag.moved && p.x > north && p.x < south && p.z > east && p.z < west) jump(p);
      drag = null;
    },
    { signal },
  );
  canvas.addEventListener(
    "lostpointercapture",
    () => {
      drag = null;
    },
    { signal },
  );
  const observer = new ResizeObserver(draw);
  observer.observe(map);
  function update(next) {
    pose = next;
    if (!panel.hidden) {
      indicator();
      return;
    }
    const now = performance.now();
    if (last && now - last < 66) return;
    const w = small.clientWidth;
    const pen = atlas(small, pose, w / 42000);
    if (!pen) return;
    last = now;
    const place = nearest(pose);
    if (local.textContent !== place) local.textContent = place;
    pen.translate(w / 2, w / 2);
    pen.rotate(pose.yaw);
    pen.fillStyle = "#90e8c6";
    pen.strokeStyle = "#112431";
    pen.lineWidth = 2;
    pen.beginPath();
    pen.moveTo(0, -12);
    pen.lineTo(8, 9);
    pen.lineTo(0, 6);
    pen.lineTo(-8, 9);
    pen.closePath();
    pen.fill();
    pen.stroke();
  }
  signal.addEventListener(
    "abort",
    () => {
      observer.disconnect();
      sheet.remove();
      root.remove();
      container.classList.remove("lb-chart-open");
    },
    { once: true },
  );
  return {
    update,
    toggle,
    get open() {
      return !panel.hidden;
    },
  };
}
