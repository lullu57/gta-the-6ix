// run against an isolated wrangler dev --local server with simulated mail.
import assert from "node:assert/strict";
import { mkdir } from "node:fs/promises";
import { join } from "node:path";
import { chromium, webkit } from "../.exact/checkout/node_modules/playwright-core/index.mjs";

const [site, shots] = process.argv.slice(2);
const { origin, hostname, protocol } = new URL(site);
assert(["localhost", "127.0.0.1"].includes(hostname) && protocol === "http:");
if (shots) await mkdir(shots, { recursive: true });
const mail = () => new Set(new Bun.Glob(".wrangler/tmp/email/**/email-text/*.txt")
  .scanSync({ cwd: import.meta.dir, absolute: true }));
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
        if (typeof payload === "string") frames[i].push(JSON.parse(payload));
      });
    });
    step = "open online account " + i;
    await page.goto(origin + "/account/?online=1");
    await page.locator("#address").waitFor();
    await capture(page, "online-" + i);
    step = "send simulated mail " + i;
    const before = mail();
    const email = "test-" + crypto.randomUUID() + "@example.invalid";
    await page.fill("#address", email);
    await page.locator("#signin button[type=submit]").click();
    await page.locator("#otp").waitFor();
    let code;
    for (let j = 0; j < 50 && !code; j++) {
      for (const file of mail()) {
        if (!before.has(file)) code = (await Bun.file(file).text()).match(/Your code is (\d{6})/)?.[1];
      }
      if (!code) await Bun.sleep(100);
    }
    assert(code, "no simulated message from wrangler");
    step = "verify the code " + i;
    const verify = page.locator("#verify button[type=submit]");
    await page.fill("#otp", code === "000000" ? "000001" : "000000");
    await verify.click();
    await page.waitForFunction(() => document.querySelector("#otp").getAttribute("aria-invalid") === "true");
    await page.fill("#otp", code);
    await verify.click();
    await page.locator("#join").waitFor();
    const driver = await page.locator("#driver").innerText();
    assert.match(driver, /^Driver [0-9A-F]{8}$/);
    assert((await page.context().cookies()).some(c => c.name.includes("six-player.session_token") && c.httpOnly));
    await page.reload();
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
  step = "exchange driving positions";
  const [car, mobile] = pages;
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
  assert(frames[1].some(m => m.type === "pose" && m.pose.speed > 0));
  step = "sign-out and immediate disconnect";
  const account = await mobile.context().newPage();
  await account.goto(origin + "/account/");
  await account.locator("#signout").click({ timeout: 10000 });
  await account.waitForFunction(() => !JSON.parse(document.querySelector("#account-state").textContent).player);
  await car.waitForFunction(() => document.querySelectorAll("#drive-players li").length === 1);
  await account.goto(origin + "/play/?online=1");
  await account.locator("#address").waitFor();
  assert.deepEqual(failures, []);
  console.log("two verified players exchanged live poses, then sign-out removed the seat and blocked re-entry");
} catch (error) {
  console.error("Failed at", step, error.name, error.message.split("\n")[0].slice(0, 125));
  process.exitCode = 1;
} finally {
  await Promise.all(browsers.map(b => b.close()));
}
