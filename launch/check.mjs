import assert from 'node:assert/strict';
import { join } from 'node:path';
import { chromium } from '../.exact/checkout/node_modules/playwright-core/index.mjs';

const home = 'http://127.0.0.1:' + (process.env.LAUNCH_PORT || '8790') + '/';
const browser = await chromium.launch();
const problems = [];

async function checkParallax(page, reduced) {
  const layers = ['.poster-art > picture', '.hero h1'];
  if (!reduced) layers.push('.foreground');
  const positions = () => page.evaluate(selectors => selectors.map(
    selector => document.querySelector(selector).getBoundingClientRect().left,
  ), layers);
  const before = await positions();
  const { width, height } = page.viewportSize();
  await page.mouse.move(width * .9, height * .35);
  if (reduced) {
    await page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))));
    assert.deepEqual(await positions(), before);
  } else {
    await page.waitForFunction(({ layers, before }) => layers.every(
      (selector, i) => Math.abs(document.querySelector(selector).getBoundingClientRect().left - before[i]) > .5,
    ), { layers, before });
  }
}

async function checkStillMap(page) {
  await page.waitForFunction(() => Math.abs(document.querySelector('#map').getBoundingClientRect().top) < 2);
  await page.locator('#play-stop').click({ trial: true });
  assert.equal(await page.locator('.tour.showing').count(), 0);
  assert.equal(await page.locator('.photo video').getAttribute('src'), null);
  assert.equal(await page.locator('[data-scene=yonge]').getAttribute('aria-pressed'), 'true');
}

async function checkPhoto(page, name, shot) {
  const frame = page.locator('.still');
  await page.waitForFunction(name => {
    const img = document.querySelector('.still img');
    return img.currentSrc.endsWith('/' + name + '.jpg') && img.complete && img.naturalWidth === 1920;
  }, name);
  await frame.evaluate(el => el.scrollIntoView({ block: 'center', behavior: 'instant' }));
  // a decoded image can still be clipped by its frame after the reveal starts.
  const visible = await frame.evaluate(async el => {
    const img = el.querySelector('img');
    await img.decode();
    await new Promise(resolve => requestAnimationFrame(resolve));
    await Promise.all(img.getAnimations().map(a => a.finished));
    const { x, y, width, height } = el.getBoundingClientRect();
    return width > 240 && height > width / 2 &&
      document.elementFromPoint(x + width / 2, y + height / 2) === img;
  });
  assert(visible, name + ' should fill the photo frame');
  await shot('explore-' + name);
}

async function checkClaim(page, shot) {
  const requests = [];
  await page.route(home + 'api/username/check', route => {
    const request = route.request();
    const { username } = request.postDataJSON();
    requests.push([request.method(), username]);
    return route.fulfill({ json: { username, available: username !== 'River' } });
  });
  await page.route(home + 'account/', route => route.fulfill({ contentType: 'text/html', body: '<title>Account</title>' }));
  await page.goto(home + '#claim');
  const open = page.getByRole('button', { name: 'Claim your username' });
  assert.equal(await page.locator('.actions > :first-child').innerText(), 'Play now');
  const field = page.getByRole('textbox', { name: 'Username' });
  const button = page.locator('#username form button');
  await field.waitFor();
  await page.keyboard.press('Escape');
  await page.waitForURL(home);
  await open.click();
  assert.equal(await page.locator('#claim-title').innerText(), 'Claim your username');
  assert(await field.evaluate(input => input === document.activeElement));
  await shot('username');
  await field.fill('a!');
  await field.press('Enter');
  assert.equal(await field.getAttribute('aria-invalid'), 'true');
  await field.fill('River');
  await button.click();
  await page.locator('#claim-status[data-state=error]').waitFor();
  assert.match(await page.locator('#claim-status').textContent(), /taken/);
  await shot('username-taken');
  await field.fill(' @King_6 ');
  await field.press('Enter');
  await page.locator('#claim-status[data-state=available]').waitFor();
  assert.equal(page.url(), home);
  assert(await button.evaluate(submit => submit === document.activeElement));
  assert.equal(await field.inputValue(), 'King_6');
  await shot('username-available');
  await field.fill('Ace');
  assert.equal((await button.textContent()).trim(), 'Check availability');
  await button.click();
  await page.getByRole('button', { name: 'Continue' }).click();
  await page.waitForURL(home + 'account/#claim=Ace');
  assert.deepEqual(requests, [['POST', 'River'], ['POST', 'King_6'], ['POST', 'Ace']]);
}

async function visit(width, height, mobile) {
  const page = await browser.newPage({
    viewport: { width, height }, hasTouch: mobile, isMobile: mobile,
    reducedMotion: mobile ? 'reduce' : 'no-preference',
  });
  const shot = async (name) => {
    if (process.env.SHOTS) await page.screenshot({
      path: join(process.env.SHOTS, width + '-' + name + '.png'), animations: 'disabled',
    });
  };
  page.on('pageerror', error => problems.push(error.message));
  page.on('response', response => {
    if (response.status() >= 400) problems.push(response.status() + ' ' + response.url());
  });
  page.setDefaultTimeout(8000);
  await page.goto(home);
  await page.evaluate(() => document.fonts.ready);
  const geometry = await page.evaluate(() => {
    const hero = document.querySelector('.hero').getBoundingClientRect();
    return [hero.top, hero.height, document.documentElement.scrollWidth];
  });
  assert.deepEqual(geometry, [0, height, width]);
  assert.equal(await page.locator('audio').evaluate(audio => audio.paused), true);
  await shot('cover');
  const postcard = page.locator('.photo video');
  const action = page.locator('#play-stop');
  assert.equal(await postcard.getAttribute('src'), null);
  if (!mobile) await checkParallax(page, false);
  const menuSound = page.locator('.menu .sound');
  await menuSound.click();
  await page.waitForFunction(() => document.querySelector('audio').currentTime > 0);
  await page.locator('.intro .watch').click();
  await page.waitForFunction(() => document.querySelector('#cinema video').currentTime > .1);
  assert(await page.evaluate(() => document.querySelector('audio').paused && document.querySelector('.photo video').paused));
  const duration = await page.locator('#cinema video').evaluate(video => {
    video.textTracks[0].mode = 'showing';
    video.currentTime = 10.4;
    return video.duration;
  });
  assert(Math.abs(duration - 27.65) < .05);
  await page.waitForFunction(() => {
    const v = document.querySelector('#cinema video');
    return v.currentTime > 10.45 && !v.seeking && v.textTracks[0].activeCues?.length;
  });
  await shot('trailer');
  if (mobile) await page.locator('#cinema .dismiss').tap();
  else await page.keyboard.press('Escape');
  await page.waitForFunction(() => !document.querySelector('audio').paused && document.querySelector('.photo video').paused);
  assert(await page.locator('#cinema video').evaluate(v => v.paused && v.currentTime === 0));
  if (mobile) {
    await page.locator('.enter').tap();
    await checkStillMap(page);
  } else {
    await page.mouse.wheel(0, height);
    await page.waitForFunction(() => Math.abs(document.querySelector('#map').getBoundingClientRect().top) < 2);
    await page.waitForFunction(() => document.querySelector('.photo video').currentTime > .18);
    assert(await postcard.evaluate(v => v.currentSrc.endsWith('/yonge.mp4') && !v.muted));
    const full = await postcard.boundingBox();
    assert(full.width >= width * .98 && full.height >= height * .98);
    await shot('yonge');
    await page.waitForFunction(() => !document.querySelector('.tour.showing'));
    const time = await postcard.evaluate(v => v.currentTime);
    assert(time >= 1.65 && time < 2.4, 'Yonge pullback at ' + time);
  }
  await page.locator('.map-menu .sound').click();
  await page.locator('.replay').click({ trial: true });
  await shot('map');

  // switch again before the previous preview can finish.
  for (const id of ['drift', 'flight', 'yonge']) {
    await page.locator('[data-scene=' + id + ']').click();
    assert.equal(await page.locator('.atlas').evaluate(el => el.inert), false);
    assert.equal(await page.locator('.tour.showing').count(), 0);
  }
  await page.waitForFunction(() => document.querySelector('.photo video').currentTime > .1);
  assert(await postcard.evaluate(v => v.currentSrc.endsWith('/yonge.mp4')));

  for (const id of ['union', 'yonge', 'flight', 'drift']) {
    const pin = page.locator('[data-scene=' + id + ']');
    await pin.click();
    assert.equal(await pin.getAttribute('aria-pressed'), 'true');
    assert.equal(await page.locator('.tour.showing').count(), 0);
    const href = await action.evaluate(el => el.href);
    assert.equal(new URL(href).search, '?start=' + id);
    // check the target without scrolling the map out of view during the hover transition.
    assert(await action.evaluate(el => {
      const { x, y, width, height } = el.getBoundingClientRect();
      return el.contains(document.elementFromPoint(x + width / 2, y + height / 2));
    }));
    const redirect = await page.request.get(href, { maxRedirects: 0 });
    assert.equal(redirect.status(), 302);
    assert.equal(new URL(redirect.headers().location).searchParams.get('start'), id);
    assert.equal(await page.locator('.caption h3').textContent(), (await pin.textContent()).trim());
    await page.waitForFunction(() => document.querySelector('.photo video').currentTime > .1);
    assert(await postcard.evaluate((v, name) => v.muted && !v.paused && v.currentSrc.endsWith('/' + name + '.mp4'), id), 'playing ' + id);
    const box = await page.locator('.photo').boundingBox();
    assert(box.y + box.height < (await action.boundingBox()).y);
    await shot('map-' + id);
    if (id === 'flight') {
      await page.locator('.expand').click();
      await page.waitForFunction(() => {
        const v = document.querySelector('#scene-view[open] video');
        return v?.currentTime > .1 && !v.paused && v.currentSrc.endsWith('/flight.mp4');
      });
      assert.equal(await page.locator('#scene-view .start').evaluate(el => el.href), href);
      await shot('expanded');
      await page.keyboard.press('Escape');
      await page.locator('#scene-view').waitFor({ state: 'hidden' });
      assert.equal(await action.evaluate(el => el.href), href);
      assert.equal(await pin.getAttribute('aria-pressed'), 'true');
      assert(await postcard.evaluate(v => v.currentSrc.endsWith('/flight.mp4')));
    }
  }
  await page.locator('.replay').click();
  assert(await postcard.evaluate(v => v.paused));
  const pausedAt = await postcard.evaluate(v => v.currentTime);
  await page.locator('.replay').click();
  await page.waitForFunction(t => document.querySelector('.photo video').currentTime > t + .05, pausedAt);
  await page.locator('.map-title a').click();
  await page.waitForFunction(() => window.scrollY === 0);
  await page.locator(".preview-link").click();
  assert.equal(new URL(page.url()).hash, "#multiplayer");
  await page.waitForFunction(() => Math.abs(document.querySelector("#multiplayer").getBoundingClientRect().top) < 2);
  await page.locator("#multiplayer img").evaluateAll(images => Promise.all(images.map(img => img.decode())));
  const still = page.locator(".race-stills img:visible");
  assert.equal(await still.getAttribute("src"), "media/driver-ace.webp");
  await shot("multiplayer-ace");
  await page.getByRole("radio", { name: "River" }).check();
  await page.locator(".race-stills img:first-child").waitFor({ state: "hidden" });
  assert.equal(await still.getAttribute("src"), "media/driver-river.webp");
  await shot("multiplayer-river");
  await page.keyboard.press("ArrowLeft");
  assert(await page.getByRole("radio", { name: "Ace" }).isChecked());
  await page.locator(".race-stills img:last-child").waitFor({ state: "hidden" });
  assert.equal(await still.getAttribute("src"), "media/driver-ace.webp");
  await page.locator(".race-update .watch").click();
  await page.waitForFunction(() => document.querySelector("#cinema[open] video")?.currentTime > .1);
  await page.locator("#cinema .dismiss").click();
  await page.locator("#cinema").waitFor({ state: "hidden" });
  for (const selector of ['header .start', '.race-update a', '.last .start', '#controls .start']) {
    const link = page.locator(selector);
    assert.equal((await link.textContent()).trim(), 'Play now');
    assert.equal(await link.evaluate(el => el.href), home + 'play/');
  }
  await checkPhoto(page, 'drive', shot);
  await page.locator("details[open] summary").press("Enter");
  assert.equal(await page.locator("details[open]").count(), 0);
  assert.equal(await page.locator(".still img").getAttribute("src"), "media/drive.jpg");
  for (const name of ['cockpit', 'streetcar', 'fly', 'drive']) {
    await page.locator('[data-image=' + name + '] summary').click();
    await checkPhoto(page, name, shot);
  }
  await page.locator('details[open] button').click();
  await page.locator('#controls').waitFor();
  await shot('controls');
  await page.locator('#controls .dismiss').click();
  await page.evaluate(() => window.scrollTo({ top: document.body.scrollHeight, behavior: 'instant' }));
  await page.locator('.night-drive').evaluate(img => img.decode());
  assert(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
  await shot('closing');
  await page.locator('.last [data-open="controls"]').click();
  await page.locator('#controls[open] .dismiss').click();
  const repo = 'https://github.com/rami-maalouf/open-city-streets';
  assert.equal(await page.locator('footer .source').getAttribute('href'), repo);
  await page.locator('footer button').click();
  await page.locator('#credits').waitFor();
  for (const path of ['', '/blob/main/LICENSE', '/blob/main/NOTICES.md', '#data-and-assets']) {
    assert.equal(await page.locator('#credits a[href="' + repo + path + '"]').count(), 1);
  }
  await shot('credits');
  await page.keyboard.press('Escape');
  await page.locator('footer .back').click();
  await page.waitForFunction(() => scrollY === 0);
  if (!mobile) {
    const game = process.env.GAME_URL || 'http://127.0.0.1:8765/';
    await page.goto('about:blank');
    await page.goto(home);
    await page.locator('.enter').click();
    await page.locator('.skip').click();
    assert.equal(await page.locator('.tour.showing').count(), 0);
    assert.equal(new URL(page.url()).hash, '#map');
    await page.reload();
    await checkStillMap(page);
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await page.goto(home + '#home');
    await page.waitForFunction(() => window.scrollY === 0);
    await checkParallax(page, true);
    await page.locator('header .start').click();
    await page.waitForURL(game, { waitUntil: 'domcontentloaded' });
    console.log('Play now reached', page.url(), await page.title());
  }
  await checkClaim(page, shot);
  await page.close();
  console.log('Passed', width, height);
}

try {
  await visit(1440, 900, false);
  await visit(393, 852, true);
  assert.deepEqual(problems, []);
} finally {
  await browser.close();
}
