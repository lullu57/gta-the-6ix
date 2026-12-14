import assert from "node:assert/strict";
import { mkdir } from "node:fs/promises";
import { join } from "node:path";
import { chromium } from "../.exact/checkout/node_modules/playwright-core/index.mjs";
import { expectChoices, expectSignIn, isLocal, signInLocally } from "./check-login.mjs";
import { regions } from "./worlds.js";

const [hub = "http://localhost:9192", game = "http://127.0.0.1:9190", shots] = process.argv.slice(2);
const local = isLocal(game) && isLocal(hub);
if (shots) await mkdir(shots, { recursive: true });
const browser = await chromium.launch({ args: ["--use-angle=metal", "--disable-renderer-backgrounding"] });
try {
  const page = await browser.newPage({ viewport: { width: 1376, height: 862 } });
  const snapshot = async name => {
    if (shots) await page.screenshot({ path: join(shots, name + ".jpg") });
  };
  page.setDefaultTimeout(22000);
  const failures = [];
  page.on("pageerror", e => failures.push(e.message));
  page.on("websocket", s => {
    if (new URL(s.url()).pathname === "/drive") failures.push("unexpected multiplayer socket");
  });
  page.on("response", r => {
    if (r.status() >= 400 && r.url().startsWith(game + "/")) failures.push(r.status() + " " + r.url());
  });
  const profile = async () => {
    const result = await page.request.get(hub + "/api/player");
    assert.equal(result.status(), 200);
    assert.match(result.headers()["cache-control"], /no-store/);
    return (await result.json()).player;
  };
  assert.equal(await profile(), null);
  let number;
  for (const [city, region] of Object.entries(regions)) {
    const path = "/worlds/" + city + "/";
    const locked = await browser.newContext();
    try {
      assert.equal((await locked.request.get(game + path + "app.wasm")).status(), 403);
      assert.equal((await locked.request.get(game + path + "index.html")).status(), 404);
    } finally { await locked.close(); }
    const started = local && page.waitForResponse(r => r.url() === game + "/api/world-ready", { timeout: 120000 });
    await page.goto(hub + "/" + city, { waitUntil: "domcontentloaded" });
    if (!number) {
      await expectSignIn(page, path);
      assert.equal(await page.locator("#heading").textContent(), "Play " + region.name + " solo");
      await page.evaluate(() => document.fonts.ready);
      await snapshot(city + "-login");
      if (!local) continue;
      await signInLocally(page, { next: path });
    }
    assert.equal((await started).status(), 204);
    assert.equal(page.url(), game + path);
    const driver = await profile();
    assert.deepEqual(Object.keys(driver).sort(), ["name", "number", "username"]);
    number ??= driver.number;
    assert.equal(driver.number, number);
    const world = page.locator('[data-testid="world"]');
    assert.equal(await world.getAttribute("data-city"), region.build);
    await world.focus();
    await page.keyboard.down("w");
    await page.waitForFunction(() => Number(document.querySelector('[data-testid="speed"]').textContent) > 15);
    await page.keyboard.up("w");
    await snapshot(city);
    await page.keyboard.press("f");
    await page.locator("[data-flight=true] .flight-data").waitFor();
    assert.deepEqual(failures, []);
    console.log(city, "rendered, drove, flew, shared account verified");
  }
  await page.goto(hub + "/toronto", { waitUntil: "domcontentloaded" });
  if (local) {
    await expectChoices(page);
    assert.equal((await profile()).number, number);
    const toronto = page.waitForResponse(r => r.url() === game + "/api/world-ready", { timeout: 120000 });
    await page.locator("#drive").click();
    assert.equal((await toronto).status(), 204);
    await snapshot("toronto");
    await page.goto(hub + "/account", { waitUntil: "domcontentloaded" });
    await expectChoices(page);
    await page.locator("#signout").click();
    await expectSignIn(page);
    assert.equal(await profile(), null);
    assert.equal((await page.request.get(game + "/worlds/calgary/app.wasm")).status(), 403);
    console.log("Toronto launch, profile, sign-out and revocation passed");
  } else {
    await expectSignIn(page);
    console.log("all six live destinations and anonymous access checks passed");
  }
  assert.deepEqual(failures, []);
} finally {
  await browser.close();
}
