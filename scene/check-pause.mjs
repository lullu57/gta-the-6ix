// run against the local exact web game.
import assert from "node:assert/strict";
import { chromium } from "../.exact/checkout/node_modules/playwright-core/index.mjs";

const browser = await chromium.launch({ channel: "chromium" });
try {
  const page = await browser.newPage({ viewport: { width: 1440, height: 820 } });
  const errors = [];
  page.on("pageerror", e => errors.push(e.message));
  const world = page.getByTestId("world");
  const pose = () => page.getByTestId("city-pose").textContent();
  const flight = () => page.getByTestId("flight").textContent();
  const menu = page.getByRole("dialog", { name: "Paused" });
  const key = page.keyboard;
  const resume = async () => {
    await key.press("Escape");
    await menu.waitFor({ state: "hidden" });
    assert(await world.evaluate(el => el === document.activeElement));
  };
  await page.goto(process.argv[2] || "http://127.0.0.1:8765/");
  await page.locator(".events").waitFor();
  await page.locator(".loading").waitFor({ state: "detached" });
  await world.focus();
  await page.locator(".daylight").click();
  await page.locator(".time-panel").getByRole("button", { name: "Day", exact: true }).click();
  await key.press("Escape");
  assert(!await page.locator(".time-panel").isVisible());
  assert(!await menu.isVisible());
  for (const [shortcut, panel] of [["m", '.atlas[aria-expanded="true"]'], ["r", ".event-picker"], ["v", ".garage"]]) {
    if (shortcut === "v") await page.locator(".vehicle-choice").waitFor();
    await key.press(shortcut);
    await page.locator(panel).waitFor();
    await key.press("Escape");
    await page.locator(panel).waitFor({ state: "hidden" });
    assert(!await menu.isVisible());
  }
  await key.down("w");
  await page.waitForFunction(() => Number(document.querySelector("[data-testid=speed]").textContent) > 24);
  await key.press("Escape");
  await menu.waitFor();
  await key.up("w");
  await key.press("f");
  await key.press("p");
  await key.press("k");
  await key.press("h");
  const stopped = await pose();
  await page.waitForTimeout(500);
  assert.equal(await pose(), stopped);
  assert.equal(await flight(), "");
  assert(!await world.evaluate(el => el.hasAttribute("data-clean")));
  await resume();
  await page.waitForFunction(old => document.querySelector("[data-testid=city-pose]").textContent !== old, stopped);
  assert.equal(Number((await pose()).split(",")[13]), 0);
  console.log("escape respects panels, freezes motion and releases the throttle");

  await key.press("Shift+p");
  await menu.getByRole("button", { name: "Restart drive" }).click();
  await page.waitForFunction(() => Number(document.querySelector("[data-testid=speed]").textContent) === 0);
  assert.equal(await flight(), "");
  await key.press("p");
  await page.locator('[data-flight="true"]').waitFor();
  await key.press("l");
  await page.waitForFunction(() => Number(document.querySelector("[data-testid=flight]").textContent.split(",")[1]) > 10);
  await page.getByRole("button", { name: "Pause game" }).click();
  await menu.waitFor();
  const airborne = await flight();
  await page.waitForTimeout(400);
  assert.equal(await flight(), airborne);
  await menu.getByRole("button", { name: "Resume" }).click();
  await page.waitForFunction(old => document.querySelector("[data-testid=flight]").textContent !== old, airborne);
  await key.press("f");
  await page.locator('[data-flight="false"]').waitFor();
  console.log("shift+p pauses, p launches pearson and airborne resume preserves the approach");

  await key.press("m");
  await page.locator('.series-panel [data-event="queen"]').click();
  await page.locator(".series-panel .play-event").click();
  const ready = page.locator('.timing[data-phase="ready"]');
  await ready.waitFor();
  await key.press("Shift+p");
  await menu.waitFor();
  await page.waitForTimeout(3300);
  await resume();
  await page.waitForTimeout(200);
  assert(await ready.isVisible(), "the grid countdown advanced during pause");
  await page.locator('.timing[data-phase="racing"]').waitFor({ timeout: 6000 });
  assert.deepEqual(errors, []);
  console.log("the race countdown continues from the same point after resuming");
} finally {
  await browser.close();
}
