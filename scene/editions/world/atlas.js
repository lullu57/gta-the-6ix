import { startTrial } from "./trial.js";

// road vertices are decimetre coordinates. matching the full pair keeps crossings
// separate unless a shared point actually exists on both carriageways.
const metres = (n) => (n >= 1000 ? (n / 1000).toFixed(n < 10000 ? 1 : 0) + " km" : Math.round(n) + " m");
const clamp = (n, low, high) => Math.min(high, Math.max(low, n));
const yieldTask = () => globalThis.scheduler?.yield?.() ?? new Promise((resolve) => setTimeout(resolve, 0));

async function roadNetwork(roads, signal) {
  let vertices = 0,
    arcs = 0;
  for (const r of roads) {
    vertices += r[4].length / 2;
    arcs += (r[4].length / 2 - 1) * (r[3] ? 1 : 2);
  }
  // compact adjacency lists allow a country to fit without a javascript object per edge.
  const head = new Uint32Array(vertices),
    x = new Float64Array(vertices),
    z = new Float64Array(vertices);
  const to = new Uint32Array(arcs + 1),
    link = new Uint32Array(arcs + 1),
    way = new Uint32Array(arcs + 1);
  const ids = new Map();
  let count = 0,
    edge = 0,
    deadline = 0;
  function connect(a, b, r) {
    edge++;
    to[edge] = b;
    way[edge] = r;
    link[edge] = head[a];
    head[a] = edge;
  }
  for (let r = 0; r < roads.length; r++) {
    if (r % 512 === 0 && performance.now() >= deadline) {
      await yieldTask();
      if (signal.aborted) return;
      deadline = performance.now() + 5;
    }
    const [, , , one, p] = roads[r];
    let prev;
    for (let j = 0; j < p.length; j += 2) {
      const key = Math.round(p[j] * 10) * 1e7 + Math.round(p[j + 1] * 10);
      let id = ids.get(key);
      if (id === undefined) {
        id = count++;
        ids.set(key, id);
        x[id] = p[j];
        z[id] = p[j + 1];
      }
      if (j && id !== prev) {
        connect(prev, id, r);
        if (!one) connect(id, prev, r);
      }
      prev = id;
    }
  }
  ids.clear();
  function closest(point) {
    let best = Infinity,
      node;
    for (let i = 0; i < count; i++) {
      const d = (x[i] - point.x) ** 2 + (z[i] - point.z) ** 2;
      if (d < best) {
        best = d;
        node = i;
      }
    }
    return node;
  }
  const distance = (a, b) => Math.sqrt((x[a] - x[b]) ** 2 + (z[a] - z[b]) ** 2);
  // a* with a distance lower bound and a small preference for arterial roads.
  return async function route(start, end, cancelled) {
    const origin = closest(start),
      goal = closest(end);
    if (origin === undefined || goal === undefined || origin === goal) return null;
    const cost = new Float64Array(count).fill(Infinity);
    const previous = new Uint32Array(count),
      street = new Uint32Array(count);
    const heap = [];
    function push(id, score) {
      let i = heap.length;
      while (i > 0) {
        const parent = (i - 1) >> 1;
        if (heap[parent].score <= score) break;
        heap[i] = heap[parent];
        i = parent;
      }
      heap[i] = { id, score };
    }
    function pop() {
      const node = heap[0],
        last = heap.pop();
      if (heap.length) {
        let i = 0;
        while (i * 2 + 1 < heap.length) {
          let child = i * 2 + 1;
          if (child + 1 < heap.length && heap[child + 1].score < heap[child].score) child++;
          if (heap[child].score >= last.score) break;
          heap[i] = heap[child];
          i = child;
        }
        heap[i] = last;
      }
      return node;
    }
    cost[origin] = 0;
    push(origin, distance(origin, goal));
    let iteration = 0;
    while (heap.length) {
      if (!(iteration++ % 2048) && performance.now() >= deadline) {
        await yieldTask();
        if (cancelled()) return null;
        deadline = performance.now() + 5;
      }
      const { id, score } = pop();
      if (id === goal) break;
      if (score > cost[id] + distance(id, goal)) continue;
      for (let e = head[id]; e; e = link[e]) {
        const next = to[e],
          width = roads[way[e]][1];
        const value = cost[id] + distance(id, next) * (1 + Math.max(0, 9 - width) * 0.085);
        if (value >= cost[next]) continue;
        cost[next] = value;
        previous[next] = id;
        street[next] = way[e];
        push(next, value + distance(next, goal));
      }
    }
    if (!Number.isFinite(cost[goal])) return null;
    const nodes = [goal];
    while (nodes.at(-1) !== origin) nodes.push(previous[nodes.at(-1)]);
    nodes.reverse();
    const points = nodes.map((n) => [x[n], z[n]]);
    const remaining = new Float64Array(points.length);
    const turns = [];
    for (let i = nodes.length - 2; i >= 0; i--) {
      const a = nodes[i],
        b = nodes[i + 1];
      remaining[i] = remaining[i + 1] + distance(a, b);
      if (!i || street[a] === street[b]) continue;
      const c = nodes[i - 1];
      const angle = Math.atan2(x[b] - x[a], z[a] - z[b]) - Math.atan2(x[a] - x[c], z[c] - z[a]);
      const delta = Math.atan2(Math.sin(angle), Math.cos(angle));
      if (Math.abs(delta) > 0.58) turns.push({ i, right: delta > 0, name: roads[street[b]][0] });
    }
    return { points, remaining, turns: turns.reverse(), index: 0, off: 0 };
  };
}

function progress(route, pose) {
  const { points, remaining } = route;
  let best = Infinity,
    left = remaining[route.index];
  const finish = Math.min(points.length - 1, route.index + 80);
  for (let i = Math.max(0, route.index - 12); i < finish; i++) {
    const [x, z] = points[i],
      dx = points[i + 1][0] - x,
      dz = points[i + 1][1] - z;
    const t = clamp(((pose.x - x) * dx + (pose.z - z) * dz) / (dx * dx + dz * dz), 0, 1);
    const d = (pose.x - x - t * dx) ** 2 + (pose.z - z - t * dz) ** 2;
    if (d < best) {
      best = d;
      route.index = i;
      left = remaining[i] + t * (remaining[i + 1] - remaining[i]);
    }
  }
  return { left, error: Math.sqrt(best) };
}

export function createAtlas({
  data,
  view,
  signal,
  travel,
  nearest,
  read,
  image,
  onRoute,
  available,
  cityKey,
  arrival = (p) => p,
}) {
  const { roads, airports, places, bounds } = data;
  const [north, east, south, west] = bounds;
  const [top, right, bottom, left] = data.imageBounds || bounds;
  const airportsList = [];
  let strip = 0;
  for (const airport of airports) {
    const [x, z] = airport.access;
    airportsList.push({ x, z, name: airport.id, airport, strip });
    strip += airport.runways.length;
  }
  const towns = places
    .filter(
      ([name, x, z]) =>
        !airportsList.some(
          (pin) => pin.name === name || pin.airport.name === name || (x === pin.x && z === pin.z),
        ),
    )
    .map(([name, x, z]) => ({ name, x, z }));
  const pins = [...airportsList, ...towns];
  const dock = document.createElement("div");
  dock.className = "journey-dock";
  dock.innerHTML = `
    <button class="journey-open" type="button" aria-haspopup="dialog" title="Open regional map (O)" aria-label="Open regional map">
      <svg viewBox="0 0 24 24" aria-hidden="true"><path d="m2 5 7-3 6 3 7-3v17l-7 3-6-3-7 3ZM9 2v17m6-14v17"/></svg>
      <span>Atlas</span><kbd>O</kbd>
    </button>
    <button class="journey-guide" type="button" hidden><strong></strong><small></small></button>
    <button class="journey-stop" type="button" aria-label="Cancel route" hidden>×</button>`;
  const panel = document.createElement("dialog");
  panel.className = "journey";
  panel.setAttribute("aria-label", "Regional map");
  panel.innerHTML = `
    <header><strong>Regional atlas</strong><span class="journey-help">Drag to explore · Select a place or drop a pin</span>
      <button type="button" data-do="close" aria-label="Close regional map">×</button></header>
    <div class="journey-map">
      <canvas aria-label="Regional map, north up"></canvas>
      <div class="journey-zoom">
        <button type="button" data-do="in" aria-label="Zoom in">+</button>
        <button type="button" data-do="out" aria-label="Zoom out">−</button>
        <button type="button" data-do="fit" aria-label="Fit region" title="Fit region"><svg viewBox="0 0 24 24"><path d="M3 9V3h6m6 0h6v6m0 6v6h-6m-6 0H3v-6"/></svg></button>
        <button type="button" data-do="here" aria-label="Find my position" title="Find my position"><svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="7"/><path d="M12 1v5m0 12v5M1 12h5m12 0h5"/></svg></button>
      </div>
      <div class="journey-credit">© OpenStreetMap · ESA WorldCover</div>
    </div>
    <section>
      <label class="journey-pick">Destination<select aria-label="Destination"></select></label>
      <div class="journey-info"><strong></strong><span></span></div>
      <div class="journey-road">
        <button type="button" data-do="route">Route</button>
        <button type="button" data-do="trial">Time trial</button>
        <button type="button" data-do="drive">Drive here</button>
        <button type="button" data-do="cruise">Fly over</button>
      </div>
      <div class="journey-air">
        <label>Runway<select aria-label="Runway"></select></label>
        <label>Aircraft<select aria-label="Aircraft"><option value="1">Jet</option><option value="0">Prop</option></select></label>
        <button type="button" data-do="fly">Fly</button>
        <button type="button" data-do="approach">Approach</button>
      </div>
      <div class="journey-status" role="status"></div>
      <button type="button" data-do="cancel" hidden>Clear route</button>
    </section>`;
  view.append(dock, panel);
  const $ = (selector) => panel.querySelector(selector);
  const canvas = $("canvas"),
    ctx = canvas.getContext("2d");
  const [choice, runway, aircraft] = panel.querySelectorAll("select");
  const [open, guide, stop] = dock.querySelectorAll("button");
  const action = (name) => $('[data-do="' + name + '"]');
  const air = $(".journey-air"),
    status = $(".journey-status");
  const world = view.parentElement;
  const position = () => {
    const { pose, flight } = read();
    return flight || pose;
  };
  const dropped = new Option("Dropped pin", "");
  dropped.hidden = true;
  choice.add(dropped);
  for (const [title, entries] of [
    ["Airports", airportsList],
    ["Places", [...towns].sort((a, b) => a.name.localeCompare(b.name))],
  ]) {
    if (!entries.length) continue;
    const group = document.createElement("optgroup");
    group.label = title;
    for (const item of entries) {
      const option = new Option(
        item.airport ? item.name + " · Airport" : item.name,
        String(pins.indexOf(item)),
      );
      if (item.airport) option.title = item.airport.name;
      group.append(option);
    }
    choice.append(group);
  }

  let selected = pins[0],
    access,
    route,
    network,
    serial = 0,
    loading = false;
  let cx = 0,
    cz = 0,
    scale = 1,
    fitScale = 1,
    w = 0,
    h = 0,
    hits = [],
    frame = 0;
  const X = (z) => w / 2 + (cz - z) * scale,
    Y = (x) => h / 2 + (x - cx) * scale;
  const point = (u, v) => ({ x: cx + (v - h / 2) / scale, z: cz - (u - w / 2) / scale });
  const inBounds = ({ x, z }) => x >= north && x < south && z >= east && z < west;
  function paint() {
    if (!frame && panel.open) frame = requestAnimationFrame(draw);
  }
  function center(x, z, s) {
    cx = clamp(x, north, south);
    cz = clamp(z, east, west);
    scale = clamp(s, fitScale, Math.max(0.65, fitScale * 8));
    paint();
  }
  function fit() {
    if (!panel.open) return;
    w = canvas.clientWidth;
    h = canvas.clientHeight;
    if (!w || !h) return;
    fitScale = Math.min((w - 24) / (west - east), (h - 30) / (south - north));
    center((north + south) / 2, (west + east) / 2, fitScale);
  }
  function zoom(factor, u = w / 2, v = h / 2) {
    const at = point(u, v);
    const s = clamp(scale * factor, fitScale, Math.max(0.65, fitScale * 8));
    center(at.x - (v - h / 2) / s, at.z + (u - w / 2) / s, s);
  }
  function draw() {
    frame = 0;
    if (!panel.open || !w || !h) return;
    const ratio = Math.min(devicePixelRatio, 2);
    const width = Math.round(w * ratio),
      height = Math.round(h * ratio);
    if (canvas.width !== width || canvas.height !== height) {
      canvas.width = width;
      canvas.height = height;
    }
    ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
    ctx.fillStyle = "#0d2230";
    ctx.fillRect(0, 0, w, h);
    if (image?.width && image.complete !== false) {
      ctx.drawImage(image, X(left), Y(top), (left - right) * scale, (bottom - top) * scale);
      ctx.fillStyle = "#06152470";
      ctx.fillRect(0, 0, w, h);
    }
    ctx.lineJoin = ctx.lineCap = "round";
    // reduce visual density at country scale. local street detail appears on zoom.
    const minWidth = scale < 0.012 ? 8.1 : scale < 0.045 ? 6.4 : 0;
    ctx.beginPath();
    for (const [, width, , , line] of roads) {
      if (width < minWidth) continue;
      const u = X(line[1]),
        v = Y(line[0]);
      if (u < -300 * scale || u > w + 300 * scale || v < -300 * scale || v > h + 300 * scale) {
        let visible = false;
        for (let j = 2; j < line.length; j += 2) {
          if (
            X(line[j + 1]) >= -30 &&
            X(line[j + 1]) <= w + 30 &&
            Y(line[j]) >= -30 &&
            Y(line[j]) <= h + 30
          ) {
            visible = true;
            break;
          }
        }
        if (!visible) continue;
      }
      ctx.moveTo(u, v);
      for (let i = 2; i < line.length; i += 2) ctx.lineTo(X(line[i + 1]), Y(line[i]));
    }
    ctx.strokeStyle = "#fef7dc70";
    ctx.lineWidth = clamp(scale * 4, 1, 4);
    ctx.stroke();
    for (const airport of airports) {
      for (const [, , x, z, u, v, width] of airport.runways) {
        if (Math.hypot(x - u, z - v) * scale < 8) continue;
        ctx.beginPath();
        ctx.moveTo(X(z), Y(x));
        ctx.lineTo(X(v), Y(u));
        ctx.strokeStyle = "#0e2031";
        ctx.lineWidth = Math.max(4, width * scale + 2);
        ctx.stroke();
        ctx.strokeStyle = "#ffcd80";
        ctx.lineWidth = Math.max(2, width * scale);
        ctx.stroke();
      }
    }
    if (route) {
      ctx.beginPath();
      for (const [x, z] of route.points) ctx.lineTo(X(z), Y(x));
      ctx.strokeStyle = "#071a2c";
      ctx.lineWidth = 7;
      ctx.stroke();
      ctx.strokeStyle = "#6affd5";
      ctx.lineWidth = 4;
      ctx.stroke();
    }
    hits = [];
    ctx.font = "600 12px system-ui";
    ctx.textBaseline = "middle";
    for (const pin of [selected, ...pins]) {
      if (!pin || (pin === selected && hits.length)) continue;
      const x = X(pin.z),
        y = Y(pin.x);
      const limit = y < 205 ? w - 62 : w - 6;
      if (x < 6 || x > limit || y < 12 || y > h - 32) continue;
      const length = ctx.measureText(pin.name).width;
      const tx = x + length + 14 > limit ? x - 12 - length : x + 12;
      if (tx < 4) continue;
      const start = Math.min(x - 6, tx - 4),
        end = Math.max(x + 6, tx + length + 4);
      if (hits.some((mark) => Math.abs(y - mark.y) < 23 && start < mark.end && end > mark.start)) continue;
      const active = pin === selected;
      ctx.fillStyle = active ? "#75ffdc" : pin.airport ? "#ffc875" : "#faefd1";
      ctx.strokeStyle = "#07131f";
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(x, y, active ? 6 : pin.airport ? 5 : 3, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.lineWidth = 4;
      ctx.strokeText(pin.name, tx, y);
      ctx.fillText(pin.name, tx, y);
      hits.push({ pin, start, end, y });
    }
    const p = position();
    if (p) {
      ctx.save();
      ctx.translate(X(p.z), Y(p.x));
      ctx.rotate(p.heading || 0);
      ctx.beginPath();
      ctx.moveTo(12, 0);
      ctx.lineTo(-9, -8);
      ctx.lineTo(-5, 0);
      ctx.lineTo(-9, 8);
      ctx.closePath();
      ctx.strokeStyle = "#0b1a28";
      ctx.lineWidth = 3;
      ctx.stroke();
      ctx.fillStyle = "#74eaff";
      ctx.fill();
      ctx.restore();
    }
    const step = 10 ** Math.floor(Math.log10(87 / scale));
    const units = step * (5 * step * scale < 87 ? 5 : 2 * step * scale < 87 ? 2 : 1);
    ctx.strokeStyle = "#102332";
    ctx.lineWidth = 3;
    ctx.fillStyle = "#fff";
    ctx.strokeText(metres(units), 15, h - 21);
    ctx.fillText(metres(units), 15, h - 21);
    ctx.fillRect(15, h - 12, units * scale, 2);
    ctx.strokeText("N", 17, 20);
    ctx.fillText("N", 17, 20);
  }

  function selectedRunways() {
    if (runway.value === "auto") return data.runwayPairs[selected.airport.id];
    return [Number(runway.value), Number(runway.value)];
  }
  function runwayDetails() {
    const [outbound, inbound] = selectedRunways();
    const strip = (id) => selected.airport.runways[id - selected.strip];
    const lengthOf = ([, , x, z, u, v]) => Math.hypot(u - x, v - z);
    const length = Math.min(lengthOf(strip(outbound)), lengthOf(strip(inbound)));
    const auto = runway.value === "auto";
    action("fly").textContent = auto ? "Fly · " + strip(outbound)[0] : "Fly";
    action("approach").textContent = auto ? "Approach · " + strip(inbound)[0] : "Approach";
    aircraft.options[0].disabled = length < 1700;
    if (length < 1700) aircraft.value = "0";
    action("fly").disabled = action("approach").disabled = length < 1000;
  }
  function select(pin, reveal = false) {
    selected = pin;
    const i = pins.indexOf(pin);
    choice.value = i < 0 ? "" : String(i);
    access = nearest(pin.x, pin.z);
    // the regional index supplies the spawn as a fallback outside its search area.
    if (access?.distance === Infinity) access = undefined;
    const p = position(),
      dist = p ? Math.hypot(pin.x - p.x, pin.z - p.z) : 0;
    const gap = access ? Math.hypot(pin.x - access.x, pin.z - access.z) : 0;
    $(".journey-info strong").textContent = pin.airport?.name || pin.name;
    $(".journey-info span").textContent =
      metres(dist) + " direct" + (gap > 150 ? " · Road " + metres(gap) + " from pin" : "");
    action("drive").textContent = pin.airport ? "Drive to terminal" : "Drive here";
    action("drive").disabled = !access;
    action("route").disabled = !access || !!read().flight;
    action("trial").disabled = action("route").disabled || !!read().pose?.walking;
    action("route").title = read().flight ? "Land or drive first" : "Get driving directions";
    action("cruise").disabled = !inBounds(pin);
    air.hidden = !pin.airport;
    status.textContent = route
      ? "Route to " + route.name + " · " + metres(route.remaining[route.index]) + " by road"
      : "";
    if (!access) status.textContent = "No road nearby. Choose a different point or fly over.";
    if (pin.airport) {
      runway.replaceChildren();
      if (data.runwayPairs?.[pin.airport.id]) runway.add(new Option("Auto", "auto"));
      pin.airport.runways.forEach(([a, b, x, z, u, v], j) => {
        const length = Math.hypot(u - x, v - z);
        const option = new Option(a + " / " + b, String(pin.strip + j));
        option.title = metres(length);
        runway.add(option);
      });
      runwayDetails();
    }
    if (reveal && (X(pin.z) < 90 || X(pin.z) > w - 90 || Y(pin.x) < 40 || Y(pin.x) > h - 40))
      center(pin.x, pin.z, scale);
    paint();
  }
  function toggle(show = !panel.open) {
    if (show === panel.open) return;
    if (show) {
      if (!available()) return;
      panel.showModal();
      document.exitPointerLock?.();
      fit();
      select(selected || { ...position(), name: "Current position" });
      action("close").focus({ preventScroll: true });
    } else {
      panel.close();
      world.focus({ preventScroll: true });
    }
  }

  function clear() {
    serial++;
    loading = false;
    if (route) onRoute([]);
    route = null;
    guide.hidden = stop.hidden = action("cancel").hidden = true;
    status.textContent = "";
    paint();
  }
  function showGuide(primary, secondary) {
    const [a, b] = guide.children;
    if (a.textContent !== primary) a.textContent = primary;
    if (b.textContent !== secondary) b.textContent = secondary;
    if (guide.hidden) guide.hidden = stop.hidden = action("cancel").hidden = false;
  }
  async function navigate(target, destination, timed = false) {
    const ticket = ++serial;
    const cancelled = () => signal.aborted || serial !== ticket;
    loading = true;
    showGuide("Finding route", target.name);
    status.textContent = "Finding a route to " + target.name;
    try {
      network ??= roadNetwork(roads, signal);
      const search = await network;
      if (cancelled()) return;
      const { pose, flight } = read();
      if (flight || !pose) return clear();
      const next = await search(pose, destination, cancelled);
      if (cancelled()) return;
      if (!next) {
        clear();
        const close = Math.hypot(pose.x - destination.x, pose.z - destination.z) < 45;
        const message = close ? "Already nearby" : "No connected route";
        status.textContent = message;
        showGuide(message, target.name);
        return;
      }
      if (timed && next.remaining[0] < 100) {
        clear();
        showGuide("Choose a longer run", "At least 100 m");
        return;
      }
      route = { ...next, name: target.name, target, destination };
      if (timed) route.trial = startTrial(cityKey, route, pose);
      onRoute(route.points);
      showGuide(target.name, metres(route.remaining[0]) + " to go");
      status.textContent = "Route to " + target.name;
      paint();
    } catch (error) {
      if (cancelled()) return;
      clear();
      network = null;
      showGuide("No route available", target.name);
      console.error("Regional route", error);
    } finally {
      if (!cancelled()) loading = false;
    }
  }
  function depart(mode, ...args) {
    toggle(false);
    if (!available()) return;
    clear();
    travel(mode, ...args);
  }
  panel.addEventListener(
    "click",
    (event) => {
      const op = event.target.closest("[data-do]")?.dataset.do;
      const p = position();
      if (op === "close" || event.target === panel) toggle(false);
      if (op === "fit") fit();
      if (op === "in" || op === "out") zoom(op === "in" ? 1.8 : 1 / 1.8);
      if (op === "here" && p) center(p.x, p.z, Math.max(0.075, scale));
      if (op === "cancel") clear();
      if (op === "fly" || op === "approach") {
        const [outbound, inbound] = selectedRunways();
        depart(op, op === "fly" ? outbound : inbound, Number(aircraft.value));
      }
      if (op === "cruise") depart("cruise", selected.x, selected.z, p?.heading || 0, 1400);
      if (op === "drive" && access) {
        const road = selected.airport ? access : arrival(access);
        depart("drive", road.x, road.z, road.heading);
      }
      if ((op === "route" || op === "trial") && access) {
        toggle(false);
        if (available()) navigate(selected, access, op === "trial");
      }
    },
    { signal },
  );
  choice.addEventListener("change", () => select(pins[Number(choice.value)], true), { signal });
  runway.addEventListener("change", runwayDetails, { signal });
  open.addEventListener("click", () => toggle(true), { signal });
  guide.addEventListener("click", () => toggle(true), { signal });
  stop.addEventListener("click", clear, { signal });
  panel.addEventListener(
    "cancel",
    (event) => {
      event.preventDefault();
      toggle(false);
    },
    { signal },
  );
  window.addEventListener(
    "keydown",
    (event) => {
      if (event.altKey || event.ctrlKey || event.metaKey) return;
      if (
        (event.code === "KeyO" || (event.code === "KeyM" && panel.open)) &&
        (panel.open || world.contains(event.target) || event.target === document.body)
      ) {
        if (!event.repeat) toggle();
        event.preventDefault();
        event.stopImmediatePropagation();
      } else if (panel.open) {
        if (event.key === "Escape") {
          event.preventDefault();
          toggle(false);
        }
        if (event.key === "+" || event.key === "=") zoom(1.8);
        if (event.key === "-") zoom(1 / 1.8);
        event.stopImmediatePropagation();
      }
    },
    { signal, capture: true },
  );

  // keep gestures in the top layer away from the game's camera and drive controls.
  for (const type of ["click", "dblclick", "pointerdown", "pointermove", "pointerup", "wheel"]) {
    panel.addEventListener(type, (event) => event.stopPropagation(), { signal });
  }
  const touches = new Map();
  let moved = false,
    origin;
  const coords = (event) => {
    const rect = canvas.getBoundingClientRect();
    return { u: event.clientX - rect.left, v: event.clientY - rect.top };
  };
  canvas.addEventListener(
    "pointerdown",
    (event) => {
      canvas.setPointerCapture(event.pointerId);
      touches.set(event.pointerId, coords(event));
      moved = touches.size > 1;
      origin = coords(event);
    },
    { signal },
  );
  canvas.addEventListener(
    "pointermove",
    (event) => {
      const prior = touches.get(event.pointerId);
      if (!prior) return;
      const { u, v } = coords(event);
      if (!moved && Math.hypot(origin.u - u, origin.v - v) < 5) return;
      moved = true;
      if (touches.size === 2) {
        const other = [...touches.values()].find((p) => p !== prior);
        const d = Math.hypot(prior.u - other.u, prior.v - other.v);
        if (d > 0) zoom(Math.hypot(u - other.u, v - other.v) / d, other.u, other.v);
      } else center(cx - (v - prior.v) / scale, cz + (u - prior.u) / scale, scale);
      touches.set(event.pointerId, { u, v });
    },
    { signal },
  );
  canvas.addEventListener(
    "pointerup",
    (event) => {
      if (!touches.delete(event.pointerId) || moved) return;
      const { u, v } = coords(event);
      const hit = hits.find((mark) => Math.abs(v - mark.y) < 13 && u >= mark.start - 6 && u <= mark.end + 5);
      const p = point(u, v);
      if (hit) select(hit.pin);
      else if (inBounds(p)) select({ ...p, name: "Dropped pin" });
      else status.textContent = "Choose a point inside the region";
    },
    { signal },
  );
  canvas.addEventListener("lostpointercapture", (event) => touches.delete(event.pointerId), { signal });
  canvas.addEventListener(
    "wheel",
    (event) => {
      event.preventDefault();
      const { u, v } = coords(event);
      zoom(Math.exp(clamp(-event.deltaY * 0.004, -1, 1)), u, v);
    },
    { signal, passive: false },
  );
  const resize = new ResizeObserver(fit);
  resize.observe(canvas);
  image?.addEventListener?.("load", paint, { signal });
  signal.addEventListener(
    "abort",
    () => {
      resize.disconnect();
      cancelAnimationFrame(frame);
      dock.remove();
      panel.remove();
    },
    { once: true },
  );

  let lastX = 0,
    lastZ = 0;
  function update(pose, dt, hour, flight) {
    // the host gates controls whenever any modal is open, including this one.
    const enabled = panel.open || available();
    if (dock.hidden === enabled) dock.hidden = !enabled;
    if (panel.open) {
      const p = flight || pose;
      if (Math.hypot(p.x - lastX, p.z - lastZ) * scale > 2) {
        lastX = p.x;
        lastZ = p.z;
        paint();
      }
    }
    if (!route || loading || !enabled) return;
    if (flight) return clear();
    const { left, error } = progress(route, pose);
    const run = route.trial?.(pose, left, error, performance.now());
    if (run?.title) {
      clear();
      return showGuide(run.title, run.detail);
    }
    if (error > 60) {
      route.off += dt;
      if (run) {
        if (route.off <= 2) return showGuide("Off course", "Rejoin the route");
        clear();
        return showGuide("Run ended", "Off course");
      }
      if (route.off > 2) navigate(route.target, route.destination);
      return;
    }
    route.off = 0;
    if (!run && left < 24) return clear();
    const prefix = run ? run.timer + " · " : "";
    const turn = route.turns.find((t) => t.i > route.index);
    const distance = turn ? left - route.remaining[turn.i] : Infinity;
    if (distance < 800) {
      showGuide(
        prefix + (turn.right ? "Right" : "Left") + " in " + metres(distance),
        turn.name + " · " + metres(left),
      );
    } else showGuide(prefix + route.name, metres(left) + " to go");
  }
  update.toggle = toggle;
  update.isOpen = () => panel.open;
  return update;
}
