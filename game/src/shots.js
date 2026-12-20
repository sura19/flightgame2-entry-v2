// shots.js — deterministic screenshot scenes behind ?shot=cover|cockpit|
// drop|landing. Each stages a real mid-sortie moment (same physics state,
// HUD and renderer as live play) so the four hand-in screenshots can be
// reproduced exactly, and each sells a different leg at a glance: cover =
// ring course under way with score on the board, cockpit = lit gauges
// over recognisable coast, drop = crate under parachute over the
// bullseye, landing = short final with the lit strip filling the frame.
// Progress is never zero: a sortie already flown reads as a game.

import { showBanner } from './missions.js';

function airborne(plane, x, y, z, heading, speed, throttle) {
  Object.assign(plane, {
    x, y, z, heading, speed, throttle,
    pitch: 0.05, bank: -0.24, vy: 2, airborne: true, crashed: false,
    propAngle: 0.7,
  });
}

/** Stage `name` on the given plane/sortie; returns the camera view to use. */
export function stageShot(name, plane, sortie, now) {
  if (name === 'cockpit') {
    // Southeast over the island interior toward the last ring, green
    // terrain and forest below — gauges lit, ring ahead, coast beyond.
    airborne(plane, -1150, 344, 300, 2.34, 54, 0.8);
    plane.bank = 0.16; plane.fuel = 68; plane.hull = 92;
    sortie.stage = 0; sortie.ringIndex = 5; sortie.score = 2480; sortie.time = 196;
    return 'cockpit';
  }
  if (name === 'drop') {
    // Westbound over the village green, crate away under its parachute
    // between the plane and the bullseye.
    airborne(plane, 380, 388, 34, -1.34, 47, 0.62);
    plane.bank = 0.12; plane.fuel = 63; plane.hull = 88;
    sortie.stage = 1; sortie.ringIndex = 6; sortie.dropsLanded = 1;
    sortie.score = 2650; sortie.time = 214;
    sortie.crates = [{ x: -118, y: 318, z: -232, vx: -14, vz: 2, vy: -13, landed: false, age: 2.2 }];
    showBanner(sortie, 'SUPPLY AWAY — WATCH HER DOWN', now, 30);
    return 'chase';
  }
  if (name === 'landing') {
    // Short final to RWY 36: threshold close, PAPI lights beside it,
    // edge lights running away north, town off the right wing.
    airborne(plane, 428, 160, 1470, 0.07, 37, 0.3);
    plane.pitch = -0.08; plane.bank = 0.1; plane.vy = -4;
    plane.fuel = 41; plane.hull = 84;
    sortie.stage = 2; sortie.ringIndex = 6; sortie.dropsLanded = 2;
    sortie.score = 3900; sortie.time = 332;
    showBanner(sortie, 'FINAL · RWY 36 — GENTLE NOW', now, 30);
    return 'chase';
  }
  // Cover: three rings threaded, score on the board,
  // banking southwest toward ring 4 with coast and sea beyond.
  airborne(plane, -745, 458, -852, -2.09, 55, 0.82);
  plane.bank = -0.34; plane.fuel = 76; plane.hull = 95;
  sortie.stage = 0; sortie.ringIndex = 3; sortie.score = 1780; sortie.time = 141;
  showBanner(sortie, 'RING 3/6 · +560 — NEXT RING AHEAD', now, 30);
  return 'chase';
}
