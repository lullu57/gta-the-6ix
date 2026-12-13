import { mount } from './showroom.js';

async function start() {
  const attach = story();
  const car = await mount(document.querySelector('.model'));
  attach(car);
  if (!car.interactive) return;
  const rotation = document.querySelector('.rotation');
  const palette = document.querySelector('.palette');
  const paints = palette.querySelectorAll('button');

  rotation.hidden = palette.hidden = false;
  rotation.firstElementChild.onclick = () => car.turn(Math.PI / 5);
  rotation.lastElementChild.onclick = () => car.turn(-Math.PI / 5);
  for (const paint of paints) {
    paint.onclick = () => {
      for (const swatch of paints) swatch.setAttribute('aria-pressed', swatch === paint);
      palette.querySelector('.label').textContent = paint.getAttribute('aria-label');
      car.setColor(paint.style.getPropertyValue('--paint'));
    };
  }
  window.addEventListener('pagehide', event => {
    if (!event.persisted) car.dispose();
  });
}

const motion = matchMedia('(prefers-reduced-motion: reduce)');

function story() {
  let car;
  const stage = document.querySelector('.stage');
  const name = stage.querySelector('h1');
  const event = stage.querySelector('.event');
  let frame = 0;
  let previous;
  function update() {
    frame = 0;
    const p = Math.max(0, Math.min(1, scrollY / stage.offsetHeight));
    const progress = motion.matches ? Number(p >= .5) : p * p * (3 - 2 * p);
    if (progress === previous) return;
    previous = progress;
    const exit = Math.min(1, progress * 2.25);
    const reveal = Math.max(0, Math.min(1, (progress - .37) * 2.4));
    name.style.opacity = 1 - exit;
    name.style.transform = 'translateX(' + (-15 * exit) + '%)';
    event.style.opacity = reveal;
    event.style.transform = 'translateX(' + (17 * (1 - reveal)) + '%)';
    car?.setProgress(motion.matches ? 0 : progress);
  }
  function schedule() {
    if (!frame) frame = requestAnimationFrame(update);
  }
  addEventListener('scroll', schedule, {passive:true});
  addEventListener('resize', schedule);
  motion.addEventListener('change', () => { previous = undefined; schedule(); });
  update();
  return model => {
    if (!model.interactive) return;
    car = model;
    car.setProgress(motion.matches ? 0 : previous);
  };
}

function race() {
  const section = document.getElementById('run');
  const clip = section.querySelector('video');
  const toggle = section.querySelector('.motion');
  const view = section.querySelector('.view');
  const cockpit = section.querySelector('.cockpit');
  const location = section.querySelector('.location');
  const copy = section.querySelector('.flag p');
  const brief = copy.textContent;
  let visible = false;
  let requested = !motion.matches;
  const videos = [clip, cockpit];
  function sync() {
    for (const video of videos) {
      if (requested && visible && !video.hidden && !document.hidden && !document.querySelector('dialog[open]')) {
        video.play().catch(() => {});
      } else video.pause();
    }
  }
  function active() { return cockpit.hidden ? clip : cockpit; }
  function icon() {
    const paused = active().paused;
    toggle.setAttribute('aria-label', paused ? 'Play footage' : 'Pause footage');
    toggle.querySelector('use').setAttribute('href', paused ? '#play' : '#pause');
  }
  for (const video of videos) {
    video.addEventListener('play', icon);
    video.addEventListener('pause', icon);
  }
  toggle.onclick = () => {
    requested = active().paused;
    sync();
  };
  view.onclick = () => {
    const driving = cockpit.hidden;
    view.classList.toggle('active', driving);
    copy.textContent = driving ? 'Take the Gardiner. Press I in the game for the view from the wheel.' : brief;
    clip.hidden = driving;
    cockpit.hidden = !driving;
    location.textContent = driving ? 'Gardiner Expressway' : 'Rogers Centre';
    view.textContent = driving ? 'Race view' : 'Driver view';
    sync();
  };
  new IntersectionObserver(([entry]) => {
    visible = entry.intersectionRatio >= .15;
    sync();
  }, {threshold:.15}).observe(section);
  document.addEventListener('visibilitychange', sync);
  document.querySelectorAll('dialog').forEach(dialog => {
    new MutationObserver(sync).observe(dialog, {attributes:true, attributeFilter:['open']});
  });
  motion.addEventListener('change', () => {
    requested = !motion.matches;
    sync();
  });
}

race();
start();
