import assert from 'node:assert/strict';
import { join } from 'node:path';
import { chromium } from '../.exact/checkout/node_modules/playwright-core/index.mjs';

const home = 'http://127.0.0.1:' + (process.env.LAUNCH_PORT || '8790') + '/';
const browser = await chromium.launch();
const problems = [];

async function visit(width, height, mobile) {
  const page = await browser.newPage({
    viewport: { width, height }, hasTouch: mobile, isMobile: mobile,
    reducedMotion: mobile ? 'reduce' : 'no-preference',
  });
  const shot = async (name) => {
    if (process.env.SHOTS) await page.screenshot({ path: join(process.env.SHOTS, width + '-' + name + '.png') });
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
  assert.equal(await postcard.getAttribute('src'), null);
  const menuSound = page.locator('.menu .sound');
  await menuSound.click();
  await page.waitForFunction(() => document.querySelector('audio').currentTime > 0);
  await page.locator('.watch').click();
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
  if (mobile) await page.locator('.enter').tap();
  else await page.mouse.wheel(0, height);
  await page.waitForFunction(() => Math.abs(document.querySelector('#map').getBoundingClientRect().top) < 2);
  if (mobile) {
    assert.equal(await postcard.getAttribute('src'), null);
  } else {
    await page.waitForFunction(() => document.querySelector('.photo video').currentTime > .18);
    assert(await postcard.evaluate(v => !v.muted));
    await shot('drift');
    await page.locator('.tour:not(.showing)').waitFor();
    const time = await postcard.evaluate(v => v.currentTime);
    assert(time >= 3.67 && time < 5);
    await page.locator('.replay').click();
    assert(await postcard.evaluate(v => v.paused));
    await page.locator('.replay').click();
    await page.waitForFunction(t => document.querySelector('.photo video').currentTime > t + .05, time);
  }
  await page.locator('.map-menu .sound').click();
  await page.waitForTimeout(780);
  await shot('map');
  for (const id of ['union', 'yonge', 'flight', 'drift']) {
    const pin = page.locator('[data-scene=' + id + ']');
    await pin.click();
    assert.equal(await pin.getAttribute('aria-pressed'), 'true');
    const href = await page.locator('#play-stop').evaluate(el => el.href);
    assert.equal(new URL(href).searchParams.get('start'), id);
    const redirect = await page.request.get(href, { maxRedirects: 0 });
    assert.equal(redirect.status(), 302);
    assert.equal(new URL(redirect.headers().location).searchParams.get('start'), id);
    assert.equal(await page.locator('.caption h3').textContent(), (await pin.textContent()).trim());
    await page.waitForFunction(() => document.querySelector('.photo video').currentTime > .1);
    assert(await postcard.evaluate(v => v.muted));
    if (mobile) {
      assert.equal(await page.locator('.tour.showing').count(), 0);
      await page.locator('.replay').click();
    } else if (id === 'drift') await page.locator('.skip').click();
    else await page.locator('.tour:not(.showing)').waitFor();
    await page.waitForTimeout(mobile ? 0 : 760);
    const box = await page.locator('.photo').boundingBox();
    const action = await page.locator('#play-stop').boundingBox();
    assert(box.y + box.height < action.y);
    await shot('map-' + id);
  }
  await page.locator('.map-title a').click();
  await page.waitForFunction(() => window.scrollY === 0);
  await page.locator(".preview-link").click();
  assert.equal(new URL(page.url()).hash, "#multiplayer");
  await page.locator(".race-stills img:visible").evaluate(img => img.decode());
  await shot("multiplayer-ace");
  await page.getByRole("radio", { name: "River" }).check();
  await page.locator(".race-stills img:visible").evaluate(img => img.decode());
  assert.equal(await page.locator(".race-stills img:visible").getAttribute("src"), "media/driver-river.webp");
  await shot("multiplayer-river");
  await page.keyboard.press("ArrowLeft");
  assert(await page.getByRole("radio", { name: "Ace" }).isChecked());
  assert.equal(await page.locator(".race-update a").getAttribute("href"), "https://www.youtube.com/@ramimaalouf");
  await page.locator("details[open] summary").press("Enter");
  assert.equal(await page.locator("details[open]").count(), 0);
  assert.equal(await page.locator(".still img").getAttribute("src"), "media/drive.jpg");
  for (const name of ['cockpit', 'streetcar', 'fly', 'drive']) {
    await page.locator('[data-image=' + name + '] summary').click();
    await page.waitForFunction(name => {
      const img = document.querySelector('.still img');
      return img.src.endsWith(name + '.jpg') && img.complete && img.naturalWidth === 1920;
    }, name);
  }
  await page.locator('details[open] button').click();
  await page.locator('#controls').waitFor();
  await shot('controls');
  await page.locator('#controls .dismiss').click();
  await page.locator('footer button').click();
  await page.locator('#credits').waitFor();
  await shot('credits');
  await page.keyboard.press('Escape');
  if (!mobile) {
    const game = process.env.GAME_URL || 'http://127.0.0.1:8765/';
    await page.goto(home + '#home');
    await page.locator('header .start').click();
    await page.waitForURL(game, { waitUntil: 'domcontentloaded' });
    console.log('Play now reached', page.url(), await page.title());
  }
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
