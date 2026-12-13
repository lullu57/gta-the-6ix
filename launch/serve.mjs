import { join } from 'node:path';

const concepts = Bun.argv.includes('--concepts');
const root = join(import.meta.dir, concepts ? '../.exact/launch/choices' : 'public');
const game = process.env.GAME_URL || 'http://127.0.0.1:8765/';

const server = Bun.serve({
  hostname: '127.0.0.1',
  port: Number(process.env.LAUNCH_PORT || (concepts ? 8791 : 8790)),
  async fetch(request) {
    if (!['GET', 'HEAD'].includes(request.method)) return new Response(null, { status: 405 });
    const { pathname, searchParams } = new URL(request.url);
    if (pathname === '/play/' || pathname === '/play') {
      const target = new URL(game);
      if (searchParams.has('start')) target.searchParams.set('start', searchParams.get('start'));
      return Response.redirect(target.href, 302);
    }

    const name = pathname === '/' ? '/index.html' : pathname;
    if (!/^\/(?:media\/|fonts\/)?[a-z0-9-]+\.[a-z0-9]+$/.test(name)) {
      return new Response('Not found', { status: 404 });
    }
    const file = Bun.file(join(root, name));
    if (!(await file.exists())) return new Response('Not found', { status: 404 });
    const headers = new Headers({ 'Content-Type': file.type, 'Cache-Control': 'no-cache' });
    if (name.endsWith('.vtt')) headers.set('Content-Type', 'text/vtt; charset=utf-8');
    headers.set('Accept-Ranges', 'bytes');
    const range = request.headers.get('Range');
    if (range) {
      const match = /^bytes=(\d*)-(\d*)$/.exec(range);
      const start = match?.[1] ? Number(match[1]) : Math.max(0, file.size - Number(match?.[2]));
      const end = match?.[1] && match[2] ? Math.min(file.size - 1, Number(match[2])) : file.size - 1;
      if (!(start <= end)) {
        headers.set('Content-Range', 'bytes */' + file.size);
        return new Response(null, { status: 416, headers });
      }
      headers.set('Content-Range', 'bytes ' + start + '-' + end + '/' + file.size);
      return new Response(file.slice(start, end + 1), { status: 206, headers });
    }
    return new Response(file, { headers });
  },
});
console.log('The 6ix  ' + server.url + '  |  Play now opens ' + game);
