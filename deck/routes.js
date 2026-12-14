import { spatialGrid } from "./spatial.js";
import { place } from "./location.js";
// all distances are metres. local x points south, and local z points west.
export const start = place.start;
export const eaton = place.destination;
export const harbour = [228, -298];
export const distance = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]);
export const shortName = (name) =>
  name
    .replace("Boulevard", "Blvd")
    .replace("Street", "St")
    .replace("Avenue", "Ave")
    .replace("Crescent", "Cres")
    .replace("Court", "Ct")
    .replace(" West", " W")
    .replace(" East", " E");
export const metres = (n) => (n >= 1000 ? (n / 1000).toFixed(1) + " km" : Math.round(n) + " m");
const angle = (a, b) => Math.atan2(b[0] - a[0], a[1] - b[1]);
const between = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];

function projection(a, b, point) {
  const dx = b[0] - a[0],
    dz = b[1] - a[1];
  const t = Math.max(0, Math.min(1, ((point[0] - a[0]) * dx + (point[1] - a[1]) * dz) / (dx * dx + dz * dz)));
  return { t, d: Math.hypot(a[0] + dx * t - point[0], a[1] + dz * t - point[1]) };
}

export function streetGraph(roads) {
  const nodes = [];
  const grid = spatialGrid(64);
  function node(point) {
    const [x, z] = point;
    // Reuse the snap grid for exact point identity. Streets sharing one
    // endpoint must connect, but nearby points in the same cell stay distinct.
    for (const n of grid.at(x, z))
      if (n.point[0] === x && n.point[1] === z) return n;
    const n = { point, edges: [], order: nodes.length };
    nodes.push(n);
    grid.add(x, z, x, z, n);
    return n;
  }
  for (const { points, name, one } of roads) {
    for (let i = 1; i < points.length; i++) {
      const a = points[i - 1],
        b = points[i];
      let from = node(a);
      const steps = Math.ceil(distance(a, b) / 16);
      for (let j = 1; j <= steps; j++) {
        const to = node(j === steps ? b : between(a, b, j / steps));
        const length = distance(from.point, to.point);
        if (length > 0.01) {
          from.edges.push({ next: to, name, length });
          if (!one) to.edges.push({ next: from, name, length });
        }
        from = to;
      }
    }
  }
  function nearest(point) {
    let best,
      limit = Infinity;
    function check(n) {
      const d = distance(n.point, point);
      if (d < limit || (d === limit && n.order < best.order)) {
        best = n;
        limit = d;
      }
    }
    const [x, z] = point;
    for (const n of grid.overlap(x - 64, z - 64, x + 64, z + 64)) check(n);
    // Beyond this radius an unvisited cell could have a closer node.
    if (limit > 64) for (const n of nodes.values()) check(n);
    return best;
  }
  function leg(from, to) {
    const source = nearest(from),
      end = nearest(to);
    if (!source || !end) return null;
    const cost = new Map([[source, 0]]),
      previous = new Map(),
      open = [{ node: source, score: 0, priority: 0 }];
    // A* with straight-line distance, a lower bound on every street path.
    // Keep the smallest estimate at the end. Skip superseded entries.
    while (open.length) {
      const { node: current, score } = open.pop();
      if (current === end) break;
      if (cost.get(current) !== score) continue;
      for (const { next, name, length } of current.edges) {
        const candidate = score + length;
        if (candidate >= (cost.get(next) ?? Infinity)) continue;
        cost.set(next, candidate);
        previous.set(next, { node: current, name });
        const priority = candidate + distance(next.point, end.point);
        let lo = 0, hi = open.length;
        while (lo < hi) {
          const mid = (lo + hi) >> 1;
          if (open[mid].priority > priority) lo = mid + 1;
          else hi = mid;
        }
        open.splice(lo, 0, { node: next, score: candidate, priority });
      }
    }
    if (!cost.has(end)) return null;
    const line = [];
    let cursor = end;
    while (cursor !== source) {
      const { node, name } = previous.get(cursor);
      line.push({ point: cursor.point, name });
      cursor = node;
    }
    line.push({ point: source.point, name: line.at(-1)?.name || source.edges[0]?.name || "Destination" });
    return line.reverse();
  }
  return (...stops) => {
    const line = [];
    for (let i = 1; i < stops.length; i++) {
      const section = leg(stops[i - 1], stops[i]);
      if (!section) return null;
      line.push(...section.slice(i === 1 ? 0 : 1));
    }
    return route(line);
  };
}

function route(line) {
  if (line.length < 2) return null;
  const points = line.map((p) => p.point);
  const lengths = [0];
  for (let i = 1; i < line.length; i++) lengths.push(lengths[i - 1] + distance(points[i - 1], points[i]));
  const length = lengths.at(-1);
  function at(m) {
    if (m <= 0) return points[0];
    if (m >= length) return points.at(-1);
    let lo = 0,
      hi = points.length - 1;
    while (hi - lo > 1) {
      const mid = (lo + hi) >> 1;
      if (lengths[mid] < m) lo = mid;
      else hi = mid;
    }
    return between(points[lo], points[hi], (m - lengths[lo]) / (lengths[hi] - lengths[lo]));
  }
  function closest(position, from = 0, to = length) {
    let d = Infinity,
      along = 0;
    for (let i = 1; i < points.length; i++) {
      if (lengths[i] < from || lengths[i - 1] > to) continue;
      const p = projection(points[i - 1], points[i], position);
      if (p.d < d) {
        d = p.d;
        along = lengths[i - 1] + p.t * (lengths[i] - lengths[i - 1]);
      }
    }
    return { along, d };
  }
  const turns = [];
  for (let i = 1; i < line.length - 1; i++) {
    const m = lengths[i];
    if (m < 8 || length - m < 10) continue;
    // a wider sample catches the sweeping turn on blue jays way before navy wharf.
    const before = angle(at(m - 26), at(m)),
      after = angle(at(m), at(m + 26));
    const bend = Math.atan2(Math.sin(after - before), Math.cos(after - before));
    if (Math.abs(bend) < 0.65) continue;
    const prev = turns.at(-1);
    if (prev && m - prev.m < 26) {
      if (Math.abs(prev.bend) > Math.abs(bend)) continue;
      turns.pop();
    }
    const next = line.findIndex((_, j) => j > i && lengths[j] > m + 12);
    turns.push({ m, bend, name: shortName(line[next < 0 ? i + 1 : next].name) });
  }
  const gates = [];
  for (let m = 95; m < length - 48; m += 95) gates.push(m);
  gates.push(length);
  return { points, lengths, turns, gates, length, at, closest, heading: (m) => angle(at(m - 4), at(m + 4)) };
}

export function makeCourses(roads, trials = place.trials) {
  const directions = streetGraph(roads);
  const tracks = trials ?? [
    ["eaton", "Eaton Centre", [start, eaton]],
    ["quay", "Harbourfront", [start, harbour]],
    [
      "circuit",
      "Downtown circuit",
      [start, eaton, [-1567.22, -245.37], [-773.01, -540.06], [-592.96, 63.27], [-104.19, 29.97], start],
    ],
  ];
  const courses = tracks.map(([id, name, points]) => ({ id, name, route: directions(...points) }));
  return { directions, courses };
}
