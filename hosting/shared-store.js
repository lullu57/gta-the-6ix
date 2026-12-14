import { prepareMedia, serveMedia } from "./media.js";

export const sharedPath = /^\/_shared\/([a-f0-9]{64})\.(glb|hdr|jpg|png|webp|ogg|mp3|js)$/;

function reserved(path) {
  try {
    return /^[/\\]+_shared(?:[/\\]|$)/i.test(decodeURIComponent(path));
  } catch {
    return true;
  }
}

function empty(status, headers) {
  return new Response(null, { status, headers: { "Cache-Control": "private, no-store", ...headers } });
}

async function fromBucket(request, bucket, path, object) {
  const plan = prepareMedia(request, object);
  if (plan instanceof Response) return plan;
  const { start, length, status, headers } = plan;
  const range = status === 206 ? { offset: start, length } : undefined;
  const stored = await bucket.get(path.slice(1), range ? { range } : undefined);
  if (!stored || stored.size !== object.size) {
    await stored?.body.cancel();
    return empty(503);
  }
  return new Response(stored.body, { status, headers });
}

// called after player verification on both legs. a private cache must revalidate
// the content hash, so signing out still revokes access to a known object url.
export async function serveShared(request, env, url, shared, media) {
  const path = url.pathname;
  const alias = Object.hasOwn(shared.aliases, path);
  if (!alias && !reserved(path)) return null;
  const key = alias ? shared.aliases[path] : path;
  if (!sharedPath.test(key) || !Object.hasOwn(shared.objects, key)) return empty(404);
  if (request.method !== "GET" && request.method !== "HEAD") return empty(405, { Allow: "GET, HEAD" });

  // discard alias queries. the digest already identifies this exact version.
  if (alias) return empty(307, { Location: key });
  const object = shared.objects[key];
  const response = env.SHARED_ASSETS
    ? await fromBucket(request, env.SHARED_ASSETS, key, object)
    : await serveMedia(request, env.ASSETS, media[key] ?? { ...object, partSize: object.size, parts: [key] });
  response.headers.set("X-Content-Type-Options", "nosniff");
  response.headers.set("X-Robots-Tag", "noindex, nofollow");
  return response;
}
