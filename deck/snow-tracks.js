// each lane leaves two broad tracks. match the lane count in the street markings.
import * as T from "./three.js";

export function wheelPaths({ points, width, one }) {
  const lanes = one ? Math.max(1, Math.round(width / 3.6)) : width > 13 ? 4 : 2;
  const paths = [];
  for (let lane = 0; lane < lanes; lane++) {
    const centre = width * ((lane + 0.5) / lanes - 0.5);
    for (const tyre of [-0.79, 0.79]) {
      const path = [];
      for (let i = 0; i < points.length; i++) {
        const [x, z] = points[i];
        const a = points[Math.max(i - 1, 0)],
          b = points[Math.min(i + 1, points.length - 1)];
        const dx = b[0] - a[0],
          dz = b[1] - a[1];
        const scale = (centre + tyre) / (Math.hypot(dx, dz) || 1);
        path.push([x - dz * scale, z + dx * scale]);
      }
      paths.push(path);
    }
  }
  return paths;
}

// only the nearby patch of snow needs wheel detail. recenter on a pixel-aligned
// grid so a stationary set of grooves will not swim beneath a moving car.
const span = 128;
function roadIndex(roads) {
  // The first snowfall needs a single tile, not every lane in the city.
  // Keep centreline bounds and expand a road only when a tile touches it.
  const bounds = roads.map((road) => {
    let x0 = Infinity, z0 = Infinity, x1 = -Infinity, z1 = -Infinity;
    for (const [x, z] of road.points) {
      x0 = Math.min(x0, x);
      z0 = Math.min(z0, z);
      x1 = Math.max(x1, x);
      z1 = Math.max(z1, z);
    }
    const pad = road.width / 2 + 0.79;
    return { road, x0: x0 - pad, z0: z0 - pad, x1: x1 + pad, z1: z1 + pad };
  });
  const radius = span / 2 + 16;
  let left, top;
  const segments = [];
  return (x, z) => {
    const u = Math.floor(x / 64) * 64, v = Math.floor(z / 64) * 64;
    if (left === u && top === v) return segments;
    left = u;
    top = v;
    segments.length = 0;
    // Include a segment when its padded bounds touch the half-open cell.
    // Keep road and lane order identical as the camera crosses a boundary.
    for (const b of bounds) {
      if (b.x1 < u - radius || b.x0 >= u + 64 + radius ||
          b.z1 < v - radius || b.z0 >= v + 64 + radius) continue;
      for (const points of wheelPaths(b.road)) {
        for (let i = 1; i < points.length; i++) {
          const [a, c] = points[i - 1], [d, e] = points[i];
          if (Math.max(a, d) + radius >= u && Math.min(a, d) - radius < u + 64 &&
              Math.max(c, e) + radius >= v && Math.min(c, e) - radius < v + 64)
            segments.push([a, c, d, e]);
        }
      }
    }
    return segments;
  };
}

export function snowTracks(roads, size) {
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = size;
  const ctx = canvas.getContext("2d", { alpha: false });
  const map = new T.CanvasTexture(canvas);
  map.flipY = false;
  map.generateMipmaps = false;
  map.minFilter = map.magFilter;
  const origin = new T.Vector2();
  let lanes,
    last,
    dirty = false,
    blank = true,
    elapsed = 0;
  const prints = [];
  const zoom = size / span;
  function line(width, color) {
    ctx.lineWidth = width;
    ctx.strokeStyle = color;
    ctx.stroke();
  }
  function redraw(x, z) {
    origin.set(Math.round(x / 16) * 16 - span / 2, Math.round(z / 16) * 16 - span / 2);
    ctx.setTransform(zoom, 0, 0, zoom, -origin.x * zoom, -origin.y * zoom);
    ctx.fillStyle = "black";
    ctx.fillRect(origin.x, origin.y, span, span);
    ctx.lineCap = "round";
    lanes ??= roadIndex(roads);
    ctx.beginPath();
    for (const [a, b, c, d] of lanes(x, z)) {
      ctx.moveTo(a, b);
      ctx.lineTo(c, d);
    }
    line(1.52, "#290000");
    line(1.04, "#570000");
    line(0.73, "#930000");
    line(0.45, "#bd0000");
    ctx.beginPath();
    for (const side of [-0.8, 0.8]) {
      for (const { u, v, dx, dz, start } of prints) {
        const a = u + dx * side,
          b = v + dz * side;
        if (start) ctx.moveTo(a, b);
        else ctx.lineTo(a, b);
      }
    }
    // use a brighter mask for fresh tracks, even where they cross old ones.
    ctx.globalCompositeOperation = "lighten";
    line(0.55, "#00ab00");
    line(0.33, "#00ff00");
    ctx.globalCompositeOperation = "source-over";
    map.needsUpdate = true;
    elapsed = 0;
    dirty = blank = false;
  }
  function update(camera, pose, dt) {
    elapsed += dt;
    const { x, z } = camera.position;

    if (pose && !pose.walking && !pose.spectating) {
      const dx = Math.cos(pose.carHeading),
        dz = Math.sin(pose.carHeading);
      const u = pose.carX - 1.38 * dz,
        v = pose.carZ + 1.38 * dx;
      const distance = last ? Math.hypot(u - last.u, v - last.v) : Infinity;
      if (distance > 0.31) {
        last = { u, v, dx, dz, start: distance > 5 };
        prints.push(last);
        if (prints.length > 320) prints.shift();
        dirty = true;
      }
    } else last = null;
    if (
      blank ||
      Math.abs(x - origin.x - span / 2) > 13 ||
      Math.abs(z - origin.y - span / 2) > 13 ||
      (dirty && elapsed > 0.095)
    )
      redraw(x, z);
  }
  return {
    map,
    origin,
    span,
    update,
    reset() {
      prints.length = 0;
      last = null;
      blank = true;
    },
  };
}
