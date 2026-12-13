import { cp, mkdir } from 'node:fs/promises';
import { join } from 'node:path';

const site = new URL(process.env.SITE_URL);
const game = new URL(process.env.GAME_URL);
for (const url of [site, game]) {
  if (url.protocol !== 'https:' || url.username || url.password || url.search || url.hash) {
    throw new Error('Use HTTPS addresses without credentials, a query or a fragment.');
  }
}
if (!site.pathname.endsWith('/')) site.pathname += '/';
const source = join(import.meta.dir, 'public');
const out = join(import.meta.dir, '../dist/launch');
await mkdir(out, { recursive: true });
await cp(source, out, { recursive: true });
const page = await Bun.file(join(source, 'index.html')).text();
const html = page
  .replaceAll('href="./play/"', 'href="' + game.href + '"')
  .replace('content="./media/cover.jpg"', 'content="' + new URL('media/cover.jpg', site).href + '"')
  .replace('</head>', '  <link rel="canonical" href="' + site.href + '">\n</head>');
await Bun.write(join(out, 'index.html'), html);
console.log('Static site ready in ' + out);
