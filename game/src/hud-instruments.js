// hud-instruments.js — everything the pilot reads: mission panel, compass
// tape, big ALT / SPD / HDG readouts, throttle-fuel-hull bars, the target
// diamond with range, warnings, and (in cockpit view) a lit instrument
// panel with altimeter, airspeed, artificial horizon and fuel gauge.
// Also the title briefing, pause, crash and results screens with buttons.

import { missionTitle, missionObjective, currentTarget, RINGS } from './missions.js';
import { altitudeM, speedKmh, headingDeg, STALL_SPEED } from './flight-model.js';

const PANEL = 'rgba(13,20,34,0.78)';
const AMBER = '#ffc44d';
const CYAN = '#7fe3ff';
const WHITE = '#f7f3e8';

function panel(ctx, x, y, w, h) {
  ctx.fillStyle = PANEL;
  ctx.strokeStyle = 'rgba(255,196,77,0.55)';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, 12);
  ctx.fill(); ctx.stroke();
}

function text(ctx, str, x, y, size, colour = WHITE, align = 'left', weight = 700) {
  ctx.font = `${weight} ${size}px "Segoe UI", system-ui, sans-serif`;
  ctx.textAlign = align;
  ctx.textBaseline = 'middle';
  ctx.fillStyle = colour;
  ctx.fillText(str, x, y);
}

function bar(ctx, x, y, w, frac, colour, label, value) {
  text(ctx, label, x, y, 15, CYAN);
  ctx.fillStyle = 'rgba(255,255,255,0.16)';
  ctx.beginPath(); ctx.roundRect(x + 52, y - 8, w, 16, 8); ctx.fill();
  ctx.fillStyle = colour;
  if (frac > 0.01) {
    ctx.beginPath(); ctx.roundRect(x + 52, y - 8, w * Math.max(0.03, frac), 16, 8); ctx.fill();
  }
  text(ctx, value, x + 60 + w, y, 15, WHITE);
}

/** Compass tape across the top centre, heading bug in the middle. */
function drawCompass(ctx, plane, w) {
  const cx = w / 2, y = 34, half = 190;
  panel(ctx, cx - half - 14, 10, half * 2 + 28, 48);
  const hdg = headingDeg(plane);
  ctx.save();
  ctx.beginPath(); ctx.rect(cx - half, 12, half * 2, 44); ctx.clip();
  const firstTick = Math.ceil((hdg - 62) / 15) * 15;
  for (let tick = firstTick; tick <= hdg + 62; tick += 15) {
    const deg = ((tick % 360) + 360) % 360;
    const x = cx + (tick - hdg) * 3.1;
    const cardinal = { 0: 'N', 45: 'NE', 90: 'E', 135: 'SE', 180: 'S', 225: 'SW', 270: 'W', 315: 'NW' }[deg];
    const label = cardinal || (deg % 30 === 0 ? String(deg / 10).padStart(2, '0') : '');
    if (label && Math.abs(x - cx) < half - 16) text(ctx, label, x, y, cardinal ? 19 : 15, deg === 0 ? AMBER : WHITE, 'center');
    ctx.fillStyle = 'rgba(255,255,255,0.6)';
    ctx.fillRect(x - 1, y + 13, 2, 7);
  }
  ctx.restore();
  ctx.fillStyle = AMBER;
  ctx.beginPath();
  ctx.moveTo(cx - 8, 58); ctx.lineTo(cx + 8, 58); ctx.lineTo(cx, 68);
  ctx.closePath(); ctx.fill();
}

/** The full in-flight HUD. */
export function drawHud(ctx, plane, sortie, cam, w, h, now, view) {
  // Mission panel, top left, with leg pips so progress reads at a glance:
  // filled = leg flown, ring = leg in hand, dim = still to come.
  panel(ctx, 16, 14, 372, 92);
  text(ctx, '✚ SENJA RESCUE', 32, 38, 21, AMBER);
  for (let leg = 0; leg < 3; leg++) {
    const px = 300 + leg * 30, py = 38;
    ctx.beginPath(); ctx.arc(px, py, 9, 0, Math.PI * 2);
    if (leg < sortie.stage) { ctx.fillStyle = '#69d97c'; ctx.fill(); }
    else if (leg === sortie.stage) {
      ctx.strokeStyle = AMBER; ctx.lineWidth = 3; ctx.stroke();
      ctx.beginPath(); ctx.arc(px, py, 3.5, 0, Math.PI * 2);
      ctx.fillStyle = AMBER; ctx.fill();
    } else { ctx.strokeStyle = 'rgba(247,243,232,0.35)'; ctx.lineWidth = 2; ctx.stroke(); }
  }
  text(ctx, missionTitle(sortie), 32, 64, 16, CYAN);
  text(ctx, missionObjective(sortie), 32, 88, 15.5, WHITE, 'left', 600);

  drawCompass(ctx, plane, w);

  // Score and sortie clock, top right.
  panel(ctx, w - 216, 14, 200, 92);
  text(ctx, 'SCORE', w - 196, 38, 15, CYAN);
  text(ctx, String(sortie.score).padStart(5, '0'), w - 36, 38, 24, WHITE, 'right');
  const mm = String(Math.floor(sortie.time / 60)).padStart(2, '0');
  const ss = String(Math.floor(sortie.time % 60)).padStart(2, '0');
  text(ctx, 'TIME', w - 196, 72, 15, CYAN);
  text(ctx, `${mm}:${ss}`, w - 36, 72, 24, WHITE, 'right');

  // Big flight readouts, bottom left: altitude, speed, heading, vertical speed.
  const blY = view === 'cockpit' ? h - 284 : h - 138;
  panel(ctx, 16, blY, 330, 122);
  text(ctx, 'ALT', 34, blY + 32, 16, CYAN);
  text(ctx, `${altitudeM(plane)} m`, 92, blY + 32, 34, WHITE);
  text(ctx, 'SPD', 34, blY + 76, 16, CYAN);
  text(ctx, `${speedKmh(plane)} km/h`, 92, blY + 76, 34,
    plane.airborne && plane.speed < STALL_SPEED + 6 ? '#ff7a5c' : WHITE);
  text(ctx, `HDG ${String(headingDeg(plane)).padStart(3, '0')}°`, 34, blY + 106, 16, AMBER);
  const vs = plane.vy >= 0 ? `▲ ${plane.vy.toFixed(0)}` : `▼ ${Math.abs(plane.vy).toFixed(0)}`;
  text(ctx, `V/S ${vs} m/s`, 168, blY + 106, 16, WHITE);

  // Engine and airframe bars, bottom right.
  const brY = view === 'cockpit' ? h - 284 : h - 138;
  panel(ctx, w - 356, brY, 340, 122);
  bar(ctx, w - 336, brY + 30, 168, plane.throttle, AMBER, 'THR', `${Math.round(plane.throttle * 100)}%`);
  bar(ctx, w - 336, brY + 66, 168, plane.fuel / 100,
    plane.fuel < 22 ? '#ff7a5c' : '#69d97c', 'FUEL', `${Math.round(plane.fuel)}%`);
  bar(ctx, w - 336, brY + 102, 168, plane.hull / 100,
    plane.hull < 35 ? '#ff7a5c' : CYAN, 'HULL', `${Math.round(plane.hull)}%`);

  // Target diamond with range, or an edge arrow when it is off-screen.
  const target = currentTarget(sortie);
  const tp = cam.project(target.x, target.y, target.z);
  const range = Math.round(Math.hypot(target.x - plane.x, target.z - plane.z));
  if (tp && tp.x > 30 && tp.x < w - 30 && tp.y > 80 && tp.y < h - 60) {
    ctx.strokeStyle = AMBER;
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(tp.x, tp.y - 20); ctx.lineTo(tp.x + 20, tp.y);
    ctx.lineTo(tp.x, tp.y + 20); ctx.lineTo(tp.x - 20, tp.y);
    ctx.closePath(); ctx.stroke();
    // Range label on its own dark pill, above the diamond: readable over
    // sky, terrain, bullseye or fuselage, never swallowed by the plane.
    const label = `${target.label} · ${range} m`;
    ctx.font = '700 18px "Segoe UI", system-ui, sans-serif';
    const labelW = ctx.measureText(label).width + 26;
    const labelX = Math.max(labelW / 2 + 8, Math.min(w - labelW / 2 - 8, tp.x));
    panel(ctx, labelX - labelW / 2, tp.y - 62, labelW, 32);
    text(ctx, label, labelX, tp.y - 45, 18, AMBER, 'center');
  } else if (tp && tp.x > 30 && tp.x < w - 30) {
    // On bearing but out of frame vertically (drop zone below, ring
    // above): arrow on the edge it left by, label pill beside it.
    const below = tp.y >= h - 60;
    const ax = tp.x, ay = below ? h - 168 : 150;
    ctx.fillStyle = AMBER;
    ctx.beginPath();
    if (below) { ctx.moveTo(ax, ay + 18); ctx.lineTo(ax - 14, ay - 8); ctx.lineTo(ax + 14, ay - 8); }
    else { ctx.moveTo(ax, ay - 18); ctx.lineTo(ax - 14, ay + 8); ctx.lineTo(ax + 14, ay + 8); }
    ctx.closePath(); ctx.fill();
    const label = `${target.label} · ${range} m`;
    ctx.font = '700 18px "Segoe UI", system-ui, sans-serif';
    const labelW = ctx.measureText(label).width + 26;
    const labelX = Math.max(labelW / 2 + 8, Math.min(w - labelW / 2 - 8, ax));
    panel(ctx, labelX - labelW / 2, below ? ay - 52 : ay + 20, labelW, 32);
    text(ctx, label, labelX, below ? ay - 35 : ay + 37, 18, AMBER, 'center');
  } else {
    const bearing = Math.atan2(target.x - plane.x, -(target.z - plane.z));
    let rel = bearing - plane.heading;
    rel = Math.atan2(Math.sin(rel), Math.cos(rel));
    const ax = w / 2 + Math.sin(rel) * (w / 2 - 90);
    const ay = 128;
    ctx.fillStyle = AMBER;
    ctx.save();
    ctx.translate(ax, ay);
    ctx.rotate(rel > 0 ? Math.PI / 2 : -Math.PI / 2);
    if (Math.abs(rel) > 2.6) ctx.rotate(Math.PI / 2);
    ctx.beginPath();
    ctx.moveTo(0, -16); ctx.lineTo(13, 12); ctx.lineTo(-13, 12);
    ctx.closePath(); ctx.fill();
    ctx.restore();
    text(ctx, `${target.label} ${range} m`, ax, ay + 30, 16, AMBER, 'center');
  }

  // Flight-path marker at centre.
  ctx.strokeStyle = 'rgba(127,227,255,0.9)';
  ctx.lineWidth = 2.5;
  ctx.beginPath();
  ctx.arc(w / 2, h / 2, 13, 0, Math.PI * 2);
  ctx.moveTo(w / 2 - 30, h / 2); ctx.lineTo(w / 2 - 16, h / 2);
  ctx.moveTo(w / 2 + 16, h / 2); ctx.lineTo(w / 2 + 30, h / 2);
  ctx.stroke();

  // Warnings, impossible to miss.
  const warnings = [];
  if (plane.airborne && plane.speed < STALL_SPEED + 4) warnings.push('⚠ STALL — NOSE DOWN, ADD POWER');
  if (plane.fuel < 22 && plane.fuel > 0) warnings.push('⚠ LOW FUEL — LAND ON THE STRIP TO REFUEL');
  if (plane.fuel <= 0) warnings.push('⚠ ENGINE OUT — GLIDE TO THE STRIP');
  if (plane.hull < 35) warnings.push('⚠ HULL CRITICAL — LAND GENTLY');
  warnings.forEach((msg, i) => {
    if (Math.floor(now * 2) % 2 === 0 || i > 0) {
      panel(ctx, w / 2 - 260, 116 + i * 44, 520, 38);
      text(ctx, msg, w / 2, 135 + i * 44, 18, '#ffb09a', 'center');
    }
  });

  // Centre banner for mission events.
  if (sortie.banner && now < sortie.bannerUntil) {
    panel(ctx, w / 2 - 330, h * 0.2, 660, 62);
    text(ctx, sortie.banner, w / 2, h * 0.2 + 32, 27, AMBER, 'center');
  }

  // Controls reminder, small, bottom centre (the cockpit panel lives there).
  if (view !== 'cockpit') {
    text(ctx, 'W/S throttle · A/D bank · ↑ climb ↓ descend · SPACE drop · C camera · P pause',
      w / 2, h - 18, 14.5, 'rgba(247,243,232,0.85)', 'center', 600);
  }
}

/** Lit round gauges for the cockpit instrument panel. */
export function drawCockpitPanel(ctx, plane, w, h) {
  const panelY = h - 152;
  ctx.fillStyle = '#23272f';
  ctx.beginPath();
  ctx.roundRect(w * 0.13, panelY, w * 0.74, 152, [18, 18, 0, 0]);
  ctx.fill();
  ctx.fillStyle = '#31363f';
  ctx.fillRect(w * 0.13, panelY, w * 0.74, 10);
  // Panel screws: flown, not drawn.
  ctx.fillStyle = '#9aa1ad';
  for (const fx of [0.155, 0.845]) {
    ctx.beginPath(); ctx.arc(w * fx, panelY + 26, 4, 0, Math.PI * 2); ctx.fill();
    ctx.beginPath(); ctx.arc(w * fx, h - 18, 4, 0, Math.PI * 2); ctx.fill();
  }
  const gauge = (cx, label, draw) => {
    const cy = panelY + 72, r = 47;
    // Amber backlight halo, then the lit dial itself.
    const halo = ctx.createRadialGradient(cx, cy, r * 0.4, cx, cy, r * 1.35);
    halo.addColorStop(0, 'rgba(255,196,77,0.20)');
    halo.addColorStop(1, 'rgba(255,196,77,0)');
    ctx.fillStyle = halo;
    ctx.beginPath(); ctx.arc(cx, cy, r * 1.35, 0, Math.PI * 2); ctx.fill();
    ctx.beginPath(); ctx.arc(cx, cy, r, 0, Math.PI * 2);
    ctx.fillStyle = '#10141c'; ctx.fill();
    ctx.strokeStyle = '#c8ccd4'; ctx.lineWidth = 3; ctx.stroke();
    draw(cx, cy, r);
    // Label pill tucked inside the dial's lower arc, clear of the rim.
    ctx.font = '700 11.5px "Segoe UI", system-ui, sans-serif';
    const labelW = ctx.measureText(label).width + 14;
    ctx.fillStyle = 'rgba(13,20,34,0.88)';
    ctx.beginPath(); ctx.roundRect(cx - labelW / 2, cy + r - 24, labelW, 17, 8); ctx.fill();
    text(ctx, label, cx, cy + r - 15, 11.5, CYAN, 'center');
  };
  const needle = (cx, cy, r, frac, colour = AMBER) => {
    const a = Math.PI * 0.75 + frac * Math.PI * 1.5;
    ctx.strokeStyle = colour; ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.moveTo(cx, cy);
    ctx.lineTo(cx + Math.cos(a) * r * 0.78, cy + Math.sin(a) * r * 0.78);
    ctx.stroke();
    ctx.beginPath(); ctx.arc(cx, cy, 5, 0, Math.PI * 2);
    ctx.fillStyle = WHITE; ctx.fill();
  };
  const ticks = (cx, cy, r, n) => {
    ctx.strokeStyle = 'rgba(247,243,232,0.8)'; ctx.lineWidth = 2;
    for (let i = 0; i <= n; i++) {
      const a = Math.PI * 0.75 + (i / n) * Math.PI * 1.5;
      ctx.beginPath();
      ctx.moveTo(cx + Math.cos(a) * r * 0.86, cy + Math.sin(a) * r * 0.86);
      ctx.lineTo(cx + Math.cos(a) * r * 0.97, cy + Math.sin(a) * r * 0.97);
      ctx.stroke();
    }
  };
  const xs = [0.24, 0.37, 0.5, 0.63, 0.76].map((f) => w * f);
  gauge(xs[0], 'AIRSPEED', (cx, cy, r) => { ticks(cx, cy, r, 8); needle(cx, cy, r, Math.min(1, speedKmh(plane) / 320)); });
  gauge(xs[1], 'ALTIMETER', (cx, cy, r) => { ticks(cx, cy, r, 10); needle(cx, cy, r, (altitudeM(plane) % 1000) / 1000); });
  gauge(xs[2], 'HORIZON', (cx, cy, r) => {
    ctx.save();
    ctx.beginPath(); ctx.arc(cx, cy, r - 3, 0, Math.PI * 2); ctx.clip();
    ctx.translate(cx, cy); ctx.rotate(-plane.bank);
    ctx.fillStyle = '#4d86b8'; ctx.fillRect(-r, -r - plane.pitch * 60, r * 2, r + plane.pitch * 60);
    ctx.fillStyle = '#8a5a33'; ctx.fillRect(-r, -plane.pitch * 60, r * 2, r);
    ctx.restore();
    ctx.strokeStyle = AMBER; ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(cx - 24, cy); ctx.lineTo(cx - 7, cy); ctx.lineTo(cx, cy + 6);
    ctx.lineTo(cx + 7, cy); ctx.lineTo(cx + 24, cy);
    ctx.stroke();
  });
  gauge(xs[3], 'HEADING', (cx, cy, r) => {
    ticks(cx, cy, r, 12);
    const a = plane.heading - Math.PI / 2;
    ctx.strokeStyle = AMBER; ctx.lineWidth = 4;
    ctx.beginPath(); ctx.moveTo(cx, cy);
    ctx.lineTo(cx + Math.cos(a) * r * 0.8, cy + Math.sin(a) * r * 0.8); ctx.stroke();
    text(ctx, 'N', cx, cy - r + 13, 14, WHITE, 'center');
  });
  gauge(xs[4], 'FUEL', (cx, cy, r) => {
    ticks(cx, cy, r, 4);
    needle(cx, cy, r, plane.fuel / 100, plane.fuel < 22 ? '#ff7a5c' : '#69d97c');
  });
}

function button(ctx, buttons, id, x, y, w, h, label) {
  ctx.fillStyle = '#d8432b';
  ctx.beginPath(); ctx.roundRect(x, y, w, h, 12); ctx.fill();
  ctx.strokeStyle = CREAM_LINE; ctx.lineWidth = 2; ctx.stroke();
  text(ctx, label, x + w / 2, y + h / 2 + 1, 21, WHITE, 'center');
  buttons.push({ id, x, y, w, h });
}
const CREAM_LINE = 'rgba(247,234,210,0.9)';

/** Title briefing over the parked plane. Returns clickable buttons. */
export function drawTitle(ctx, w, h) {
  const buttons = [];
  ctx.fillStyle = 'rgba(10,14,26,0.42)';
  ctx.fillRect(0, 0, w, h);
  panel(ctx, w / 2 - 400, h * 0.09, 800, 118);
  text(ctx, '✚ SENJA RESCUE', w / 2, h * 0.09 + 42, 52, AMBER, 'center');
  text(ctx, 'One sunset sortie over Pulau Senja — rings, supply drops, one careful landing',
    w / 2, h * 0.09 + 88, 18, WHITE, 'center', 600);
  panel(ctx, 36, h * 0.34, 430, 252);
  text(ctx, 'THE SORTIE', 60, h * 0.34 + 34, 19, CYAN);
  const lines = [
    `1 · Thread ${RINGS.length} golden rings over the coast`,
    '2 · Parachute 2 supply crates into the village',
    '3 · Land on RWY 36 and roll to a stop',
    '',
    'Fuel and hull carry across all three legs.',
    'Park on the strip to refuel and patch up.',
    'Stall, cliffs and the sea end the sortie early.',
  ];
  lines.forEach((line, i) => text(ctx, line, 60, h * 0.34 + 68 + i * 27, 16.5, WHITE, 'left', 600));
  panel(ctx, w - 466, h * 0.34, 430, 252);
  text(ctx, 'FLY HER', w - 442, h * 0.34 + 34, 19, CYAN);
  const controls = [
    'W / S — throttle up / down',
    'A / D or ← / → — bank and turn',
    '↑ climb · ↓ descend (or move the mouse)',
    'SPACE — drop a supply crate',
    'C — chase / cockpit camera',
    'B brake · P pause · R restart · M mute',
    'Take off: full throttle, then ↑ at 165 km/h',
  ];
  controls.forEach((line, i) => text(ctx, line, w - 442, h * 0.34 + 68 + i * 27, 16.5, WHITE, 'left', 600));
  button(ctx, buttons, 'start', w / 2 - 170, h - 108, 340, 62, '▶  START THE SORTIE');
  return buttons;
}

/** Pause, crash and results overlays. Returns clickable buttons. */
export function drawOverlay(ctx, screen, plane, sortie, w, h) {
  const buttons = [];
  ctx.fillStyle = 'rgba(10,14,26,0.55)';
  ctx.fillRect(0, 0, w, h);
  panel(ctx, w / 2 - 340, h * 0.2, 680, screen === 'results' ? 360 : 250);
  if (screen === 'paused') {
    text(ctx, 'PAUSED', w / 2, h * 0.2 + 56, 42, AMBER, 'center');
    text(ctx, missionObjective(sortie), w / 2, h * 0.2 + 104, 18, WHITE, 'center', 600);
    button(ctx, buttons, 'resume', w / 2 - 230, h * 0.2 + 150, 210, 56, '▶ RESUME');
    button(ctx, buttons, 'restart', w / 2 + 20, h * 0.2 + 150, 210, 56, '↻ RESTART');
  } else if (screen === 'crashed') {
    text(ctx, '✚ SORTIE LOST', w / 2, h * 0.2 + 56, 42, '#ff8a70', 'center');
    text(ctx, plane.crashReason, w / 2, h * 0.2 + 104, 20, WHITE, 'center', 600);
    text(ctx, `Score ${sortie.score} · the village still needs you`, w / 2, h * 0.2 + 138, 17, CYAN, 'center', 600);
    button(ctx, buttons, 'restart', w / 2 - 140, h * 0.2 + 166, 280, 56, '↻ FLY IT AGAIN');
  } else if (screen === 'results') {
    text(ctx, '✚ SORTIE COMPLETE', w / 2, h * 0.2 + 52, 40, AMBER, 'center');
    sortie.log.slice(-6).forEach((line, i) =>
      text(ctx, line, w / 2, h * 0.2 + 102 + i * 30, 18, WHITE, 'center', 600));
    text(ctx, `FINAL SCORE ${sortie.score}`, w / 2, h * 0.2 + 292, 26, CYAN, 'center');
    button(ctx, buttons, 'restart', w / 2 - 140, h * 0.2 + 314, 280, 52, '↻ FLY IT AGAIN');
  }
  return buttons;
}
