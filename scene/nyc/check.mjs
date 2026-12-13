// run against the midtown web build. optional shots directory for reviewing the actual rendered city.
import { chromium } from "../../.exact/checkout/node_modules/playwright-core/index.mjs";
import assert from "node:assert/strict";
import { join } from "node:path";
import { start, heading } from "./courses.js";

const url = process.argv[2] || "http://127.0.0.1:8775/";
const browser = await chromium.launch({
  headless: true,
  args: [
    "--use-angle=metal",
    "--disable-background-timer-throttling",
    "--disable-renderer-backgrounding",
    "--disable-backgrounding-occluded-windows",
  ],
});
const errors = [];
async function open(options) {
  const page = await browser.newPage(options);
  page.on("pageerror", (e) => {
    console.error(e.message);
    errors.push(e.message);
  });
  page.on("console", (e) => {
    if (e.type() === "error") {
      console.error(e.text());
      errors.push(e.text());
    }
  });
  page.on("response", (r) => {
    if (r.status() >= 400) errors.push(r.url());
  });
  await page.goto(url);
  await page.locator(".road-view .events, .loading button").first().waitFor({ timeout: 45000 });
  await page.waitForFunction(
    () => document.querySelector(".loading button") || !document.querySelector(".loading"),
  );
  assert.deepEqual(errors, []);
  await page.getByTestId("world").focus();
  await page.waitForTimeout(1000);
  return page;
}
async function capture(page, name) {
  if (process.env.SHOTS) await page.screenshot({ path: join(process.env.SHOTS, name + ".jpg"), quality: 94 });
}
async function pose(page) {
  return page.getByTestId("city-pose").evaluate((el) => el.textContent.split(",").map(Number));
}

try {
  const page = await open({ viewport: { width: 1440, height: 900 } });
  await capture(page, "start");
  const [x, z, h] = await pose(page);
  console.log({
    x,
    z,
    h,
    street: await page.locator(".street").first().textContent(),
    ...(await page.locator(".road-view").evaluate((el) => ({ ...el.dataset }))),
  });
  assert.ok(Math.hypot(x - start[0], z - start[1]) < 0.1 && Math.abs(h - heading) < 0.01);
  assert.equal(await page.getByTestId("plane").isVisible(), true);
  await page.keyboard.press("f");
  await page.locator('[data-airport="JFK"][data-flight="true"]').waitFor();
  await page.keyboard.press("f");
  await page.locator('[data-flight="false"]').waitFor();
  await page.keyboard.press("m");
  const board = page.locator(".series-panel");
  await board.waitFor();
  assert.equal(await board.locator("[data-event]").count(), 12);
  await capture(page, "events");
  await board.locator('[data-event="seventh"]').click();
  await capture(page, "course");
  await board.locator(".play-event").click();
  await page.locator('.timing[data-phase="ready"]').waitFor({ timeout: 8000 });
  await page.keyboard.down("w");
  await page.waitForTimeout(850);
  await capture(page, "grid");
  assert.equal((await pose(page))[7], 0);
  await page.locator('.timing[data-phase="racing"]').waitFor({ timeout: 6000 });
  await page.waitForTimeout(3200);
  await capture(page, "sprint");
  const moving = await pose(page);
  await page.keyboard.up("w");
  console.log({ speed: Math.round(moving[7] * 3.6), location: moving.slice(0, 2) });
  assert.ok(moving[7] > 7);
  assert.equal(await page.locator(".standings > div").count(), 4);
  await page.getByTestId("restart").click();
  await page.waitForTimeout(900);
  await page.locator(".daylight").click();
  await page.locator(".time-presets button").last().click();
  await page.locator(".daylight").click();
  await page.waitForTimeout(800);
  await capture(page, "night");
  await page.locator(".daylight").click();
  await page.locator("[data-sky=snow]").click();
  await page.locator('.road-view[data-weather="snow"]').waitFor({ timeout: 5000 });
  await page.locator(".daylight").click();
  await page.waitForTimeout(900);
  await capture(page, "snow");
  await page.getByTestId("world").focus();
  await page.keyboard.press("e");
  await page.locator("[data-testid=world][data-walking=true]").waitFor({ timeout: 3000 });
  await page.close();
  const mobile = await open({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });
  await capture(mobile, "mobile");
  assert.equal(await mobile.getByTestId("drive").isVisible(), true);
  await mobile.locator(".atlas").tap();
  await mobile.locator(".series-panel").waitFor({ timeout: 5000 });
  await capture(mobile, "mobile-map");
  assert.deepEqual(errors, []);
  console.log("Midtown browser checks passed");
} finally {
  await browser.close();
}
