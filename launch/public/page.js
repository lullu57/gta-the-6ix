const select = (selector) => document.querySelector(selector);
// old beta bookmarks carried an invitation in the fragment. it is no longer used.
if (location.hash.startsWith('#access=')) history.replaceState(null, '', location.pathname + location.search);
const backdrop = select('.screen video');
const motion = select('.motion');
const reduced = matchMedia('(prefers-reduced-motion: reduce)');
const sound = select('.sound');
const ambience = select('audio');
const cinema = select('#cinema');
const trailer = select('#cinema video');

let animate = !reduced.matches && !navigator.connection?.saveData;
let visible = true;
let hearMusic = false;

function updateMotion() {
  motion.setAttribute('aria-label', animate ? 'Pause background' : 'Play background');
  motion.querySelector('use').setAttribute('href', animate ? '#pause' : '#play');
  if (!visible || !animate || document.hidden || document.querySelector('dialog[open]')) {
    backdrop.pause();
    return;
  }
  if (!backdrop.hasAttribute('src')) backdrop.src = 'media/' + backdrop.dataset.scene + '.mp4';
  backdrop.play().catch((error) => {
    if (error.name === 'AbortError') return;
    animate = false;
    updateMotion();
  });
}

function updateSound() {
  sound.setAttribute('aria-pressed', String(hearMusic));
  sound.lastElementChild.textContent = hearMusic ? 'Sound on' : 'Sound off';
  if (hearMusic && !cinema.open && !document.hidden) {
    ambience.play().catch((error) => {
      if (error.name === 'AbortError') return;
      hearMusic = false;
      updateSound();
    });
  } else {
    ambience.pause();
  }
}

sound.addEventListener('click', () => {
  hearMusic = !hearMusic;
  updateSound();
});

motion.addEventListener('click', () => {
  animate = !animate;
  updateMotion();
});

reduced.addEventListener('change', () => {
  animate = !reduced.matches;
  updateMotion();
});

new IntersectionObserver(([entry]) => {
  visible = entry.isIntersecting;
  updateMotion();
}).observe(select('.hero'));

document.addEventListener('visibilitychange', () => {
  if (document.hidden) trailer.pause();
  updateSound();
  updateMotion();
});

const views = document.querySelectorAll('[data-view]');
for (const button of views) {
  button.addEventListener('click', () => {
    const view = button.dataset.view;
    if (backdrop.dataset.scene === view) return;
    for (const item of views) item.setAttribute('aria-pressed', String(button === item));
    select('.location span').textContent = button.getAttribute('aria-label');
    backdrop.dataset.scene = view;
    backdrop.poster = 'media/' + view + '.jpg';
    backdrop.removeAttribute('src');
    backdrop.load();
    updateMotion();
  });
}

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
    updateMotion();
    if (dialog === cinema) {
      updateSound();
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
      updateSound();
    }
    updateMotion();
  });
}

updateMotion();
