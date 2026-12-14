// use an inclusive range like the http headers, including for a single byte.
function parseRange(header, size) {
  const match = /^bytes=(\d*)-(\d*)$/i.exec(header.trim());
  if (!match || (!match[1] && !match[2])) return null;
  const start = match[1] ? Number(match[1]) : Math.max(0, size - Number(match[2]));
  const end = match[1] && match[2] ? Math.min(Number(match[2]), size - 1) : size - 1;
  return start <= end ? { start, end } : null;
}

// some asset bindings ignore range requests. skip the unwanted bytes as
// they arrive and stop as soon as the last byte in the range is delivered.
async function copySlice(body, writable, start, end) {
  const reader = body.getReader();
  const writer = writable.getWriter();
  let offset = 0;
  try {
    while (offset <= end) {
      const { value, done } = await reader.read();
      if (done) throw new Error("short media part");
      const next = offset + value.byteLength;
      if (next > start) {
        await writer.write(value.subarray(Math.max(0, start - offset), end + 1 - offset));
      }
      offset = next;
    }
  } finally {
    writer.releaseLock();
    await reader.cancel();
  }
}

async function copyMedia(origin, assets, media, start, end, writable) {
  const { partSize, parts, size } = media;
  for (let i = Math.floor(start / partSize); i <= Math.floor(end / partSize); i++) {
    const offset = i * partSize;
    const length = Math.min(partSize, size - offset);
    const first = Math.max(0, start - offset);
    const last = Math.min(length - 1, end - offset);
    const partial = first > 0 || last < length - 1;
    const headers = { "Accept-Encoding": "identity" };
    if (partial) headers.Range = "bytes=" + first + "-" + last;
    const response = await assets.fetch(new Request(new URL(parts[i], origin), { headers }));
    const expected = "bytes " + first + "-" + last + "/" + length;
    if (response.status === 200 && partial) {
      await copySlice(response.body, writable, first, last);
    } else if (response.status === 200 ||
               (response.status === 206 && response.headers.get("Content-Range") === expected)) {
      await response.body.pipeTo(writable, { preventClose: true });
    } else {
      await response.body?.cancel();
      throw new Error("invalid media part " + i);
    }
  }
  await writable.close();
}

// decide validators and ranges before touching either storage backend.
export function prepareMedia(request, media) {
  if (request.method !== "GET" && request.method !== "HEAD") {
    return new Response(null, { status: 405, headers: { Allow: "GET, HEAD" } });
  }

  const { size, type, etag } = media;
  const headers = {
    "Accept-Ranges": "bytes",
    "Cache-Control": "private, no-cache, no-transform",
    "Content-Type": type,
    "ETag": etag,
  };
  const tags = request.headers.get("If-None-Match")?.split(",") ?? [];
  if (tags.some(tag => tag.trim() === "*" || tag.trim().replace(/^W\//, "") === etag)) {
    return new Response(null, { status: 304, headers });
  }

  const range = request.headers.get("Range");
  const ifRange = request.headers.get("If-Range");
  const partial = request.method === "GET" && range && (!ifRange || ifRange === etag);
  const bounds = partial ? parseRange(range, size) : { start: 0, end: size - 1 };
  if (!bounds) {
    headers["Content-Range"] = "bytes */" + size;
    return new Response(null, { status: 416, headers });
  }
  const { start, end } = bounds;
  const length = end - start + 1;
  headers["Content-Length"] = String(length);
  if (partial) headers["Content-Range"] = "bytes " + start + "-" + end + "/" + size;
  if (request.method === "HEAD") return new Response(null, { headers });
  return { start, end, length, status: partial ? 206 : 200, headers };
}

export async function serveMedia(request, assets, media) {
  const plan = prepareMedia(request, media);
  if (plan instanceof Response) return plan;
  const { start, end, length, status, headers } = plan;
  // workers infer content-length from fixed streams, ignoring manually set lengths.
  const stream = typeof FixedLengthStream === "undefined"
    ? new TransformStream()
    : new FixedLengthStream(length);
  copyMedia(request.url, assets, media, start, end, stream.writable)
    .catch(error => stream.writable.abort(error));
  return new Response(stream.readable, { status, headers });
}
