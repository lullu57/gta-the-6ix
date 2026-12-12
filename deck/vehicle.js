import * as T from "./three.js";
import { canvasMap } from "./surfaces.js";

const scale = 2.39;
const radius = 0.35;

// the sedan glb has one draw call, but its four tyres are separate shells.
// split only the indices so the rolling wheels keep their original uv and normal maps.
function sedanParts(sedan) {
  const { geometry, material } = sedan;
  const origin = -geometry.boundingBox.min.y * scale;
  const indices = [[], [], [], [], []];
  const points = geometry.attributes.position;
  const axles = [-1.295, 1.45];
  for (let i = 0; i < geometry.index.count; i += 3) {
    const a = geometry.index.getX(i);
    const x = points.getX(a) * scale;
    const y = points.getY(a) * scale + origin;
    const z = points.getZ(a) * scale;
    const axle = z > 0 ? 1 : 0;
    const wheel = Math.abs(x) > 0.62 && Math.hypot(y - radius, z - axles[axle]) < 0.36;
    const part = wheel ? 1 + axle * 2 + Number(x > 0) : 0;
    indices[part].push(a, geometry.index.getX(i + 1), geometry.index.getX(i + 2));
  }

  function part(index, paint) {
    const subset = new T.BufferGeometry().setIndex(indices[index]);
    for (const [name, attribute] of Object.entries(geometry.attributes)) {
      subset.setAttribute(name, attribute);
    }
    const mesh = new T.Mesh(subset, paint);
    mesh.scale.setScalar(scale);
    mesh.position.y = origin;
    mesh.receiveShadow = true;
    return mesh;
  }

  const paint = material.clone();
  paint.color.setHex(0x8eacc5);
  paint.normalScale.setScalar(0.45);
  paint.roughness = 0.57;
  paint.envMapIntensity = 1.85;
  const body = new T.Object3D();
  body.add(part(0, paint));
  const wheels = [];
  for (const z of axles) {
    for (const side of [-1, 1]) {
      const pivot = new T.Object3D();
      pivot.position.set(0.76 * side, radius, z);
      const wheel = part(1 + wheels.length, material);
      wheel.position.sub(pivot.position);
      pivot.add(wheel);
      wheels.push(pivot);
    }
  }
  return { body, wheels };
}

function plate() {
  const map = canvasMap(512, 256, (ctx, w, h) => {
    ctx.fillStyle = "#14212c";
    ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = "#f5f7ee";
    ctx.fillRect(12, 12, w - 24, h - 24);
    ctx.fillStyle = "#143362";
    ctx.textAlign = "center";
    ctx.font = "bold 42px Arial";
    ctx.fillText("ONTARIO", 256, 57);
    ctx.font = "bold 138px Arial";
    ctx.fillText("EXACT", 256, 184, 426);
    ctx.font = "27px Arial";
    ctx.fillText("YOURS TO DISCOVER", 256, 227);
  });
  map.flipY = true;
  const panel = new T.Mesh(
    new T.PlaneGeometry(0.35, 0.175),
    new T.MeshStandardMaterial({ map, roughness: 0.48 }),
  );
  panel.position.set(0, 0.57, -2.274);
  panel.rotation.y = Math.PI;
  panel.receiveShadow = true;
  return panel;
}

function tailLights(body) {
  const map = canvasMap(256, 64, (ctx, w, h) => {
    ctx.fillStyle = "#31080d";
    ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = "#730712";
    ctx.fillRect(4, 5, 248, 54);
    ctx.fillStyle = "#ff3841";
    ctx.fillRect(8, 8, 240, 9);
    ctx.fillRect(8, 43, 240, 9);
    ctx.fillRect(235, 12, 13, 34);
    ctx.fillStyle = "#75232c";
    ctx.fillRect(7, 22, 178, 14);
  });
  const lens = new T.MeshStandardMaterial({
    map,
    emissiveMap: map,
    emissive: 0xffffff,
    roughness: 0.23,
  });
  // follow the measured arc of the trunk, wrapping up around both corners.
  const shape = new T.PlaneGeometry(1, 1, 12, 1);
  const points = shape.attributes.position;
  for (let i = 0; i < points.count; i++) {
    const t = points.getX(i) + 0.5;
    const y = 0.904 + 0.04 * t + points.getY(i) * (0.074 + 0.052 * t);
    const depth = 2.156 - 0.04 * t - 0.08 * t * t - 0.15 * (y - 0.9);
    points.setXYZ(i, -0.35 - 0.365 * t, y, -depth);
  }
  shape.computeVertexNormals();
  for (const side of [-1, 1]) {
    const lamp = new T.Mesh(shape, lens);
    lamp.scale.x = side;
    body.add(lamp);
  }
  return lens;
}

function contactShadow() {
  const map = canvasMap(192, 384, (ctx, w, h) => {
    ctx.filter = "blur(11px)";
    ctx.fillStyle = "#000b";
    ctx.beginPath();
    ctx.roundRect(37, 63, w - 74, h - 126, 31);
    ctx.fill();
    ctx.filter = "blur(5px)";
    ctx.fillStyle = "#000d";
    ctx.beginPath();
    ctx.roundRect(47, 78, w - 94, h - 156, 22);
    ctx.fill();
    ctx.filter = "blur(3px)";
    for (const x of [49, 143]) {
      for (const y of [112, 282]) ctx.fillRect(x - 9, y - 15, 18, 30);
    }
  });
  map.flipY = true;
  const patch = new T.Mesh(
    new T.PlaneGeometry(3.1, 6.2).rotateX(-Math.PI / 2),
    new T.MeshBasicMaterial({ map, transparent: true, depthWrite: false }),
  );
  patch.position.y = 0.02;
  return patch;
}

// the path mesh contains the raised sidewalks as well as the low park trails.
// only probe it after a quarter metre of travel, even when the camera is orbiting.
function curbHeight(scene) {
  const path = scene.getObjectByName("path");
  const ray = new T.Raycaster(new T.Vector3(), new T.Vector3(0, -1, 0), 0, 0.2);
  let lastX = Infinity,
    lastZ = Infinity,
    height = 0;
  return (x, z) => {
    if (path && Math.hypot(x - lastX, z - lastZ) > 0.25) {
      lastX = x;
      lastZ = z;
      ray.ray.origin.set(x, 0.2, z);
      height = ray.intersectObject(path, false)[0]?.point.y || 0;
    }
    return height;
  };
}

export function createVehicle(scene, sedan) {
  const { body, wheels } = sedanParts(sedan);
  const ground = curbHeight(scene);
  const lights = tailLights(body);
  body.add(plate());
  const car = new T.Object3D();
  car.add(body, ...wheels, contactShadow());
  scene.add(car);
  let velocity = 0,
    acceleration = 0,
    spin = 0,
    elevation = 0;

  return function updateVehicle(pose, dt, visible) {
    const { carX, carZ, carHeading, steering, walking, impact } = pose;
    const speed = walking ? 0 : pose.speed;
    const delta = (speed - velocity) / Math.max(dt, 1 / 120);
    velocity = speed;
    acceleration += (Math.max(-16, Math.min(16, delta)) - acceleration) * (1 - Math.exp(-12 * dt));
    spin = (spin + (speed * dt) / radius) % (Math.PI * 2);
    car.visible = visible;
    if (!visible) return false;

    const surface = ground(carX, carZ);
    elevation += (surface - elevation) * (1 - Math.exp(-22 * dt));
    car.position.set(carX, 0.016 + elevation, carZ);
    car.rotation.y = Math.PI - carHeading;
    for (const pivot of wheels) {
      const steer = pivot.position.z > 0 ? (-0.43 * steering) / (1 + 0.013 * speed * speed) : 0;
      pivot.rotation.set(spin, steer, 0, "YXZ");
    }
    body.rotation.x = -0.00155 * acceleration + impact * 0.01;
    body.rotation.z = -0.026 * steering * Math.min(1, Math.abs(speed) * 0.11);
    const braking = acceleration * Math.sign(speed || 1) < -4 || impact > 0.08;
    lights.emissiveIntensity = braking ? 4 : 0.65;
    return Math.abs(acceleration) > 0.02 || Math.abs(surface - elevation) > 0.001;
  };
}
