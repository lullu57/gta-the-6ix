import { parallax } from "./parallax.js";

// the city, cars and wordmark move independently. form controls stay in place.
const scene = document.querySelector(".street-scene");
const city = scene.querySelector("img");
const title = document.querySelector("h1 img, .home-link img");
const cars = city.cloneNode(false);
cars.className = "cars";

parallax(scene.parentElement, (x, y, progress) => {
  if (!cars.isConnected) city.after(cars);
  city.style.transform = `translate3d(${-.65 * x}%,${-.5 * y + progress}%,0) scale(1.036)`;
  cars.style.transform = `translate3d(${-1.55 * x}%,${-1.1 * y - 2 * progress}%,0) scale(1.08)`;
  title.style.transform = `perspective(900px) translate3d(${3.5 * x}%,${3.5 * y - 16 * progress}%,0) rotateY(${x * 4}deg) rotateX(${y * -3}deg)`;
}, () => {
  cars.remove();
  city.style.removeProperty("transform");
  title.style.removeProperty("transform");
});
