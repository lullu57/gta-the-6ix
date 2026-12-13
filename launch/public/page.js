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
const tools = select('.film-tools');
const skip = select('.skip');
const error = select('.unavailable');
const startURL = new URL(launch.href);
const auto = () => !reduced.matches && !navigator.connection?.saveData;
let audible = false;
let playing = false;
let active = pins.find(pin => pin.getAttribute('aria-pressed') === 'true');
let firstVisit = auto() && !location.hash && scrollY === 0;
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
  replay.disabled = false;
  if (refocus) active.focus({preventScroll:true});
}

function trackShot() {
  cancelAnimationFrame(frame);
  if (!playing || clip.paused || !tour.classList.contains('showing')) return;
  const cut = active.dataset.scene === 'drift' ? 3.70 : clip.duration - .76;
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

function playScene(pin) {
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
  playing = true;
  clearTimeout(timeout);
  // keep navigation available when a media request never returns.
  timeout = setTimeout(() => revealMap(), 9000);
  if (!reduced.matches) {
    tour.classList.add('showing');
    tools.hidden = false;
    if (pin === document.activeElement || replay === document.activeElement) skip.focus({preventScroll:true});
    atlas.inert = true;
    replay.disabled = true;
  }
  replay.setAttribute('aria-label', 'Pause scene');
  replay.querySelector('use').setAttribute('href', '#pause');
  syncMedia();
}

clip.addEventListener('playing', trackShot);
clip.addEventListener('ended', () => finish());
clip.addEventListener('error', () => finish(true));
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
reduced.addEventListener('change', () => {
  firstVisit = false;
  finish();
});

// the cover is sticky. the map scrolls over it without intercepting wheel or touch input.
function prepare() {
  tour.classList.add('immediate');
  tour.classList.toggle('showing', firstVisit);
  atlas.inert = firstVisit;
  replay.disabled = firstVisit;
  requestAnimationFrame(() => requestAnimationFrame(() => tour.classList.remove('immediate')));
}
prepare();
new IntersectionObserver(([entry]) => {
  const ratio = entry.intersectionRatio;
  hero.inert = ratio > .77 || entry.boundingClientRect.top < 0;
  if (ratio >= .55 && firstVisit) {
    if (location.hash && location.hash !== '#map') {
      firstVisit = false;
      prepare();
    } else playScene(active);
  }
  if (ratio < .15 && playing) finish();
}, {threshold:[0, .15, .55, .78, 1]}).observe(tour);
select('.enter').addEventListener('click', () => {
  if (auto()) {
    firstVisit = true;
    prepare();
  }
});
hero.onpointermove = event => {
  if (event.pointerType !== 'mouse' || !auto()) return;
  const cover = select('.hero picture');
  cover.style.setProperty('--shift', (.5 - event.clientX / innerWidth) * 1.2 + '%');
  cover.style.setProperty('--lift', (.5 - event.clientY / innerHeight) * 1.2 + '%');
};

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
