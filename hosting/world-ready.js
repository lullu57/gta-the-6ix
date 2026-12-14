// count a launch only when the city has finished loading and drawn a frame.
(() => {
  const observer = new MutationObserver(check);
  function check() {
    const view = document.querySelector(".road-view");
    if (!view || view.querySelector(".loading") || !view.querySelector(".events")) return;
    observer.disconnect();
    clearTimeout(timeout);
    fetch("/api/world-ready", {
      method: "POST", headers: { "Content-Type": "text/plain" },
      body: location.pathname, redirect: "error", keepalive: true,
    }).catch(() => {});
  }
  const timeout = setTimeout(() => observer.disconnect(), 300000);
  observer.observe(document.body, { subtree: true, childList: true });
  check();
})();
