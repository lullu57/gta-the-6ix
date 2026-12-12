import * as T from "./three.js";
import { canvasMap, randomStream } from "./surfaces.js";

const up = new T.Vector3(0, 1, 0);
const steel = 0x9ba3a7,
  dark = 0x252b31;
const gravity = 9.81;

function signTexture(banner) {
  const map = canvasMap(banner ? 160 : 256, 384, (ctx, w, h) => {
    ctx.fillStyle = banner ? "#093273" : "#f3f7f0";
    ctx.fillRect(0, 0, w, h);
    ctx.textAlign = "center";
    if (banner) {
      ctx.fillStyle = "#006fb2";
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.lineTo(0, h);
      ctx.lineTo(w, h * 0.65);
      ctx.fill();
      ctx.fillStyle = "white";
      ctx.beginPath();
      ctx.arc(80, 75, 43, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = "#da2837";
      ctx.font = "bold 65px Georgia";
      ctx.fillText("T", 80, 98);
      ctx.translate(97, 240);
      ctx.rotate(-Math.PI / 2);
      ctx.fillStyle = "white";
      ctx.font = "bold 44px Arial";
      ctx.fillText("TORONTO", 0, 0);
    } else {
      ctx.strokeStyle = ctx.fillStyle = "#036038";
      ctx.lineWidth = 10;
      ctx.strokeRect(9, 9, w - 18, h - 18);
      ctx.beginPath();
      ctx.arc(128, 136, 97, 0, Math.PI * 2);
      ctx.stroke();
      ctx.font = "bold 175px Arial";
      ctx.fillText("P", 128, 195);
      ctx.font = "bold 36px Arial";
      ctx.fillText("PAY HERE", 128, 290);
      ctx.fillRect(42, 331, 172, 9);
      ctx.beginPath();
      ctx.moveTo(187, 313);
      ctx.lineTo(222, 335);
      ctx.lineTo(187, 357);
      ctx.fill();
    }
  });
  map.flipY = true;
  return map;
}

// each design shares a single metal mesh across the district. the signs have
// separate front and back faces so the lettering reads correctly both ways.
function prototype(kind, detailed) {
  const metal = [];
  const contacts = [];
  let centre, panel;
  const offset = kind === "lamp" ? -0.58 : 0;
  function add(shape, colour) {
    const rgb = new T.Color(colour);
    const colours = new Float32Array(shape.attributes.position.count * 3);
    for (let i = 0; i < colours.length; i += 3) rgb.toArray(colours, i);
    metal.push(shape.setAttribute("color", new T.Float32BufferAttribute(colours, 3)));
  }
  function tube(x, y, u, v, r, top = r, colour = steel) {
    const length = Math.hypot(u - x, v - y);
    const shape = new T.CylinderGeometry(top, r, length, detailed ? 10 : 7);
    shape.rotateZ(Math.atan2(x - u, v - y)).translate((x + u) / 2, (y + v) / 2, 0);
    add(shape, colour);
  }
  function plate(w, h, x, y, gap) {
    const front = new T.PlaneGeometry(w, h).translate(x, y, gap);
    const back = new T.PlaneGeometry(w, h).rotateY(Math.PI).translate(x, y, -gap);
    panel = T.mergeGeometries([front, back]);
  }
  // contact spheres use the local centre of mass as their origin.
  function support(x, y, radius) {
    contacts.push({ local: new T.Vector3(x - offset, y - centre, 0), radius });
  }
  if (kind === "lamp") {
    centre = 4.9;
    tube(0, 0, 0, 9.4, 0.12, 0.07);
    tube(0, 9.2, -3.32, 9.74, 0.067);
    add(new T.BoxGeometry(1.15, 0.18, 0.42).translate(-3.36, 9.71, 0), steel);
    add(new T.BoxGeometry(1, 0.04, 0.38).translate(-3.36, 9.61, 0), 0xf9f5de);
    if (detailed) {
      tube(0, 0, 0, 0.48, 0.205, 0.205, dark);
      tube(0, 8.15, -2.1, 9.64, 0.058);
      for (const h of [4.55, 6.55]) {
        tube(0, h, 0.96, h, 0.036, 0.036, dark);
        support(0.96, h, 0.04);
      }
      plate(0.78, 1.98, 0.52, 5.55, 0.001);
    }
    support(0, 0.16, detailed ? 0.2 : 0.12);
    support(0, 9.38, 0.075);
    support(-3.8, 9.7, 0.215);
    support(-2.9, 9.7, 0.215);
  } else if (kind === "parking") {
    centre = 1.98;
    tube(0, 0, 0, 3.5, 0.047);
    add(new T.BoxGeometry(0.48, 0.72, 0.03).translate(0, 3.13, 0), steel);
    plate(0.46, 0.7, 0, 3.13, 0.052);
    support(0, 0.05, 0.05);
    for (const x of [-0.21, 0.21]) {
      support(x, 2.81, 0.052);
      support(x, 3.45, 0.052);
    }
  } else {
    centre = 0.465;
    tube(0, 0, 0, 0.9, 0.12);
    tube(0, 0.84, 0, 0.93, 0.126, 0.126, 0xd5d8d8);
    tube(0, 0.74, 0, 0.79, 0.121, 0.121, 0xffb521);
    support(0, 0.12, 0.12);
    support(0, 0.81, 0.126);
  }
  return {
    metal: T.mergeGeometries(metal),
    panel,
    contacts,
    centre,
    balance: new T.Vector3(offset, centre, 0),
  };
}

function layout(scene, props) {
  const templates = new Map();
  const designs = new Map();
  const items = props.map((prop) => {
    const key = prop.kind === "lamp" && prop.detailed ? "banner" : prop.kind;
    if (!templates.has(key)) templates.set(key, prototype(prop.kind, prop.detailed));
    // separate block batches let three cull the rest of the city in both render passes.
    const cell = key === "lamp" ? key + Math.floor(prop.x / 300) + "," + Math.floor(prop.z / 300) : key;
    if (!designs.has(cell)) designs.set(cell, { ...templates.get(key), key, count: 0 });
    const design = designs.get(cell);
    // blender's xy ground becomes x,-z. the mast points toward the road.
    const yaw = (prop.angle || 0) + (prop.side === -1 ? Math.PI : 0);
    const base = prop.kind === "parking" ? 0.15 : prop.kind === "bollard" ? 0.16 : 0;
    const start = new T.Matrix4().makeRotationY(yaw).setPosition(prop.x, base, prop.z);
    return { prop, design, index: design.count++, start };
  });
  const metal = new T.MeshStandardMaterial({ vertexColors: true, metalness: 0.58, roughness: 0.38 });
  for (const design of designs.values()) {
    const { key } = design;
    function batch(geometry, material) {
      const group = new T.InstancedMesh(geometry, material, design.count);
      group.name = "street-" + key;
      group.castShadow = group.receiveShadow = true;
      scene.add(group);
      return group;
    }
    design.meshes = [batch(design.metal, metal)];
    if (design.panel) {
      design.meshes.push(
        batch(design.panel, new T.MeshStandardMaterial({ map: signTexture(key === "banner") })),
      );
    }
  }
  for (const item of items) place(item, item.start);
  for (const { meshes } of designs.values()) {
    for (const mesh of meshes) {
      mesh.computeBoundingSphere();
      mesh.boundingSphere.radius += 45;
    }
  }
  return { items, designs };
}

function place(item, matrix) {
  for (const mesh of item.design.meshes) {
    mesh.setMatrixAt(item.index, matrix);
    mesh.instanceMatrix.needsUpdate = true;
  }
}

function dislodge(item, vx, vz, random) {
  const { prop, design, start } = item;
  const speed = Math.hypot(vx, vz);
  const position = design.balance.clone().applyMatrix4(start);
  const lamp = prop.kind === "lamp";
  const spin = Math.min(10, 0.7 + (0.36 * speed) / design.centre);
  const angular = new T.Vector3(vz, 0, -vx).normalize().multiplyScalar(spin);
  angular.y = (random() - 0.5) * (lamp ? 1.5 : 6);
  return {
    item,
    position,
    angular,
    age: 0,
    resting: 0,
    struck: false,
    rotation: new T.Quaternion().setFromRotationMatrix(start),
    velocity: new T.Vector3(vx * 0.37, Math.min(5, 0.52 + speed * (lamp ? 0.06 : 0.18)), vz * 0.37),
    inverseInertia: 3 / (design.centre * design.centre),
    axial: lamp ? 1.2 : prop.kind === "parking" ? 25 : 0,
    contacts: design.contacts.map((point) => ({ ...point, x: Infinity, z: Infinity, ground: 0 })),
  };
}

// impulse at an end of the pole changes both its linear and angular velocity.
// short fixed-size substeps keep the rotating lamp head from tunnelling through the road.
function motion(scene, burst) {
  const path = scene.getObjectByName("path");
  const ray = new T.Raycaster(new T.Vector3(), new T.Vector3(0, -1, 0), 0, 0.2);
  const r = new T.Vector3(),
    axis = new T.Vector3(),
    tangent = new T.Vector3(),
    mast = new T.Vector3();
  const rotationStep = new T.Quaternion(),
    matrix = new T.Matrix4();

  function step(body, dt) {
    const { position, velocity, angular, rotation, inverseInertia } = body;
    velocity.y -= gravity * dt;
    position.addScaledVector(velocity, dt);
    const spin = angular.length();
    if (spin > 0.0001) {
      axis.copy(angular).multiplyScalar(1 / spin);
      rotation.premultiply(rotationStep.setFromAxisAngle(axis, spin * dt)).normalize();
    }
    mast.copy(up).applyQuaternion(rotation);
    let grounded = false;
    for (const point of body.contacts) {
      r.copy(point.local).applyQuaternion(rotation);
      const floor = position.y + r.y - point.radius;
      if (floor > 0.16) continue;
      const x = position.x + r.x,
        z = position.z + r.z;
      if (path && Math.hypot(x - point.x, z - point.z) > 0.4) {
        point.x = x;
        point.z = z;
        ray.ray.origin.set(x, 0.2, z);
        point.ground = ray.intersectObject(path, false)[0]?.point.y || 0;
      }
      if (floor >= point.ground) continue;
      grounded = true;
      position.y += point.ground - floor;
      tangent.crossVectors(angular, r).add(velocity);
      if (tangent.y >= 0) continue;
      if (!body.struck && tangent.y < -3 && body.age > 0.25) {
        burst(x, point.ground + 0.06, z, velocity.x, velocity.z, false);
        body.struck = true;
      }
      const restitution = tangent.y < -1 ? 0.23 : 0;
      // the long shaft is much easier to roll than to tip end over end.
      const lever = r.x * mast.z - r.z * mast.x;
      const impulse =
        (-(1 + restitution) * tangent.y) /
        (1 + (r.x * r.x + r.z * r.z) * inverseInertia + body.axial * lever * lever);
      tangent.y = 0;
      const friction = Math.min(
        (0.56 * impulse) / (tangent.length() || 1),
        1 / (1 + r.lengthSq() * inverseInertia + body.axial * point.local.x ** 2),
      );
      tangent.multiplyScalar(-friction);
      tangent.y = impulse;
      velocity.add(tangent);
      angular.addScaledVector(axis.crossVectors(r, tangent), inverseInertia);
      angular.addScaledVector(mast, body.axial * axis.dot(mast));
    }
    if (grounded) {
      angular.multiplyScalar(Math.exp(-1.8 * dt));
      velocity.x *= Math.exp(-1.15 * dt);
      velocity.z *= Math.exp(-1.15 * dt);
    }
    body.age += dt;
    const quiet = grounded && velocity.lengthSq() < 0.0225 && angular.lengthSq() < 0.0625;
    body.resting = quiet ? body.resting + dt : Math.max(0, body.resting - dt);
  }

  return function advance(body, dt) {
    const steps = Math.ceil(dt * 120);
    for (let i = 0; i < steps; i++) step(body, dt / steps);
    const origin = r.copy(body.item.design.balance).applyQuaternion(body.rotation).negate();
    origin.add(body.position);
    place(body.item, matrix.makeRotationFromQuaternion(body.rotation).setPosition(origin));
    return body.resting > 0.2 || body.age > 6;
  };
}

function particles(scene, random) {
  const capacity = 160;
  function batch(material) {
    const mesh = new T.InstancedMesh(new T.BoxGeometry(1, 1, 1), material, capacity);
    mesh.frustumCulled = false;
    mesh.count = 0;
    scene.add(mesh);
    return mesh;
  }
  const sparks = batch(
    new T.MeshBasicMaterial({
      color: 0xffb349,
      transparent: true,
      depthWrite: false,
      blending: T.AdditiveBlending,
      toneMapped: false,
    }),
  );
  const shards = batch(new T.MeshStandardMaterial({ color: 0x656e75, metalness: 0.5, roughness: 0.41 }));
  const live = [];
  const shape = new T.Object3D(),
    direction = new T.Vector3();
  function burst(x, y, z, vx, vz, debris) {
    for (let i = 0; i < (debris ? 25 : 13); i++) {
      if (live.length === capacity) live.shift();
      const spark = !debris || i > 5;
      const angle = random() * Math.PI * 2,
        speed = 1 + random() * (spark ? 6 : 3);
      live.push({
        spark,
        age: 0,
        life: spark ? 0.2 + random() * 0.5 : 2.3 + random(),
        position: new T.Vector3(x, y, z),
        velocity: new T.Vector3(
          vx * 0.24 + Math.cos(angle) * speed,
          random() * 5 + 0.8,
          vz * 0.24 + Math.sin(angle) * speed,
        ),
      });
    }
  }

  function update(dt) {
    if (!live.length) return false;
    sparks.count = shards.count = 0;
    for (let i = live.length - 1; i >= 0; i--) {
      const p = live[i];
      p.age += dt;
      if (p.age >= p.life) {
        live.splice(i, 1);
        continue;
      }
      p.velocity.y -= gravity * dt;
      p.position.addScaledVector(p.velocity, dt);
      if (p.position.y < 0.045) {
        p.position.y = 0.045;
        p.velocity.y *= -0.3;
        p.velocity.x *= 0.68;
        p.velocity.z *= 0.68;
      }
      shape.position.copy(p.position);
      const size = Math.min(1, (p.life - p.age) * 4);
      if (p.spark) {
        shape.scale.set(0.023, 0.06 + 0.016 * p.velocity.length(), 0.023).multiplyScalar(size);
        shape.quaternion.setFromUnitVectors(up, direction.copy(p.velocity).normalize());
        shape.updateMatrix();
        sparks.setMatrixAt(sparks.count++, shape.matrix);
      } else {
        shape.scale.set(0.13, 0.051, 0.089).multiplyScalar(size);
        shape.rotation.set(p.age * 9, i, p.age * 14);
        shape.updateMatrix();
        shards.setMatrixAt(shards.count++, shape.matrix);
      }
    }
    sparks.instanceMatrix.needsUpdate = shards.instanceMatrix.needsUpdate = true;
    return live.length > 0;
  }
  function reset() {
    live.length = sparks.count = shards.count = 0;
  }
  return { burst, update, reset };
}

export function createProps(scene, district) {
  const { items, designs } = layout(scene, district.props || []);
  const random = randomStream(548);
  const effects = particles(scene, random);
  const advance = motion(scene, effects.burst);
  const broken = new Set(),
    moving = new Map();
  let last = "";

  function sync(value) {
    if (value === last) return 0;
    last = value;
    if (!value) {
      for (const id of broken) place(items[id], items[id].start);
      broken.clear();
      moving.clear();
      effects.reset();
      return 0;
    }
    let hits = 0;
    for (const row of value.split(";")) {
      const [id, vx, vz] = row.split(",").map(Number);
      const item = items[id];
      if (!item || broken.has(id) || !Number.isFinite(vx + vz)) continue;
      broken.add(id);
      moving.set(id, dislodge(item, vx, vz, random));
      effects.burst(item.prop.x, 0.45, item.prop.z, vx, vz, true);
      hits++;
    }
    return hits;
  }

  function update(pose, dt) {
    for (const { key, meshes } of designs.values()) {
      if (key !== "lamp") continue;
      const lamp = meshes[0],
        bounds = lamp.boundingSphere;
      const dx = pose.x - bounds.center.x,
        dz = pose.z - bounds.center.z;
      lamp.visible = dx * dx + dz * dz <= (550 + bounds.radius) ** 2;
    }
    const elapsed = Math.min(0.1, Math.max(0, dt));
    for (const [id, body] of moving) {
      if (advance(body, elapsed)) moving.delete(id);
    }
    return effects.update(elapsed) || moving.size > 0;
  }
  return {
    sync,
    update,
    get active() {
      return moving.size;
    },
  };
}
