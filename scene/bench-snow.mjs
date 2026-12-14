// EXACT=/path/to/expo-exact node scene/bench-snow.mjs /path/to/baseline
// CHROME can point to a local Chrome installation instead of bundled Chromium.
import { resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { readFile } from "node:fs/promises";
const root = fileURLToPath(new URL("../", import.meta.url));
const { chromium } = await import(resolve(
  process.env.EXACT ?? resolve(root, ".exact/checkout"), "node_modules/playwright-core/index.mjs",
));
const browser = await chromium.launch({ executablePath: process.env.CHROME });
try {
  const page = await browser.newPage();
  const baseline = resolve(process.argv[2]);
  await page.route("http://localhost/**", route => {
    const path = new URL(route.request().url()).pathname;
    if (path === "/") return route.fulfill({
      contentType: "text/html",
      headers: {
        "Cross-Origin-Opener-Policy": "same-origin",
        "Cross-Origin-Embedder-Policy": "require-corp",
      },
      body: "<!doctype html>",
    });
    if (!/^\/(base|current)\/(three|spatial|snow-tracks)\.js$/.test(path)) return route.abort();
    return route.fulfill({ path: resolve(path.startsWith("/base/") ? baseline : root, "deck", path.split("/")[2]) });
  });
  await page.goto("http://localhost/");
  const { roads } = JSON.parse(await readFile(resolve(root, "deck/district.json")));
  const result = await page.evaluate(async roads => {
    const versions = await Promise.all([import("/base/snow-tracks.js"), import("/current/snow-tracks.js")]);
    // Bremner spawn, Union Station, Yonge and Dundas, Distillery, and a return.
    const points = [[21.745, -268.604], [-571.38, -952.71], [-1696, -872], [-1133, -2600], [21.745, -268.604]];
    const sizes = [512, 768];
    for (const size of sizes) {
      const pair = versions.map(m => m.snowTracks(roads, size));
      for (const [x, z] of points) {
        const [before, after] = pair.map(tile => {
          tile.update({ position: { x, z } }, { carX: x, carZ: z, carHeading: -0.47884 }, 1 / 60);
          return tile.map.image.getContext("2d").getImageData(0, 0, size, size).data;
        });
        if (!before.some((byte, i) => i % 4 === 0 && byte)) throw Error("Empty snow mask");
        if (before.some((byte, i) => byte !== after[i])) throw Error("Snow texture mismatch");
      }
      for (const tile of pair) tile.map.dispose();
    }
    // Measure CPU submission only. Reading back pixels forces a GPU sync
    // which the snow mask never does during actual play.
    return sizes.map(size => {
      const times = [[], []];
      for (let j = 0; j < 30; j++) {
        const [x, z] = points[j % 4];
        for (const i of j % 2 ? [1, 0] : [0, 1]) {
          const tile = versions[i].snowTracks(roads, size);
          const start = performance.now();
          tile.update({ position: { x, z } }, { carX: x, carZ: z, carHeading: -0.47884 }, 1 / 60);
          const elapsed = performance.now() - start;
          if (j >= 5) times[i].push(elapsed);
          tile.map.dispose();
        }
      }
      const [beforeMs, afterMs] = times.map(t => t.sort((a, b) => a - b)[12]);
      return { size, beforeMs, afterMs, speedup: beforeMs / afterMs };
    });
  }, roads);
  console.log("First snowTracks.update CPU time, 25 paired samples, matching RGBA", browser.version(), result);
} finally {
  await browser.close();
}
