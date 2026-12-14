// all editions copy the shared deck scripts and styles. each region supplies its own location.
import { readdir } from "node:fs/promises";
import { join, resolve } from "node:path";

const root = resolve(import.meta.dir, "../..");

export async function checkRuntime(site, city) {
  const deck = join(root, "deck");
  for (const name of await readdir(deck)) {
    if (!/\.(js|css)$/.test(name)) continue;
    const folder = city && name === "location.js" ? join(root, "scene", city) : deck;
    const output = Bun.file(join(site, "deck", name));
    const source = Bun.file(join(folder, name));
    if (source.size !== output.size || !Buffer.from(await source.bytes()).equals(await output.bytes())) {
      throw Error("refresh " + (city || "toronto") + " build, stale deck/" + name);
    }
  }
}

if (import.meta.main) {
  try {
    await checkRuntime(process.argv[2], process.argv[3]);
  } catch (error) {
    console.error(error.message);
    process.exitCode = 1;
  }
}
