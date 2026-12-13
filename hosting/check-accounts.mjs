// run against an isolated wrangler dev --local server with simulated mail.
import assert from "node:assert/strict";
import { mkdir } from "node:fs/promises";
import { join } from "node:path";
import { chromium, webkit } from "../.exact/checkout/node_modules/playwright-core/index.mjs";
import { expectChoices, expectSignIn, isLocal, signInLocally } from "./check-login.mjs";

const [site, shots] = process.argv.slice(2);
const { origin } = new URL(site);
assert(isLocal(origin), "account checks require a local worker");
if (shots) await mkdir(shots, { recursive: true });
const capture = async (page, name) => {
  if (shots) await page.screenshot({ path: join(shots, name + ".jpg"), scale: "css", quality: 92 });
};
const browsers = [];
let step = "starting browsers";
const failures = [];
try {
  browsers.push(await chromium.launch({ channel: "chromium" }));
  const kit = process.env.WEBKIT_ROOT;
  browsers.push(await webkit.launch(kit ? { executablePath: join(kit, "pw_run.sh") } : {}));
  const desktop = await browsers[0].newContext({ viewport: { width: 1366, height: 810 } });
  const phone = await browsers[1].newContext({ viewport: { width: 874, height: 402 }, isMobile: true, hasTouch: true });
  const pages = [await desktop.newPage(), await phone.newPage()];
  const frames = [[], []];
  for (const [i, page] of pages.entries()) {
    page.setDefaultTimeout(12000);
    page.on("pageerror", () => failures.push("page exception"));
    page.on("crash", () => failures.push("browser crashed"));
    page.on("websocket", socket => {
      if (new URL(socket.url()).pathname !== "/drive") return;
      socket.on("framereceived", ({ payload }) => {
        if (typeof payload !== "string") return;
        const packet = JSON.parse(payload);
        frames[i].push(packet);
        if (packet.type === "frame") {
          for (const move of packet.poses) frames[i].push({ type: "pose", ...move });
        }
      });
    });
    step = "open sign-in " + i;
    await page.goto(origin + (i ? "/account/?online=1" : "/play/"));
    await expectSignIn(page);
    await capture(page, "signin-" + i);
    step = "verify a simulated code and choose a mode " + i;
    await signInLocally(page, { checkWrongCode: true });
    const driver = await page.locator("#driver").innerText();
    assert.match(driver, /^Driver [0-9A-F]{8}$/);
    await page.reload();
    await expectChoices(page);
    assert.equal(await page.locator("#driver").innerText(), driver);
    await capture(page, "verified-" + i);
    console.log("verified account and restored session", i);
  }
  step = "join the public drive";
  await Promise.all(pages.map(async page => {
    await page.locator("#join").click();
    await page.locator(".online-drive[data-connected]").waitFor({ timeout: 90000 });
    await page.locator(".loading").waitFor({ state: "hidden", timeout: 90000 });
    await page.waitForFunction(() => document.querySelectorAll("#drive-players li").length === 2);
  }));
  const [car, mobile] = pages;
  step = "check starting colours and repaint both cars while stationary";
  const greetings = frames.map(batch => batch.find(m => m.type === "welcome"));
  const received = async (index, vehicle, paint) => {
    const id = greetings[1 - index].me;
    const initial = greetings[index].poses.find(m => m.id === id);
    for (let i = 0; i < 100; i++) {
      const pose = (frames[index].findLast(m => m.type === "pose" && m.id === id) ?? initial)?.pose;
      if (pose?.vehicle === vehicle && pose.paint === paint && pose.track === false) return;
      await Bun.sleep(50);
    }
    assert.fail("the other player did not receive the selected car and paint");
  };
  const defaults = greetings.map(hello => hello.players.find(p => p.id === hello.me).color);
  assert.deepEqual(defaults.toSorted(), ["#2852db", "#dc283a"]);
  await Promise.all(defaults.map((color, i) => received(1 - i, "gt", color)));
  for (const [i, paint] of ["#ffca28", "#158577"].entries()) {
    const page = pages[i];
    await page.locator(".vehicle-choice").click();
    await page.locator(`[data-paint="${paint}"]`).click();
    await received(1 - i, "gt", paint);
    await capture(page, "garage-" + i);
    if (i === 0) {
      await page.locator('[data-car="trail"]').click();
      await received(1, "trail", "#f6fbfc");
      await page.locator('[data-car="gt"]').click();
      await received(1, "gt", paint);
    }
    await page.locator(".garage .drive").click();
  }
  for (const page of pages) {
    const colors = await page.locator("#drive-players li").evaluateAll(rows =>
      rows.map(row => row.style.getPropertyValue("--paint")).sort());
    assert.deepEqual(colors, ["#158577", "#ffca28"]);
  }
  step = "exchange driving positions";
  await car.getByTestId("world").focus();
  await car.keyboard.down("w");
  await car.waitForFunction(() => Number(document.querySelector("[data-testid=city-pose]").textContent.split(",")[7]) > 5);
  await car.keyboard.up("w");
  await mobile.locator(".online-drive > button").click();
  await capture(mobile, "multiplayer-phone");
  await capture(car, "multiplayer-desktop");
  for (const batch of frames) {
    assert(!JSON.stringify(batch).includes("@example.invalid"));
    assert(batch.some(m => m.type === "welcome"));
  }
  for (let i = 0; i < 50 && !frames[1].some(m => m.type === "pose" && m.pose.speed > 0); i++) await Bun.sleep(50);
  assert(frames[1].some(m => m.type === "pose" && m.pose.speed > 0));
  assert(frames.every(batch => batch.some(m => m.type === "frame")));
  step = "pause and return to the same public drive";
  await car.keyboard.press("Escape");
  await car.locator(".game-pause[open] .pause-online").waitFor();
  const stopped = await car.getByTestId("city-pose").textContent();
  await mobile.waitForFunction(() => document.querySelectorAll("#drive-players li").length === 1);
  const away = frames[1].findLastIndex(m => m.type === "state" && m.players.length === 1);
  assert(away >= 0);
  await car.waitForTimeout(250);
  assert.equal(await car.getByTestId("city-pose").textContent(), stopped);
  const returned = () => frames[1].slice(away + 1).some(m => m.type === "pose");
  assert(!returned());
  await car.keyboard.press("Escape");
  for (let i = 0; i < 50 && !returned(); i++) await car.waitForTimeout(100);
  assert(returned());
  assert.equal(frames[0].filter(m => m.type === "welcome").length, 1);
  step = "sign-out and immediate disconnect";
  const account = await mobile.context().newPage();
  await account.goto(origin + "/account/");
  await account.locator("#signout").click({ timeout: 10000 });
  await expectSignIn(account);
  await car.waitForFunction(() => document.querySelectorAll("#drive-players li").length === 1);
  for (const online of ["0", "1"]) {
    await account.goto(origin + "/play/?online=" + online);
    await expectSignIn(account);
  }
  assert.equal((await account.request.head(origin + "/app.wasm")).status(), 403);
  assert.deepEqual(failures, []);
  console.log("two verified players exchanged live poses, then sign-out removed the seat and blocked re-entry");
} catch (error) {
  console.error("Failed at", step, error.name);
  process.exitCode = 1;
} finally {
  await Promise.all(browsers.map(b => b.close()));
}
