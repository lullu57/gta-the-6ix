// EXACT=/path/to/expo-exact node scene/bench-routes-browser.mjs /path/to/baseline
import { resolve } from "node:path";
import { readFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
const root = fileURLToPath(new URL("../", import.meta.url));
const { chromium } = await import(resolve(
  process.env.EXACT ?? resolve(root, ".exact/checkout"), "node_modules/playwright-core/index.mjs",
));
const baseline = resolve(process.argv[2]);
const browser = await chromium.launch({ executablePath: process.env.CHROME });
try {
  const page = await browser.newPage();
  await page.route("http://localhost/**", route => {
    const path = new URL(route.request().url()).pathname;
    if (path === "/") return route.fulfill({ contentType: "text/html", body: "<!doctype html>" });
    if (!/^\/(base|current)\/(routes|location|spatial)\.js$/.test(path)) return route.abort();
    return route.fulfill({ path: resolve(path.startsWith("/base/") ? baseline : root, "deck", path.split("/")[2]) });
  });
  await page.goto("http://localhost/");
  const { roads } = JSON.parse(await readFile(resolve(root, "deck/district.json")));
  const result = await page.evaluate(async roads => {
    const variants = await Promise.all([import("/base/routes.js"), import("/current/routes.js")]);
    const setup = i => variants[i].makeCourses(roads).courses.map(c => c.route.points);
    const expected = setup(0);
    if (!expected.length || JSON.stringify(expected) !== JSON.stringify(setup(1)))
      throw Error("Course points differ or courses are missing");
    const times = [[], []];
    for (let j = 0; j < 26; j++) {
      for (const i of j % 2 ? [0, 1] : [1, 0]) {
        const start = performance.now();
        setup(i);
        if (j >= 5) times[i].push(performance.now() - start);
      }
    }
    const [beforeMs, afterMs] = times.map(t => t.sort((a,b) => a-b)[10]);
    return { matchedCourses: expected.length, beforeMs, afterMs, speedup: beforeMs / afterMs };
  }, roads);
  console.log("Build graph and Toronto courses", browser.version(), result);
} finally {
  await browser.close();
}
