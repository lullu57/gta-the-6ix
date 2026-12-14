// only the hosted game uses same-origin services. local launchers still bind to loopback.
const page = globalThis.location;
const secure = page && (page.protocol === "https:" || page.hostname === "localhost" || page.hostname === "127.0.0.1");
export const worldBase = secure && /^\/worlds\/[a-z-]+\/$/.test(page.pathname) ? page.pathname : "";
export const hosted = Boolean(secure && (page.pathname === "/play/" || worldBase));
