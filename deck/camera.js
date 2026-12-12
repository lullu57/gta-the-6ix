import { driverHood } from "./parking.js";
import { createVehicle } from "./vehicle.js";

const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
const wrap = (angle) => Math.atan2(Math.sin(angle), Math.cos(angle));
const damp = (from, to, rate, dt) => to + (from - to) * Math.exp(-rate * dt);

// treat the camera as a small disc travelling from the car to the end of its arm.
// testing both faces and corners keeps the near plane out of a wall at grazing angles.
function cameraClearance(district) {
  const walls = [];
  const pad = 0.34;
  for (const polygon of district.buildings) {
    let [ax, az] = polygon.at(-1);
    for (const [bx, bz] of polygon) {
      const length = Math.hypot(bx - ax, bz - az);
      if (length > 0.001) {
        walls.push({
          ax,
          az,
          length,
          tx: (bx - ax) / length,
          tz: (bz - az) / length,
          minX: Math.min(ax, bx) - pad,
          minZ: Math.min(az, bz) - pad,
          maxX: Math.max(ax, bx) + pad,
          maxZ: Math.max(az, bz) + pad,
        });
      }
      ax = bx;
      az = bz;
    }
  }
  return function clearance(x, z, dx, dz, reach) {
    const endX = x + dx * reach,
      endZ = z + dz * reach;
    const minX = Math.min(x, endX),
      maxX = Math.max(x, endX);
    const minZ = Math.min(z, endZ),
      maxZ = Math.max(z, endZ);
    function circle(u, v, radius) {
      const along = u * dx + v * dz;
      if (along <= 0 || along > reach + radius) return;
      const cross = u * dz - v * dx;
      const chord = radius * radius - cross * cross;
      if (chord > 0) reach = Math.min(reach, along - Math.sqrt(chord));
    }
    for (const w of walls) {
      if (w.minX > maxX || w.minZ > maxZ || w.maxX < minX || w.maxZ < minZ) continue;
      const u = w.ax - x,
        v = w.az - z;
      circle(u, v, pad);
      const offset = u * w.tz - v * w.tx;
      const rate = dx * w.tz - dz * w.tx;
      if (offset * rate <= 0) continue;
      const distance = (offset - Math.sign(offset) * pad) / rate;
      if (distance < 0 || distance >= reach) continue;
      const along = (dx * distance - u) * w.tx + (dz * distance - v) * w.tz;
      if (along >= 0 && along <= w.length) reach = distance;
    }
    for (const [cx, cz, radius] of district.obstacles) circle(cx - x, cz - z, radius + pad);
    return Math.max(0, reach);
  };
}

export function createCameraRig(scene, camera, cars, district) {
  const clearance = cameraClearance(district);
  const updateVehicle = createVehicle(scene, cars[0]);
  const hood = driverHood();
  hood.material.color.setHex(0x6788a3);
  hood.material.metalness = 0.52;
  scene.add(hood);
  let mode = "intro",
    perspective = "intro",
    drivingMode = "chase";
  let yaw = -0.54,
    pitch = 0.545,
    orbit = 0,
    stride = 0;
  let pan,
    tilt = pitch,
    height = 1.55,
    arm = 0,
    roll = 0;
  let onFoot = false;

  function setMode(next) {
    mode = next;
    if (next === "free") return;
    perspective = next;
    if (next === "cinematic") orbit = 0;
    if (next === "intro") drivingMode = "chase";
    if (["chase", "driver", "cinematic"].includes(next)) drivingMode = next;
  }

  function drag(dx, dy) {
    if (mode !== "free") setMode("free");
    yaw = wrap(yaw + dx * 0.004);
    pitch = clamp(pitch - dy * 0.004, -1.56, 1.56);
  }

  function update(pose, elapsed) {
    const { x, z, heading, walking, speed, steering, slip, impact } = pose;
    const dt = clamp(elapsed, 0, 0.1);
    const pace = Math.abs(speed);
    if (walking !== onFoot) {
      onFoot = walking;
      if (walking) mode = perspective = "driver";
      else setMode(drivingMode);
    }
    if (mode === "intro" && pace > 0.01) setMode("chase");
    const intro = perspective === "intro",
      tower = perspective === "tower";
    const chase = !walking && perspective === "chase";
    const cinematic = !walking && perspective === "cinematic";
    const portrait = clamp((1.14 - camera.aspect) / 0.7, 0, 1);
    const fast = walking ? 0 : Math.min(1, pace / 30);
    const angleToTip = Math.atan2(551, Math.hypot(-209 - x, -357 - z));

    if (mode !== "free") {
      if (intro) {
        yaw = -0.54;
        pitch = 0.545;
      } else if (tower) {
        yaw = wrap(Math.atan2(-209 - x, 357 + z) - heading);
        pitch = angleToTip * 0.53;
      } else if (cinematic) {
        orbit = wrap(orbit + 0.205 * dt);
        yaw = orbit + 0.56;
        pitch = -0.039 - 0.079 * Math.sin(orbit * 2);
      } else {
        yaw = walking ? 0 : (chase ? 0.042 : 0.026) * steering * fast;
        pitch = walking ? -0.025 : chase ? -0.17 : 0.045;
      }
    }

    if (walking) stride += pace * dt * 5.4;
    const bob = walking ? Math.min(1, pace * 0.5) * Math.sin(stride) * 0.019 : 0;
    const desiredHeight = walking
      ? 1.68 + bob
      : cinematic
        ? 1.74 + 0.68 * Math.sin(orbit * 2)
        : chase
          ? 3.15 + 0.22 * fast
          : 1.55;
    const reach = cinematic ? 7.5 + 1.6 * portrait : chase ? 6.8 + 0.6 * portrait + 0.45 * fast : 0;
    const fov = intro
      ? 86
      : tower
        ? clamp(angleToTip * 72, 55, 103)
        : cinematic
          ? 44 + 39 * portrait
          : chase
            ? 57 + 25 * portrait + fast * 6
            : 70 + 13 * portrait + fast * 5;
    const bank = walking ? 0 : steering * Math.min(1, pace / 13) * (0.009 + 0.019 * slip);
    const bearing = heading + yaw;
    const response = mode === "free" ? 22 : chase || cinematic ? 9 : 14;
    if (pan === undefined) {
      pan = bearing;
      tilt = pitch;
      height = desiredHeight;
      arm = reach;
      camera.fov = fov;
    }
    pan = bearing - damp(wrap(bearing - pan), 0, response, dt);
    tilt = damp(tilt, pitch, response, dt);
    height = damp(height, desiredHeight, walking ? 18 : 9, dt);
    roll = damp(roll, bank, 8, dt);
    camera.fov = damp(camera.fov, fov, 8, dt);
    camera.updateProjectionMatrix();

    const dx = -Math.sin(pan),
      dz = Math.cos(pan);
    // retract immediately at obstacles, then ease out as the view clears.
    const desired = damp(arm, reach, 8, dt);
    const limit = Math.max(reach, desired);
    const clear = limit > 0.001 ? clearance(x, z, dx, dz, limit) : limit;
    const safe = Math.min(clear, reach);
    arm = Math.min(desired, clear);
    const close = reach ? Math.max(0, 1 - arm / reach) : 0;
    const lift = cinematic ? close * 1.65 : 0;
    const eye = Math.max(height + lift, 1.55 - Math.max(0, arm - 2.5));
    const angle = mode === "free" ? tilt : tilt - close * 0.31 - impact * 0.035;
    camera.position.set(x + dx * arm, eye + impact * 0.055, z + dz * arm);
    camera.rotation.set(clamp(angle, -1.56, 1.56), -pan, roll, "YXZ");

    hood.visible = !walking && arm < 0.55;
    hood.position.set(x, 0, z);
    hood.rotation.y = -heading;
    const settling = updateVehicle(pose, dt, !hood.visible);
    return (
      settling ||
      (cinematic && mode !== "free") ||
      Math.abs(wrap(bearing - pan)) + Math.abs(pitch - tilt) + Math.abs(roll - bank) > 0.0001 ||
      Math.abs(desiredHeight - height) + Math.abs(safe - arm) > 0.001 ||
      Math.abs(camera.fov - fov) > 0.01
    );
  }

  return {
    setMode,
    drag,
    update,
    get mode() {
      return mode;
    },
  };
}
