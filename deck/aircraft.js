import * as T from "./three.js";
import { makeAirframe } from "./airframe.js";
import { canvasMap } from "./surfaces.js";

const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));
const damp = (a, b, k, dt) => a + (b - a) * (1 - Math.exp(-k * dt));
const tau = Math.PI * 2;

function cockpit(plane) {
  const canopy = new T.Object3D();
  plane.add(canopy);
  const dark = new T.MeshBasicMaterial({ color: 0x15212e });
  const parts = [];
  const upright = new T.Vector3(0, 1, 0);
  function bow(t) {
    return new T.Vector3(-0.66 * Math.cos(t), 1.605 + 0.755 * Math.sin(t), -0.836 + 0.346 * Math.sin(t) ** 3);
  }
  // a narrow curved hoop keeps the windscreen open in both aspect ratios.
  for (let i = 1; i <= 32; i++) {
    const a = bow((Math.PI * (i - 1)) / 32),
      b = bow((Math.PI * i) / 32);
    const mid = a.clone().lerp(b, 0.5);
    const spar = new T.CylinderGeometry(0.014, 0.014, a.distanceTo(b) + 0.004, 10);
    const q = new T.Quaternion().setFromUnitVectors(upright, b.sub(a).normalize());
    parts.push(spar.applyQuaternion(q).translate(mid.x, mid.y, mid.z));
  }
  // continue the panel into the footwell when looking down or to the side.
  parts.push(new T.BoxGeometry(1.54, 0.52, 0.04).translate(0, 1.145, -0.92));
  parts.push(new T.BoxGeometry(1.54, 0.04, 1.87).translate(0, 0.99, -0.05));
  for (const side of [-1, 1]) {
    parts.push(new T.BoxGeometry(0.035, 0.68, 1.87).translate(0.755 * side, 1.313, -0.05));
    parts.push(new T.BoxGeometry(0.06, 0.037, 1.87).translate(0.735 * side, 1.64, -0.05));
  }
  canopy.add(new T.Mesh(T.mergeGeometries(parts), dark));
  for (const geometry of parts) geometry.dispose();
  const map = canvasMap(1200, 400, () => {});
  map.flipY = true;
  map.repeat.y = 0.99;
  map.offset.y = 0.005;
  const panel = new T.Mesh(
    new T.PlaneGeometry(1.52, 0.507),
    new T.MeshBasicMaterial({
      map,
      alphaTest: 0.25,
      toneMapped: false,
    }),
  );
  panel.position.set(0, 1.641, -0.89);
  canopy.add(panel);
  const c = map.image.getContext("2d");
  const steel = c.createLinearGradient(0, 0, 0, 260);
  steel.addColorStop(0, "#526273");
  steel.addColorStop(0.25, "#263443");
  steel.addColorStop(1, "#0f151e");
  function dial(x, y, r, needle, value, title) {
    c.save();
    c.translate(x, y);
    const dot = (radius, colour) => {
      c.beginPath();
      c.arc(0, 0, radius, 0, tau);
      c.fillStyle = colour;
      c.fill();
    };
    dot(r + 8, "#11161b");
    dot(r + 4, "#687686");
    dot(r, "#0f1820");
    for (let i = 0; i <= 40; i++) {
      c.save();
      c.rotate(-2.42 + (4.84 * i) / 40);
      c.fillStyle = "#e7ecef";
      c.fillRect(-1.5, -r + 5, 3, i % 5 ? 6 : 13);
      c.restore();
    }
    c.textAlign = "center";
    c.fillStyle = "#b4cad9";
    c.font = "bold 14px Arial";
    c.fillText(title, 0, -21);
    c.save();
    c.rotate(clamp(needle, 0, 1) * 4.84 - 2.42);
    c.fillStyle = "#ff8a48";
    c.fillRect(-2, -r + 19, 4, r - 12);
    dot(7, "#aeb8c2");
    c.restore();
    c.fillStyle = "#081118";
    c.fillRect(-37, 19, 74, 29);
    c.fillStyle = "#e4fdff";
    c.font = "bold 22px monospace";
    c.fillText(value, 0, 41);
    c.restore();
  }
  let since = 1;
  return (visible, pose, dt) => {
    canopy.visible = visible;
    since += dt;
    if (!visible || since < 1 / 20) return;
    since = 0;
    const { speed, pitch, heading, bank, y, verticalSpeed, throttle } = pose;
    c.clearRect(0, 0, 1200, 400);
    c.beginPath();
    c.moveTo(0, 400);
    c.lineTo(0, 195);
    c.bezierCurveTo(48, 45, 90, 2, 250, 2);
    c.lineTo(950, 2);
    c.bezierCurveTo(1110, 2, 1152, 45, 1200, 195);
    c.lineTo(1200, 400);
    c.fillStyle = steel;
    c.fill();
    c.strokeStyle = "#111923";
    c.lineWidth = 22;
    c.stroke();
    dial(190, 151, 75, throttle, Math.round(throttle * 100) + "%", "PWR");
    dial(383, 151, 86, speed / 72, Math.round(speed * 3.6), "KM/H");
    dial(817, 151, 86, y / 750, Math.round(y), "ALT M");
    dial(1010, 151, 75, 0.5 + verticalSpeed / 50, verticalSpeed.toFixed(1), "M/S");
    c.save();
    c.translate(600, 151);
    c.beginPath();
    c.arc(0, 0, 97, 0, tau);
    c.strokeStyle = "#101921";
    c.lineWidth = 16;
    c.stroke();
    c.clip();
    c.save();
    c.rotate(bank);
    c.translate(0, pitch * 107);
    c.fillStyle = "#49789e";
    c.fillRect(-200, -200, 400, 200);
    c.fillStyle = "#8e5931";
    c.fillRect(-200, 0, 400, 200);
    c.fillStyle = "white";
    c.fillRect(-120, -1, 240, 2);
    for (let i = -5; i <= 5; i++) {
      const d = i % 2 === 0 ? 20 : 11;
      c.fillRect(-d, 19 * i, 2 * d, 2);
    }
    c.restore();
    c.fillStyle = "#ffbf49";
    c.fillRect(-69, -3, 50, 6);
    c.fillRect(19, -3, 50, 6);
    c.fillRect(-5, -5, 10, 10);
    c.restore();
    c.textAlign = "center";
    c.fillStyle = "#081118";
    c.fillRect(496, 262, 208, 36);
    c.fillStyle = "#7ff6db";
    c.font = "bold 23px monospace";
    const bearing = Math.round(90 + (heading * 360) / tau);
    c.fillText("HDG  " + String(((bearing % 360) + 360) % 360).padStart(3, "0") + "°", 600, 289);
    map.needsUpdate = true;
  };
}

export function createAircraft(scene, camera) {
  const airframe = makeAirframe(scene);
  const panel = cockpit(airframe.plane);
  const seat = new T.Vector3(),
    look = new T.Object3D();
  let mode = "chase",
    freeFrom = "chase",
    glance = false;
  let yaw = 0,
    elevation = 0.31,
    orbit = 0,
    pan,
    tilt,
    roll,
    viewYaw = 0,
    viewPitch = 0;
  function reset() {
    mode = freeFrom = "chase";
    glance = false;
    pan = undefined;
    yaw = orbit = viewYaw = viewPitch = 0;
    elevation = 0.31;
  }
  function setMode(next) {
    if (next === "free" && mode !== "free") freeFrom = mode;
    if ((next === "driver") !== (mode === "driver" || (mode === "free" && freeFrom === "driver")))
      pan = undefined;
    mode = next;
    glance = false;
    if (next === "cinematic") orbit = 0;
    if (next !== "free") viewYaw = viewPitch = 0;
  }
  function rearView(held) {
    if (held !== glance) pan = undefined;
    glance = held;
    return glance;
  }
  function drag(dx, dy) {
    if (glance) return;
    if (mode !== "free") setMode("free");
    if (freeFrom === "driver") {
      viewYaw = clamp(viewYaw + dx * 0.004, -1.66, 1.66);
      viewPitch = clamp(viewPitch - dy * 0.004, -1.12, 1.24);
    } else {
      yaw = wrap(yaw + dx * 0.004);
      elevation = clamp(elevation + dy * 0.004, -1.28, 1.42);
    }
  }
  function update(pose, elapsed) {
    const { x, y, z, heading, bank, pitch, speed, state } = pose;
    const dt = clamp(elapsed, 0, 0.08);
    const inside = !glance && (mode === "driver" || (mode === "free" && freeFrom === "driver"));
    const aspect = Math.max(0.24, camera.aspect);
    const portrait = clamp((1.21 - aspect) / 0.76, 0, 1);
    const fast = clamp(speed / 55, 0, 1);
    airframe.update(pose, dt, inside);
    panel(inside, pose, dt);
    if (inside) {
      seat.set(0, 2.088, -0.19).applyQuaternion(airframe.plane.quaternion);
      camera.position.copy(airframe.plane.position).add(seat);
      look.rotation.set(viewPitch - 0.038, -viewYaw, 0, "YXZ");
      camera.quaternion.copy(airframe.plane.quaternion).multiply(look.quaternion);
      camera.near = 0.22;
      camera.fov = 77 + portrait * 17;
    } else {
      const cinema = mode === "cinematic" && !glance;
      if (!glance && mode !== "free") {
        if (mode === "tower") {
          yaw = wrap(Math.atan2(-209 - x, 357 + z) - heading + 0.32 - 0.13 * portrait);
          elevation = clamp(-Math.atan2(350 - y, Math.hypot(-209 - x, 357 + z)), -1.2, 1.2);
        } else if (cinema) {
          orbit = wrap(orbit + dt * 0.19);
          yaw = 0.86 + orbit;
          elevation = 0.16 + 0.16 * Math.sin(orbit * 2);
        } else {
          yaw = 0;
          elevation = 0.19 + 0.141 * clamp(y / 85, 0, 1) - pitch * 0.53;
        }
      }
      const bearing = heading + (glance ? Math.PI : yaw);
      const targetRoll = mode === "chase" && !glance ? -bank * 0.15 : 0;
      const targetElev = glance ? 0.21 : elevation;
      const angle = cinema ? 46 : 54 + 3 * fast;
      const fov = angle + (84 - angle) * portrait;
      const ease = mode === "free" ? 22 : 8;
      if (pan === undefined) {
        pan = bearing;
        tilt = targetElev;
        roll = targetRoll;
        camera.fov = fov;
      }
      pan = bearing - damp(wrap(bearing - pan), 0, ease, dt);
      roll = damp(roll, targetRoll, 5, dt);
      tilt = damp(tilt, targetElev, ease, dt);
      camera.fov = damp(camera.fov, fov, 6, dt);
      camera.near = 0.55;
      const halfHeight = Math.tan((camera.fov * Math.PI) / 360);
      const reach = Math.max(cinema ? 12.5 : 14.03 + fast * 1.6, 7.08 / (aspect * halfHeight));
      const center = y + 1.4;
      const arm = Math.cos(tilt) * reach;
      const rise = Math.max(1.08 - center, reach * Math.sin(tilt));
      camera.position.set(x - Math.sin(pan) * arm, center + rise, z + Math.cos(pan) * arm);
      const offset = mode === "chase" && !glance ? 0.255 - 0.16 * portrait : mode === "tower" ? 0.14 : 0.08;
      camera.rotation.set(-Math.atan2(rise, arm) + Math.atan(offset * halfHeight), -pan, roll, "YXZ");
    }
    camera.updateProjectionMatrix();
    return state !== 5 || mode === "cinematic" || mode === "free";
  }
  function hide() {
    airframe.hide();
    reset();
  }
  return {
    update,
    setMode,
    drag,
    rearView,
    hide,
    reset,
    get mode() {
      return mode;
    },
  };
}
