// run against the compiled city. drive through the atlas just like a player.
import assert from "node:assert/strict";
import { join } from "node:path";
import { chromium } from "../../.exact/checkout/node_modules/playwright-core/index.mjs";

const browser = await chromium.launch({
  headless: true,
  args: ["--use-angle=metal", "--disable-background-timer-throttling", "--disable-renderer-backgrounding"],
});
const page = await browser.newPage({ viewport: { width: 1440, height: 880 } });
const errors = [];
page.on("pageerror", (error) => errors.push(error.message));
page.on("console", (message) => {
  if (message.type() === "error" && /shader|webglprogram/i.test(message.text())) errors.push(message.text());
});
page.on("response", (r) => {
  if (r.status() >= 400 && r.url().includes("/deck/")) errors.push(r.url());
});

async function capture(label) {
  if (process.env.SHOTS)
    await page.screenshot({ path: join(process.env.SHOTS, "dubai-" + label + ".jpg"), quality: 95 });
}

async function start(label) {
  await page.getByTestId("world").focus();
  await page.keyboard.press("o");
  await page.locator(".journey-pick select").selectOption({ label });
  await page.locator('.journey [data-do="drive"]').click();
  await page.waitForTimeout(1400);
  await page.getByTestId("world").focus();
}

async function drive(seconds) {
  await page.keyboard.down("w");
  const samples = await page.evaluate(async (seconds) => {
    const state = (id) =>
      document
        .querySelector('[data-testid="' + id + '"]')
        .textContent.split(",")
        .map(Number);
    const samples = [];
    const end = performance.now() + seconds * 1000;
    while (performance.now() < end) {
      await new Promise((resolve) => setTimeout(resolve, 100));
      const [x, z, , , , , , speed] = state("city-pose");
      const [deck, height] = state("highway");
      samples.push({ x, z, speed, deck, height });
    }
    return samples;
  }, seconds);
  await page.keyboard.up("w");
  return samples;
}

try {
  if (process.env.DUBAI_HOUR) {
    const hour = Number(process.env.DUBAI_HOUR);
    assert.ok(hour >= 0 && hour < 24, "expected a local hour in [0,24)");
    await page.addInitScript((hour) => {
      localStorage.setItem("dubai-drive/v1/clock", JSON.stringify({ mode: "fixed", hour }));
    }, hour);
  }
  await page.goto(process.env.DUBAI_URL || "http://127.0.0.1:8795/");
  await page.locator(".events").waitFor({ timeout: 90000 });
  await page.locator(".loading").waitFor({ state: "detached", timeout: 60000 });
  await page.getByTestId("world").focus();
  await page.keyboard.press("h");
  await start("E11 · Marina interchange");
  if (process.env.DUBAI_HOUR) {
    const expected = new Date(Number(process.env.DUBAI_HOUR) * 3600000).toISOString().slice(11, 16);
    assert.equal(await page.locator(".time-panel time").textContent(), expected);
  }
  await capture("e11");
  const highway = await drive(9);
  await capture("marina");
  const top = Math.max(...highway.map((p) => p.speed));
  assert.ok(top > 32, "did not reach highway speed");
  assert.ok(
    highway.every((p) => !p.deck),
    "an overhead ramp picked up a car beneath it",
  );
  console.log("E11 peak", Math.round(top * 3.6), "km/h");

  for (const [label, id, duration] of [
    ["D67 · Three-level flyover", "flyover", 10],
    ["Hessa · Loop ramp", "hessa", 5],
    ["D67 · Skyline descent", "descent", 5],
  ]) {
    await start(label);
    await capture(id);
    const rolling = (await drive(duration)).filter((p) => p.speed > 2);
    assert.ok(rolling.length > 4 && rolling.every((p) => p.deck), label + " lost deck contact");
    const levels = rolling.map((p) => p.height);
    const rise = Math.max(...levels) - Math.min(...levels);
    console.log(label, Math.round(rise * 10) / 10, "m elevation change");
    if (id === "flyover") {
      await capture("summit");
      assert.ok(rise > 5, "the ramp did not climb");
    }
  }
  assert.deepEqual(errors, []);
} finally {
  await browser.close();
}
