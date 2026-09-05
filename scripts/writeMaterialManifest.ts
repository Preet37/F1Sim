/**
 * Writes `public/assets/materials/manifest.json` from whatever is on disk.
 *
 * ---------------------------------------------------------------------------
 * WHY THIS EXISTS
 * ---------------------------------------------------------------------------
 *
 * `scripts/fetchAssets.ts` pulls five ambientCG CC0 material sets into
 * `public/assets/materials/`, and has done for months. Nothing read them:
 *
 *     $ grep -rn "assets/materials" src/
 *     (nothing)
 *
 * The reason was never a decision, it was a missing link. The files land under
 * their ambientCG names — `Asphalt033_2K-JPG_Color.jpg` inside a directory
 * called `asphalt` — so the browser cannot guess a URL for them, and a
 * directory listing is not a thing a browser can ask for. Something has to
 * write down what arrived.
 *
 * That is this. It is separate from `fetchAssets.ts` on purpose: the assets are
 * already downloaded on the machines that have them, and re-fetching 40MB to
 * regenerate a 600-byte index would be an absurd tax for anyone picking the
 * project up. `fetchAssets.ts` calls this at the end of its run; you can also
 * run it on its own, offline, against a directory that is already populated.
 *
 *     npx tsx scripts/writeMaterialManifest.ts
 *
 * ---------------------------------------------------------------------------
 * THE GUARANTEE IT HAS TO KEEP
 * ---------------------------------------------------------------------------
 *
 * `public/assets/` is gitignored, so a clean clone has none of this. The
 * manifest is therefore ALLOWED TO NOT EXIST, and `PhotoMaterials.ts` treats a
 * 404 as a normal state rather than an error — the same contract `EnvProbe`
 * already keeps for the HDRIs. A set that is listed but whose files are missing
 * would be worse than no manifest at all, so every path written below is
 * checked against the filesystem first.
 */

import { existsSync, readdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

const ROOT = new URL('..', import.meta.url).pathname;
const DIR = join(ROOT, 'public', 'assets', 'materials');

/**
 * The ambientCG map suffixes we care about, in the order three.js wants them.
 *
 * `NormalGL`, not `NormalDX`: the two differ in the sign of the green channel
 * and three.js expects OpenGL convention. Getting it backwards inverts every
 * bump on every surface in the game, which reads as "the lighting is wrong"
 * rather than as "the normal map is upside down" and costs a day.
 *
 * Displacement is deliberately not listed. The track surface is a swept spline
 * with no tessellation to displace, and a parallax term on it would fight the
 * world-XZ projection `SurfaceDetail` is built around.
 */
const MAPS: Record<string, RegExp> = {
  color: /_Color\.(jpg|png)$/i,
  normal: /_NormalGL\.(jpg|png)$/i,
  roughness: /_Roughness\.(jpg|png)$/i,
  ao: /_AmbientOcclusion\.(jpg|png)$/i,
};

interface SetEntry { [map: string]: string }

function main(): void {
  if (!existsSync(DIR)) {
    console.log('no public/assets/materials/ — nothing to index. Run fetchAssets.ts first.');
    return;
  }

  const manifest: Record<string, SetEntry> = {};
  let sets = 0;
  let files = 0;

  for (const set of readdirSync(DIR, { withFileTypes: true })) {
    if (!set.isDirectory()) continue;
    const inSet = readdirSync(join(DIR, set.name));
    const entry: SetEntry = {};
    for (const [map, pattern] of Object.entries(MAPS)) {
      const hit = inSet.find((f) => pattern.test(f));
      // Checked rather than assumed: a half-downloaded set must not be listed
      // as complete. Colour alone is enough to be useful; the rest are optional
      // and the loader binds only what it is given.
      if (hit && existsSync(join(DIR, set.name, hit))) {
        entry[map] = `${set.name}/${hit}`;
        files++;
      }
    }
    if (entry.color) {
      manifest[set.name] = entry;
      sets++;
    } else {
      console.log(`  skipped ${set.name}: no _Color map`);
    }
  }

  writeFileSync(join(DIR, 'manifest.json'), JSON.stringify(manifest, null, 2) + '\n');
  console.log(`wrote manifest.json — ${sets} sets, ${files} maps`);
  for (const [id, entry] of Object.entries(manifest)) {
    console.log(`  ${id.padEnd(10)} ${Object.keys(entry).join(', ')}`);
  }
}

main();
