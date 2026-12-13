import { expect, test } from "bun:test";
import * as T from "../deck/three.js";
import { splitWheels } from "../deck/wheels.js";

// exercise the shipped geometry without loading textures or requiring a webgl context.
const loader = new T.GLTFLoader().register(() => ({
  name: "geometry-only",
  loadMaterial: async () => new T.MeshBasicMaterial(),
}));

for (const dir of ["", "mobile/"]) {
  for (const name of ["red-crossover-suv", "realistic-modern-car"]) {
    test(`${dir}${name} rolls on four intact tyres in traffic and under steering`, async () => {
      const file = Bun.file(new URL(`../deck/${dir}${name}.glb`, import.meta.url));
      const { scene } = await loader.parseAsync(await file.arrayBuffer(), "");
      const { geometry } = scene.getObjectByName("Mesh");
      geometry.computeBoundingBox();
      const suv = name === "red-crossover-suv";
      const { parts, floor, scale, radius, axles, halfTrack, depth } = splitWheels(geometry, suv);
      const traffic = splitWheels(geometry, suv, true).parts;
      const faces = parts.map((p) => p.index.count / 3);
      expect(faces).toEqual(suv ? [10898, 2050, 1992, 2038, 2050] : [14506, 1158, 1254, 1152, 1256]);
      expect(traffic.map((p) => p.index.count / 3)).toEqual([faces[0], faces[1] + faces[2], faces[3] + faces[4]]);

      const seen = new Set(parts[0].index.array);
      const points = geometry.attributes.position;
      for (const [i, wheel] of parts.slice(1).entries()) {
        const axle = axles[Math.floor(i / 2)];
        const x = i % 2 ? halfTrack : -halfTrack;
        const contacts = Array(36).fill(Infinity);
        for (const v of new Set(wheel.index.array)) {
          if (seen.has(v)) throw new Error("a rotating triangle shares a vertex with another part");
          seen.add(v);
          if (Math.abs(points.getX(v) * scale - x) > 0.15) throw new Error("wheel outside its hub");
          const y = points.getY(v) * scale + floor - radius;
          const z = (points.getZ(v) * scale - axle) * depth;
          for (let j = 0; j < contacts.length; j++) {
            const angle = (2 * Math.PI * j) / contacts.length;
            contacts[j] = Math.min(contacts[j], radius + y * Math.cos(angle) - z * Math.sin(angle));
          }
        }
        // allow for uneven tread on the scanned tyres.
        expect(Math.max(...contacts.map(Math.abs))).toBeLessThan(suv ? 0.005 : 0.01);
      }
    });
  }
}
