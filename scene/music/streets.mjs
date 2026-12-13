// rebuild the street loops from the cc0 field recordings credited in notices.md.
// pass a directory of cached <sound id>.mp3 files to work offline.
import { join } from "node:path";
import { mkdir } from "node:fs/promises";
import { $ } from "bun";

const output = join(import.meta.dir, "../../deck/ambience");
await mkdir(output, { recursive: true });
const directory = process.argv[2] || join(import.meta.dir, "../../.exact/street-recordings");

async function recording(id, hash) {
  const file = Bun.file(join(directory, id.split("_")[0] + ".mp3"));
  if (!(await file.exists())) {
    const response = await fetch(`https://cdn.freesound.org/previews/${id.slice(0, 3)}/${id}-hq.mp3`);
    if (!response.ok) throw Error(`${id} returned ${response.status}`);
    await Bun.write(file, response);
  }
  const digest = new Bun.CryptoHasher("sha256").update(await file.bytes()).digest("hex");
  if (digest !== hash) throw Error("check the source recording for " + id);
  return file.name;
}

const chinatown = await recording(
  "616851_97550",
  "fe490cad926746686d3a8ea9b46f48a5805935451dd68eaed7e6e5a74dea170d",
);
const rooftop = await recording(
  "572530_97550",
  "f19b37446a5fa11239b5949537af217373a3977d8d2c564ceae1df48d01106fe",
);
const john = await recording(
  "157829_2096176",
  "d7fd559f27c6fe2683eba53d3721a217e9754b70ee45a9c6f9436bc02aaa77bb",
);
const bloor = await recording(
  "157713_2096176",
  "5ceea8f82fab517b53cf4b7e8a56c6d82fea81b39af359bbc586afae0f522cc6",
);

async function loop(name, clips, filter, fade, mono = false) {
  const inputs = clips.flatMap(([file, start, seconds]) => ["-ss", start, "-t", seconds, "-i", file]);
  const cross = `acrossfade=d=${fade}:c1=qsin:c2=qsin`;
  const input = clips.length === 2 ? `[0:a][1:a]${cross},` : "[0:a]";
  // fold the last seconds over the beginning, leaving the join in continuous audio.
  const end = clips.reduce((total, clip) => total + clip[2] - fade, 0);
  const graph = [
    `${input}${filter},asplit=3[a][b][c]`,
    `[a]atrim=end=${fade}[first]`,
    `[b]atrim=start=${fade}:end=${end},asetpts=PTS-STARTPTS[middle]`,
    `[c]atrim=start=${end},asetpts=PTS-STARTPTS[last]`,
    `[last][first]${cross}[overlap]`,
    "[overlap][middle]concat=n=2:v=0:a=1,loudnorm=I=-21:TP=-3:LRA=7",
  ].join(";");
  const target = join(output, name + ".mp3");
  const bitrate = mono ? "48k" : "80k";
  await $`ffmpeg -nostdin -v error -y ${inputs.map(String)} -filter_complex ${graph} -map_metadata -1 -ar 24000 -ac ${mono ? 1 : 2} -codec:a libmp3lame -b:a ${bitrate} ${target}`;
}

await loop(
  "day",
  [
    [chinatown, 72.4, 22],
    [chinatown, 101.8, 23],
  ],
  "highpass=f=75,lowpass=f=6200",
  2.5,
);
await loop("night", [[rooftop, 42, 25]], "highpass=f=65,lowpass=f=1350", 2, true);
await loop(
  "sidewalk",
  [
    [john, 16.7, 7.1],
    [bloor, 60.4, 8.2],
  ],
  "highpass=f=185,lowpass=f=3900",
  1,
  true,
);
