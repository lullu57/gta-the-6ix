// locally staged movements, independent of the player's flight and the wall clock.
import * as T from "./three.js";
import { createTrafficAircraft } from "./aircraft.js";

function parked(site, group, jet) {
  const placed = [];
  const doors = [...site.bridges.flatMap((b) => b.points), ...site.gates.map((g) => [g.x, g.z])];
  const gap = ([x, z]) => Math.min(...doors.map(([a, b]) => Math.hypot(x - a, z - b)));
  const chosen = site.parking.filter(
    (p) => p.points.length > 1 && p.name && (!jet || /^1\d\d$/.test(p.name)),
  );
  for (const [i, stand] of chosen.entries()) {
    if (i % 3 === 1) continue;
    // stand centre lines can be digitized in either direction.
    const points = gap(stand.points[0]) < gap(stand.points.at(-1)) ? stand.points.toReversed() : stand.points;
    const [a, b] = points.at(-2),
      [x, z] = points.at(-1);
    const heading = Math.atan2(x - a, b - z);
    const shift = jet ? 16 : 13;
    const px = x - Math.sin(heading) * shift,
      pz = z + Math.cos(heading) * shift;
    if (placed.some(([u, v]) => Math.hypot(px - u, pz - v) < (jet ? 61 : 42))) continue;
    placed.push([px, pz]);
    const plane = createTrafficAircraft(jet, jet ? "YYZ" : "YTZ");
    plane.position.set(px, 0.04, pz);
    plane.rotation.y = -heading;
    group.add(plane);
  }
}

function movement(group, runway, jet, arrival, delay) {
  const [[x, z], [x2, z2]] = runway.points;
  const len = Math.hypot(x2 - x, z2 - z);
  const dx = (x2 - x) / len,
    dz = (z2 - z) / len;
  const plane = createTrafficAircraft(jet, jet ? "YYZ" : "YTZ"),
    gear = plane.getObjectByName("gear");
  group.add(plane);
  const speed = jet ? 76 : 62;
  return (p, seconds, live) => {
    if (live) {
      plane.visible = false;
      return;
    }
    const t = (seconds + delay) % 110;
    const along = arrival ? (t - 71) * speed : (jet ? 1200 : 550) + t * speed;
    const y = arrival ? Math.max(0, (230 - along) * 0.052) : t * speed * 0.142;
    const altitude = 0.09 + y;
    const u = x + along * dx,
      v = z + along * dz;
    const distance = Math.hypot(p.x - u, p.z - v);
    // leave the selected runway free for the pilot and avoid crossing their approach.
    const sameStrip = p.runway === 0 && !jet;
    const occupied = sameStrip && along < len + 160 && p.y < 200;
    plane.visible = t < 94 && !occupied && distance < 6800 && Math.hypot(distance, p.y - y) > 220;
    if (!plane.visible) return;
    plane.position.set(u, altitude, v);
    plane.rotation.set(arrival ? 0.034 : 0.148, -Math.atan2(dx, -dz), 0, "YXZ");
    if (gear) gear.visible = y < 140;
  };
}

export function createAirTraffic(scene, sites) {
  const groups = sites.map(() => new T.Object3D());
  let seconds = 0,
    previous;
  const updates = [];
  return (pose, dt, live) => {
    if (!pose) {
      for (const g of groups) g.visible = false;
      previous = null;
      return;
    }
    if (!previous || previous.jet !== pose.jet) seconds = 0;
    previous = pose;
    seconds += dt;
    for (const [i, site] of sites.entries()) {
      const group = groups[i],
        jet = !!i;
      group.visible = Math.hypot(pose.x - site.tower[0], pose.z - site.tower[1]) < (jet ? 8800 : 6800);
      if (!group.visible) continue;
      if (!updates[i]) {
        scene.add(group);
        parked(site, group, jet);
        updates[i] = jet
          ? [
              movement(group, site.runways[1], true, false, 3),
              movement(group, site.runways[2], true, true, 12),
            ]
          : [movement(group, site.runways[0], false, false, 19)];
      }
      for (const update of updates[i]) update(pose, seconds, live);
    }
  };
}
