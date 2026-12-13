import { getSessionCookie } from "better-auth/cookies";
import { cookiePrefix } from "./auth-config.js";

const encoder = new TextEncoder();
const algorithm = { name: "HMAC", hash: "SHA-256" };

// the browser gets an expiring signature, never the signing key.
export async function session(request, { SESSION_KEY }) {
  const key = await crypto.subtle.importKey("raw", encoder.encode(SESSION_KEY), algorithm, false, ["sign", "verify"]);
  const secure = request.url.startsWith("https:");
  const prefix = secure ? "__Host-6ix-" : "6ix-";
  const cookies = (request.headers.get("Cookie") || "").split(/;\s*/);
  // bind the asset grant to the login that launched the game. qr grants remain independent.
  const token = getSessionCookie(request, { cookiePrefix });
  const encode = (name, payload) => encoder.encode(name + ":" + payload + (name === "play" ? ":" + token : ""));
  const sign = (name, payload) => crypto.subtle.sign("HMAC", key, encode(name, payload));
  const attributes = "; Path=/; HttpOnly; SameSite=Lax" + (secure ? "; Secure" : "");

  return {
    clear(name) {
      return prefix + name + "=" + attributes + "; Max-Age=0";
    },
    async issue(name, value, seconds) {
      const payload = value + "." + (Date.now() + seconds * 1000);
      const mac = btoa(String.fromCharCode(...new Uint8Array(await sign(name, payload))));
      return prefix + name + "=" + payload + "." + mac + attributes + "; Max-Age=" + seconds;
    },
    async read(name) {
      if (name === "play" && !token) return null;
      const start = prefix + name + "=";
      const raw = cookies.find(item => item.startsWith(start))?.slice(start.length);
      if (!raw || !/^[A-Za-z0-9_-]{1,32}\.\d{13}\.[A-Za-z0-9+/]{43}=$/.test(raw)) return null;
      const [value, expires, mac] = raw.split(".");
      if (Number(expires) <= Date.now()) return null;
      const signature = Uint8Array.from(atob(mac), c => c.charCodeAt(0));
      const valid = await crypto.subtle.verify("HMAC", key, signature, encode(name, value + "." + expires));
      return valid ? value : null;
    },
  };
}
