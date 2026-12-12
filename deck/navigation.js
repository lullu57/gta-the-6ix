// local x is south, local z is west. every view of the map faces north.
import { spatialGrid } from "./spatial.js";
import { flightChart } from "./flight-deck.js";
import { shortName as abbreviate, eaton } from "./routes.js";
const landmarks = [
  [...eaton, "Eaton Centre"],
  [-209, -357, "CN Tower"],
  [-92, -192, "Rogers Centre"],
  [-1118.77, -2557.4, "Distillery"],
  [-1568.6, 854.67, "Kensington"],
  [-3020.84, 183.1, "ROM"],
  [-2508.92, 36, "Queen’s Park"],
  [-2200.4, 439.2, "U of T"],
  [-897.44, -1640.67, "St. Lawrence"],
];
export function navigation(button, district, region) {
  const {
    roads,
    buildings,
    water = [],
    parks = [],
    bounds: [north, east, south, west],
  } = district;
  const width = west - east,
    height = south - north;
  const atlas = document.createElement("canvas");
  const density = Math.min(2, 3200 / Math.max(width, height));
  atlas.width = Math.ceil(width * density);
  atlas.height = Math.ceil(height * density);
  const pen = atlas.getContext("2d");
  pen.setTransform(density, 0, 0, density, density * west, -density * north);
  pen.fillStyle = "#142334";
  pen.fillRect(-west, north, width, height);
  function path(points) {
    pen.beginPath();
    for (const [x, z] of points) pen.lineTo(-z, x);
  }
  for (const [areas, ink] of [
    [parks, "#244b43"],
    [buildings, "#2b3c4d"],
    [water, "#174968"],
  ]) {
    pen.fillStyle = ink;
    for (const poly of areas) {
      path(poly);
      pen.fill();
    }
  }
  pen.lineJoin = pen.lineCap = "round";
  const segments = [],
    nearby = spatialGrid(64);
  for (const road of roads) {
    path(road.points);
    pen.lineWidth = road.width;
    pen.strokeStyle = "#8396a6";
    pen.stroke();
    for (let i = 1; i < road.points.length; i++) {
      const [x, z] = road.points[i - 1],
        [x1, z1] = road.points[i];
      const dx = x1 - x,
        dz = z1 - z;
      if (!dx && !dz) continue;
      const segment = { x, z, dx, dz, square: dx * dx + dz * dz, name: abbreviate(road.name) };
      segments.push(segment);
      nearby.add(
        Math.min(x, x1) - 32,
        Math.min(z, z1) - 32,
        Math.max(x, x1) + 32,
        Math.max(z, z1) + 32,
        segment,
      );
    }
  }
  function street(pose) {
    let best = Infinity,
      label = "Downtown Toronto";
    for (const { x, z, dx, dz, square, name } of nearby.at(pose.x, pose.z)) {
      const t = Math.max(0, Math.min(1, ((pose.x - x) * dx + (pose.z - z) * dz) / square));
      const d = (x + t * dx - pose.x) ** 2 + (z + t * dz - pose.z) ** 2;
      if (d < best && d < 32 ** 2) {
        best = d;
        label = name;
      }
    }
    return label;
  }
  const canvas = button.querySelector("canvas");
  const ctx = canvas.getContext("2d");
  const address = button.querySelector(".street");
  let last;
  let transform;
  const targets = [];
  function draw(pose, nav) {
    const full = button.getAttribute("aria-expanded") === "true";
    const w = canvas.clientWidth,
      h = canvas.clientHeight;
    if (!w || !h) return;
    if (
      last &&
      last.route === nav.route &&
      last.gate === nav.next &&
      w === last.w &&
      h === last.h &&
      full === last.full &&
      pose.walking === last.walking &&
      Math.hypot(pose.x - last.x, pose.z - last.z) < 0.15 &&
      Math.abs(pose.heading - last.heading) < 0.01
    )
      return;
    last = { ...pose, w, h, full, route: nav.route, gate: nav.next };
    const label = street(pose);
    if (address.textContent !== label) address.textContent = label;
    const dpr = Math.min(2, devicePixelRatio);
    if (canvas.width !== Math.round(w * dpr) || canvas.height !== Math.round(h * dpr)) {
      canvas.width = Math.round(w * dpr);
      canvas.height = Math.round(h * dpr);
    }
    const scale = full ? Math.min((w - 20) / width, (h - 20) / height) : w / (pose.walking ? 118 : 332);
    const left = full ? (w - width * scale) / 2 : w / 2 - (west - pose.z) * scale;
    const top = full ? (h - height * scale) / 2 : h / 2 - (pose.x - north) * scale;
    transform = { left, top, scale };
    const X = (z) => left + (west - z) * scale,
      Y = (x) => top + (x - north) * scale;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.fillStyle = "#0a111c";
    ctx.fillRect(0, 0, w, h);
    ctx.drawImage(atlas, left, top, width * scale, height * scale);
    ctx.strokeStyle = "#eebd80";
    ctx.lineWidth = 1.5;
    ctx.setLineDash([5, 4]);
    ctx.strokeRect(left, top, width * scale, height * scale);
    ctx.setLineDash([]);
    ctx.lineJoin = "round";
    ctx.textAlign = "center";
    if (nav.route) {
      const { points, lengths } = nav.route;
      ctx.lineJoin = ctx.lineCap = "round";
      ctx.beginPath();
      const [ax, az] = nav.route.at(nav.along);
      ctx.moveTo(X(az), Y(ax));
      for (let j = 1; j < points.length; j++) {
        if (lengths[j] < nav.along) continue;
        if (!full && lengths[j] - nav.along > 450) break;
        ctx.lineTo(X(points[j][1]), Y(points[j][0]));
      }
      ctx.strokeStyle = "#0d3344";
      ctx.lineWidth = full ? 6 : 5;
      ctx.stroke();
      ctx.strokeStyle = "#61f3da";
      ctx.lineWidth = full ? 3.5 : 3;
      ctx.stroke();
      for (const goal of [nav.goal, nav.next]) {
        if (!goal) continue;
        ctx.fillStyle = goal === nav.goal ? "#ffc053" : "#49dfc8";
        ctx.beginPath();
        ctx.arc(X(goal[1]), Y(goal[0]), 5, 0, 2 * Math.PI);
        ctx.fill();
        ctx.strokeStyle = "#fcfefa";
        ctx.lineWidth = 2;
        ctx.stroke();
      }
    }
    function labelAt(text, x, y, colour) {
      ctx.fillStyle = colour;
      ctx.strokeStyle = "#0b1726";
      ctx.lineWidth = 3;
      ctx.strokeText(text, x, y);
      ctx.fillText(text, x, y);
    }
    if (full && w > 490) {
      ctx.font = "500 12px system-ui";
      const avoid = [];
      for (const name of [
        "Bloor St W",
        "College St",
        "Bathurst St",
        "Queen St E",
        "Yonge St",
        "Dundas St W",
        "Queen St W",
        "Bay St",
        "University Ave",
        "King St W",
        "Church St",
        "Front St W",
        "Queens Quay W",
        "Bremner Blvd",
        "Spadina Ave",
        "Lake Shore Blvd W",
        "Lower Simcoe St",
        "Rees St",
        "York St",
        "Blue Jays Way",
        "Harbour St",
      ]) {
        const road = segments.filter(
          (s) => s.name === name && X(s.z) > 72 && X(s.z) < w - 72 && Y(s.x) > 35 && Y(s.x) < h - 32,
        );
        road.sort((a, b) => b.square - a.square);
        for (const { x, z, dz, dx } of road) {
          const px = X(z + dz * 0.5),
            py = Y(x + dx * 0.5);
          if (
            px < 76 ||
            px > w - 76 ||
            py < 18 ||
            py > h - 22 ||
            landmarks.some(([u, v]) => Math.abs(X(v) - px) < 95 && Math.abs(Y(u) - py) < 24) ||
            avoid.some(([u, v]) => Math.abs(px - u) < 105 && Math.abs(py - v) < 32)
          )
            continue;
          avoid.push([px, py]);
          labelAt(name, px, py, "#e1ebf4");
          break;
        }
      }
    }
    targets.length = 0;
    for (const [x, z, title] of landmarks) {
      ctx.beginPath();
      ctx.arc(X(z), Y(x), 3, 0, Math.PI * 2);
      ctx.fillStyle = "#ffcf79";
      ctx.fill();
      if (full) {
        ctx.font = w < 480 ? "600 11px system-ui" : "600 12px system-ui";
        const half = ctx.measureText(title).width / 2;
        const px = Math.max(half + 6, Math.min(w - half - 6, X(z)));
        const below = title === "Rogers Centre" || (w < 520 && ["U of T", "St. Lawrence"].includes(title));
        const py = Y(x) + (below ? 17 : -10);
        targets.push({ px, py, half, x, z, title });
        labelAt(title, px, py, "#ffdc97");
      }
    }
    if (pose.walking) {
      const px = X(pose.carZ),
        py = Y(pose.carX);
      ctx.strokeStyle = "#ffdc97";
      ctx.lineWidth = 1.5;
      ctx.setLineDash([3, 4]);
      ctx.beginPath();
      ctx.moveTo(X(pose.z), Y(pose.x));
      ctx.lineTo(px, py);
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.fillStyle = "#ffdc97";
      ctx.beginPath();
      ctx.arc(px, py, 6, 0, Math.PI * 2);
      ctx.fill();
      if (Math.hypot(px - X(pose.z), py - Y(pose.x)) > 24) {
        ctx.font = "600 12px system-ui";
        labelAt("Car", px, py - 10, "#ffdc97");
      }
    }
    ctx.save();
    ctx.translate(X(pose.z), Y(pose.x));
    ctx.rotate(pose.heading);
    ctx.beginPath();
    ctx.moveTo(11, 0);
    ctx.lineTo(-8, -8);
    ctx.lineTo(-5, 0);
    ctx.lineTo(-8, 8);
    ctx.closePath();
    ctx.lineWidth = 3;
    ctx.strokeStyle = "#051321";
    ctx.stroke();
    ctx.fillStyle = "#6dffe0";
    ctx.fill();
    ctx.restore();
    ctx.font = "bold 11px system-ui";
    labelAt("N", w - 17, 19, "#fff");
  }
  draw.location = (cx, cy) => {
    if (!transform) return null;
    const { left, top, scale } = transform;
    const rect = canvas.getBoundingClientRect();
    for (const { px, py, half, x, z, title } of targets) {
      const dx = cx - rect.left,
        dy = cy - rect.top;
      if (
        (Math.abs(dx - px) < half + 2 && Math.abs(dy - py + 4) < 8) ||
        Math.hypot(dx - left - (west - z) * scale, dy - top - (x - north) * scale) < 6
      )
        return { point: [x, z], name: title };
    }
    const x = (cy - rect.top - top) / scale + north,
      z = west - (cx - rect.left - left) / scale;
    if (x < north || x > south || z < east || z > west) return null;
    return { point: [x, z], name: "Waypoint" };
  };
  let chart;
  draw.flight = (p) => {
    const fromGround = Boolean(last);
    last = null;
    chart ??= flightChart(button, atlas, district.bounds, region);
    chart(p, fromGround);
  };
  return draw;
}
