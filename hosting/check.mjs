// bun hosting/check.mjs <site-origin> [screenshot-directory]
// use the same reserved address so repeated checks do not inflate signup counts.
import { mkdir } from "node:fs/promises";
import { join } from "node:path";
import jsQR from "jsqr";
import { PNG } from "pngjs";
import { chromium, webkit } from "../.exact/checkout/node_modules/playwright-core/index.mjs";

const [address, shots] = process.argv.slice(2);
const webkitRoot = process.env.WEBKIT_ROOT;

let stage = "supply a site origin";
let desktop, mobile;

async function shot(target, name, mask = []) {
  if (shots) await target.screenshot({
    path: join(shots, name + ".png"), mask, maskColor: "#102444", animations: "disabled",
  });
}

async function check() {
  const { origin, protocol, hostname } = new URL(address);
  const local = protocol === "http:" && ["127.0.0.1", "localhost", "[::1]"].includes(hostname);
  if ((protocol !== "https:" && !local) || ![origin, origin + "/"].includes(address)) throw Error();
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

  stage = "load the public landing page";
  await game.goto(origin + "/", { waitUntil: "domcontentloaded" });
  const play = game.locator("a.start").first();
  await play.waitFor();
  await game.waitForLoadState("load");
  await shot(game, "landing");

  stage = "play the public trailer and check media ranges";
  await game.locator('[data-open="cinema"]').first().click();
  await game.waitForFunction(() => {
    const video = document.querySelector("#cinema[open] video");
    return video?.currentTime > 0 && Math.abs(video.duration - 27.65) < 0.1;
  });
  await game.keyboard.press("Escape");
  await game.locator("#cinema").waitFor({ state: "hidden" });
  for (const name of ["trailer", "drift", "flight", "union", "yonge"]) {
    const media = await game.request.get(origin + "/media/" + name + ".mp4", { headers: { Range: "bytes=0-1" } });
    if (media.status() !== 206 || (await media.body()).length !== 2) throw Error();
  }

  stage = "switch multiplayer views without game access";
  await game.locator(".preview-link").click();
  await game.getByRole("radio", { name: "River" }).check();
  await game.locator(".race-stills img:visible").evaluate(img => img.decode());
  if (await game.locator(".race-stills img:visible").getAttribute("src") !== "media/driver-river.webp") throw Error();
  await shot(game.locator("#multiplayer"), "multiplayer");
  if ((await game.request.head(origin + "/app.wasm")).status() !== 403) throw Error();
  const privacy = await game.request.get(origin + "/privacy");
  if (!privacy.ok() || !(await privacy.text()).includes("365 days")) throw Error();
  const invalid = await game.request.post(origin + "/signup", {
    form: { email: "missing-domain", next: "/play/" }, headers: { Origin: origin },
  });
  if (invalid.status() !== 400 || invalid.headers()["set-cookie"]) throw Error();
  const foreign = await game.request.post(origin + "/signup", {
    form: { email: "six-smoke-test@example.invalid" }, headers: { Origin: "https://example.invalid" },
  });
  if (foreign.status() !== 403 || foreign.headers()["set-cookie"]) throw Error();

  stage = "follow Play now";
  await game.goto(origin + "/#home");
  await game.waitForFunction(() => scrollY === 0);
  await play.click();
  await game.waitForURL(origin + "/play/", { waitUntil: "domcontentloaded" });
  const form = game.locator('form[action="/signup"][method="post"]');
  if (await form.locator("[name=next]").inputValue() !== "/play/") throw Error();

  stage = "choose Yonge and Dundas on the public map";
  const start = "/play/?start=yonge";
  await game.goto(origin + "/#map", { waitUntil: "domcontentloaded" });
  await game.waitForFunction(() => Math.abs(document.querySelector("#map").getBoundingClientRect().top) < 2);
  await game.locator('button[data-scene="yonge"]').click();
  const stop = game.locator("#play-stop");
  if (await stop.evaluate(el => el.href) !== origin + start) throw Error();
  await stop.click();
  await game.waitForURL(origin + start, { waitUntil: "domcontentloaded" });

  stage = "join early access without opting in to updates";
  await form.waitFor();
  if (await form.locator("[name=next]").inputValue() !== start) throw Error();
  if (await form.locator("#updates").isChecked() || await form.evaluate(el => el.action) !== origin + "/signup") throw Error();
  await shot(game, "signup");
  await form.locator("#email").fill("six-smoke-test@example.invalid");
  const [signup] = await Promise.all([
    game.waitForResponse(r => r.url() === origin + "/signup"),
    form.getByRole("button").click(),
  ]);
  if (signup.status() !== 303 || new URL(signup.headers().location, origin).href !== origin + start) throw Error();
  const access = (await game.context().cookies(origin)).find(c => c.name.endsWith("6ix-play"));
  if (!access?.httpOnly || (!local && !access.secure) || access.value.includes("@")) throw Error();
  console.log("Public map, multiplayer preview, trailer playback, media ranges, privacy, signup and game cookie passed.");
  try {
    stage = "initialize the game interface";
    await game.locator(".connect-pad").waitFor({ timeout: 60000 });
    stage = "load Toronto";
    await game.locator(".loading").waitFor({ state: "hidden", timeout: 90000 });
  } catch {
    if (failures.size) console.error("Asset errors", [...failures].slice(0, 5));
    await shot(game, "loading-error", [game.locator("#email")]);
    throw Error();
  }
  stage = "start near Yonge and Dundas";
  await game.waitForFunction(() => {
    const [x, z] = document.querySelector('[data-testid="city-pose"]').textContent.split(",").map(Number);
    return Math.hypot(x + 1696, z + 870) < 100;
  });
  stage = "focus the game";
  await game.getByTestId("world").focus();
  await shot(game, "game");
  if (!(await game.request.head(origin + "/app.wasm")).ok()) throw Error();
  const returning = await game.request.get(origin + "/play/");
  if (!returning.ok() || (await returning.text()).includes('action="/signup"')) throw Error();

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

  stage = "pair a guest WebKit phone without signup";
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
    (await wasm.text()).includes('action="/signup"');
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
