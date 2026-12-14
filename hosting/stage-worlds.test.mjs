import { afterEach, beforeEach, expect, test } from "bun:test";
import { mkdir, mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { stageWorlds } from "./stage-worlds.mjs";
import { regions } from "./worlds.js";

let folder;
const source = build => join(folder, build, "target/web-dist");
const fixture = (build, name, value) => Bun.write(join(source(build), name), value);
const stage = () => stageWorlds(folder, { DRIVE_BUILDS: folder, MIDTOWN_OUTPUT: join(folder, "midtown-drive") });

beforeEach(async () => {
  folder = await mkdtemp(join(tmpdir(), "world-stage-"));
  for (const { id, build } of Object.values(regions)) {
    const app = { id: "com.exact." + build };
    await mkdir(join(source(build), "deck"), { recursive: true });
    await fixture(build, "exact.json", JSON.stringify({ app }));
    await fixture(build, "manifest.json", JSON.stringify({ ...app, start_url: "/" }));
    await fixture(build, "index.html", '<base href="/"><script src="./glue.js"></script>');
    for (const name of ["glue.js", "app.wasm", "app.plan", "app.plan.map.json", ".private", "deck/undeclared.txt"]) {
      await fixture(build, name, build);
    }
    const assets = [];
    for (const name of ["hosted.js", "live-air.js", "pause.js", "city.js", "location.js",
      "bremner.glb", "world.json.gz", "world.bin", "world.webp", "map-sources.txt"]) {
      const path = name === "location.js" ? "../scene/" + id : "../deck";
      const value = name.endsWith(".js") ? Bun.file(join(import.meta.dir, path, name)) : build;
      const bytes = await fixture(build, "deck/" + name, value);
      assets.push({ name: "deck/" + name, bytes });
    }
    await fixture(build, "assets.json", JSON.stringify({ assets }));
  }
});

afterEach(() => rm(folder, { recursive: true, force: true }));

test("each installed app and runtime is scoped to its signed-in world", async () => {
  await stage();
  for (const [slug, { build }] of Object.entries(regions)) {
    const file = name => Bun.file(join(folder, "worlds", slug, name));
    const base = "/worlds/" + slug + "/";
    expect(await file("index.html").text()).toContain('<base href="' + base + '">');
    expect(await file("manifest.json").json()).toEqual({ id: "com.exact." + build, scope: base, start_url: base });
    expect(await file("deck/world.bin").text()).toBe(build);
    expect(await file("app.wasm").text()).toBe(build);
    for (const name of ["app.plan.map.json", ".private", "deck/undeclared.txt"]) {
      expect(await file(name).exists()).toBe(false);
    }
    expect(await Bun.file(join(source(build), "index.html")).text()).toContain('<base href="/">');
  }
});

test("refuse a different city's build before publishing", async () => {
  await fixture("midtown-drive", "exact.json", JSON.stringify({ app: { id: "com.exact.sf-drive" } }));
  await expect(stage()).rejects.toThrow("expected midtown-drive");
});

test("refuse a stale loopback-only service configuration", async () => {
  await fixture("midtown-drive", "deck/hosted.js", "export const hosted = false;");
  await expect(stage()).rejects.toThrow("stale deck/hosted.js");
});
