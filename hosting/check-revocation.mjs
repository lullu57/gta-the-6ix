// run serially against the two local workers and simulated mailbox in ocs/readme.md.
import assert from "node:assert/strict";
import { chromium } from "../.exact/checkout/node_modules/playwright-core/index.mjs";
import { expectSignIn, isLocal, signInLocally } from "./check-login.mjs";
import { sharedPath } from "./shared-store.js";

export async function checkRevocation(browser, hub = "http://localhost:9192", game = "http://127.0.0.1:9190") {
  assert([hub, game].every(url => isLocal(url) && new URL(url).origin === url), "local origins required");
  const context = await browser.newContext({ serviceWorkers: "block" });
  context.setDefaultTimeout(15000);
  let step = "open the local account";
  try {
    await context.route("**/*", route => [hub, game].includes(new URL(route.request().url()).origin)
      ? route.continue() : route.abort());
    const account = await context.newPage();
    const profile = async () => {
      const response = await context.request.get(hub + "/api/player", { maxRedirects: 0 });
      assert.equal(response.status(), 200);
      assert.match(response.headers()["cache-control"], /no-store/);
      return (await response.json()).player;
    };
    assert.equal(await profile(), null);
    const link = await context.request.get(hub + "/toronto", { maxRedirects: 0 });
    assert.equal(link.status(), 302);
    assert.equal(link.headers().location, game + "/account/?next=%2Fplay%2F");
    await account.goto(link.headers().location);
    step = "sign in and verify the linked profile";
    await signInLocally(account);
    const driver = await profile();
    assert(driver?.number > 0);
    assert.equal(await account.locator("#founder-number").textContent(), "#" + String(driver.number).padStart(4, "0"));

    // acquire the real game grant without starting the renderer or its flight feed.
    step = "launch Toronto and read private assets";
    const launch = await context.request.get(game + "/play/?online=1", { maxRedirects: 0 });
    assert.equal(launch.status(), 200);
    assert((await launch.text()).includes(`name="six-driver-number" content="${driver.number}"`));
    const head = path => context.request.head(game + path, { maxRedirects: 0 });
    const alias = await head("/deck/three.js");
    assert.equal(alias.status(), 307);
    const shared = alias.headers().location;
    assert(sharedPath.test(shared));
    const assets = ["/app.wasm", "/worlds/calgary/app.wasm", "/deck/scenery/index.json", shared];
    for (const path of assets) assert.equal((await head(path)).status(), 200);

    // keep the socket in a separate same-origin tab so navigation cannot close it.
    step = "join the drive with the linked driver";
    const drive = await context.newPage();
    await drive.goto(game + "/privacy");
    assert.equal(new URL(drive.url()).origin, game);
    const seat = await drive.evaluateHandle(() => {
      const socket = new WebSocket("ws://" + location.host + "/drive");
      const state = { socket };
      socket.onmessage = ({ data }) => {
        const packet = JSON.parse(data);
        if (packet.type === "welcome") state.driver = packet.players.find(player => player.id === packet.me);
        if (packet.type === "closed") state.code = packet.code;
      };
      return state;
    });
    await drive.waitForFunction(state => state.driver, seat);
    assert.equal(await seat.evaluate(state => state.driver.number), driver.number);
    assert(await seat.evaluate(state => state.socket.readyState === WebSocket.OPEN));

    step = "sign out and confirm the live seat was revoked";
    await account.locator("#signout").click();
    await expectSignIn(account);
    await drive.waitForFunction(state => state.socket.readyState === WebSocket.CLOSED, seat, { polling: 100 });
    assert.equal(await seat.evaluate(state => state.code), 4001);
    step = "verify sign-out across the hub, game and shared assets";
    assert.equal(await profile(), null);
    for (const path of assets) assert.equal((await head(path)).status(), 403);
    await account.goto(game + "/play/?online=1");
    await expectSignIn(account);
    console.log("sign-out revoked the hub profile, live drive, game entry and private assets");
  } catch (error) {
    // browser diagnostics may contain simulated codes and session data.
    throw Error("failed to " + step + " (" + error.name + ")");
  } finally {
    await context.close();
  }
}

if (import.meta.main) {
  const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_EXECUTABLE_PATH });
  try {
    await checkRevocation(browser, ...process.argv.slice(2));
  } finally {
    await browser.close();
  }
}
