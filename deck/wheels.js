import * as T from "./three.js";

// measured in metres on the two glbs. the crossover's tread is 380 mm
// tall from hub to road but only 367 mm deep, so round it about the hub.
const crossover = { scale: 2.16, radius: 0.38, axles: [-1.308, 1.207], halfTrack: 0.81, depth: 0.38 / 0.367 };
const sedan = { scale: 2.39, radius: 0.35, axles: [-1.295, 1.45], halfTrack: 0.76, depth: 1 };

// the shells are disconnected but share an index buffer. traffic draws
// both tyres on each axle together, while steerable cars need four pivots.
export function splitWheels(geometry, suv, byAxle = false) {
  const model = suv ? crossover : sedan;
  const { scale, radius, axles } = model;
  const floor = -geometry.boundingBox.min.y * scale;
  const points = geometry.attributes.position;
  const indices = Array.from({ length: byAxle ? 3 : 5 }, () => []);
  for (let i = 0; i < geometry.index.count; i += 3) {
    const a = geometry.index.getX(i);
    const x = points.getX(a) * scale;
    const y = points.getY(a) * scale + floor;
    const z = points.getZ(a) * scale;
    const axle = Number(z > 0);
    const tyre = Math.abs(x) > 0.62 && Math.hypot(y - radius, z - axles[axle]) < radius + 0.01;
    const wheel = byAxle ? axle : 2 * axle + Number(x > 0);
    indices[tyre ? wheel + 1 : 0].push(a, geometry.index.getX(i + 1), geometry.index.getX(i + 2));
  }
  const parts = indices.map((ids) => {
    const part = new T.BufferGeometry().setIndex(ids);
    for (const [name, attribute] of Object.entries(geometry.attributes)) part.setAttribute(name, attribute);
    return part;
  });
  return { ...model, parts, floor };
}
