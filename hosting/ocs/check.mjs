// bun hosting/ocs/check.mjs [site-origin] [screenshot-directory]
import assert from "node:assert/strict";
import { mkdir } from "node:fs/promises";
import { join } from "node:path";
import { chromium, webkit } from "../../.exact/checkout/node_modules/playwright-core/index.mjs";

const local = "http://127.0.0.1:9182";
const [address = local, shots] = process.argv.slice(2);
const origin = new URL(address).origin;
if (shots) await mkdir(shots, { recursive: true });

async function check(browser, device, width, height) {
  const mobile = device === "phone";
  const page = await browser.newPage({
    viewport: { width, height }, isMobile: mobile, hasTouch: mobile, serviceWorkers: "block",
  });
  page.setDefaultTimeout(10000);
  const email = "ocs-" + device + "@example.org";
  const problems = [];
  const submissions = [];
  page.on("pageerror", error => problems.push(error.message));
  page.on("response", response => {
    if (response.status() >= 400 && ["document", "script", "stylesheet", "font", "image"].includes(response.request().resourceType())) {
      problems.push(response.status() + " " + response.url());
    }
  });

  // allow real writes only to the local test worker, with no redirect hops.
  await page.context().route("**/*", async route => {
    const request = route.request();
    if (["GET", "HEAD"].includes(request.method())) return route.continue();
    const api = new URL(page.url()).origin + "/api/cities";
    if (request.method() !== "POST" || request.url() !== api || !request.headers()["content-type"]?.startsWith("application/json")) {
      problems.push("blocked unexpected " + request.method() + " " + request.url());
      return route.abort();
    }
    const body = request.postDataJSON();
    submissions.push(body);
    if (origin !== local || api !== local + "/api/cities") return route.fulfill({ status: 204 });
    if (body.email !== email || body.city !== "Calgary" || body.consent !== true || body.website !== "") {
      problems.push("blocked invalid local submission");
      return route.abort();
    }
    const response = await route.fetch({ maxRedirects: 0 });
    if (response.status() !== 204) problems.push("waitlist returned " + response.status());
    return route.fulfill({ status: response.status() === 204 ? 204 : 503 });
  });

  async function inspect(state, capture = true) {
    const overflow = await page.evaluate(async () => {
      await document.fonts.ready;
      return [document.documentElement, ...document.querySelectorAll("dialog[open]")]
        .filter(el => el.scrollWidth > el.clientWidth || el.scrollWidth > innerWidth)
        .map(el => [el.id || el.tagName, el.scrollWidth, el.clientWidth]);
    });
    assert.deepEqual(overflow, [], device + " " + state + " overflows horizontally");
    assert.deepEqual(problems, []);
    if (shots && capture) await page.screenshot({
      path: join(shots, device + "-" + state + ".png"), animations: "disabled",
    });
  }

  const dialog = page.locator("#city-waitlist");
  const form = dialog.locator("form");
  const submit = form.locator('button[type="submit"]');
  const consent = form.locator('[name="consent"]');
  async function expectCity(hash, value) {
    await form.waitFor();
    assert.equal(new URL(page.url()).hash, hash);
    assert.equal(await form.locator('[name="destination"]:checked').inputValue(), value);
  }
  async function invalid(field) {
    await submit.click();
    assert.equal(await form.locator('[name="' + field + '"]').getAttribute("aria-invalid"), "true");
    assert.match(await form.locator(".city-error").innerText(), /\S/);
  }
  async function dismiss(target) {
    await page.keyboard.press("Escape");
    await target.waitFor({ state: "hidden" });
  }

  await page.goto(origin);
  await page.evaluate(() => Promise.all([...document.images].map(image => image.decode())));
  const lighting = page.locator("#lighting");
  assert.equal(await lighting.getAttribute("aria-pressed"), "false");
  assert.equal(await page.locator(".night").evaluate(img => getComputedStyle(img).opacity), "0");
  await inspect("home");
  await lighting.click();
  assert.equal(await lighting.getAttribute("aria-pressed"), "true");
  await inspect("night");
  await lighting.click();
  assert.equal(await lighting.getAttribute("aria-pressed"), "false");

  await page.locator("#watch").click();
  await page.locator("#trailer[open]").waitFor();
  assert.equal(await page.locator("#trailer video").count(), 1);
  await inspect("trailer", false);
  await dismiss(page.locator("#trailer"));

  for (const duplicate of [false, true]) {
    await page.locator('.destinations a[href="#calgary"]').click();
    await expectCity("#calgary", "Calgary");
    assert.equal(await consent.isChecked(), false);
    if (!duplicate) {
      await inspect("city");
      await invalid("email");
    }
    await form.locator('[name="email"]').fill(email);
    if (!duplicate) {
      await invalid("consent");
      assert.equal(submissions.length, 0);
      await inspect("error");
    }
    await consent.check();
    await submit.click();
    const success = dialog.locator(".city-success");
    await success.waitFor();
    assert.match(await success.textContent(), /Calgary/);
    assert.equal(await form.isVisible(), false);
    if (!duplicate) await inspect("success");
    await dismiss(dialog);
  }

  await page.locator('.request[href="#request"]').click();
  await expectCity("#request", "other");
  await form.locator('[name="city"]').waitFor();
  await invalid("city");
  await inspect("custom", false);
  await dismiss(dialog);

  await page.goto(origin + "/beirut");
  await expectCity("#beirut", "Beirut");
  await inspect("beirut", false);
  const expected = { city: "Calgary", email, consent: true, website: "" };
  assert.deepEqual(submissions, [expected, expected]);
  await page.close();
  console.log(device + " passed with " + (origin === local ? "local" : "simulated") + " submissions");
}

const browser = await (process.env.BROWSER === "webkit" ? webkit : chromium).launch();
try {
  await check(browser, "desktop", 1440, 900);
  await check(browser, "phone", 390, 844);
} finally {
  await browser.close();
}
