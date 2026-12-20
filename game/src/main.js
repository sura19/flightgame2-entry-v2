// main.js — boot, the frame loop and the sortie rules that tie the modules
// together: ring threading, crate drops, landing grades, score, banners,
// screens (title / flying / paused / crashed / results) and sound cues.
// ?shot=cover|cockpit|drop|landing stages a screenshot scene instead.

import { scatterWorld, heightAt, onRunway } from './terrain.js';
import { makeCamera, headingDir } from './camera.js';
import { createPlane, stepPlane } from './flight-model.js';
import { createSortie, showBanner, spawnFx, RINGS, RING_RADIUS, DROP_TARGET, DROPS_NEEDED } from './missions.js';
import { drawSky, drawTerrain, drawRunway, drawDropTarget, drawScenery, drawRings, drawCrates, drawFx } from './render-world.js';
import { drawPlaneShadow, drawChasePlane, drawCockpitFrame } from './aircraft.js';
import { drawHud, drawCockpitPanel, drawTitle, drawOverlay } from './hud-instruments.js';
import { createInput } from './input.js';
import { createAudio } from './audio.js';
import { stageShot } from './shots.js';

const canvas = document.getElementById('game');
const status = document.getElementById('status');
const ctx = canvas.getContext('2d');
const world = scatterWorld();
const input = createInput(canvas);
const audio = createAudio();

let plane = createPlane();
let sortie = createSortie();
let screen = 'title'; // title | flying | paused | crashed | results
let view = 'chase';
let buttons = [];
let warningAt = 0;

function resize() {
  const dpr = Math.min(window.devicePixelRatio || 1, 1.5);
  canvas.width = Math.round(window.innerWidth * dpr);
  canvas.height = Math.round(window.innerHeight * dpr);
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
}
window.addEventListener('resize', resize);
resize();

function resetSortie() {
  plane = createPlane();
  sortie = createSortie();
  view = 'chase';
}

function announce(message) { status.textContent = message; }

function startFlying() {
  audio.unlock();
  audio.click();
  screen = 'flying';
  showBanner(sortie, 'FULL THROTTLE (W) — ROTATE AT 165 KM/H', performance.now() / 1000, 4);
  announce('Sortie started. Full throttle with W, rotate with the up arrow.');
}

/** Ring threading: did the segment prev→now pierce the active ring disc? */
function checkRing(prev) {
  if (sortie.stage !== 0) return;
  const ring = RINGS[sortie.ringIndex];
  const before = RINGS[sortie.ringIndex - 1] || { x: 500, z: 1030 };
  let nx = ring.x - before.x, nz = ring.z - before.z;
  const nl = Math.hypot(nx, nz) || 1; nx /= nl; nz /= nl;
  const dPrev = (prev.x - ring.x) * nx + (prev.z - ring.z) * nz;
  const dNow = (plane.x - ring.x) * nx + (plane.z - ring.z) * nz;
  if (dPrev === 0 || Math.sign(dPrev) === Math.sign(dNow)) return;
  const t = dPrev / (dPrev - dNow);
  const cx = prev.x + (plane.x - prev.x) * t;
  const cy = prev.y + (plane.y - prev.y) * t;
  const cz = prev.z + (plane.z - prev.z) * t;
  const radial = Math.hypot(cx - ring.x, cy - ring.y, cz - ring.z);
  const now = performance.now() / 1000;
  if (radial <= RING_RADIUS) {
    const centred = Math.round(400 + (1 - radial / RING_RADIUS) * 200);
    sortie.score += centred;
    spawnFx(sortie, ring.x, ring.y, ring.z, '#ffc44d', 30, 34);
    sortie.ringIndex += 1;
    audio.ring();
    if (sortie.ringIndex >= RINGS.length) {
      sortie.stage = 1;
      sortie.log.push(`Ring course clear — ${RINGS.length} rings threaded`);
      showBanner(sortie, 'RINGS CLEAR! DROP SUPPLIES INTO THE VILLAGE', now, 4);
      announce('Ring course clear. Drop supplies into the village with space.');
    } else {
      showBanner(sortie, `RING ${sortie.ringIndex}/${RINGS.length} · +${centred}`, now, 2.2);
    }
  } else if (radial <= RING_RADIUS * 2.1) {
    showBanner(sortie, 'SO CLOSE — LOOP BACK THROUGH THE GOLD RING', now, 2.4);
  }
}

function dropCrate() {
  const now = performance.now() / 1000;
  if (sortie.stage !== 1) {
    showBanner(sortie, sortie.stage === 0 ? 'FINISH THE RINGS BEFORE DROPPING' : 'CRATES DELIVERED — LAND NOW', now, 2.2);
    return;
  }
  if (!plane.airborne || sortie.dropCooldown > 0) return;
  const dir = headingDir(plane.heading);
  sortie.crates.push({
    x: plane.x, y: plane.y - 4, z: plane.z,
    vx: dir.x * plane.speed * 0.42, vz: dir.z * plane.speed * 0.42,
    vy: plane.vy, landed: false, age: 0,
  });
  sortie.dropCooldown = 1.4;
  audio.drop();
  showBanner(sortie, 'SUPPLY AWAY — WATCH HER DOWN', now, 2.2);
}

function stepCrates(dt) {
  const now = performance.now() / 1000;
  sortie.dropCooldown = Math.max(0, sortie.dropCooldown - dt);
  for (const crate of sortie.crates) {
    if (crate.landed) continue;
    crate.age += dt;
    crate.vy = Math.max(crate.vy - 26 * dt, crate.age > 0.45 ? -21 : -38);
    crate.vx += (3 - crate.vx) * dt * 0.35; // trade wind pushes east
    crate.vz += (0 - crate.vz) * dt * 0.35;
    crate.x += crate.vx * dt;
    crate.z += crate.vz * dt;
    crate.y += crate.vy * dt;
    const ground = Math.max(heightAt(crate.x, crate.z), 0);
    if (crate.y <= ground + 6) {
      crate.y = ground + 6;
      crate.landed = true;
      const miss = Math.hypot(crate.x - DROP_TARGET.x, crate.z - DROP_TARGET.z);
      if (miss <= DROP_TARGET.radius) {
        const points = Math.round(500 + (1 - miss / DROP_TARGET.radius) * 400);
        sortie.dropsLanded += 1;
        sortie.score += points;
        spawnFx(sortie, crate.x, crate.y + 14, crate.z, '#69d97c', 30, 24);
        audio.delivered();
        if (sortie.dropsLanded >= DROPS_NEEDED) {
          sortie.stage = 2;
          sortie.log.push('Supplies delivered — the village eats tonight');
          showBanner(sortie, 'DELIVERED! NOW LAND ON RWY 36', now, 4);
          announce('Supplies delivered. Land on runway 36 and stop.');
        } else {
          showBanner(sortie, `CRATE DOWN IN THE VILLAGE · +${points} — ONE MORE`, now, 3);
        }
      } else {
        showBanner(sortie, `CRATE MISSED BY ${Math.round(miss)} M — LINE UP AND DROP AGAIN`, now, 3);
      }
    }
  }
}

function handleEvents(events) {
  const now = performance.now() / 1000;
  for (const event of events) {
    if (event === 'takeoff') showBanner(sortie, 'AIRBORNE — FOLLOW THE GOLD DIAMOND', now, 3);
    if (event === 'smooth-landing' || event === 'landing'
      || event === 'hard-landing' || event === 'rough-landing') {
      spawnFx(sortie, plane.x, plane.y + 2, plane.z, '#e8e3d5', 22, 15);
    }
    if (event === 'smooth-landing' || event === 'landing') {
      audio.thump();
      sortie.landingGrade = event === 'smooth-landing' ? 'greased it on' : 'firm but safe';
      if (sortie.stage === 2) showBanner(sortie, 'TOUCHDOWN! BRAKE (B) TO A STOP', now, 3.5);
      else showBanner(sortie, 'DOWN SAFE — REFUEL & PATCH, THEN TAKE OFF AGAIN', now, 3.5);
    }
    if (event === 'hard-landing' || event === 'rough-landing') {
      audio.thump();
      showBanner(sortie, event === 'hard-landing' ? 'HARD LANDING — HULL DAMAGED' : 'ROUGH FIELD LANDING — HULL DAMAGED', now, 3.5);
    }
    if (event === 'crash') {
      audio.crash();
      screen = 'crashed';
      announce(`Sortie lost. ${plane.crashReason}.`);
    }
    if (event === 'pull-up' && now - warningAt > 1.4) {
      warningAt = now;
      audio.warning();
    }
  }
}

function stepGame(dt) {
  const prev = { x: plane.x, y: plane.y, z: plane.z };
  const events = stepPlane(plane, input.controls(), dt);
  handleEvents(events);
  checkRing(prev);
  stepCrates(dt);
  for (const f of sortie.fx) {
    f.age += dt;
    f.x += f.vx * dt; f.y += f.vy * dt; f.z += f.vz * dt;
    f.vy -= 9 * dt;
  }
  sortie.fx = sortie.fx.filter((f) => f.age < f.life);
  sortie.time += dt;

  if (input.consume('Space')) dropCrate();
  if (input.consume('KeyC')) view = view === 'chase' ? 'cockpit' : 'chase';
  if (input.consume('KeyM')) showBanner(sortie, audio.toggleMute() ? 'SOUND OFF' : 'SOUND ON', performance.now() / 1000, 1.6);
  if (input.consume('KeyP') || input.consume('Escape')) screen = 'paused';
  if (input.consume('KeyR')) { resetSortie(); screen = 'flying'; startFlying(); }

  // Mission 3 completes parked on the strip after the deliveries.
  if (sortie.stage === 2 && !plane.airborne && plane.speed < 3 && onRunway(plane.x, plane.z)) {
    sortie.stage = 3;
    const fuelBonus = Math.round(plane.fuel * 4);
    const hullBonus = Math.round(plane.hull * 4);
    sortie.score += 800 + fuelBonus + hullBonus;
    sortie.log.push(`Landed on RWY 36 — ${sortie.landingGrade || 'safe'}`);
    sortie.log.push(`Fuel remaining bonus +${fuelBonus} · hull bonus +${hullBonus}`);
    screen = 'results';
    announce('Sortie complete. Well flown.');
  }
  audio.setEngine(plane.throttle, plane.speed, screen === 'flying');
}

function draw(now) {
  const w = window.innerWidth, h = window.innerHeight;
  const cam = makeCamera(plane, view, w, h);
  drawSky(ctx, cam, plane, world, w, h, now);
  drawTerrain(ctx, cam, plane);
  drawDropTarget(ctx, cam, sortie.stage === 1, now);
  drawRunway(ctx, cam, now);
  drawScenery(ctx, cam, world, now);
  drawRings(ctx, cam, sortie, now);
  drawCrates(ctx, cam, sortie, now);
  drawFx(ctx, cam, sortie);
  if (view === 'cockpit') {
    drawCockpitFrame(ctx, plane, w, h, now);
    drawCockpitPanel(ctx, plane, w, h);
  } else {
    drawPlaneShadow(ctx, cam, plane);
    drawChasePlane(ctx, plane, w, h, now);
  }
  buttons = [];
  if (screen === 'title') buttons = drawTitle(ctx, w, h);
  else {
    drawHud(ctx, plane, sortie, cam, w, h, now, view);
    if (screen !== 'flying') buttons = drawOverlay(ctx, screen, plane, sortie, w, h);
  }
}

function handleClicks() {
  const click = input.takeClick();
  if (!click) return;
  audio.unlock();
  const hit = buttons.find((b) => click.x >= b.x && click.x <= b.x + b.w
    && click.y >= b.y && click.y <= b.y + b.h);
  if (!hit) return;
  if (hit.id === 'start') startFlying();
  if (hit.id === 'resume') { audio.click(); screen = 'flying'; }
  if (hit.id === 'restart') { resetSortie(); screen = 'flying'; startFlying(); }
}

const params = new URLSearchParams(window.location.search);
const shot = params.get('shot');
if (shot) {
  const now = performance.now() / 1000;
  view = stageShot(shot, plane, sortie, now);
  screen = 'flying';
  let painted = 0;
  const paint = () => {
    draw(now + 0.4);
    painted += 1;
    if (painted < 2) requestAnimationFrame(paint);
    else window.__shotReady = true;
  };
  requestAnimationFrame(paint);
} else {
  let last = performance.now();
  const frame = (t) => {
    const dt = Math.min((t - last) / 1000, 0.05);
    last = t;
    handleClicks();
    if (screen === 'title' && (input.consume('Enter') || input.consume('Space'))) startFlying();
    if (screen === 'flying') stepGame(dt);
    else {
      if (input.consume('KeyP') && screen === 'paused') screen = 'flying';
      if (input.consume('KeyR') && screen !== 'title') { resetSortie(); screen = 'flying'; startFlying(); }
      if (input.consume('Enter') && screen === 'crashed') { resetSortie(); screen = 'flying'; startFlying(); }
      audio.setEngine(0, 0, false);
    }
    input.clearFrame();
    draw(t / 1000);
    requestAnimationFrame(frame);
  };
  requestAnimationFrame(frame);
}

// Exposed for automated play-testing; harmless in normal play.
window.__senja = { get plane() { return plane; }, get sortie() { return sortie; }, get screen() { return screen; } };
