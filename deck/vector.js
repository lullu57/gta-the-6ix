import * as T from "./three.js";

// the glb is authored with -y forward and +z up in the underside frame.
// bake the fixed panels together once, keeping only the four axles independent.
export function vectorGT(source, tag) {
  const body = new T.Object3D();
  const wheels = [];
  const car = source.getObjectByName("BodyUnderside");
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
    swivel.userData.hub = hub;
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
  paint.metalness = 0.64;
  paint.roughness = 0.26;
  paint.clearcoat = 1;
  paint.clearcoatRoughness = 0.09;
  paint.envMapIntensity = 1.45;
  paint.normalScale.setScalar(0.12);
  const glass = finish.get("Glass");
  glass.envMapIntensity = 1.1;
  glass.depthWrite = false;
  const brake = finish.get("Brakelight");
  brake.emissive.setHex(0xff1420);
  const signal = finish.get("Signallight");
  signal.emissive.setHex(0xff3300);
  signal.emissiveIntensity = 0.22;
  const head = finish.get("Headlight");
  head.emissive.setHex(0xd6faff);
  head.emissiveIntensity = 2.1;
  tag.position.set(0, 0.322, -2.081);
  tag.scale.setScalar(0.88);
  body.add(tag);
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
  body.add(wing);
  const vanes = new T.Mesh(
    T.mergeGeometries(
      [-3, -2, -1, 1, 2, 3].map((i) => fin(0.02, 0.104, 0.39, i * 0.189, 0.145, -1.925, 0.12)),
    ),
    carbon,
  );
  body.add(vanes);
  return { body, wheels, lights: brake, paint, wing, radius: 0.354 };
}
