// orient a fast-travel arrival along connected pavement in front of the car.
// atlas pins and navigation destinations stay on their original road nodes.
const radius = 90;
const horizon = 64;
const halfCar = 1.25;

function nearby(data, index, place) {
  const outgoing = new Map(),
    blocks = [],
    seen = new Set();
  const i = Math.floor(place.x / 560),
    j = Math.floor(place.z / 560);
  for (let a = i - 1; a <= i + 1; a++)
    for (let b = j - 1; b <= j + 1; b++) {
      const chunk = index.chunks.get(a * 4096 + b);
      if (!chunk) continue;
      for (const [x, z, w, d, , angle] of chunk.blocks) {
        if (Math.hypot(place.x - x, place.z - z) > radius + horizon + Math.hypot(w, d) / 2 + 5) continue;
        blocks.push({
          x,
          z,
          hw: w / 2 + halfCar,
          hd: d / 2 + halfCar,
          c: Math.cos(angle),
          s: Math.sin(angle),
        });
      }
      const refs = chunk.refs;
      for (let q = 0; q < refs.length; q += 2) {
        const r = refs[q],
          k = refs[q + 1],
          id = r + ":" + k;
        if (seen.has(id)) continue;
        seen.add(id);
        const [name, width, layer, one, p] = data.roads[r];
        if (width < 3 || layer < 0) continue;
        const x = p[k],
          z = p[k + 1],
          u = p[k + 2],
          v = p[k + 3];
        const range = radius + horizon + width / 2;
        if (
          place.x < Math.min(x, u) - range ||
          place.x > Math.max(x, u) + range ||
          place.z < Math.min(z, v) - range ||
          place.z > Math.max(z, v) + range
        )
          continue;
        const length = Math.hypot(u - x, v - z);
        if (!length) continue;
        function edge(x, z, u, v, reverse) {
          const start = x + "," + z;
          if (!outgoing.has(start)) outgoing.set(start, []);
          outgoing.get(start).push({
            r,
            k,
            name,
            width,
            layer,
            one,
            reverse,
            x,
            z,
            u,
            v,
            length,
            dx: (u - x) / length,
            dz: (v - z) / length,
            end: u + "," + v,
          });
        }
        edge(x, z, u, v, false);
        if (!one) edge(u, v, x, z, true);
      }
    }
  return { outgoing, blocks };
}

// intersect the path with the two slabs of each oriented building footprint.
// leave room for the rear bumper and the chase camera as well.
function clearance(blocks, x, z, dx, dz, limit) {
  for (const b of blocks) {
    const a = x - b.x,
      d = z - b.z;
    const u = a * b.c + d * b.s,
      v = d * b.c - a * b.s;
    const du = dx * b.c + dz * b.s || 1e-12,
      dv = dz * b.c - dx * b.s || 1e-12;
    const x1 = (-b.hw - u) / du,
      x2 = (b.hw - u) / du,
      z1 = (-b.hd - v) / dv,
      z2 = (b.hd - v) / dv;
    const from = Math.max(-6, Math.min(x1, x2), Math.min(z1, z2));
    const to = Math.min(limit, Math.max(x1, x2), Math.max(z1, z2));
    if (from <= to) limit = from;
  }
  return limit;
}

// at a junction only follow an actual outgoing way, never a nearby parallel
// street or a crossing bridge. lateral error is linear on each straight piece.
function straight(outgoing, edge, x, z) {
  const { dx, dz } = edge;
  let along = 0;
  while (edge) {
    const end = (edge.u - x) * dx + (edge.v - z) * dz;
    if (end <= along) break;
    const side = (edge.u - x) * dz - (edge.v - z) * dx;
    const start = (edge.x - x) * dz - (edge.z - z) * dx;
    const room = edge.width / 2 - halfCar;
    if (Math.abs(side) > room) {
      const fraction = (Math.sign(side) * room - start) / (side - start);
      return Math.min(horizon, along + (end - along) * Math.max(0, fraction));
    }
    along = end;
    if (along >= horizon) return horizon;
    let next,
      best = 0.9;
    for (const candidate of outgoing.get(edge.end) ?? []) {
      const dot = candidate.dx * dx + candidate.dz * dz;
      if (dot > best && Math.abs(side) < candidate.width / 2 - halfCar) {
        next = candidate;
        best = dot;
      }
    }
    edge = next;
  }
  return along;
}

export function driveArrival(data, index, place) {
  const { outgoing, blocks } = nearby(data, index, place);
  let best = Infinity,
    result = place;
  for (const list of outgoing.values())
    for (const edge of list) {
      const { r, k, name, layer, width, dx, dz, length, one } = edge;
      if (length < 4) continue;
      const projection = (place.x - edge.x) * dx + (place.z - edge.z) * dz;
      const lane = one && width < 6.6 ? 0 : Math.min(2.25, width * 0.25, width / 2 - halfCar - 0.05);
      const nearest = Math.max(3, Math.min(length - 0.5, projection));
      // move back along the same street if its nearest point is near the end.
      for (let s = nearest; ; s = Math.max(3, s - 5)) {
        const x = edge.x + s * dx - lane * dz,
          z = edge.z + s * dz + lane * dx;
        const distance = Math.hypot(x - place.x, z - place.z);
        if (distance > radius || distance >= best) break;
        const paved = straight(outgoing, edge, x, z);
        const clear = clearance(blocks, x, z, dx, dz, paved);
        const score =
          distance +
          (horizon - clear) * 3 +
          (clear < 60 ? radius : 0) +
          Math.max(0, 6 - width) * 2 +
          Math.abs(layer) * 9;
        if (clear >= 5 && score < best) {
          const t = edge.reverse ? 1 - s / length : s / length;
          result = {
            x,
            z,
            heading: Math.atan2(dx, -dz),
            name: name || "Local road",
            r,
            k,
            t,
            width,
            layer,
            rise: index.rise(r, k, t),
            distance,
          };
          best = score;
        }
        if (s === 3 || clear >= horizon) break;
      }
    }
  return result;
}
