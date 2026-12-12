// drive the packaged exact game through real keyboard, pointer and touch input.
import { chromium } from "../.exact/checkout/node_modules/playwright-core/index.mjs";
import { join } from "node:path";
import assert from "node:assert/strict";
const url = process.argv[2] || "http://127.0.0.1:8765/";
const out = process.env.SHOTS;
const browser = await chromium.launch({
  channel: "chromium",
  headless: process.env.HEADED !== "1",
});
const errors = [];
async function openGame(options) {
  const page = await browser.newPage(options);
  page.on("pageerror", (e) => {
    errors.push(e.message);
    console.error(e.message);
  });
  page.on("console", (m) => {
    if (m.type() === "error") console.error(m.text().slice(0, 170));
  });
  await page.goto(url);
  await page.locator(".events").waitFor();
  await page.locator(".loading").waitFor({ state: "detached" });
  await page.getByTestId("plane").waitFor({ timeout: 5000 });
  await page.getByTestId("world").focus();
  await page.waitForTimeout(450);
  return page;
}
async function shot(page, name) {
  if (out) await page.screenshot({ path: join(out, name + ".jpg"), quality: 94 });
}
async function pose(page) {
  const text = await page.getByTestId("flight").textContent();
  return text ? text.split(",").map(Number) : [];
}
async function phase(page, stage, timeout = 4500) {
  await page.waitForFunction(
    (s) => {
      const raw = document.querySelector("[data-testid=flight]")?.textContent;
      return s === -1 ? raw === "" : Number(raw?.split(",")[9]) === s;
    },
    stage,
    { timeout },
  );
  await page.waitForTimeout(220);
}
async function camera(page, mode) {
  await page.locator('.road-view[data-camera="' + mode + '"]').waitFor({ timeout: 3000 });
  await page.waitForTimeout(650);
}
async function perf(page) {
  return await page.evaluate(async () => {
    const gl = document.querySelector(".road-view > canvas").getContext("webgl2");
    let frames = 0,
      renders = 0;
    const clear = gl.clear;
    gl.clear = function (mask) {
      if (this.getParameter(this.DRAW_FRAMEBUFFER_BINDING) === null) renders++;
      return clear.call(this, mask);
    };
    const start = performance.now();
    while (performance.now() - start < 5000) {
      await new Promise(requestAnimationFrame);
      frames++;
    }
    gl.clear = clear;
    const duration = (performance.now() - start) / 1000;
    return { fps: Math.round(renders / duration), refresh: Math.round(frames / duration) };
  });
}
try {
  const page = await openGame({ viewport: { width: 1440, height: 900 } });
  const key = page.keyboard;
  const ground = await page.getByTestId("city-pose").textContent();
  const canvas = await page.locator(".road-view > canvas").elementHandle();
  await shot(page, "street");
  await key.press("f");
  await phase(page, 0);
  await camera(page, "chase");
  console.log("Runway", await pose(page));
  await shot(page, "runway");
  await key.press("m");
  await page.locator(".atlas[aria-expanded=true]").waitFor();
  await shot(page, "chart");
  await key.press("Escape");
  await key.down("w");
  await phase(page, 1);
  await phase(page, 2, 10000);
  await key.up("w");
  await page.waitForTimeout(2300);
  await shot(page, "liftoff");
  const climbing = await pose(page);
  assert.ok(climbing[1] > 5 && climbing[8] > 4 && climbing[7] > 0.99);
  console.log("Takeoff", climbing);
  await key.press("c");
  await camera(page, "driver");
  await shot(page, "cockpit");
  await key.press("c");
  await camera(page, "cinematic");
  await shot(page, "cinema");
  await key.press("c");
  await camera(page, "chase");
  await page.waitForFunction(
    () => Number(document.querySelector("[data-testid=flight]").textContent.split(",")[0]) < 500,
    null,
    { timeout: 35000 },
  );
  await shot(page, "harbour");
  const sample = await perf(page);
  console.log("Five seconds over the waterfront", sample);
  assert.ok(sample.fps >= Math.min(60, sample.refresh) * 0.75);
  await key.press("t");
  await camera(page, "tower");
  await shot(page, "tower");
  await key.press("Escape");
  await camera(page, "chase");
  await page.waitForFunction(
    () => Number(document.querySelector("[data-testid=flight]").textContent.split(",")[0]) < -5,
    null,
    { timeout: 15000 },
  );
  await shot(page, "stadium");
  const straight = await pose(page);
  assert.ok(Math.abs(straight[2] + 155) < 1 && straight[1] > 300);
  await key.down("a");
  await key.down("ArrowUp");
  await page.waitForTimeout(1250);
  await key.up("a");
  await key.up("ArrowUp");
  const turning = await pose(page);
  assert.ok(
    turning[4] > 0.2 && turning[5] < -0.32 && turning[3] < straight[3] - 0.08 && turning[1] > straight[1],
    JSON.stringify(turning),
  );
  console.log("Bank and climb", turning);
  await shot(page, "bank");
  await page.mouse.move(670, 300);
  await page.mouse.down();
  await page.mouse.move(930, 470, { steps: 10 });
  await page.mouse.up();
  await camera(page, "free");
  await shot(page, "orbit");
  await page.getByTestId("relaunch").click();
  await phase(page, 0);
  await camera(page, "chase");
  await key.press("l");
  await phase(page, 2);
  await key.down("Space");
  await shot(page, "approach");
  await phase(page, 4, 46500);
  await page.waitForFunction(
    () => Number(document.querySelector("[data-testid=flight]").textContent.split(",")[6]) === 0,
    null,
    { timeout: 7000 },
  );
  await key.up("Space");
  await shot(page, "landed");
  console.log("Landed", await pose(page));
  await key.press("x");
  await phase(page, 0);
  await page.getByTestId("approach").click();
  await phase(page, 2);
  await key.down("w");
  await key.down("ArrowUp");
  await page.waitForTimeout(650);
  const power = await pose(page);
  await key.up("ArrowUp");
  await key.up("w");
  assert.ok(power[4] > 0.2 && power[7] > 0.6, JSON.stringify(power));
  await key.press("l");
  await phase(page, 2);
  await key.down("ArrowDown");
  await phase(page, 5, 16000);
  await key.up("ArrowDown");
  await shot(page, "recover");
  await key.press("x");
  await phase(page, 0);
  await page.getByTestId("plane").click();
  await phase(page, -1);
  assert.ok(await canvas.evaluate((el) => el.isConnected));
  assert.equal(await page.getByTestId("city-pose").textContent(), ground);
  await key.press("e");
  await page.locator("[data-walking=true]").waitFor();
  await key.press("f");
  await phase(page, 0);
  await key.press("f");
  await phase(page, -1);
  assert.equal((await page.getByTestId("city-pose").textContent()).split(",")[6], "1");
  await key.press("e");
  await page.locator("[data-walking=false]").waitFor();
  await key.press("r");
  await page.locator(".event-picker").waitFor();
  await page.locator(".courses .eaton").click();
  await page.locator('.timing[data-phase="ready"]').waitFor();
  await key.down("w");
  await page.locator('.timing[data-phase="racing"]').waitFor();
  await key.up("w");
  await key.press("f");
  await phase(page, 0);
  await key.press("f");
  await phase(page, -1);
  await page.locator(".timing").waitFor({ state: "hidden", timeout: 2000 });
  assert.ok(await page.locator(".events").isVisible());
  await page.close();
  const phone = await openGame({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });
  await shot(phone, "mobile-street");
  await phone.getByTestId("plane").tap();
  await phase(phone, 0);
  await shot(phone, "mobile-runway");
  const stick = await phone.getByTestId("drive").boundingBox();
  const session = await phone.context().newCDPSession(phone);
  const touch = (type, y) =>
    session.send("Input.dispatchTouchEvent", {
      type,
      touchPoints: type === "touchEnd" ? [] : [{ x: stick.x + stick.width / 2, y, id: 1 }],
    });
  await touch("touchStart", stick.y + stick.height / 2);
  await touch("touchMove", stick.y + 4);
  await phase(phone, 2, 12000);
  await touch("touchEnd");
  await phone.waitForTimeout(950);
  await shot(phone, "mobile-takeoff");
  await phone.locator(".camera").tap();
  await camera(phone, "driver");
  await shot(phone, "mobile-cockpit");
  await phone.getByTestId("approach").tap();
  await camera(phone, "chase");
  await phone.setViewportSize({ width: 844, height: 390 });
  await phone.waitForTimeout(600);
  await shot(phone, "landscape");
  await phone.getByTestId("relaunch").tap();
  await phase(phone, 0);
  await phone.getByTestId("plane").tap();
  await phase(phone, -1);
  assert.deepEqual(errors, []);
  console.log("Flight, landing, crash recovery, return to car, walking, events and touch passed.");
} finally {
  await browser.close();
}
