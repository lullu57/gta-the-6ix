(() => {
  const stage = document.querySelector('.stage');
  const chapters = [...stage.querySelectorAll('section')];
  const nav = [...stage.querySelectorAll('.progress button')];
  const keys = [...stage.querySelectorAll('[data-time]')];
  const headings = chapters.map(page => page.querySelector('.intro, .copy'));
  const notes = chapters.map(page => page.querySelector('.note, .forecast'));
  const enter = stage.querySelector('.enter');
  const advance = stage.querySelector('.advance');
  const hold = stage.querySelector('.hold');
  const street = stage.querySelector('.weather video');
  const loops = [null, stage.querySelector('.race video'), null, stage.querySelector('.air video')];
  const stops = {home:0, race:.91, weather:1.85, air:4.3};
  const mix = new Audio();
  const clamp = value => Math.max(0, Math.min(1, value));
  let current = -1;
  let playing = !motion.matches;
  let scheduled = false;
  let time = 0;
  let lastCue = '';
  let height = 1;

  function go(position) {
    scrollTo({top:position * height, behavior:motion.matches ? 'instant' : 'smooth'});
  }
  for (const button of [...nav, enter, advance]) {
    button.onclick = () => go(stops[button.dataset.stop]);
  }
  for (const key of keys) key.onclick = () => go(1.8 + Number(key.dataset.time) / 2);

  function playback() {
    const visible = !document.hidden && !document.querySelector('dialog[open]');
    const clip = loops[current];
    for (const video of loops) {
      if (!video) continue;
      if (visible && playing && video === clip) video.play().catch(() => {});
      else video.pause();
    }
    if (!visible || sound.getAttribute('aria-pressed') !== 'true') mix.pause();
    hold.hidden = !clip;
    hold.setAttribute('aria-label', playing ? 'Pause footage' : 'Play footage');
    hold.querySelector('use').setAttribute('href', playing ? '#pause' : '#play');
  }
  hold.onclick = () => { playing = !playing; playback(); };
  score.volume = .71;
  mix.volume = .42;
  score.addEventListener('pause', () => mix.pause());
  document.addEventListener('visibilitychange', playback);
  for (const panel of document.querySelectorAll('dialog')) {
    new MutationObserver(playback).observe(panel, {attributes:true, attributeFilter:['open']});
  }
  function cue(name) {
    if (name === lastCue) return;
    lastCue = name;
    mix.pause();
    if (!name || score.paused || !playing) return;
    mix.src = 'media/' + name + '.m4a';
    mix.play().catch(() => {});
  }

  // let the decoder finish its current seek and discard outdated scroll positions.
  function seek() {
    if (street.readyState && !street.seeking && Math.abs(street.currentTime - time) > .018) {
      street.currentTime = time;
    }
  }
  street.addEventListener('loadedmetadata', seek);
  street.addEventListener('seeked', seek);
  function activate(index) {
    if (index === current) return;
    current = index;
    stage.classList.toggle('touring', index !== 0);
    chapters.forEach((chapter, i) => {
      chapter.inert = i !== index;
      if (i === index) nav[i].setAttribute('aria-current', 'step');
      else nav[i].removeAttribute('aria-current');
    });
    advance.hidden = index === 0;
    advance.dataset.stop = nav[(index + 1) % nav.length].dataset.stop;
    const label = ['Start','Change the weather','Take flight','Back to top'][index];
    advance.setAttribute('aria-label', label);
    advance.firstElementChild.textContent = label;
    playback();
  }

  // three slanted cuts move with native scroll. each rests on a complete composition.
  function draw() {
    scheduled = false;
    const p = Math.max(0, scrollY / height);
    const phases = [1, clamp(p / .75), clamp((p - 1.1) / .7), clamp((p - 3.36) / .78)];
    let active = 0;
    for (let i = 0; i < chapters.length; i++) {
      let f = phases[i];
      if (motion.matches) f = Number(f >= .5);
      const page = chapters[i];
      if (f >= .5) active = i;
      const visible = f > 0 && (phases[i+1] ?? 0) < (motion.matches ? .5 : 1);
      page.style.visibility = visible ? 'visible' : 'hidden';
      if (!visible) continue;
      const exit = motion.matches ? 0 : phases[i + 1] || 0;
      const heading = headings[i];
      heading.style.opacity = Math.min(i ? clamp((f - .64) / .3) : 1, clamp(1.3 - exit * 2.5));
      const note = notes[i];
      if (note) note.style.opacity = clamp(1 - exit * 3);
      if (i > 0) {
        const edge = 121 * (1 - f) - 21;
        const slope = i === 2 ? 19 : -19;
        const a = edge + Math.max(-slope, 0);
        const b = a + slope;
        page.style.clipPath = f === 1 ? 'none' :
          'polygon(0 ' + a + '%,46% ' + (a+slope*.46) + '%,43% ' + (a+slope*.43-2) + '%,100% ' + b + '%,100% 100%,0 100%)';
        heading.style.translate = (-26 * (1 - f)) + 'vw 0';
      }
    }
    activate(active);
    if (active === 2 || (phases[2] && phases[3] < 1)) {
      time = Math.round(clamp((p - 1.8) / 1.47) * 88) / 30;
      seek();
      keys.forEach((key, i) => key.setAttribute('aria-pressed', Math.floor(time) === i));
    }
    cue(['', 'skid', Math.floor(time) === 1 ? 'rain' : '', 'jet'][active]);
  }
  function schedule() {
    if (scheduled) return;
    scheduled = true;
    requestAnimationFrame(draw);
  }
  function resize() {
    height = stage.clientHeight;
    schedule();
  }
  addEventListener('resize', resize);
  addEventListener('scroll', schedule, {passive:true});
  motion.addEventListener('change', () => {
    playing = !motion.matches;
    playback();
    schedule();
  });
  const backdrop = stage.querySelector('picture');
  chapters[0].onpointermove = event => {
    if (event.pointerType !== 'mouse' || motion.matches) return;
    backdrop.style.setProperty('--shift', (.5 - event.clientX / innerWidth) * 1.2 + '%');
    backdrop.style.setProperty('--lift', (.5 - event.clientY / innerHeight) * 1.2 + '%');
  };
  resize();
})();
