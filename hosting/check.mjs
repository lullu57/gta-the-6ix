// bun hosting/check.mjs <beta-origin> [screenshot-directory]
// provide beta_key in the environment. keep browser diagnostics and invite data out of test logs.
import { mkdir } from "node:fs/promises";
import { join } from "node:path";
import jsQR from "jsqr";
import { PNG } from "pngjs";
import { chromium, webkit } from "../.exact/checkout/node_modules/playwright-core/index.mjs";

const [address, shots] = process.argv.slice(2);
const { BETA_KEY: key, WEBKIT_ROOT: webkitRoot } = process.env;
delete process.env.BETA_KEY;

let stage = "supply a beta origin and BETA_KEY";
let desktop, mobile;

async function shot(target, name, mask = []) {
  if (shots) await target.screenshot({
    path: join(shots, name + ".png"), mask, maskColor: "#102444", animations: "disabled",
  });
}

async function check() {
  const { origin, protocol, hostname } = new URL(address);
  const local = protocol === "http:" && ["127.0.0.1", "localhost", "[::1]"].includes(hostname);
  if (!key || (protocol !== "https:" && !local) || ![origin, origin + "/"].includes(address)) throw Error();
  if (shots) await mkdir(shots, { recursive: true });

  stage = "launch Chromium and WebKit (set WEBKIT_ROOT for a custom WebKit installation)";
  desktop = await chromium.launch({ channel: "chromium" });
  mobile = await webkit.launch(webkitRoot ? { executablePath: join(webkitRoot, "pw_run.sh") } : {});
  const game = await desktop.newPage({ viewport: { width: 1440, height: 900 } });
  const failures = new Set();
  game.on("response", response => {
    const url = new URL(response.url());
    if (url.origin === origin && response.status() >= 400) {
      failures.add(response.status() + " " + url.pathname);
    }
  });
  const phoneOptions = { viewport: { width: 844, height: 390 }, hasTouch: true, isMobile: true };
  const phone = await mobile.newPage(phoneOptions);
  game.setDefaultTimeout(15000);
  phone.setDefaultTimeout(15000);

  stage = "load the private beta gate";
  await game.goto(origin + "/", { waitUntil: "domcontentloaded" });
  const form = game.locator('form[action="/unlock"][method="post"]');
  await form.waitFor();
  if (game.url() !== origin + "/" || await form.evaluate(el => el.action) !== origin + "/unlock") throw Error();
  await shot(game, "gate");

  stage = "unlock the landing page";
  await form.locator('input[name="key"]').fill(key);
  await form.getByRole("button").click();
  const play = game.locator("header").getByRole("link", { name: "Play now" });
  await play.waitFor();
  await game.waitForLoadState("load");
  await shot(game, "landing");

  stage = "follow Play now";
  await play.click();
  await game.waitForURL(origin + "/play/", { waitUntil: "domcontentloaded" });
  try {
    stage = "initialize the game interface";
    await game.locator(".connect-pad").waitFor({ timeout: 60000 });
    stage = "load Toronto";
    await game.locator(".loading").waitFor({ state: "hidden", timeout: 90000 });
  } catch {
    if (failures.size) console.error("Asset errors", [...failures].slice(0, 5));
    await shot(game, "loading-error", [game.locator("#key")]);
    throw Error();
  }
  stage = "focus the game";
  await game.getByTestId("world").focus();
  await shot(game, "game");

  stage = "open the phone pairing dialog";
  await game.keyboard.press("k");
  const modal = game.locator(".controller-panel");
  const qr = modal.locator(".pair-info img");
  await qr.waitFor();
  await qr.evaluate(img => img.decode());
  stage = "read and validate the rendered phone invitation";
  const png = PNG.sync.read(await qr.screenshot());
  const invite = jsQR(new Uint8ClampedArray(png.data), png.width, png.height)?.data;
  const controller = origin + "/controller/";
  if (!invite?.startsWith(controller + "#token=") ||
      !/^[A-Za-z0-9_-]{32}$/.test(invite.slice(invite.indexOf("=") + 1)) ||
      await modal.locator(".pair-address").textContent() !== controller) throw Error();
  await shot(modal, "modal", [qr, modal.locator(".pair-code")]);

  stage = "pair a guest WebKit phone without a beta key";
  await phone.goto(invite, { waitUntil: "commit" });
  await phone.locator("body[data-mode=drive] #panel").waitFor();
  if (phone.url() !== controller) throw Error();
  await modal.waitFor({ state: "hidden" });
  await shot(phone, "phone");

  stage = "accelerate the stationary car with the phone";
  const speed = () => Number(document.querySelector('[data-testid="city-pose"]').textContent.split(",")[7]);
  if (Math.abs(await game.evaluate(speed)) > 0.1) throw Error();
  const gas = await phone.locator("#gas").boundingBox();
  await phone.mouse.move(gas.x + gas.width / 2, gas.y + gas.height / 2);
  await phone.mouse.down();
  try {
    await game.waitForFunction(() => Number(
      document.querySelector('[data-testid="city-pose"]').textContent.split(",")[7],
    ) > 1);
  } finally {
    await phone.mouse.up();
  }
  console.log("Guest WebKit phone paired and accelerated the car in Chromium.");

  stage = "verify the phone cannot download the game";
  const wasm = await phone.request.get(origin + "/app.wasm", { maxRedirects: 0 });
  const gated = wasm.headers()["content-type"]?.includes("text/html") &&
    (await wasm.text()).includes('action="/unlock"');
  if (![401, 403, 404].includes(wasm.status()) && !gated) throw Error();

  stage = "reject a second scan of the consumed invitation";
  const replay = await mobile.newPage(phoneOptions);
  replay.setDefaultTimeout(15000);
  const [claim] = await Promise.all([
    replay.waitForResponse(r => r.url() === origin + "/claim" && r.request().method() === "POST"),
    replay.goto(invite, { waitUntil: "commit" }),
  ]);
  if (![401, 403, 410].includes(claim.status())) throw Error();
  await replay.locator("#claim").filter({ hasText: /invalid or expired/ }).waitFor();
  if (replay.url() !== controller) throw Error();
  console.log("Guest game access and reuse of the invitation were both denied.");
}

try {
  await check();
} catch {
  // playwright errors can contain the full qr url, form values and page content.
  console.error("Beta check failed at stage " + stage + ".");
  process.exitCode = 1;
} finally {
  await Promise.allSettled([mobile?.close(), desktop?.close()]);
}
