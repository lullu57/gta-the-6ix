// take an immutable snapshot of shared driving code, never the active toronto build.
import { copyFile, mkdir, realpath, writeFile } from "node:fs/promises";
import { join, resolve } from "node:path";
import { $ } from "bun";
import { skyline } from "./skyline.mjs";

const revision = "2359582bc6942624db4eec5baa0546b9e4d3aad4";
const [city, phase] = process.argv.slice(2);
if (!["beirut", "dubai"].includes(city)) throw Error("Expected beirut or dubai");
const name = city === "beirut" ? "Beirut Drive" : "Dubai Drive";
const repo = resolve(import.meta.dir, "../..");
process.chdir(repo);
const base = resolve(process.env.DRIVE_BUILDS || "/Volumes/Exact/cache/build");
await mkdir(base, { recursive: true });
const root = join(await realpath(base), city + "-drive");
for (const dir of ["", "deck", "logic", "logic/src", "scene", "scene/geography"]) {
  const path = join(root, dir);
  await mkdir(path, { recursive: true });
  if ((await realpath(path)) !== path) throw Error("City folders must be independent: " + path);
}
const source = (file) => join(repo, "scene", city, file);
const put = (file, data) => writeFile(join(root, file), data);
const copy = (from, to) => copyFile(from, join(root, to));
const read = async (path) => (await $`git show ${revision + ":" + path}`.quiet()).text();
function replace(text, find, value) {
  if (find instanceof RegExp ? !find.test(text) : !text.includes(find))
    throw Error("Unexpected engine template: " + find);
  return text.replace(find, value);
}

if (phase === "geometry") {
  const district = replace(
    await read("scene/district.py"),
    /midtown = os\.environ[\s\S]*?def parts\(/,
    `from geography import layout
midtown = True
ROOT = SOURCE.parent
data = json.loads((SOURCE / "survey.json").read_text())
features = {}
area = box(*data["bounds"])
core = box(-1250, -3200, 1100, 1600)
extent = area.buffer(95, join_style="mitre")
landmarks = set()


def parts(`,
  );
  await put(
    "scene/district.py",
    replace(
      replace(district, "parts(area.intersection(lake))", "layout.water_faces(area.intersection(lake))"),
      "lake = reserved = Polygon()",
      "lake = layout.coast(data, roadway)\n    reserved = Polygon()",
    ),
  );
  const build = (await read("scene/build.py")).replaceAll("from nyc", "from geography");
  await put(
    "scene/build.py",
    replace(
      build,
      'signs.update({name: "nyroad_" + name for name, *_ in city.roads})',
      "signs.update(city.layout.labels(city.roads))",
    ),
  );
  await put(
    "scene/geography/street.py",
    replace(await read("scene/nyc/layout.py"), 'not name.endswith("Street")', "not name or width < 6"),
  );
  await put("scene/geography/setbacks.py", await read("scene/nyc/setbacks.py"));
  for (const file of ["area.py", "footways.py"]) await put("scene/" + file, await read("scene/" + file));
  await copy(source(city + ".json"), "scene/survey.json");
  await copy(join(import.meta.dir, "layout.py"), "scene/geography/layout.py");
  if (await Bun.file(source("landmarks.py")).exists())
    await copy(source("landmarks.py"), "scene/geography/landmarks.py");
}

if (phase === "app") {
  const { start, heading } = await import(source("courses.js"));
  if (start.length !== 2 || ![...start, heading].every(Number.isFinite)) throw Error("Invalid city spawn");
  const { version, host } = JSON.parse(await read("app.json"));
  const id = "com.exact." + city + "-drive";
  const tree = (await $`git ls-tree -r --name-only ${revision} deck logic/src`.quiet()).text().trim().split("\n");
  const shared = tree.filter(
    (path) =>
      /^(deck\/(materials\/|.*\.(js|css|txt)$|realistic-modern-car.glb|red-crossover-suv.glb|vector-gt.glb)|logic\/src\/.*\.rs$)/.test(
        path,
      ) && !/\/(location\.(js|rs)|airspace.rs|district.rs|time.js|city.js|city.css)$/.test(path),
  );
  await $`git archive ${revision} app.contract exact.mjs scene/collisions.mjs ${shared} | tar -xf - -C ${root}`;
  await put("app.json", JSON.stringify({ name, app: { id, name }, version, host }, null, 2));
  await put(
    "app.test.contract",
    `test "drive opens in ${city}"
  expect tree has "world"
  expect tree has "restart"
  expect tree has "interact"
  expect tree has "speed"
`,
  );
  await put(
    "logic/src/location.rs",
    `use exact_game::Vec2;
pub const START: Vec2 = Vec2::new(${start[0].toFixed(3)}, ${start[1].toFixed(3)});
pub const HEADING: f32 = ${heading.toFixed(8)};
pub const FLIGHT: bool = false;
`,
  );
  // this edition never enters the toronto flight simulator or requires its skyline grid.
  await put("logic/src/airspace.rs", "pub fn roof(_: f32, _: f32) -> f32 { 0.0 }\n");
  for (const file of ["location.js", "courses.js", "signs.js"]) await copy(source(file), "deck/" + file);
  await copy(source("README-sources.md"), "deck/map-sources.txt");
  await put("deck/city.css", (await read("deck/city.css")).replaceAll("midtown-drive", city + "-drive"));
  // the engine simulates the june solstice. both cities are east of utc.
  await put(
    "deck/time.js",
    replace(await read("deck/time.js"), "+ 60 * 4", city === "beirut" ? "- 60 * 3" : "- 60 * 4"),
  );
  let runtime = await read("deck/city.js");
  if (city === "beirut") {
    const survey = await Bun.file(source("beirut.json")).json();
    await put("deck/beirut-houses.bin", skyline(survey.buildings));
    const terrain = resolve(import.meta.dir, "../lebanon");
    const paint = replace(
      await read("deck/airliner-paint.js"),
      /function maple\([\s\S]*?function stencil\(/,
      "function stencil(",
    );
    await put(
      "deck/airliner-paint.js",
      'import { cedar } from "./cedar.js";\n' +
        paint.replaceAll("maple(", "cedar(").replace("AIR CANADA", "LEVANT AIR").replace("C-GROV", "OD-BEY"),
    );
    for (const file of [
      "lebanon-color.webp",
      "beirut-color.webp",
      "lebanon-height.bin",
      "lebanon-border.json",
      "terrain.js",
      "flight.js",
      "flight.css",
      "chart.js",
      "chart.css",
      "cruise.js",
      "cedar.js",
    ])
      await copy(join(terrain, file), "deck/" + file);
    await copy(join(terrain, "README-sources.md"), "deck/terrain-sources.txt");
    // use a second scene with the same webgl context. isolate simulation inputs during flight.
    runtime = 'import { attachCountry } from "./flight.js";\n' + runtime;
    runtime = replace(runtime, "let groundView", "let country;\n  let groundView");
    runtime = replace(
      runtime,
      "if (transit.underground(dt))",
      "if (country?.active) { country.draw(dt); schedule(); return; }\n    if (transit.underground(dt))",
    );
    runtime = replace(
      runtime,
      "renderer.render(scene, camera);",
      "country?.street(hour);\n    renderer.render(scene, camera);",
    );
    runtime = replace(
      runtime,
      "conditions.start();",
      `conditions.start();
    country = attachCountry({ world, view, scene, camera, renderer, signal, schedule, focus,
      available: () => !garage?.open && !transit.active && !races.closedRoad && !races.replay.active && !races.open && !pose?.walking,
      closeMap: () => toggleMap(false), read: () => pose, sound });`,
    );
    runtime = replace(runtime, "roadRig?.dispose();", "country?.dispose();\n    roadRig?.dispose();");
    runtime = replace(runtime, "https://www.openstreetmap.org/copyright", "./deck/map-sources.txt");
    runtime = replace(
      runtime,
      "© OpenStreetMap contributors",
      "© OpenStreetMap contributors · Beirut Urban Lab / CNRS",
    );
  }
  await put("deck/city.js", runtime);
}
