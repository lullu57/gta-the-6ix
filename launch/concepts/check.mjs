import assert from 'node:assert/strict';
import { chromium } from '../../.exact/checkout/node_modules/playwright-core/index.mjs';

const gallery = new URL(process.env.CONCEPTS_URL || '../../.exact/launch/choices/index.html', import.meta.url);
const browser = await chromium.launch({ args: ['--enable-unsafe-swiftshader'] });
const errors = [];
const page = await browser.newPage({ viewport: { width: 1440, height: 952 } });
page.on('pageerror', error => errors.push(error.message));
page.on('requestfailed', req => {
  if (!['media', 'image'].includes(req.resourceType())) errors.push(req.url());
});
page.setDefaultTimeout(15000);

async function visit(name) {
  await page.locator('a[href="#' + name + '"]').click();
  await page.locator('iframe[src$="' + name + '.html"]').waitFor();
  const frame = page.frameLocator('iframe');
  await frame.locator({cover: '.intro', garage: '.model', map: '.city'}[name]).waitFor();
  return frame;
}

async function checkShared(frame) {
  const launch = frame.locator('main a[href][target]').first();
  const url = await launch.getAttribute('href');
  assert.equal(url, new URL(process.env.GAME_URL || 'http://127.0.0.1:8765/').href);
  for (const name of ['controls', 'credits', 'cinema']) {
    await frame.locator('[data-open=' + name + ']').click();
    const dialog = frame.locator('#' + name + '[open]');
    await dialog.waitFor();
    if (name === 'cinema') {
      const duration = await dialog.locator('video').evaluate(async film => {
        await film.play();
        film.textTracks[0].mode = 'showing';
        return film.duration;
      });
      assert(Math.abs(duration - 27.65) < .05);
      await frame.locator('#cinema track').evaluate(track => {
        if (track.readyState === 2) return;
        if (track.readyState === 3) throw Error('Caption load failed');
        return new Promise((resolve, reject) => {
          setTimeout(() => reject(Error('Timed out loading captions')), 4000);
          track.onload = () => resolve();
          track.onerror = () => reject(Error('Caption load failed'));
        });
      });
    }
    await page.keyboard.press('Escape');
    await dialog.waitFor({state:'hidden'});
  }
  await frame.locator('#cinema video').evaluate(video => {
    if (video.paused) return;
    return new Promise((resolve, reject) => {
      video.onpause = () => resolve();
      setTimeout(() => reject(Error('Trailer kept playing after close')), 3000);
    });
  });
}
async function checkCity(frame) {
  const video = frame.locator('[data-preview]');
  for (const place of ['dundas', 'harbour', 'skyline', 'bremner']) {
    const pin = frame.locator('[data-place=' + place + ']');
    await pin.click();
    assert.equal(await pin.getAttribute('aria-pressed'), 'true');
    assert.equal(await video.getAttribute('src'), 'media/' + place + '.mp4');
    await frame.locator('.toggle[aria-label="Pause preview"]').waitFor();
    await video.evaluate(clip => clip.play());
  }
  await frame.locator('.toggle').click();
  await checkShared(frame);
  assert(await video.evaluate(clip => clip.paused));
  await frame.locator('.next').click();
  assert.equal(await video.getAttribute('src'), 'media/skyline.mp4');
}

async function scroll(frame, screens) {
  await frame.locator('main').evaluate((main, count) => {
    scrollTo({top:innerHeight * count, behavior:'instant'});
    return new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(() => resolve())));
  }, screens);
}

async function checkDrive(cover) {
  await scroll(cover, .9);
  await cover.locator('.race:not([inert])').waitFor();
  await cover.locator('.hold').click();
  assert(await cover.locator('.race video').evaluate(clip => clip.paused));
  await cover.locator('.hold').click();
  for (const [offset, time, key] of [[2,0,'Sun'], [2.5,1,'Rain'], [3.1,2,'Snow'], [2.5,1,'Rain']]) {
    await scroll(cover, offset);
    const forecast = cover.locator('.forecast [aria-pressed=true]');
    assert.equal(await forecast.textContent(), key);
    const actual = await cover.locator('.weather video').evaluate(async clip => {
      if (clip.seeking) await new Promise((resolve, reject) => {
        clip.onseeked = () => resolve();
        setTimeout(() => reject(Error('Street footage did not seek')), 5000);
      });
      return Math.floor(clip.currentTime);
    });
    assert.equal(actual, time);
  }
  await scroll(cover, 4.3);
  await cover.locator('.air:not([inert])').waitFor();
  await cover.locator('.air [data-concept=map]').click();
  await page.locator('a[href="#map"][aria-current]').waitFor();
  console.log('Passed race, weather seeking in both directions and flight to map link');
}

async function checkRoute(frame) {
  for (const [index, stop] of ['bremner','skyline','dundas','harbour'].entries()) {
    await scroll(frame, index + 1);
    await frame.locator('.touring [data-place=' + stop + '][aria-pressed=true]').waitFor();
    assert.equal(await frame.locator('[data-preview]').getAttribute('src'), 'media/' + stop + '.mp4');
  }
  await scroll(frame, 5);
  assert(await frame.locator('.ticket').evaluate(t => t.getBoundingClientRect().top < innerHeight));
  await frame.locator('.end-links button').click();
  await frame.locator('main:not(.touring)').waitFor();
  console.log('Passed four scroll stops, boarding pass and return to map');
}

async function carPixels(canvas) {
  const { x, y, width, height } = await canvas.boundingBox();
  return page.screenshot({clip:{ x: x + width * 0.1, y: y + height * 0.2, width: width * 0.8, height: height * 0.65 }});
}

async function changed(canvas, before) {
  for (let i = 0; i < 10; i++) {
    const next = await carPixels(canvas);
    if (!next.equals(before)) return next;
  }
  throw new Error("The car didn't change");
}

try {
  await page.goto(gallery.href);
  const cover = await visit('cover');
  await cover.locator('.sound').click();
  await cover.locator('audio').evaluate(score => {
    if (score.paused) throw Error('Sound button did not start the score');
  });
  await checkShared(cover);
  await cover.locator('.sound').click();
  if (process.env.CHECK_GAME) {
    const game = page.context().waitForEvent('page');
    await cover.locator('.intro a').click();
    const tab = await game;
    await tab.waitForLoadState('domcontentloaded');
    console.log('Play now opened', tab.url(), await tab.title());
    assert.equal(tab.url(), await cover.locator('.intro a').getAttribute('href'));
    await tab.close();
  }
  console.log('Passed cover, sound, trailer, captions, controls and credits');
  await checkDrive(cover);
  const map = await visit('map');
  await checkCity(map);
  await checkRoute(map);
  console.log('Passed all four map stops, playback and next stop');
  await page.setViewportSize({width:393,height:852});
  await page.emulateMedia({reducedMotion:'reduce'});
  const garage = await visit('garage');
  const canvas = garage.locator('canvas[data-ready]');
  await canvas.waitFor({timeout:60000});
  const before = await carPixels(canvas);
  await garage.locator('button[aria-label="Cobalt"]').click();
  assert.equal(await garage.locator('.palette .label').textContent(), 'Cobalt');
  const painted = await changed(canvas, before);
  await canvas.press('ArrowLeft');
  const rotated = await changed(canvas, painted);
  await checkShared(garage);
  await page.emulateMedia({reducedMotion:'no-preference'});
  await scroll(garage, 1);
  await changed(canvas, rotated);
  await scroll(garage, 2);
  await garage.locator('.view').click();
  const cockpit = garage.locator('.cockpit:visible');
  await cockpit.evaluate(video => {
    if (!video.paused && video.currentTime > 0) return;
    return new Promise((resolve, reject) => {
      video.ontimeupdate = () => { if (video.currentTime > 0) resolve(); };
      setTimeout(() => reject(Error('The cockpit did not play')), 5000);
    });
  });
  assert(await garage.locator('.clip').evaluate(video => video.paused));
  await garage.locator('.view').click();
  await garage.locator('.clip:visible').waitFor();
  console.log('Passed mobile garage, paint, rotation, race and driver view');
  await page.addInitScript(() => {
    const getContext = HTMLCanvasElement.prototype.getContext;
    HTMLCanvasElement.prototype.getContext = function (type, ...options) {
      return type.startsWith('webgl') ? null : getContext.call(this, type, ...options);
    };
  });
  await page.goto(new URL('garage.html', gallery).href);
  await page.locator('.model div img').waitFor();
  assert(await page.locator('.model img').evaluate(img => img.naturalWidth > 0));
  assert(await page.locator('.palette').isHidden());
  console.log('Passed static fallback');
  assert.deepEqual(errors, []);
} finally {
  await browser.close();
}
