// terrain.js — the island of Pulau Senja: height field, landmarks and the
// deterministic scatter (trees, houses, boats, clouds) the renderer draws.
// Everything is a pure function of position, so the world is identical on
// every load and in every screenshot.

export const VOLCANO = { x: -900, z: -1400, peak: 560 };
export const RUNWAY = { x: 500, z: 700, length: 920, width: 62, heading: 0, name: 'RWY 36' };
export const TOWN = { x: 980, z: 320 };
export const VILLAGE = { x: -520, z: -180 }; // supply-drop target village
export const LIGHTHOUSE = { x: -1420, z: 560 };

const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
const smooth = (t) => { t = clamp(t, 0, 1); return t * t * (3 - 2 * t); };

/** Blend `h` toward a flat plateau near (cx, cz): fully flat inside the
 *  inner half of the radius (so the runway strip is never buried by a
 *  hillside), easing back to natural terrain at the rim. */
function plateau(h, x, z, cx, cz, r, flat) {
  const d = Math.hypot(x - cx, z - cz);
  return h + (flat - h) * smooth((r - d) / (r * 0.48));
}

/** Ground height in metres at world (x, z). Below 0 is sea. */
export function heightAt(x, z) {
  // One big island, longer north-south, falling away into the sea.
  const d = Math.hypot(x / 2150, (z + 200) / 2450);
  let h = (1 - Math.pow(d, 1.6)) * 310 - 26;
  const inland = clamp(1 - d, 0, 1);
  // Rolling hills, only where there is land to roll.
  h += (Math.sin(x * 0.0041 + 1.7) * Math.cos(z * 0.0034 - 0.6)
      + Math.sin((x + z) * 0.0021 + 0.4)) * 30 * inland;
  h += Math.sin(x * 0.011) * Math.cos(z * 0.009) * 7 * inland;
  // The volcano: a broad cone with a dipped, glowing crater.
  const vd = Math.hypot(x - VOLCANO.x, z - VOLCANO.z);
  h += Math.max(0, VOLCANO.peak * (1 - vd / 980));
  h -= 84 * Math.exp(-((vd / 150) ** 2));
  // Flat places people built on: airfield, town, drop village, lighthouse point.
  h = plateau(h, x, z, RUNWAY.x, RUNWAY.z, 950, 44);
  h = plateau(h, x, z, TOWN.x, TOWN.z, 430, 58);
  h = plateau(h, x, z, VILLAGE.x, VILLAGE.z, 380, 76);
  h = plateau(h, x, z, LIGHTHOUSE.x, LIGHTHOUSE.z, 260, 26);
  return h;
}

export const isSea = (x, z) => heightAt(x, z) < 1.5;

/** True when (x, z) is on the runway strip itself. */
export function onRunway(x, z) {
  return Math.abs(x - RUNWAY.x) <= RUNWAY.width / 2
    && Math.abs(z - RUNWAY.z) <= RUNWAY.length / 2;
}

/** Small deterministic hash → [0, 1), for scatter and colour variation. */
export function hash2(a, b) {
  let n = Math.sin(a * 127.1 + b * 311.7) * 43758.5453;
  return n - Math.floor(n);
}

/** Seeded scatter of world dressing, generated once at boot. */
export function scatterWorld() {
  const trees = [], houses = [], boats = [], clouds = [];
  let seed = 20261220;
  const rnd = () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 4294967296; };

  for (let i = 0; i < 900 && trees.length < 340; i++) {
    const x = (rnd() - 0.5) * 4000, z = (rnd() - 0.5) * 4600 - 200;
    const h = heightAt(x, z);
    if (h < 14 || h > 250 || onRunway(x, z)) continue;
    if (Math.hypot(x - TOWN.x, z - TOWN.z) < 300) continue;
    trees.push({ x, z, h, s: 0.8 + rnd() * 0.9, tone: rnd() });
  }
  const houseAt = (cx, cz, spread) => {
    const x = cx + (rnd() - 0.5) * spread, z = cz + (rnd() - 0.5) * spread * 0.8;
    if (Math.abs(x - RUNWAY.x) < 110 && Math.abs(z - RUNWAY.z) < RUNWAY.length / 2 + 130) return;
    houses.push({ x, z, h: heightAt(x, z), w: 26 + rnd() * 30, tall: 14 + rnd() * 22,
      roof: rnd(), lit: 0.5 + rnd() * 0.5 });
  };
  for (let i = 0; i < 52; i++) houseAt(TOWN.x, TOWN.z, 620);
  for (let i = 0; i < 18; i++) houseAt(VILLAGE.x, VILLAGE.z, 420);
  for (let i = 0; i < 10; i++) houseAt(820, 1240, 340); // airfield hamlet, clear of the strip
  for (let i = 0; i < 9; i++) {
    const x = (rnd() - 0.5) * 5200, z = (rnd() - 0.5) * 5600 - 200;
    if (isSea(x, z)) boats.push({ x, z, a: rnd() * Math.PI * 2, s: 0.8 + rnd() });
  }
  for (let i = 0; i < 42; i++) {
    clouds.push({ x: (rnd() - 0.5) * 6400, z: (rnd() - 0.5) * 6800 - 200,
      y: 640 + rnd() * 320, s: 130 + rnd() * 260, tone: rnd() });
  }
  return { trees, houses, boats, clouds };
}

/** Sunset palette for a terrain cell, by height and a variation hash. */
export function groundColour(h, vary) {
  if (h < 1.5) return [24, 96, 118];                    // sea
  if (h < 9) return [232, 196, 138];                    // sand
  if (h < 60) return [104 + vary * 26, 156, 74];        // meadow
  if (h < 150) return [62 + vary * 22, 122, 62];        // forest green
  if (h < 260) return [92 + vary * 18, 116, 66];        // high scrub
  if (h < 400) return [128, 104, 88];                   // volcanic rock
  return [96, 82, 84];                                  // ash near the crater
}
