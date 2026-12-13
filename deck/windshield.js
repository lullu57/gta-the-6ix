import * as T from "./three.js";
import { randomStream } from "./surfaces.js";

// the pane stays in car coordinates while the driver's head turns.
// draw beads only at the glass, and clear the sector just swept by each blade.
export function windshield(scene) {
  const random = randomStream(4551);
  const canvas = document.createElement("canvas");
  canvas.width = 1024;
  canvas.height = 512;
  const ctx = canvas.getContext("2d");
  // keep the sweep and droplets inside the pillars, clear of the door glass.
  ctx.beginPath();
  ctx.moveTo(106, 0);
  ctx.lineTo(949, 0);
  ctx.lineTo(1024, 462);
  ctx.lineTo(216, 462);
  ctx.closePath();
  ctx.clip();
  const map = new T.CanvasTexture(canvas);
  map.colorSpace = T.SRGBColorSpace;
  map.generateMipmaps = false;
  map.minFilter = T.LinearFilter;
  const pane = new T.Mesh(
    new T.PlaneGeometry(1.96, 0.98),
    new T.MeshBasicMaterial({ map, transparent: true, depthWrite: false, toneMapped: false }),
  );
  pane.name = "windshield";
  pane.renderOrder = 3;
  scene.add(pane);
  let clock = 0,
    elapsed = 0,
    previous = 0;
  const drops = Array.from({ length: 350 }, () => newDrop());
  const bases = [382, 826];
  function newDrop() {
    return { x: random() * 1024, y: random() * 451, r: 0.74 + random() ** 3 * 3.2, age: random() * 2 };
  }
  function update(camera, pose, dt, kind) {
    pane.visible = true;
    pane.rotation.set(pose.roadPitch || 0, -pose.carHeading, 0, "YXZ");
    pane.position.copy(camera.position);
    pane.translateZ(-0.86);
    pane.translateX(0.09);
    pane.translateY(0.12);
    elapsed += dt;
    if (elapsed < 1 / 32) return;
    clock += elapsed;
    const period = kind === "rain" ? 1.68 : 3.9;
    const angle = 1.75 * (0.5 - 0.5 * Math.cos(2 * Math.PI * Math.min(1, (clock % period) / 1.28)));
    ctx.clearRect(0, 0, 1024, 512);
    for (let i = 0; i < drops.length; i++) {
      const d = drops[i];
      d.age += elapsed;
      d.y += elapsed * d.r * (3 - Math.abs(pose.speed) * 0.24);
      if (d.y < 0 || d.y > 454 || d.age > 4) {
        drops[i] = newDrop();
        continue;
      }
      for (const b of bases) {
        const a = Math.atan2(460 - d.y, b - d.x),
          r = Math.hypot(b - d.x, 460 - d.y);
        if (r > 55 && r < 360 && a >= Math.min(angle, previous) && a <= Math.max(angle, previous) + 0.04)
          d.age = -random() * 1.2;
      }
      if (d.age < 0) continue;
      ctx.fillStyle = kind === "rain" ? "#0b1f325a" : "#eef5ff88";
      ctx.beginPath();
      ctx.ellipse(d.x, d.y, d.r, d.r * 1.24, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = "#ffffffa5";
      ctx.fillRect(d.x - 0.55 * d.r, d.y - 0.7 * d.r, d.r, 0.56 * d.r);
    }
    ctx.lineCap = "round";
    for (const x of bases) {
      ctx.beginPath();
      ctx.moveTo(x, 460);
      ctx.lineTo(x - 200 * Math.cos(angle), 460 - 200 * Math.sin(angle));
      ctx.strokeStyle = "#14191e";
      ctx.lineWidth = 4;
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(x - 68 * Math.cos(angle), 460 - 68 * Math.sin(angle));
      ctx.lineTo(x - 359 * Math.cos(angle), 460 - 359 * Math.sin(angle));
      ctx.lineWidth = 7;
      ctx.stroke();
      ctx.strokeStyle = "#41454a";
      ctx.lineWidth = 1.4;
      ctx.stroke();
    }
    previous = angle;
    elapsed = 0;
    map.needsUpdate = true;
  }
  return {
    update,
    hide() {
      pane.visible = false;
    },
  };
}
