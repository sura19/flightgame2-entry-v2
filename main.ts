// Senja Rescue v2 — entry program (Node 22, standard library only).
//
// One sunset sortie over Pulau Senja in three legs: thread six golden
// rings, parachute two supply crates into the village, then land on
// RWY 36 — fuel and hull carry across every leg, so each one is a
// decision. The game lives in game/ as plain static files (index.html
// plus ES modules, no library, no network request) and its screenshots
// in screenshots/. This program hands both in: it copies them beside
// the output directory and writes dossier.json — the summary the judge
// reads — with the vendored make.fun library in vendor/makefun-game.ts.
//
// Before handing anything in it preflights the entry the way the
// scorer will: the game must open from game/index.html, the hand-in
// must carry 3 or 4 screenshots within the size cap (the first by name
// is the cover the judge sees large), and no game source may reach for
// the network — the bounty is offline by rule, so a stray fetch, XHR
// or WebSocket fails the run here instead of in the sandbox.
//
// Run it the way the grader does, or locally with an output stand-in:
//   mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts
// Play the game by serving game/ with any static file server, e.g.
//   python3 -m http.server --directory game 8080
// The four screenshots are real renders, reproducible in the browser
// via ?shot=cover|cockpit|drop|landing (see shots.json).

import {
  cpSync, existsSync, mkdirSync, readdirSync, readFileSync, statSync,
  writeFileSync,
} from 'node:fs';
import { join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildDossier, DossierError, type DossierCaps } from './vendor/makefun-game.ts';

const here = fileURLToPath(new URL('.', import.meta.url));
const out = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';
const gameDir = join(here, 'game');
const shotsDir = join(here, 'screenshots');

// The caps the scorer enforces: at most 4 screenshots of 256 KiB each, a
// bounded game tree, and a dossier text budget the outline must fit.
const caps: DossierCaps = {
  text_max_bytes: 163840,
  screenshots: { max: 4, max_bytes: 262144 },
  game_max_files: 993,
  game_max_bytes: 50331648,
  game_path_max_bytes: 1000,
};

/** Every file under `dir`, as sorted paths relative to it. */
function listFiles(dir: string): string[] {
  if (!existsSync(dir)) return [];
  const found: string[] = [];
  const walk = (at: string) => {
    for (const entry of readdirSync(at, { withFileTypes: true })) {
      const full = join(at, entry.name);
      if (entry.isDirectory()) walk(full);
      else if (entry.isFile()) found.push(relative(dir, full));
    }
  };
  walk(dir);
  return found.sort();
}

function fail(message: string): never {
  console.error(`preflight: ${message}`);
  process.exit(1);
}

// --- Preflight: fail loudly here, not in the grader's sandbox. ---
if (!existsSync(join(gameDir, 'index.html'))) {
  fail('game/index.html is missing — the game must open from its own files');
}
const gameFiles = listFiles(gameDir);
if (gameFiles.length > caps.game_max_files) {
  fail(`game/ holds ${gameFiles.length} files, over the ${caps.game_max_files} cap`);
}

// Offline by rule: scan the game's own sources for network reach. The
// vendored library under vendor/ is the hand-in tool, not the game, so
// only game/ is scanned.
const NETWORK_REACH = /\bfetch\s*\(|XMLHttpRequest|new\s+WebSocket|EventSource|sendBeacon/;
for (const rel of gameFiles) {
  if (!/\.(html|js|mjs|css)$/i.test(rel)) continue;
  const source = readFileSync(join(gameDir, rel), 'utf8');
  if (NETWORK_REACH.test(source)) {
    fail(`game/${rel} reaches for the network — this bounty plays offline`);
  }
}

const shots = listFiles(shotsDir).filter((name) => /\.(jpe?g|png)$/i.test(name));
if (shots.length < 3 || shots.length > caps.screenshots.max) {
  fail(`expected 3-4 screenshots, found ${shots.length}`);
}
for (const shot of shots) {
  const bytes = statSync(join(shotsDir, shot)).size;
  if (bytes > caps.screenshots.max_bytes) {
    fail(`screenshots/${shot} is ${bytes} bytes, over the ${caps.screenshots.max_bytes} cap`);
  }
}
// The cover is the first screenshot by name and the one the judge sees
// large, so it must sort first on purpose, not by accident.
if (!/^1-/.test(shots[0])) {
  fail(`cover screenshot ${shots[0]} must be named 1-… so it sorts first`);
}
// shots.json is the reproducibility manifest (?shot=… scenes); if it
// names a screenshot that is not on disk, the hand-in and the manifest
// have drifted apart and one of them is stale.
const manifestPath = join(here, 'shots.json');
if (existsSync(manifestPath)) {
  const manifest = JSON.parse(readFileSync(manifestPath, 'utf8')) as
    Array<{ name: string; query: string }>;
  const named = manifest.map((entry) => entry.name).sort();
  if (JSON.stringify(named) !== JSON.stringify(shots)) {
    fail(`shots.json names [${named.join(', ')}] but screenshots/ holds [${shots.join(', ')}]`);
  }
}

// --- Hand in: copy the game and screenshots, write the dossier. ---
mkdirSync(out, { recursive: true });
cpSync(gameDir, join(out, 'game'), { recursive: true });
mkdirSync(join(out, 'screenshots'), { recursive: true });
cpSync(shotsDir, join(out, 'screenshots'), { recursive: true });

try {
  const dossier = buildDossier(out, caps);
  writeFileSync(join(out, 'dossier.json'), dossier);
  const gameBytes = gameFiles.reduce(
    (sum, rel) => sum + statSync(join(gameDir, rel)).size, 0);
  console.log(
    `Senja Rescue handed in: game/ (${gameFiles.length} files, ${gameBytes} bytes) `
    + `+ ${shots.length} screenshots (${shots[0]} is the cover), `
    + `dossier.json ${dossier.length} bytes`);
} catch (err) {
  if (err instanceof DossierError) {
    // The grader keeps a run's output from you, so say plainly what was
    // refused and let a local run be where it gets read and fixed.
    console.error(`dossier refused: ${err.message}`);
    process.exitCode = 1;
  } else {
    throw err;
  }
}
