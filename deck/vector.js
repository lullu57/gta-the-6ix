import * as T from "./three.js";

const templates = new WeakMap();

// the glb is authored with -y forward and +z up in the underside frame.
// bake the fixed panels together once, keeping only the four axles independent.
function bake(source) {
  const body = new T.Object3D();
  const wheels = [];
  const car = source.getObjectByName("BodyUnderside").clone();
  const panels = new Map();
  const finish = new Map();
  const centre = -0.214;
  const scale = 0.955;
  car.position.set(0, -0.014, centre);
  car.scale.setScalar(scale);
  for (const axle of ["RearL", "RearR", "FrontL", "FrontR"]) {
    const wheel = car.getObjectByName("Wheel" + axle);
    wheel.removeFromParent();
    const { x, y, z } = wheel.position;
    const swivel = new T.Object3D();
    swivel.position.set(x * scale, z * scale - 0.014, -y * scale + centre);
    wheel.position.set(0, 0, 0);
    wheel.rotation.x = -Math.PI / 2;
    wheel.scale.setScalar(scale);
    const brake = wheel.getObjectByName(wheel.name + "BrakePad");
    const hub = new T.Object3D();
    hub.add(wheel);
    swivel.add(hub);
    swivel.attach(brake);
    wheels.push(swivel);
  }
  car.updateMatrixWorld(true);
  car.traverse((obj) => {
    if (!obj.isMesh) return;
    const m = obj.material;
    if (!panels.has(m)) panels.set(m, []);
    const g = obj.geometry.clone().applyMatrix4(obj.matrixWorld);
    // some authored meshes have unused secondary uv channels.
    if (!m.aoMap) g.deleteAttribute("uv1");
    panels.get(m).push(g);
    finish.set(m.name, m);
  });
  for (const [material, sections] of panels) {
    const groups = new Map();
    for (const g of sections) {
      const key = Object.keys(g.attributes).sort().join() + !!g.index;
      if (!groups.has(key)) groups.set(key, []);
      groups.get(key).push(g);
    }
    for (const group of groups.values()) {
      const mesh = new T.Mesh(group.length === 1 ? group[0] : T.mergeGeometries(group), material);
      mesh.receiveShadow = true;
      body.add(mesh);
    }
  }
  const paint = finish.get("Paint 1 Carmine");
  paint.metalness = 0.56;
  paint.roughness = 0.31;
  paint.clearcoat = 1;
  paint.clearcoatRoughness = 0.065;
  paint.envMapIntensity = 1.45;
  paint.normalScale.setScalar(0.12);
  const glass = finish.get("Glass");
  glass.envMapIntensity = 1.25;
  glass.depthWrite = false;
  const brake = finish.get("Brakelight");
  brake.emissive.setHex(0xff1420);
  const signal = finish.get("Signallight");
  signal.emissive.setHex(0xff3300);
  signal.emissiveIntensity = 0.22;
  const head = finish.get("Headlight");
  head.emissive.setHex(0xd6faff);
  head.emissiveIntensity = 2.1;
  // an aero package uses the same fitted body and wheel rig.
  const carbon = new T.MeshStandardMaterial({ color: 0x171921, roughness: 0.34, metalness: 0.46 });
  const fin = (w, h, d, x, y, z, tilt = 0) => new T.BoxGeometry(w, h, d).rotateX(tilt).translate(x, y, z);
  const wing = new T.Mesh(
    T.mergeGeometries([
      fin(1.9, 0.042, 0.22, 0, 1.143, -1.91, 0.17),
      ...[-1, 1].flatMap((s) => [
        fin(0.055, 0.38, 0.1, s * 0.51, 0.961, -1.842, -0.29),
        fin(0.022, 0.145, 0.27, s * 0.94, 1.16, -1.916, 0.16),
      ]),
    ]),
    carbon,
  );
  wing.name = "gt-wing";
  body.add(wing);
  const vanes = new T.Mesh(
    T.mergeGeometries(
      [-3, -2, -1, 1, 2, 3].map((i) => fin(0.02, 0.104, 0.39, i * 0.189, 0.145, -1.925, 0.12)),
    ),
    carbon,
  );
  body.add(vanes);
  // at street-block distances the four detailed wheel assemblies account
  // for 65k triangles. preserve the tyre silhouette with a single draw.
  const tyres = new T.Mesh(
    T.mergeGeometries(wheels.map(({ position: p }) =>
      new T.CylinderGeometry(0.36, 0.36, 0.265, 20).rotateZ(Math.PI / 2).translate(p.x, p.y, p.z),
    )),
    new T.MeshStandardMaterial({ color: 0x202126, roughness: 0.8 }),
  );
  return { body, wheels, paint, brake, tyres };
}

// keep the glass, trim, textures and geometry shared. each instance owns
// its finish, brake intensity, suspension, steering and wheel spin.
export function vectorGT(source, tag) {
  if (!templates.has(source)) templates.set(source, bake(source));
  const model = templates.get(source);
  const body = model.body.clone();
  const wheels = model.wheels.map((wheel) => wheel.clone());
  const paint = model.paint.clone();
  const lights = model.brake.clone();
  const detail = [...wheels];
  for (const mesh of body.children) {
    if (mesh.material === model.paint) mesh.material = paint;
    if (mesh.material === model.brake) mesh.material = lights;
    if (/^(Interior|Floormat|Panel Sides|Hardware|Dashboard)/.test(mesh.material.name)) detail.push(mesh);
  }
  for (const pivot of wheels) pivot.userData.hub = pivot.children[0];
  const wing = body.getObjectByName("gt-wing");
  tag.position.set(0, 0.322, -2.081);
  tag.scale.setScalar(0.88);
  body.add(tag);
  const tyres = model.tyres.clone();
  tyres.visible = false;
  function distance(metres) {
    const far = metres > (tyres.visible ? 48 : 55);
    if (tyres.visible === far) return;
    tyres.visible = far;
    for (const part of detail) part.visible = !far;
  }
  return { body, wheels, lights, paint, wing, radius: 0.354, tyres, distance };
}
