import { mount } from './showroom.js';

async function start() {
  const car = await mount(document.querySelector('.model'));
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
start();
