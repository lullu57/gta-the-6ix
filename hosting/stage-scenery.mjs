import { createHash } from "node:crypto";
import { unlink, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { packScenery } from "./spatial-pack.mjs";

// byte counts in the index describe decoded geometry for the residency budget.
// compress each chunk separately so jumping across town needs no preceding bytes.
export async function stageScenery(deck) {
  const index = await packScenery(deck);
  const dir = join(deck, "scenery");
  async function compress(name) {
    const raw = join(dir, name);
    const bytes = Bun.gzipSync(await Bun.file(raw).bytes(), { level: 6 });
    const digest = createHash("sha256").update(bytes).digest("hex").slice(0, 20);
    const key = name.slice(0, -4) + "." + digest + ".glb.gz";
    await writeFile(join(dir, key), bytes);
    await unlink(raw);
    return key;
  }
  index.core = await compress(index.core);
  for (const tile of index.tiles) tile.file = await compress(tile.file);
  await writeFile(join(dir, "index.json"), JSON.stringify(index));
  await unlink(join(deck, "bremner.glb"));
}
