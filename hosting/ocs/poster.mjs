// render the same scene for first paint and browsers without webgl.
import { chromium } from "../../.exact/checkout/node_modules/playwright-core/index.mjs";
import sharp from "../../scene/node_modules/sharp";
import { join } from "node:path";

const browser = await chromium.launch();
try {
  const page = await browser.newPage({ viewport: {width: 1120, height: 1120}, reducedMotion:"reduce" });
  await page.route("http://localhost/**", route => {
    if (new URL(route.request().url()).pathname === "/globe.js") {
      return route.fulfill({ path: join(import.meta.dir, ".build/assets/globe.js") });
    }
    return route.fulfill({contentType:"text/html", body:`
      <style>body {margin:0} canvas {width:100vw;height:100vh} a {display:none}</style>
      <canvas></canvas><a></a>
      <script type="module">
        import {mount} from "./globe.js";
        const scene = mount(document.querySelector("canvas"), document.querySelector("a"),
          matchMedia("(prefers-reduced-motion: reduce)"), () => {});
        scene.turn(0);
      </script>`});
  });
  await page.goto("http://localhost/");
  await page.waitForSelector(".ready canvas", {timeout:10000});
  const frame = await page.screenshot({omitBackground:true});
  await sharp(frame).webp({quality:88}).toFile(join(import.meta.dir, "public/media/planet.webp"));
} finally {
  await browser.close();
}
