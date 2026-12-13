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
page.on("response", (r) => {
  if (r.status() >= 400 && r.url().includes("/deck/")) errors.push(r.url());
});

async function capture(label) {
  if (process.env.SHOTS)
    await page.screenshot({ path: join(process.env.SHOTS, "sf-" + label + ".jpg"), quality: 95 });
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
  await page.goto(process.env.SF_URL || "http://127.0.0.1:8805/");
  await page.locator(".events").waitFor({ timeout: 90000 });
  await page.locator(".loading").waitFor({ state: "hidden", timeout: 60000 });
  const world = page.getByTestId("world");
  await world.focus();
  await page.keyboard.press("h");
  for (const [label, name, lane] of [
    ["Golden Gate Bridge", "north", 1],
    ["Bay Bridge", "east", 3],
    ["Golden Gate south", "south", 2],
    ["Bay Bridge west", "west", 4],
  ]) {
    await start(label);
    await capture(name);
    const rolling = (await drive(5)).filter((s) => s.speed > 2);
    await capture(name + "-drive");
    assert.ok(rolling.length >= 5 && rolling.every((s) => s.deck === lane), label + " lost its deck");
    const first = rolling[0],
      last = rolling.at(-1);
    const distance = Math.hypot(last.x - first.x, last.z - first.z);
    assert.ok(distance > 20 && last.height > 0, label + " failed to move");
    console.log(label, Math.round(distance), "m on deck", lane);
    await page.keyboard.press("c");
    await page.waitForTimeout(970);
    await capture(name + "-seat");
    await page.keyboard.press("c");
    await page.keyboard.press("c");
  }
  await world.focus();
  await page.keyboard.press("o");
  const picker = page.locator(".journey-pick select");
  for (const name of ["Angel Island", "Alcatraz Island"]) {
    await picker.selectOption({ label: name + " · Fly over" });
    assert.ok(await page.locator('.journey [data-do="drive"]').isDisabled());
    assert.ok(await page.locator('.journey [data-do="cruise"]').isEnabled());
  }
  await page.locator('.journey [data-do="cruise"]').click();
  await page.locator('[data-flight="true"] .flight-data').waitFor({ state: "attached" });
  await page.waitForTimeout(1050);
  await capture("alcatraz");
  assert.deepEqual(errors, []);
} finally {
  await browser.close();
}
