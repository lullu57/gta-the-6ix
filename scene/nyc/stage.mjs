// assemble a second exact app, leaving the toronto app and its compiled scene intact.
import { copyFile, cp, mkdir, readdir, writeFile } from "node:fs/promises";
import { join, resolve } from "node:path";
import { start, heading } from "./courses.js";

const root = resolve(import.meta.dir, "../..");
const output = resolve(process.env.MIDTOWN_OUTPUT || ".");
if (output === root || !output.endsWith("/midtown-drive"))
  throw new Error("Set MIDTOWN_OUTPUT to a separate midtown-drive build directory");
for (const dir of ["deck", "logic/src", "scene"]) await mkdir(join(output, dir), { recursive: true });
const copy = (file, destination = file) => copyFile(join(root, file), join(output, destination));
for (const file of ["app.contract", "exact.mjs", "scene/collisions.mjs"]) await copy(file);
const { version, host } = await Bun.file(join(root, "app.json")).json();
const name = "Midtown Drive";
await writeFile(
  join(output, "app.json"),
  JSON.stringify({ name, app: { id: "com.exact.midtown-drive", name }, version, host }, null, 2),
);
await copy("scene/nyc/midtown.test.contract", "app.test.contract");

for (const file of await readdir(join(root, "logic/src"))) {
  if (file !== "district.rs" && file !== "location.rs") await copy("logic/src/" + file);
}
await writeFile(
  join(output, "logic/src/location.rs"),
  `// generated from scene/nyc/courses.js
use exact_game::Vec2;
pub const START: Vec2 = Vec2::new(${start[0]}, ${start[1]});
pub const HEADING: f32 = ${heading};
pub const FLIGHT: bool = false;
`,
);
for (const file of await readdir(join(root, "deck"))) {
  if (/\.(js|css|txt)$/.test(file) && file !== "location.js") await copy("deck/" + file);
}
for (const file of ["realistic-modern-car.glb", "red-crossover-suv.glb", "vector-gt.glb"]) await copy("deck/" + file);
await cp(join(root, "deck/materials"), join(output, "deck/materials"), { recursive: true });
for (const file of ["location.js", "courses.js", "signs.js"]) await copy("scene/nyc/" + file, "deck/" + file);
