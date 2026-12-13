// prepare the same engine for an independent midtown game.
import { mkdir, realpath } from "node:fs/promises";
import { join, resolve } from "node:path";
import { stageGame } from "../editions/game.mjs";
const repo = resolve(import.meta.dir, "../..");
const output = resolve(process.env.MIDTOWN_OUTPUT || ".");
if (output === repo || !output.endsWith("/midtown-drive"))
  throw Error("Expected an independent midtown-drive build");
for (const name of ["", "deck", "logic", "logic/src", "scene"]) {
  const path = join(output, name);
  await mkdir(path, { recursive: true });
  if ((await realpath(path)) !== path) throw Error("City folders must be independent: " + path);
}
await stageGame(repo, output, "nyc");
