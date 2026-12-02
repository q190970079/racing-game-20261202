// Midnight GP entry runner (Node 22, standard library only).
// Copies the static game in game/ and the screenshots in screenshots/ to the
// output directory and writes dossier.json with the vendored make.fun library.
// Run locally with:  mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts
// Play locally with: node serve.ts  (then open http://localhost:8080)
import { cpSync, existsSync, mkdirSync, readdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildDossier, DossierError, type DossierCaps } from './vendor/makefun-game.ts';

const here = fileURLToPath(new URL('.', import.meta.url));
const out = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';

/** Pixel size of a PNG (IHDR) or JPEG (first SOF segment), or null. */
function imageSize(buf: Buffer): [number, number] | null {
  if (buf.length >= 24 && buf[0] === 0x89 && buf[1] === 0x50) {
    return [buf.readUInt32BE(16), buf.readUInt32BE(20)];
  }
  if (buf.length >= 4 && buf[0] === 0xff && buf[1] === 0xd8) {
    let i = 2;
    while (i + 9 < buf.length) {
      if (buf[i] !== 0xff) return null;
      const marker = buf[i + 1];
      const len = buf.readUInt16BE(i + 2);
      if (marker >= 0xc0 && marker <= 0xcf && marker !== 0xc4 && marker !== 0xc8 && marker !== 0xcc) {
        return [buf.readUInt16BE(i + 7), buf.readUInt16BE(i + 5)];
      }
      i += 2 + len;
    }
  }
  return null;
}

// Pre-flight checks written for this entry: fail loudly here, with the exact
// file at fault, instead of handing the grader a broken dossier.
function preflight(): string[] {
  const problems: string[] = [];
  const indexHtml = join(here, 'game', 'index.html');
  if (!existsSync(indexHtml)) problems.push('game/index.html is missing');
  else {
    const html = readFileSync(indexHtml, 'utf8');
    if (!html.includes('Midnight GP')) problems.push('game/index.html does not name Midnight GP');
    if (!html.includes('src/main.js')) problems.push('game/index.html does not load src/main.js');
  }
  for (const mod of ['config.js', 'input.js', 'main.js', 'random.js', 'render.js', 'shots.js', 'world.js']) {
    if (!existsSync(join(here, 'game', 'src', mod))) problems.push(`game/src/${mod} is missing`);
  }
  const shotsDir = join(here, 'screenshots');
  const shots = existsSync(shotsDir)
    ? readdirSync(shotsDir).filter((name) => !name.startsWith('.')).sort()
    : [];
  if (shots.length < 3 || shots.length > 4) problems.push(`screenshots/ holds ${shots.length} images (need 3 or 4)`);
  for (const name of shots) {
    const bytes = statSync(join(shotsDir, name)).size;
    if (bytes > 262144) problems.push(`screenshots/${name} is ${bytes} bytes (max 262144)`);
    if (!/\.(jpe?g|png)$/i.test(name)) problems.push(`screenshots/${name} is not a JPEG or PNG`);
    // Dimension gate: long side at most 1280, short side at least 480.
    const dims = imageSize(readFileSync(join(shotsDir, name)));
    if (!dims) problems.push(`screenshots/${name} dimensions could not be read`);
    else {
      const [w, h] = dims;
      if (Math.max(w, h) > 1280) problems.push(`screenshots/${name} is ${w}x${h} (long side max 1280)`);
      if (Math.min(w, h) < 480) problems.push(`screenshots/${name} is ${w}x${h} (short side min 480)`);
    }
  }
  const scenes = existsSync(join(here, 'shots.json'))
    ? (JSON.parse(readFileSync(join(here, 'shots.json'), 'utf8')) as { name: string }[])
    : [];
  for (const scene of scenes) {
    if (!shots.includes(scene.name)) problems.push(`shots.json names ${scene.name} but screenshots/ lacks it`);
  }
  return problems;
}

const problems = preflight();
if (problems.length > 0) {
  console.error(`main.ts pre-flight failed:\n${problems.map((p) => `  - ${p}`).join('\n')}`);
  process.exit(1);
}

mkdirSync(out, { recursive: true });
cpSync(join(here, 'game'), join(out, 'game'), { recursive: true });
mkdirSync(join(out, 'screenshots'), { recursive: true });
cpSync(join(here, 'screenshots'), join(out, 'screenshots'), { recursive: true });

const caps: DossierCaps = {
  text_max_bytes: 163840,
  screenshots: { max: 4, max_bytes: 262144 },
  game_max_files: 993,
  game_max_bytes: 50331648,
  game_path_max_bytes: 1000,
};

try {
  writeFileSync(join(out, 'dossier.json'), buildDossier(out, caps));
  console.log('dossier.json written');
} catch (err) {
  if (err instanceof DossierError) {
    console.error(`main.ts: dossier refused: ${err.message}`);
    process.exit(1);
  }
  throw err;
}
