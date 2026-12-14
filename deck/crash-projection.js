// The crashed pose already contains the horizontal speed after impact.
// Match the runway deceleration in logic/src/flight.rs. A subsequent
// obstruction can shorten this estimate, so reproject from each new pose.
const deceleration = 15;

export function projectSkid({ heading, speed }, seconds = Infinity) {
  const t = Math.min(Math.max(seconds, 0), speed / deceleration);
  const distance = t * (speed - 0.5 * deceleration * t);
  return { distance, dx: Math.sin(heading) * distance, dz: -Math.cos(heading) * distance };
}

export function crashCamera(pose, elapsed) {
  // Ease out to a three-quarter view. Lead the skid by a fraction of a
  // second so the contact point and the pavement ahead stay in frame.
  const t = Math.min(1, Math.max(0, elapsed / 2.4));
  const turn = t * t * (3 - 2 * t);
  const { dx, dz } = projectSkid(pose, Math.min(0.24, Math.max(0, elapsed)));
  return { yaw: -1.18 * turn, elevation: 0.39 - 0.15 * turn, leadX: dx, leadZ: dz };
}
