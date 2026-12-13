const encoder = new TextEncoder();
const algorithm = { name: "HMAC", hash: "SHA-256" };

// the browser gets an expiring signature, never the signing key.
export async function session(request, { SESSION_KEY }) {
  const key = await crypto.subtle.importKey("raw", encoder.encode(SESSION_KEY), algorithm, false, ["sign", "verify"]);
  const secure = request.url.startsWith("https:");
  const prefix = secure ? "__Host-6ix-" : "6ix-";
  const cookies = (request.headers.get("Cookie") || "").split(/;\s*/);
  const encode = (name, payload) => encoder.encode(name + ":" + payload);
  const sign = (name, payload) => crypto.subtle.sign("HMAC", key, encode(name, payload));

  return {
    async signupBucket() {
      const ip = request.headers.get("CF-Connecting-IP") || "local";
      const window = Math.floor(Date.now() / 600000);
      const digest = await sign("signup", window + ":" + ip);
      return Array.from(new Uint8Array(digest), byte => byte.toString(16).padStart(2, "0")).join("");
    },
    async issue(name, value, seconds) {
      const payload = value + "." + (Date.now() + seconds * 1000);
      const mac = btoa(String.fromCharCode(...new Uint8Array(await sign(name, payload))));
      return prefix + name + "=" + payload + "." + mac + "; Path=/; HttpOnly; SameSite=Lax; Max-Age=" +
        seconds + (secure ? "; Secure" : "");
    },
    async read(name) {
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
