import { setupCities } from "./cities.js";

const lighting = document.querySelector("#lighting");
const hero = document.querySelector(".hero");
lighting.addEventListener("click", () => {
  const night = hero.dataset.view !== "night";
  hero.dataset.view = night ? "night" : "day";
  lighting.setAttribute("aria-pressed", String(night));
  lighting.title = night ? "Switch to day" : "Switch to night";
});

const trailer = document.querySelector("#trailer");
const video = trailer.querySelector("video");
const error = trailer.querySelector("p");

document.querySelector("#watch").addEventListener("click", () => {
  error.hidden = true;
  trailer.showModal();
  video.src = "https://playthe6ix.com/media/trailer.mp4";
  video.play().catch(() => {
    if (video.error) error.hidden = false;
  });
});
video.addEventListener("error", () => {
  if (trailer.open) error.hidden = false;
});
trailer.addEventListener("close", () => {
  video.pause();
  video.removeAttribute("src");
  video.load();
});
for (const dialog of document.querySelectorAll("dialog")) {
  dialog.querySelector(".dismiss").addEventListener("click", () => dialog.close());
  dialog.addEventListener("click", event => {
    if (event.target !== dialog) return;
    const box = dialog.getBoundingClientRect();
    if (event.clientX < box.left || event.clientX > box.right ||
        event.clientY < box.top || event.clientY > box.bottom) dialog.close();
  });
}

const destinations = new Map([["#request", "other"]]);
for (const link of document.querySelectorAll(".destinations a")) {
  destinations.set(link.hash, link.dataset.city);
}
setupCities(() => {
  if (trailer.open) trailer.close();
}, destinations);
