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

let x = 0, y = 0, aimX = 0, aimY = 0;
let motionFrame = 0;
let lastTime = 0;
function moveCover(now) {
  motionFrame = 0;
  const progress = Math.max(0, Math.min(1, scrollY / hero.offsetHeight));
  if (!auto() || progress >= 1 || document.hidden) {
    x = y = aimX = aimY = 0;
    for (const plane of [skyline, foreground, title, tagline]) plane.style.removeProperty('transform');
    return;
  }
  const ease = 1 - Math.exp(-Math.min(40, now - lastTime) / 100);
  lastTime = now;
  x += (aimX - x) * ease;
  y += (aimY - y) * ease;
  const front = progress * (2 - progress);
  skyline.style.transform = `translate3d(${x * -.98}%,${y * -.7 - progress * 11}%,0) scale(${1.026 + progress * .085})`;
  foreground.style.transform = `translate3d(${x * -1.9 - front * 3.5}%,${y * -1.24 - front * 17}%,0) scale(${1.043 + front * .12})`;
  title.style.transform = `perspective(1000px) translate3d(${x * 3.7}%,${y * 3.3 - front * 27}%,0) rotateY(${x * 4}deg) rotateX(${y * -3}deg)`;
  tagline.style.transform = `translate3d(${x * 1.1}%,${y * 3 - front * 40}%,0)`;
  if (Math.abs(aimX - x) + Math.abs(aimY - y) > .001) queueMotion();
}
function queueMotion() {
  if (!motionFrame) motionFrame = requestAnimationFrame(moveCover);
}
hero.onpointermove = event => {
  if (event.pointerType !== 'mouse' || !auto()) return;
  aimX = 2 * event.clientX / innerWidth - 1;
  aimY = 2 * event.clientY / innerHeight - 1;
  queueMotion();
};
hero.onpointerleave = () => {
  aimX = aimY = 0;
  queueMotion();
};
window.addEventListener('scroll', queueMotion, {passive:true});
window.addEventListener('resize', queueMotion);
reduced.addEventListener('change', queueMotion);
queueMotion();

for (const item of document.querySelectorAll('details')) {
  item.addEventListener('toggle', () => {
    if (!item.open) return;
    const image = select('.still img');
    image.classList.remove('enter');
    image.alt = item.dataset.alt;
    image.src = 'media/' + item.dataset.image + '.jpg';
    image.decode().then(() => image.classList.add('enter')).catch(() => {});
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
