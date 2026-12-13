if (window.name === 'launch-gallery' && parent !== window) {
  document.addEventListener('click', event => {
    const link = event.target.closest('a[data-concept]');
    if (!link || event.defaultPrevented || event.button || event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;
    event.preventDefault();
    parent.postMessage({concept: link.dataset.concept}, '*');
  });
}

const film = document.querySelector('#cinema video');
const score = document.querySelector('audio');
const sound = document.querySelector('.sound');
const motion = matchMedia('(prefers-reduced-motion: reduce)');
function syncPlayback() {
  const visible = !document.hidden && !document.querySelector('dialog[open]');
  if (visible && sound?.getAttribute('aria-pressed') === 'true') {
    score.play().catch(() => setSound(false));
  } else score.pause();
  for (const clip of document.querySelectorAll('video[data-preview]')) {
    if (visible && !motion.matches && !clip.dataset.stopped) clip.play().catch(() => {});
    else clip.pause();
  }
}
function setSound(on) {
  sound.setAttribute('aria-pressed', on);
  sound.querySelector('span').textContent = on ? 'Sound on' : 'Sound off';
  syncPlayback();
}
sound?.addEventListener('click', () => setSound(score.paused));
for (const button of document.querySelectorAll('[data-open]')) {
  button.addEventListener('click', () => {
    const dialog = document.getElementById(button.dataset.open);
    dialog.showModal();
    syncPlayback();
    if (dialog.id === 'cinema') film.play().catch(() => {});
  });
}
for (const dialog of document.querySelectorAll('dialog')) {
  dialog.querySelector('.dismiss').onclick = () => dialog.close();
  dialog.addEventListener('click', event => {
    if (event.target !== dialog) return;
    const box = dialog.getBoundingClientRect();
    if (event.clientX < box.left || event.clientX > box.right ||
        event.clientY < box.top || event.clientY > box.bottom) dialog.close();
  });
  dialog.addEventListener('close', () => {
    if (dialog.id === 'cinema') {
      film.pause();
      film.currentTime = 0;
    }
    syncPlayback();
  });
}
document.addEventListener('visibilitychange', () => {
  if (document.hidden) film.pause();
  syncPlayback();
});
motion.addEventListener('change', syncPlayback);
syncPlayback();
