import { place } from "./location.js";
import { driverReward } from "./driver-rewards.js";
import { drawNumberPlate } from "./number-plate.js";
import { surfaceHeight } from "./spatial.js";
import * as T from "./three.js";
import { canvasMap } from "./surfaces.js";
import { tyreEffects } from "./tyre-effects.js";
import { vectorGT } from "./vector.js";
import { splitWheels } from "./wheels.js";

const splits = new WeakMap();
const fleet = new WeakMap();

function touringCar(car, suv, tag) {
  const { geometry, material } = car;
  if (!splits.has(geometry)) splits.set(geometry, splitWheels(geometry, suv));
  const { parts, floor, scale, radius, axles, halfTrack, depth } = splits.get(geometry);
  function part(index, paint) {
    const mesh = new T.Mesh(parts[index], paint);
    mesh.scale.setScalar(scale);
    mesh.position.y = floor;
    mesh.receiveShadow = true;
    return mesh;
  }

  const paint = material.clone();
  // use an independent body colour without tinting the trim, glass or wheels.
  const enamel = new T.Color();
  paint.onBeforeCompile = (shader) => {
    shader.uniforms.enamel = { value: enamel };
    shader.fragmentShader =
      "uniform vec3 enamel;\n" +
      shader.fragmentShader.replace(
        "#include <map_fragment>",
        `#include <map_fragment>
      vec3 c = diffuseColor.rgb;
      ${
        suv
          ? "float mask = smoothstep(.045,.22,c.r-max(c.g,c.b));"
          : "float mask = smoothstep(.05,.23,min(c.g,c.b)) * smoothstep(.27,.34,texture2D(roughnessMap,vRoughnessMapUv).g);"
      }
      diffuseColor.rgb = mix(c, enamel * c.r, mask);`,
      ).replace(
        "#include <roughnessmap_fragment>",
        `#include <roughnessmap_fragment>
      roughnessFactor = mix(roughnessFactor, .225, mask);`,
      );
  };
  paint.customProgramCacheKey = () => (suv ? "crossover" : "touring");
  paint.normalScale.setScalar(0.45);
  paint.roughness = 0.38;
  paint.envMapIntensity = 1.85;
  const body = new T.Object3D();
  body.add(part(0, paint));
  const wheels = [];
  for (const z of axles) {
    for (const side of [-1, 1]) {
      const pivot = new T.Object3D();
      pivot.position.set(halfTrack * side, radius, z);
      const wheel = part(1 + wheels.length, material);
      wheel.position.sub(pivot.position);
      wheel.scale.z *= depth;
      wheel.position.z *= depth;
      pivot.add(wheel);
      wheels.push(pivot);
    }
  }
  if (suv) tag.position.set(0, 0.99, -1.99);
  body.add(tag);
  return { body, wheels, paint: { color: enamel }, lights: tailLights(body, suv), radius };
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
    ctx.fillText(place.plate, 256, 57);
    ctx.font = "bold 138px Arial";
    ctx.fillText("EXACT", 256, 184, 426);
    ctx.font = "27px Arial";
    ctx.fillText(place.slogan, 256, 227);
  });
  map.flipY = true;
  const panel = new T.Mesh(
    new T.PlaneGeometry(0.35, 0.175),
    new T.MeshStandardMaterial({ map, roughness: 0.48 }),
  );
  panel.position.set(0, 0.57, -2.274);
  panel.name = "driver-plate";
  panel.rotation.y = Math.PI;
  panel.receiveShadow = true;
  return panel;
}

// a slot owns one canvas even when a driver changes cars. remote plates use
// fewer texels since they're rarely close enough to fill the chase camera.
function numberPlate(remote) {
  const width = remote ? 256 : 512;
  const map = canvasMap(width, width / 2, () => {});
  map.flipY = true;
  const material = new T.MeshStandardMaterial({
    map, roughness: 0.55, emissiveMap: map, emissive: 0xffffff, emissiveIntensity: 0.15,
  });
  const ctx = map.image.getContext("2d");
  ctx.scale(width / 512, width / 512);
  function paint(reward) {
    drawNumberPlate(ctx, reward);
    map.needsUpdate = true;
  }
  return { material, paint };
}

function tailLights(body, suv) {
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
    if (suv)
      points.setXYZ(i, -0.46 - 0.32 * t, y + 0.11, -1.96 + 0.056 * t + 0.08 * t * t + 0.15 * (y - 0.907));
    else points.setXYZ(i, -0.35 - 0.365 * t, y, -depth);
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
  const groundAt = surfaceHeight(scene);
  let lastX = Infinity,
    lastZ = Infinity,
    height = 0;
  return (x, z) => {
    if (Math.hypot(x - lastX, z - lastZ) > 0.25) {
      lastX = x;
      lastZ = z;
      height = groundAt(x, z);
    }
    return height;
  };
}

// reuse a rolling strip of tyre marks and a small pool of billboards. nothing
// is allocated or drawn until the rear tyres actually lose lateral grip.
// take a private copy of positions only on first impact. the shared model
// stays pristine, including when a driver joins after the player crashes.
function crumple(body) {
  const sections = [];
  let last = 0;
  return (level) => {
    if (level === last) return;
    last = level;
    if (!sections.length) {
      for (const mesh of body.children) {
        const source = mesh.geometry;
        const base = source.attributes.position;
        if (base.count <= 120) continue;
        const bent = new T.Float32BufferAttribute(base.count * 3, 3);
        mesh.geometry = new T.BufferGeometry().setIndex(source.index);
        Object.assign(mesh.geometry.attributes, source.attributes, { position: bent });
        sections.push([bent, base, mesh.scale.z]);
      }
    }
    for (const [p, base, scale] of sections) {
      for (let i = 0; i < p.count; i++) {
        const x = base.getX(i),
          z = base.getZ(i),
          y = base.getY(i);
        const crush = Math.max(0, Math.abs(z * scale) - 1.68) * level;
        const fold = Math.sin(z * scale * 37 + Math.cos(x * 6.5));
        p.setXYZ(
          i,
          x,
          y + (crush * (0.08 + 0.1 * fold)) / scale,
          z - (Math.sign(z) * crush * (0.37 + 0.04 * fold)) / scale,
        );
      }
      p.needsUpdate = true;
    }
  };
}

export function createVehicle(scene, cars, camera, gt, { remote = false, renderer } = {}) {
  const models = {};
  const ground = curbHeight(scene);
  const car = new T.Object3D();
  car.name = "player-car";
  if (!fleet.has(scene)) fleet.set(scene, { shadow: contactShadow() });
  const shared = fleet.get(scene);
  // only the default remote plate is shared. rivals need their own canvas
  // for liveries and each numbered driver needs one for all their cars.
  const standard = remote ? (shared.plate ??= plate()) : plate();
  let assigned, number, plateMaterial = standard.material;
  function setDriverNumber(next) {
    if (number === next || place.key !== "toronto-drive") return;
    number = next;
    const reward = driverReward(next);
    if (reward) {
      assigned ??= numberPlate(remote);
      assigned.paint(reward);
    }
    plateMaterial = reward ? assigned.material : standard.material;
    for (const model of Object.values(models)) model.tag.material = plateMaterial;
  }
  function select(name) {
    const key = name === "gt" && gt ? "gt" : name === "trail" && cars[1] ? "trail" : "sedan";
    if (models[key]) return models[key];
    const tag = standard.clone();
    tag.material = plateMaterial;
    const suv = key === "trail";
    const model = key === "gt" ? vectorGT(gt, tag) : touringCar(cars[suv ? 1 : 0], suv, tag);
    model.tag = tag;
    model.root = new T.Object3D();
    model.root.add(model.body, ...model.wheels);
    if (remote && model.tyres) model.root.add(model.tyres);
    model.root.visible = false;
    model.crumple = crumple(model.body);
    car.add(model.root);
    models[key] = model;
    return model;
  }
  let current = remote ? null : select(gt ? "gt" : "sedan");
  car.add(shared.shadow.clone());
  scene.add(car);
  const effects = !remote && camera ? tyreEffects(scene, camera, renderer) : null;
  let velocity = 0,
    acceleration = 0,
    pitchRate = 0,
    rollRate = 0,
    lastHeading,
    spin = 0,
    rearSpin = 0,
    elevation = 0;

  function updateVehicle(pose, dt, visible, distance = 0) {
    const { carX, carZ, carHeading, steering, walking, impact, brake = 0 } = pose;
    if (current) current.root.visible = false;
    current = select(pose.vehicle);
    current.root.visible = true;
    if (remote) current.distance?.(distance);
    const { body, wheels, paint, lights, radius } = current;
    paint.color.set(pose.paint || "#8eacc5");
    if (current.wing) current.wing.visible = !!pose.track;
    current.crumple(pose.damage || 0);
    const speed = walking ? 0 : pose.speed;
    const delta = (speed - velocity) / Math.max(dt, 1 / 120);
    velocity = speed;
    acceleration += (Math.max(-16, Math.min(16, delta)) - acceleration) * (1 - Math.exp(-12 * dt));
    const wheelTravel = (speed * dt) / radius;
    spin = (spin + wheelTravel) % (Math.PI * 2);
    // rear wheel speed drops under lock, then flares as power comes back.
    const slide = Math.min(1, (pose.slip || 0) * 1.8);
    const drive = 1 + slide * (0.35 * (pose.throttle || 0) - brake);
    rearSpin = (rearSpin + wheelTravel * drive) % (Math.PI * 2);
    car.visible = visible;
    const surface = pose.carY ?? pose.roadY ?? ground(carX, carZ);
    elevation = pose.carY ?? pose.roadY ?? elevation + (surface - elevation) * (1 - Math.exp(-22 * dt));
    const smoking = effects?.update(pose, dt, surface, wheels[0].position);
    car.position.set(carX, 0.016 + elevation, carZ);
    car.rotation.set(-(pose.roadPitch || 0), Math.PI - carHeading, 0, "YXZ");
    for (const pivot of wheels) {
      const front = pivot.position.z > 0;
      const steer = front ? (-0.49 * steering) / (1 + 0.014 * speed * speed) : 0;
      const rotation = front ? spin : rearSpin;
      if (pivot.userData.hub) {
        pivot.rotation.y = steer;
        pivot.userData.hub.rotation.x = rotation;
      } else pivot.rotation.set(rotation, steer, 0, "YXZ");
    }
    const softness = pose.vehicle === "gt" ? 0.8 : pose.vehicle === "trail" ? 1.33 : 1;
    const yaw = carHeading - (lastHeading ?? carHeading);
    lastHeading = carHeading;
    const lateral = Math.abs(yaw) < 0.25 && dt > 0 ? speed * yaw / dt : 0;
    const pitch = softness * (-0.0026 * acceleration + impact * 0.028);
    const roll = -softness * Math.max(-0.054, Math.min(0.054, lateral * 0.0036));
    // damped springs let the sprung mass settle after braking or changing direction.
    // bound the step on slow frames, leaving wheels planted at the road surface.
    const frequency = 16 / softness;
    const steps = Math.max(1, Math.ceil(dt * 90));
    const step = dt / steps;
    for (let i = 0; i < steps; i++) {
      pitchRate += ((pitch - body.rotation.x) * frequency - 1.36 * pitchRate) * frequency * step;
      rollRate += ((roll - body.rotation.z) * frequency - 1.28 * rollRate) * frequency * step;
      body.rotation.x += pitchRate * step;
      body.rotation.z += rollRate * step;
    }
    const braking = brake > 0.02 || impact > 0.08;
    lights.emissiveIntensity = braking ? 4 : 0.65;
    return (
      smoking ||
      Math.abs(rollRate) + Math.abs(pitchRate) > 0.001 ||
      Math.abs(acceleration) > 0.02 ||
      Math.abs(surface - elevation) > 0.001 ||
      Math.abs(body.rotation.x - pitch) + Math.abs(body.rotation.z - roll) > 0.0001
    );
  }
  function reset() {
    velocity = acceleration = spin = rearSpin = elevation = rollRate = pitchRate = 0;
    lastHeading = undefined;
    for (const model of Object.values(models)) model.body.rotation.set(0, 0, 0);
    effects?.reset();
  }
  return {
    root: car,
    update: updateVehicle,
    setDriverNumber,
    reset,
    get body() {
      return current.body;
    },
    get elevation() {
      return elevation;
    },
  };
}
