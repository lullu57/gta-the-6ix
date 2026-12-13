import { parallax } from './parallax.js';
import { setupCities } from './cities.js';

const select = (selector) => document.querySelector(selector);
// old beta bookmarks carried an invitation in the fragment. it is no longer used.
if (location.hash.startsWith('#access=')) history.replaceState(null, '', location.pathname + location.search);
const reduced = matchMedia('(prefers-reduced-motion: reduce)');
const sounds = document.querySelectorAll('.sound');
const ambience = select('audio');
const cinema = select('#cinema');
const trailer = select('#cinema video');
const hero = select('.hero');
const tour = select('.tour');
const atlas = select('.atlas');
const clip = select('.photo video');
const pins = [...document.querySelectorAll('[data-scene]')];
const launch = select('#play-stop');
const replay = select('.replay');
const expand = select('.expand');
const viewer = select('#scene-view');
const photo = select('.photo');
const tools = select('.film-tools');
const skip = select('.skip');
const error = select('.unavailable');
const startURL = new URL(launch.href);
const auto = () => !reduced.matches && !navigator.connection?.saveData;
let audible = false;
let playing = false;
let active = pins.find(pin => pin.getAttribute('aria-pressed') === 'true');
let firstVisit = auto() && (!location.hash || location.hash === '#home') && scrollY === 0;
let frame;
let timeout;

function setSound(on) {
  audible = on;
  for (const button of sounds) {
    button.setAttribute('aria-pressed', String(on));
    button.lastElementChild.textContent = on ? 'Sound on' : 'Sound off';
  }
  syncMedia();
}

function syncMedia() {
  if (viewer.open) {
    ambience.pause();
    if (document.hidden) clip.pause();
    return;
  }
  const visible = !document.hidden && !select('dialog[open]');
  if (visible && audible && !playing) {
    ambience.play().catch(err => {
      if (err.name !== 'AbortError' && audible) setSound(false);
    });
  } else ambience.pause();
  clip.muted = !audible;
  if (visible && playing) {
    clip.play().catch(err => {
      if (err.name === 'AbortError' || !playing) return;
      if (err.name === 'NotAllowedError' && audible) setSound(false);
      else finish(err.name !== 'NotAllowedError');
    });
  } else clip.pause();
}

for (const button of sounds) button.onclick = () => setSound(!audible);
document.addEventListener('visibilitychange', () => {
  if (document.hidden) trailer.pause();
  syncMedia();
});
window.addEventListener('pageshow', syncMedia);

// use the video clock for the cut so that buffering cannot put the map ahead of the cars.
function revealMap() {
  if (!tour.classList.contains('showing')) return;
  const refocus = tools.contains(document.activeElement);
  tour.classList.remove('showing');
  atlas.inert = false;
  tools.hidden = true;
  replay.disabled = expand.disabled = false;
  clearTimeout(timeout);
  if (refocus) active.focus({preventScroll:true});
}

function trackShot() {
  cancelAnimationFrame(frame);
  if (!playing || clip.paused || !tour.classList.contains('showing')) return;
  const cut = clip.duration - .86;
  if (clip.currentTime >= cut) revealMap();
  else frame = requestAnimationFrame(trackShot);
}

function finish(failed = false) {
  clearTimeout(timeout);
  cancelAnimationFrame(frame);
  playing = false;
  revealMap();
  error.hidden = !failed;
  replay.setAttribute('aria-label', 'Replay scene');
  replay.querySelector('use').setAttribute('href', '#play');
  syncMedia();
}

function selectScene(pin) {
  const id = pin.dataset.scene;
  firstVisit = false;
  active = pin;
  for (const item of pins) item.setAttribute('aria-pressed', String(pin === item));
  select('.caption h3').textContent = pin.textContent.trim();
  startURL.searchParams.set('start', id);
  launch.href = startURL.href;
  launch.querySelector('span').textContent = pin.dataset.action;
  clip.setAttribute('aria-label', pin.textContent.trim() + ' cinematic');
  if (clip.getAttribute('src') !== 'media/' + id + '.mp4' || clip.error) {
    clip.poster = 'media/' + id + '.webp';
    clip.src = 'media/' + id + '.mp4';
  } else clip.currentTime = 0;
  error.hidden = true;
}

function playScene(pin, opening = false) {
  selectScene(pin);
  playing = true;
  if (opening) {
    // even a stalled request should leave the landmarks reachable.
    timeout = setTimeout(revealMap, 6000);
    tour.classList.add('showing');
    tools.hidden = false;
    atlas.inert = true;
    replay.disabled = expand.disabled = true;
  }
  replay.setAttribute('aria-label', 'Pause scene');
  replay.querySelector('use').setAttribute('href', '#pause');
  syncMedia();
}

clip.addEventListener('playing', trackShot);
clip.addEventListener('ended', () => { if (!viewer.open) finish(); });
clip.addEventListener('error', () => {
  if (viewer.open) viewer.close();
  finish(true);
});
skip.onclick = () => {
  finish();
  clip.currentTime = 0;
};
replay.onclick = clip.onclick = () => {
  if (firstVisit) return;
  if (!tools.hidden) {
    revealMap();
  } else if (playing) {
    finish();
    replay.setAttribute('aria-label', 'Resume scene');
  } else if (clip.currentTime && !clip.ended && !clip.error) {
    playing = true;
    replay.setAttribute('aria-label', 'Pause scene');
    replay.querySelector('use').setAttribute('href', '#pause');
    syncMedia();
  } else playScene(active);
};
for (const pin of pins) pin.onclick = () => playScene(pin);

// move the same decoder into the dialog so the picture, time and mute state carry over.
expand.onclick = () => {
  if (!clip.src || clip.error || clip.ended) selectScene(active);
  const action = viewer.querySelector('a');
  action.href = launch.href;
  action.querySelector('span').textContent = launch.querySelector('span').textContent;
  select('#scene-title').textContent = select('.caption h3').textContent;
  viewer.insertBefore(clip, action);
  viewer.showModal();
  clip.controls = true;
  syncMedia();
  clip.play().catch(() => clip.focus());
};
viewer.addEventListener('close', () => {
  playing = !clip.ended && !clip.paused && !clip.error;
  clip.controls = false;
  photo.prepend(clip);
  if (!playing) finish(Boolean(clip.error));
  else {
    replay.setAttribute('aria-label', 'Pause scene');
    replay.querySelector('use').setAttribute('href', '#pause');
  }
});
reduced.addEventListener('change', () => {
  firstVisit = false;
  finish();
});

// the cover is sticky. the map scrolls over it without intercepting wheel or touch input.
function prepare() {
  tour.classList.add('immediate');
  tour.classList.toggle('showing', firstVisit);
  atlas.inert = firstVisit;
  replay.disabled = expand.disabled = firstVisit;
  requestAnimationFrame(() => requestAnimationFrame(() => tour.classList.remove('immediate')));
}
prepare();
new IntersectionObserver(([entry]) => {
  const ratio = entry.intersectionRatio;
  hero.inert = ratio > .77 || entry.boundingClientRect.top < 0;
  if (ratio >= .55 && firstVisit) {
    if (location.hash && location.hash !== '#map' && location.hash !== '#home') {
      firstVisit = false;
      prepare();
    } else playScene(active, true);
  }
  if (ratio < .15 && playing && !viewer.open) finish();
}, {threshold:[0, .15, .55, .78, 1]}).observe(tour);

// pan the skyline, car and lettering with different depths. keep the hit targets fixed.
const skyline = hero.querySelector('picture');
const foreground = hero.querySelector('.foreground');
const title = hero.querySelector('h1');
const tagline = hero.querySelector('.intro p');
const artwork = skyline.cloneNode(true);
artwork.querySelector('img').alt = '';
foreground.prepend(artwork);

parallax(hero, (x, y, progress) => {
  const front = progress * (2 - progress);
  skyline.style.transform = `translate3d(${x * -.98}%,${y * -.7 - progress * 11}%,0) scale(${1.026 + progress * .085})`;
  foreground.style.transform = `translate3d(${x * -1.9 - front * 3.5}%,${y * -1.24 - front * 17}%,0) scale(${1.043 + front * .12})`;
  title.style.transform = `perspective(1000px) translate3d(${x * 3.7}%,${y * 3.3 - front * 27}%,0) rotateY(${x * 4}deg) rotateX(${y * -3}deg)`;
  tagline.style.transform = `translate3d(${x * 1.1}%,${y * 3 - front * 40}%,0)`;
}, () => {
  for (const plane of [skyline, foreground, title, tagline]) plane.style.removeProperty('transform');
});

for (const item of document.querySelectorAll('.activities details')) {
  item.addEventListener('toggle', () => {
    if (!item.open) return;
    const image = select('.still img');
    // on a narrow screen a lower row can be in view while its photo is above the viewport.
    const summary = item.querySelector('summary').getBoundingClientRect();
    if (summary.top < innerHeight && summary.bottom > 0 && image.getBoundingClientRect().top < 0) {
      image.closest('.still').scrollIntoView({ block: 'nearest' });
    }
    image.classList.remove('revealed');
    image.alt = item.dataset.alt;
    image.src = 'media/' + item.dataset.image + '.jpg';
    image.decode().then(() => {
      if (item.open) image.classList.add('revealed');
    }).catch(() => {});
  });
}

for (const button of document.querySelectorAll('[data-open]')) {
  button.addEventListener('click', () => {
    const dialog = document.getElementById(button.dataset.open);
    dialog.showModal();
    dialog.scrollTop = 0;
    syncMedia();
    if (dialog === cinema) {
      trailer.play().catch(() => {
        // native controls remain available if the browser requires another gesture
        trailer.focus();
      });
    }
  });
}

for (const dialog of document.querySelectorAll('dialog')) {
  dialog.querySelector('.dismiss').addEventListener('click', () => dialog.close());
  dialog.addEventListener('click', (event) => {
    if (event.target !== dialog) return;
    const bounds = dialog.getBoundingClientRect();
    if (event.clientX < bounds.left || event.clientX > bounds.right ||
        event.clientY < bounds.top || event.clientY > bounds.bottom) dialog.close();
  });
  dialog.addEventListener('close', () => {
    if (dialog === cinema) {
      trailer.pause();
      trailer.currentTime = 0;
    }
    syncMedia();
  });
}

setupCities(syncMedia);

const claim = select('#username');
const handle = select('#handle');
const submit = claim.querySelector('form button');
const submitLabel = submit.querySelector('span');
const checkLabel = submitLabel.textContent;
const status = select('#claim-status');
const rules = status.textContent;
const validName = /^[A-Za-z0-9_]{3,16}$/;
let checking;
let available = '';

function resetCheck() {
  if (!checking && !status.dataset.state) return;
  checking?.abort();
  checking = null;
  available = '';
  submit.disabled = false;
  submitLabel.textContent = checkLabel;
  handle.removeAttribute('aria-invalid');
  status.textContent = rules;
  delete status.dataset.state;
}

function unavailable(message, invalid = false) {
  status.dataset.state = 'error';
  status.textContent = message;
  if (invalid) {
    handle.setAttribute('aria-invalid', 'true');
    handle.focus();
  }
}

handle.addEventListener('input', resetCheck);
claim.addEventListener('close', () => {
  resetCheck();
  if (location.hash === '#claim') history.replaceState(null, '', location.pathname + location.search);
});
function openClaimLink() {
  if (location.hash !== '#claim' || claim.open) return;
  scrollTo({ top: 0, behavior: 'instant' });
  select('[data-open="username"]').click();
}
addEventListener('hashchange', openClaimLink);
openClaimLink();
claim.querySelector('form').addEventListener('submit', async event => {
  event.preventDefault();
  if (checking) return;
  const name = handle.value.trim().replace(/^@/, '');
  if (available && available === name) {
    location.assign('/account/#claim=' + encodeURIComponent(name));
    return;
  }
  if (!validName.test(name)) {
    unavailable('Enter 3 to 16 letters (A-Z), numbers or underscores.', true);
    return;
  }
  resetCheck();
  handle.value = name;
  const request = new AbortController();
  checking = request;
  const timer = setTimeout(() => request.abort(), 10000);
  submit.disabled = true;
  submitLabel.textContent = 'Checking…';
  try {
    const response = await fetch('/api/username/check', {
      method: 'POST', redirect: 'error', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ username: name }), signal: request.signal,
    });
    const result = response.ok ? await response.json() : null;
    if (checking !== request || !claim.open) return;
    if (response.status === 404 || response.status === 405) {
      // standalone previews have no account service. keep drafts on this device.
      const link = document.createElement('a');
      link.href = 'https://playthe6ix.com/#claim';
      link.textContent = 'Claim on playthe6ix.com';
      status.dataset.state = 'preview';
      status.replaceChildren('Preview only. ', link);
      return;
    }
    if (response.status === 429) return unavailable('Too many checks. Try again in a minute.');
    if (response.status === 400) return unavailable('Try a different username.', true);
    if (result?.available === false) return unavailable('That name is taken or reserved. Try another.', true);
    if (result?.available !== true || result.username !== name) {
      throw new Error('unexpected availability response');
    }
    available = result.username;
    status.dataset.state = 'available';
    status.textContent = 'It’s available. Sign in to claim it.';
  } catch {
    if (checking === request) unavailable('Couldn’t check right now. Try again shortly.');
  } finally {
    clearTimeout(timer);
    if (checking === request) {
      checking = null;
      submit.disabled = false;
      submitLabel.textContent = available ? 'Continue' : checkLabel;
      if (available && [handle, claim, document.body].includes(document.activeElement)) submit.focus();
    }
  }
});
