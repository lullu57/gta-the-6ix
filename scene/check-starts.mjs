// exercise the entry links against a running toronto build with the normal game controls.
import { chromium } from "../.exact/checkout/node_modules/playwright-core/index.mjs";
import { join } from "node:path";
import assert from "node:assert/strict";
import { place } from "../deck/location.js";

export async function checkStarts(page, base, starts = place.starts) {
  const world = page.getByTestId("world");
  const pose = () => page.getByTestId("city-pose").evaluate((el) => el.textContent.split(",").map(Number));
  const errors = [];
  page.on("pageerror", (error) => errors.push(error.message));
  for (const { id, road, site, station, departure } of [...starts, { id: "unknown" }, {}]) {
    const url = new URL(base);
    if (id) url.searchParams.set("start", id);
    else url.searchParams.delete("start");
    await page.goto(url.href);
    await page.locator(".road-view").waitFor({ state: "attached" });
    await page.locator(".loading").waitFor({ state: "detached", timeout: 90000 });
    await page.waitForFunction(() => document.querySelector(".road-view")?.dataset.camera);
    const [x, z, , carX, carZ, , walking, speed] = await pose();
    const [u, v] = site?.walk ?? (road ? [road.x, road.z] : place.start);
    assert.ok(Math.hypot(x - u, z - v) < 5, id + " arrived at " + [x, z]);
    assert.equal(walking, site?.walk ? 1 : 0);
    if (walking) assert.ok(Math.hypot(carX - road.x, carZ - road.z) < 5, id + " parked off route");
    assert.equal(speed, 0);
    assert.equal(await world.getAttribute("data-transit"), station ? "metro" : null);
    assert.equal((await world.getAttribute("data-flight")) === "true", Boolean(departure));
    if (process.env.SHOTS) {
      await page.waitForTimeout(400);
      await page.screenshot({ path: join(process.env.SHOTS, (id || "home") + ".jpg"), quality: 91 });
    }
    if (station) {
      assert.equal(await page.locator(".rail-info strong").textContent(), station);
      await page.locator(".rail-angle").click();
      assert.equal(await page.locator(".rail-angle").textContent(), "Platform");
      await page.locator(".back-street").click();
      await page.locator(".rail-view").waitFor({ state: "hidden" });
      assert.deepEqual((await pose()).slice(0, 2), [x, z]);
    }
    if (id === "bitondos") {
      const job = "Bitondo’s Pizza Run";
      assert.equal(await page.locator(".at-grid:visible strong").textContent(), job);
      await world.focus();
      await page.keyboard.press("Enter");
      assert.equal(await page.locator(".series-detail:visible h2").textContent(), job);
      await page.locator(".series-close").click();
    }
    if (id === "uoft") {
      const open = async () => {
        await page.locator(".atlas").click();
        await page.locator(".series-list nav button", { hasText: "Places" }).click();
        await page.locator('[data-place="uoft"]').click();
      };
      await open();
      await page.locator(".drive-here").click();
      await page.waitForFunction(() => document.querySelector('[data-testid="world"]').dataset.walking === "false");
      const [a, b] = await pose();
      assert.ok(Math.hypot(a - carX, b - carZ) < 1);
      await open();
      await page.locator(".walk-here").click();
      await page.waitForFunction(() => document.querySelector('[data-testid="world"]').dataset.walking === "true");
      assert.deepEqual((await pose()).slice(0, 2), [x, z]);
    }
    if (departure) {
      assert.equal(await world.getAttribute("data-airport"), "YTZ");
      assert.equal(await world.getAttribute("data-aircraft"), "prop");
      await page.getByTestId("plane").click();
      await page.locator('[data-flight="false"]').waitFor();
    }
    if (road) {
      await world.focus();
      await page.keyboard.down("w");
      try {
        if (walking) {
          await page.waitForFunction(([x, z]) => {
            const [a, b] = document.querySelector('[data-testid="city-pose"]').textContent.split(",").map(Number);
            return Math.hypot(a - x, b - z) > 1;
          }, [x, z]);
        } else await page.waitForFunction(() => +document.querySelector('[data-testid="speed"]').textContent > 4);
      } finally {
        await page.keyboard.up("w");
      }
      await page.getByTestId("restart").click();
      await page.waitForFunction(([x, z]) => {
        const raw = document.querySelector('[data-testid="city-pose"]').textContent;
        return raw.startsWith(x + "," + z + ",");
      }, place.start);
    }
    assert.deepEqual(errors, []);
    console.log(id ?? "default", x, z, station ?? departure ?? "");
  }
}

if (import.meta.main) {
  const browser = await chromium.launch({ channel: "chromium" });
  try {
    await checkStarts(await browser.newPage(), Bun.argv[2] || "http://127.0.0.1:8765/");
  } finally {
    await browser.close();
  }
}
