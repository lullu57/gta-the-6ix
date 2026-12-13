// only schedule frames while the pointer is settling or the page is scrolling.
export function parallax(surface, render, clear) {
  const reduced = matchMedia("(prefers-reduced-motion: reduce)");
  const enabled = () => !reduced.matches && !navigator.connection?.saveData && !document.hidden;
  let x = 0, y = 0, aimX = 0, aimY = 0, frame = 0, last = 0;
  function draw(now) {
    frame = 0;
    const progress = Math.max(0, Math.min(1, scrollY / surface.offsetHeight));
    if (!enabled() || progress >= 1) {
      x = y = aimX = aimY = 0;
      clear();
      return;
    }
    const ease = 1 - Math.exp(-Math.min(now - last, 40) / 100);
    last = now;
    x += (aimX - x) * ease;
    y += (aimY - y) * ease;
    render(x, y, progress);
    if (Math.abs(aimX - x) + Math.abs(aimY - y) > .001) queue();
  }
  function queue() {
    if (!frame) frame = requestAnimationFrame(draw);
  }
  function aim(event) {
    if (!enabled() || !event.isPrimary) return;
    if (event.pointerType === "touch" && event.target.closest("a,button,input,label")) return;
    aimX = 2 * event.clientX / innerWidth - 1;
    aimY = 2 * event.clientY / innerHeight - 1;
    queue();
  }
  function reset() {
    aimX = aimY = 0;
    queue();
  }
  surface.addEventListener("pointermove", aim, { passive: true });
  surface.addEventListener("pointerdown", aim, { passive: true });
  surface.addEventListener("pointerleave", reset);
  surface.addEventListener("pointercancel", reset);
  surface.addEventListener("pointerup", event => { if (event.pointerType !== "mouse") reset(); });
  document.addEventListener("visibilitychange", reset);
  window.addEventListener("scroll", queue, { passive: true });
  window.addEventListener("resize", queue);
  reduced.addEventListener("change", queue);
  queue();
}
