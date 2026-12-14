import { copyFile, mkdir, rm } from "node:fs/promises";
import { dirname, join } from "node:path";

const root = import.meta.dir;
const out = join(root, ".build/assets");
const launch = join(root, "../../launch");

async function stage(source, files) {
  for (const file of files) {
    const target = join(out, file);
    await mkdir(dirname(target), { recursive: true });
    await copyFile(join(source, file), target);
  }
}

// copy only the public artwork, fonts and waitlist, never the game bundle.
await rm(out, { recursive: true, force: true });
await stage(join(root, "public"), [
  "index.html", "styles.css", "app.js", "favicon.svg", "media/calgary.webp",
]);
await stage(join(launch, "public"), [
  "cities.js", "fonts/archivo.woff2", "fonts/archivo-license.txt",
  "media/toronto-day.webp", "media/toronto-night.webp", "media/toronto-phone.webp",
  "media/cities.webp", "media/driver-river.webp", "media/trailer.vtt",
]);
for (const file of ["anton.woff2", "anton-license.txt"]) {
  await copyFile(join(launch, "concepts", file), join(out, "fonts", file));
}
