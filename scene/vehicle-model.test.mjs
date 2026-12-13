import { expect, test } from "bun:test";
import * as T from "../deck/three.js";
import { createVehicle } from "../deck/vehicle.js";

// exercise both shipped versions without decoding the textures.
const loader = new T.GLTFLoader().register((parser) => ({
  name: "geometry-and-materials",
  async loadMaterial(index) {
    const material = new T.MeshPhysicalMaterial();
    material.name = parser.json.materials[index].name || "";
    return material;
  },
}));

async function model(path) {
  const file = Bun.file(new URL(`../deck/${path}.glb`, import.meta.url));
  return (await loader.parseAsync(await file.arrayBuffer(), "")).scene;
}

const panel = (car, name) => car.body.children.find((mesh) => mesh.material.name === name);
const paint = (car) => panel(car, "Paint 1 Carmine");
const front = (car) => car.body.parent.children.find((node) => node.userData.hub && node.position.z > 0);
const drive = (car, appearance, distance = 5) => car.update({
  carX: 0, carZ: 0, carHeading: 0, steering: 0, speed: 0, slip: 0, impact: 0,
  vehicle: "gt", paint: "#dc283a", ...appearance,
}, 1 / 60, true, distance);

for (const dir of ["", "mobile/"]) {
  test(`${dir}driver and seven peers share car meshes but keep independent appearances`, async () => {
    const gt = await model(dir + "vector-gt");
    const cars = [];
    for (const name of ["realistic-modern-car", "red-crossover-suv"]) {
      const mesh = (await model(dir + name)).getObjectByName("Mesh");
      mesh.geometry.computeBoundingBox();
      cars.push(mesh);
    }
    const scene = new T.Scene();
    const previous = globalThis.document;
    const ctx = { fillRect() {}, fillText() {}, beginPath() {}, roundRect() {}, fill() {} };
    globalThis.document = { createElement: () => ({ getContext: () => ctx }) };
    try {
      const local = createVehicle(scene, cars, undefined, gt);
      const peers = Array.from({ length: 7 }, () => createVehicle(scene, cars, undefined, gt, { remote: true }));
      const [blue, red] = peers;
      drive(local, {});
      for (const peer of peers) {
        drive(peer, {});
        expect(paint(peer).geometry).toBe(paint(local).geometry);
        expect(paint(peer).material).not.toBe(paint(local).material);
        expect(front(peer).userData.hub.parent).toBe(front(peer));
      }
      const track = { track: true, paint: "#2852db", speed: 6, steering: 0.3, brake: 1 };
      drive(blue, track);
      expect(paint(blue).material.color.getHex()).toBe(0x2852db);
      expect(blue.body.getObjectByName("gt-wing").visible).toBe(true);
      expect(panel(blue, "Brakelight").material.emissiveIntensity).toBe(4);
      expect(front(blue).userData.hub.rotation.x).toBeGreaterThan(0);
      for (const other of [local, red]) {
        expect(paint(other).material.color.getHex()).toBe(0xdc283a);
        expect(other.body.getObjectByName("gt-wing").visible).toBe(false);
        expect(panel(other, "Brakelight").material.emissiveIntensity).toBe(0.65);
        expect(front(other).userData.hub.rotation.x).toBe(0);
      }
      drive(blue, track, 90);
      expect(front(blue).visible).toBe(false);
      expect(front(red).visible).toBe(true);
      expect(paint(blue).visible).toBe(true);
      expect(paint(blue).material.color.getHex()).toBe(0x2852db);
      const base = paint(red).geometry.attributes.position;
      let tip = 0;
      for (let i = 1; i < base.count; i++) if (base.getZ(i) > base.getZ(tip)) tip = i;
      const original = base.getZ(tip);
      drive(local, { damage: 0.8 });
      const damaged = paint(local).geometry.attributes.position;
      expect(damaged).not.toBe(base);
      expect(damaged.getZ(tip)).toBeLessThan(original);
      expect(base.getZ(tip)).toBe(original);
      expect(paint(local).geometry.attributes.normal).toBe(paint(red).geometry.attributes.normal);
      drive(local, { damage: 0 });
      expect(damaged.getZ(tip)).toBe(original);
      for (const vehicle of ["sedan", "trail"]) {
        drive(red, { vehicle });
        drive(blue, { vehicle, paint: "#2852db" });
        const shell = blue.body.children[0];
        expect(shell.geometry).toBe(red.body.children[0].geometry);
        expect(shell.geometry.index.count / 3).toBe(vehicle === "trail" ? 10898 : 14506);
        expect(shell.material).not.toBe(red.body.children[0].material);
        drive(blue, { vehicle, damage: 0.5 });
        expect(shell.geometry).not.toBe(red.body.children[0].geometry);
      }
      blue.reset();
      drive(blue, {});
      expect(front(blue).visible).toBe(true);
      expect(paint(blue).material.color.getHex()).toBe(0xdc283a);
      expect(blue.body.getObjectByName("gt-wing").visible).toBe(false);
    } finally {
      if (previous === undefined) delete globalThis.document;
      else globalThis.document = previous;
    }
  });
}
