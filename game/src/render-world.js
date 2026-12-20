// render-world.js — paints Pulau Senja at sunset: gradient sky and sun,
// a faceted terrain mesh with the sea around it, the lit runway, town and
// village houses with warm windows, pine forest, the striped lighthouse,
// the smoking volcano, golden mission rings and falling supply crates.
// Painter's algorithm throughout: far things first, near things last.

import { heightAt, groundColour, hash2, RUNWAY, LIGHTHOUSE, VOLCANO } from './terrain.js';
import { RINGS, RING_RADIUS, DROP_TARGET } from './missions.js';

const HAZE = [246, 166, 112];
const clamp01 = (v) => Math.max(0, Math.min(1, v));

function fogged(rgb, dist) {
  const t = clamp01(dist / 3600) * 0.62;
  return `rgb(${rgb.map((c, i) => Math.round(c + (HAZE[i] - c) * t)).join(',')})`;
}

function poly(ctx, pts, fill) {
  ctx.beginPath();
  pts.forEach((p, i) => (i ? ctx.lineTo(p.x, p.y) : ctx.moveTo(p.x, p.y)));
  ctx.closePath();
  ctx.fillStyle = fill;
  ctx.fill();
}

/** Sunset sky, sun disc with glow, and drifting billboard clouds. */
export function drawSky(ctx, cam, plane, world, w, h, now) {
  const grad = ctx.createLinearGradient(0, 0, 0, h);
  grad.addColorStop(0, '#2c3e70');
  grad.addColorStop(0.34, '#7a5a8e');
  grad.addColorStop(0.55, '#e2703a');
  grad.addColorStop(0.72, '#f7a54b');
  grad.addColorStop(1, '#f9c784');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, w, h);

  // Sun low in the west-northwest; projected like any other world point.
  const sunDir = { x: Math.sin(-0.88), z: -Math.cos(-0.88) };
  const sun = cam.project(plane.x + sunDir.x * 9000, 620, plane.z + sunDir.z * 9000);
  if (sun) {
    const glow = ctx.createRadialGradient(sun.x, sun.y, 4, sun.x, sun.y, h * 0.42);
    glow.addColorStop(0, 'rgba(255,236,180,0.95)');
    glow.addColorStop(0.18, 'rgba(255,190,90,0.55)');
    glow.addColorStop(1, 'rgba(255,160,70,0)');
    ctx.fillStyle = glow;
    ctx.fillRect(0, 0, w, h);
    ctx.beginPath();
    ctx.arc(sun.x, sun.y, h * 0.055, 0, Math.PI * 2);
    ctx.fillStyle = '#fff3c4';
    ctx.fill();
  }

  const clouds = world.clouds
    .map((c) => ({ c, p: cam.project(c.x, c.y, c.z) }))
    .filter((o) => o.p && o.p.d < 7000)
    .sort((a, b) => b.p.d - a.p.d);
  for (const { c, p } of clouds) {
    const s = cam.scaleAt(c.s, p.d);
    if (s < 6) continue;
    ctx.fillStyle = c.tone > 0.5 ? 'rgba(255,205,170,0.75)' : 'rgba(214,150,160,0.7)';
    for (const [ox, oy, r] of [[0, 0, 0.5], [-0.42, 0.1, 0.36], [0.42, 0.12, 0.38], [0.1, -0.16, 0.34]]) {
      ctx.beginPath();
      ctx.ellipse(p.x + ox * s, p.y + oy * s * 0.4, r * s, r * s * 0.34, 0, 0, Math.PI * 2);
      ctx.fill();
    }
  }
}

/** Faceted terrain + sea mesh around the plane, far cells first. */
export function drawTerrain(ctx, cam, plane) {
  const STEP = 135, RADIUS = 3300;
  const cx = Math.round(plane.x / STEP) * STEP;
  const cz = Math.round(plane.z / STEP) * STEP;
  const cells = [];
  for (let gx = cx - RADIUS; gx < cx + RADIUS; gx += STEP) {
    for (let gz = cz - RADIUS; gz < cz + RADIUS; gz += STEP) {
      const mx = gx + STEP / 2, mz = gz + STEP / 2;
      const dist = Math.hypot(mx - plane.x, mz - plane.z);
      if (dist > RADIUS) continue;
      const corners = [[gx, gz], [gx + STEP, gz], [gx + STEP, gz + STEP], [gx, gz + STEP]];
      const pts = corners.map(([x, z]) => cam.project(x, Math.max(heightAt(x, z), 0), z));
      if (pts.some((p) => !p)) continue;
      const hAvg = corners.reduce((s, [x, z]) => s + heightAt(x, z), 0) / 4;
      cells.push({ pts, hAvg, dist, vary: hash2(gx / STEP, gz / STEP) });
    }
  }
  cells.sort((a, b) => b.dist - a.dist);
  for (const cell of cells) {
    // Grow each facet a hair from its centroid so no seam lines show
    // between neighbours — the island reads as land, not graph paper.
    const mx = cell.pts.reduce((s, p) => s + p.x, 0) / 4;
    const my = cell.pts.reduce((s, p) => s + p.y, 0) / 4;
    cell.pts = cell.pts.map((p) => ({ x: mx + (p.x - mx) * 1.035, y: my + (p.y - my) * 1.035 }));
    let rgb = groundColour(cell.hAvg, cell.vary);
    if (cell.hAvg < 1.5) {
      // Sea by depth, not checkerboard: deep water dark, shallows teal,
      // and only a rare cell catches the sun.
      const depth = Math.min(1, Math.max(0, -cell.hAvg / 90));
      rgb = [30 - depth * 12, 112 - depth * 34, 132 - depth * 26];
      if (cell.vary > 0.94) rgb = [86, 158, 160];
    }
    poly(ctx, cell.pts, fogged(rgb, cell.dist));
  }
}

/** The runway strip with threshold bars, centreline dashes and edge lights. */
export function drawRunway(ctx, cam, now) {
  const { x, z, length, width } = RUNWAY;
  const y = heightAt(x, z) + 1.2;
  const corner = (dx, dz) => cam.project(x + dx, y, z + dz);
  const strip = [corner(-width / 2, -length / 2), corner(width / 2, -length / 2),
    corner(width / 2, length / 2), corner(-width / 2, length / 2)];
  if (strip.some((p) => !p)) return;
  poly(ctx, strip, '#3d4149');
  // White edge lines so the strip reads as a runway from final approach.
  for (const side of [-1, 1]) {
    const a = corner(side * (width / 2 - 2), -length / 2);
    const b = corner(side * (width / 2 - 2), length / 2);
    if (a && b) {
      ctx.strokeStyle = 'rgba(245,242,230,0.9)';
      ctx.lineWidth = Math.max(1.5, cam.scaleAt(2.2, a.d));
      ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y); ctx.stroke();
    }
  }
  // PAPI glidepath lights beside the 36 threshold: two white, two red
  // means she is on the slope — the landing reads before touchdown.
  for (let i = 0; i < 4; i++) {
    const p = corner(-width / 2 - 16 - i * 11, length / 2 - 90);
    if (!p) continue;
    ctx.beginPath();
    ctx.arc(p.x, p.y, Math.max(2.2, cam.scaleAt(3.4, p.d)), 0, Math.PI * 2);
    ctx.fillStyle = i < 2 ? '#ffffff' : '#ff5040';
    ctx.fill();
  }
  // Centreline dashes.
  ctx.fillStyle = '#f5f2e6';
  for (let dz = -length / 2 + 50; dz < length / 2 - 40; dz += 92) {
    const a = corner(-2.2, dz), b = corner(2.2, dz), c = corner(2.2, dz + 46), d = corner(-2.2, dz + 46);
    if (a && b && c && d) poly(ctx, [a, b, c, d], '#f5f2e6');
  }
  // Threshold piano keys at both ends.
  for (const end of [-1, 1]) {
    for (let i = -2; i <= 2; i++) {
      const dz = end * (length / 2 - 34);
      const a = corner(i * 11 - 3.4, dz - 26), b = corner(i * 11 + 3.4, dz - 26);
      const c = corner(i * 11 + 3.4, dz + 26), d = corner(i * 11 - 3.4, dz + 26);
      if (a && b && c && d) poly(ctx, [a, b, c, d], '#ffffff');
    }
  }
  // Edge lights, warm and steady; approach strobes chase toward the strip.
  for (let dz = -length / 2; dz <= length / 2; dz += 76) {
    for (const side of [-1, 1]) {
      const p = corner(side * (width / 2 + 5), dz);
      if (!p) continue;
      const r = Math.max(1.6, cam.scaleAt(2.4, p.d));
      ctx.beginPath(); ctx.arc(p.x, p.y, r, 0, Math.PI * 2);
      ctx.fillStyle = '#ffd97a'; ctx.fill();
    }
  }
  for (let i = 0; i < 6; i++) {
    const p = corner(0, length / 2 + 70 + i * 85);
    if (!p) continue;
    const lit = Math.floor(now * 2.4 + i) % 6 === 0;
    ctx.beginPath(); ctx.arc(p.x, p.y, Math.max(2, cam.scaleAt(3, p.d)), 0, Math.PI * 2);
    ctx.fillStyle = lit ? '#ffffff' : 'rgba(255,240,200,0.5)'; ctx.fill();
  }
}

/** Red-and-white bullseye marking the supply-drop village green. */
export function drawDropTarget(ctx, cam, active, now) {
  const { x, z, radius } = DROP_TARGET;
  const y = heightAt(x, z) + 1.5;
  for (const [r, colour] of [[radius, '#e8e3d5'], [radius * 0.72, '#c8402e'],
    [radius * 0.45, '#e8e3d5'], [radius * 0.2, '#c8402e']]) {
    const pts = [];
    for (let i = 0; i <= 26; i++) {
      const a = (i / 26) * Math.PI * 2;
      const p = cam.project(x + Math.cos(a) * r, y, z + Math.sin(a) * r);
      if (!p) return;
      pts.push(p);
    }
    poly(ctx, pts, colour);
  }
  if (active) { // light pillar so the zone reads from kilometres away
    const base = cam.project(x, y, z), top = cam.project(x, y + 520, z);
    if (base && top) {
      const grad = ctx.createLinearGradient(0, top.y, 0, base.y);
      grad.addColorStop(0, 'rgba(255,120,80,0)');
      grad.addColorStop(1, `rgba(255,120,80,${0.34 + Math.sin(now * 3) * 0.1})`);
      ctx.fillStyle = grad;
      const wdt = Math.max(6, cam.scaleAt(46, base.d));
      ctx.fillRect(base.x - wdt / 2, top.y, wdt, base.y - top.y);
    }
  }
}

/** Trees, houses, boats and the lighthouse, far to near. */
export function drawScenery(ctx, cam, world, now) {
  const items = [];
  for (const t of world.trees) items.push({ kind: 'tree', o: t, p: cam.project(t.x, t.h, t.z) });
  for (const hs of world.houses) items.push({ kind: 'house', o: hs, p: cam.project(hs.x, hs.h, hs.z) });
  for (const b of world.boats) items.push({ kind: 'boat', o: b, p: cam.project(b.x, 0, b.z) });
  items.push({ kind: 'lighthouse', o: LIGHTHOUSE, p: cam.project(LIGHTHOUSE.x, heightAt(LIGHTHOUSE.x, LIGHTHOUSE.z), LIGHTHOUSE.z) });
  const visible = items.filter((i) => i.p && i.p.d < 3400).sort((a, b) => b.p.d - a.p.d);

  for (const { kind, o, p } of visible) {
    if (kind === 'tree') {
      const s = cam.scaleAt(30 * o.s, p.d);
      if (s < 3) continue;
      ctx.fillStyle = fogged([34, 84, 44], p.d);
      ctx.beginPath();
      ctx.moveTo(p.x, p.y - s);
      ctx.lineTo(p.x - s * 0.34, p.y);
      ctx.lineTo(p.x + s * 0.34, p.y);
      ctx.closePath(); ctx.fill();
      ctx.fillStyle = fogged([52, 110, 54], p.d);
      ctx.beginPath();
      ctx.moveTo(p.x, p.y - s * 1.18);
      ctx.lineTo(p.x - s * 0.24, p.y - s * 0.42);
      ctx.lineTo(p.x + s * 0.24, p.y - s * 0.42);
      ctx.closePath(); ctx.fill();
    } else if (kind === 'house') {
      const wdt = cam.scaleAt(o.w, p.d), tall = cam.scaleAt(o.tall, p.d);
      if (wdt < 3) continue;
      ctx.fillStyle = fogged([238, 222, 196], p.d);
      ctx.fillRect(p.x - wdt / 2, p.y - tall, wdt, tall);
      ctx.fillStyle = fogged(o.roof > 0.5 ? [168, 62, 44] : [120, 70, 52], p.d);
      ctx.beginPath();
      ctx.moveTo(p.x - wdt * 0.62, p.y - tall);
      ctx.lineTo(p.x, p.y - tall - wdt * 0.34);
      ctx.lineTo(p.x + wdt * 0.62, p.y - tall);
      ctx.closePath(); ctx.fill();
      // Lit windows: the town is awake and waiting for the drop.
      ctx.fillStyle = `rgba(255,205,110,${0.55 + o.lit * 0.45})`;
      const ww = Math.max(1.4, wdt * 0.13);
      for (const fx of [-0.28, 0.02, 0.3]) {
        ctx.fillRect(p.x + fx * wdt - ww / 2, p.y - tall * 0.62, ww, ww * 1.25);
      }
    } else if (kind === 'boat') {
      const s = cam.scaleAt(46 * o.s, p.d);
      if (s < 4) continue;
      ctx.fillStyle = fogged([240, 238, 230], p.d);
      ctx.beginPath();
      ctx.moveTo(p.x - s * 0.5, p.y); ctx.lineTo(p.x + s * 0.5, p.y);
      ctx.lineTo(p.x + s * 0.32, p.y + s * 0.14); ctx.lineTo(p.x - s * 0.32, p.y + s * 0.14);
      ctx.closePath(); ctx.fill();
      ctx.strokeStyle = fogged([90, 70, 60], p.d);
      ctx.lineWidth = Math.max(1, s * 0.03);
      ctx.beginPath(); ctx.moveTo(p.x, p.y); ctx.lineTo(p.x, p.y - s * 0.62); ctx.stroke();
      ctx.fillStyle = 'rgba(255,244,220,0.92)';
      ctx.beginPath();
      ctx.moveTo(p.x, p.y - s * 0.62); ctx.lineTo(p.x, p.y - s * 0.06); ctx.lineTo(p.x + s * 0.34, p.y - s * 0.06);
      ctx.closePath(); ctx.fill();
    } else if (kind === 'lighthouse') {
      const tall = cam.scaleAt(150, p.d), wdt = cam.scaleAt(30, p.d);
      if (tall < 6) continue;
      for (let i = 0; i < 5; i++) {
        const y0 = p.y - (tall * i) / 5, y1 = p.y - (tall * (i + 1)) / 5;
        const w0 = wdt * (1 - i * 0.09), w1 = wdt * (1 - (i + 1) * 0.09);
        poly(ctx, [{ x: p.x - w0 / 2, y: y0 }, { x: p.x + w0 / 2, y: y0 },
          { x: p.x + w1 / 2, y: y1 }, { x: p.x - w1 / 2, y: y1 }],
          i % 2 ? '#c8402e' : '#f4efe2');
      }
      const lampY = p.y - tall - wdt * 0.3;
      ctx.fillStyle = '#333a45';
      ctx.fillRect(p.x - wdt * 0.34, lampY, wdt * 0.68, wdt * 0.55);
      const beam = 0.5 + Math.sin(now * 1.4) * 0.5;
      const glow = ctx.createRadialGradient(p.x, lampY + wdt * 0.27, 1, p.x, lampY + wdt * 0.27, wdt * (2.2 + beam * 2));
      glow.addColorStop(0, 'rgba(255,240,170,0.95)');
      glow.addColorStop(1, 'rgba(255,240,170,0)');
      ctx.fillStyle = glow;
      ctx.beginPath(); ctx.arc(p.x, lampY + wdt * 0.27, wdt * (2.2 + beam * 2), 0, Math.PI * 2); ctx.fill();
    }
  }

  // Volcano smoke plume and crater glow.
  const craterY = heightAt(VOLCANO.x, VOLCANO.z);
  const crater = cam.project(VOLCANO.x, craterY + 16, VOLCANO.z);
  if (crater && crater.d < 5200) {
    const r = cam.scaleAt(120, crater.d);
    const glow = ctx.createRadialGradient(crater.x, crater.y, 1, crater.x, crater.y, Math.max(r, 4));
    glow.addColorStop(0, 'rgba(255,110,40,0.85)');
    glow.addColorStop(1, 'rgba(255,110,40,0)');
    ctx.fillStyle = glow;
    ctx.beginPath(); ctx.arc(crater.x, crater.y, Math.max(r, 4), 0, Math.PI * 2); ctx.fill();
    for (let i = 0; i < 7; i++) {
      const rise = ((now * 14 + i * 46) % 320);
      const p = cam.project(VOLCANO.x + rise * 0.55, craterY + 40 + rise, VOLCANO.z - rise * 0.2);
      if (!p) continue;
      const s = cam.scaleAt(85 + rise * 0.7, p.d);
      ctx.fillStyle = `rgba(238,220,214,${0.34 - rise / 1100})`;
      ctx.beginPath();
      ctx.ellipse(p.x, p.y, s, s * 0.52, 0, 0, Math.PI * 2);
      ctx.fill();
    }
  }
}

/** Mission rings: active gold and pulsing, done green, upcoming cyan. */
export function drawRings(ctx, cam, sortie, now) {
  RINGS.forEach((ring, i) => {
    const next = RINGS[i + 1] || ring;
    const prev = RINGS[i - 1] || ring;
    let nx = next.x - prev.x, nz = next.z - prev.z;
    const nl = Math.hypot(nx, nz) || 1; nx /= nl; nz /= nl;
    const rx = -nz, rz = nx; // ring's horizontal axis
    const pts = [];
    for (let s = 0; s <= 30; s++) {
      const a = (s / 30) * Math.PI * 2;
      const p = cam.project(
        ring.x + rx * Math.cos(a) * RING_RADIUS,
        ring.y + Math.sin(a) * RING_RADIUS,
        ring.z + rz * Math.cos(a) * RING_RADIUS);
      if (!p) return;
      pts.push(p);
    }
    const active = sortie.stage === 0 && i === sortie.ringIndex;
    const done = sortie.stage > 0 || i < sortie.ringIndex;
    const centre = cam.project(ring.x, ring.y, ring.z);
    const width = Math.max(2, cam.scaleAt(active ? 7 : 4.5, centre.d));
    ctx.beginPath();
    pts.forEach((p, j) => (j ? ctx.lineTo(p.x, p.y) : ctx.moveTo(p.x, p.y)));
    ctx.strokeStyle = done ? 'rgba(90,220,140,0.26)'
      : active ? `rgba(255,196,64,${0.85 + Math.sin(now * 4) * 0.15})`
      : 'rgba(110,220,255,0.5)';
    ctx.lineWidth = width;
    ctx.stroke();
    if (active) {
      ctx.beginPath();
      pts.forEach((p, j) => (j ? ctx.lineTo(p.x, p.y) : ctx.moveTo(p.x, p.y)));
      ctx.strokeStyle = 'rgba(255,240,190,0.9)';
      ctx.lineWidth = Math.max(1, width * 0.38);
      ctx.stroke();
      // Beacon pillar under the active ring.
      const ground = cam.project(ring.x, Math.max(heightAt(ring.x, ring.z), 0), ring.z);
      if (ground) {
        const grad = ctx.createLinearGradient(0, centre.y, 0, ground.y);
        grad.addColorStop(0, 'rgba(255,196,64,0.4)');
        grad.addColorStop(1, 'rgba(255,196,64,0)');
        ctx.fillStyle = grad;
        const bw = Math.max(4, cam.scaleAt(26, centre.d));
        ctx.fillRect(centre.x - bw / 2, centre.y, bw, ground.y - centre.y);
      }
    }
  });
}

/** Supply crates under parachutes, and landed crates on the green. */
export function drawCrates(ctx, cam, sortie, now = 0) {
  for (const crate of sortie.crates) {
    const p = cam.project(crate.x, crate.y, crate.z);
    if (!p) continue;
    const s = cam.scaleAt(27, p.d);
    if (s < 2) continue;
    if (!crate.landed) {
      ctx.fillStyle = '#e4572e';
      ctx.beginPath();
      ctx.arc(p.x, p.y - s * 1.7, s * 1.25, Math.PI, 0);
      ctx.closePath(); ctx.fill();
      ctx.fillStyle = '#f7f3e8';
      ctx.beginPath();
      ctx.arc(p.x, p.y - s * 1.7, s * 0.62, Math.PI, 0);
      ctx.closePath(); ctx.fill();
      ctx.strokeStyle = 'rgba(40,36,32,0.8)';
      ctx.lineWidth = Math.max(1, s * 0.07);
      for (const fx of [-1.15, 0, 1.15]) {
        ctx.beginPath();
        ctx.moveTo(p.x + fx * s, p.y - s * 1.7);
        ctx.lineTo(p.x, p.y - s * 0.4);
        ctx.stroke();
      }
    }
    ctx.fillStyle = '#8a5a33';
    ctx.fillRect(p.x - s / 2, p.y - s / 2, s, s);
    ctx.strokeStyle = '#5d3c20';
    ctx.lineWidth = Math.max(1, s * 0.09);
    ctx.strokeRect(p.x - s / 2, p.y - s / 2, s, s);
    ctx.beginPath();
    ctx.moveTo(p.x - s / 2, p.y - s / 2); ctx.lineTo(p.x + s / 2, p.y + s / 2);
    ctx.moveTo(p.x + s / 2, p.y - s / 2); ctx.lineTo(p.x - s / 2, p.y + s / 2);
    ctx.stroke();
    if (!crate.landed) {
      // Blinking beacon so the falling crate is never lost against terrain.
      const blink = (now / 0.42) % 2 < 1;
      if (blink) {
        ctx.beginPath(); ctx.arc(p.x, p.y - s * 0.72, Math.max(2, s * 0.14), 0, Math.PI * 2);
        ctx.fillStyle = '#ffd97a'; ctx.fill();
      }
    }
    // White cross: this crate is aid, not cargo.
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(p.x - s * 0.1, p.y - s * 0.3, s * 0.2, s * 0.6);
    ctx.fillRect(p.x - s * 0.3, p.y - s * 0.1, s * 0.6, s * 0.2);
  }
}

/** Celebration bursts: ring sparks, delivery flare, touchdown smoke. */
export function drawFx(ctx, cam, sortie) {
  for (const f of sortie.fx) {
    const p = cam.project(f.x, f.y, f.z);
    if (!p) continue;
    const fade = Math.max(0, 1 - f.age / f.life);
    const r = Math.max(1.6, cam.scaleAt(3.2 + f.age * 5, p.d));
    ctx.globalAlpha = fade * 0.95;
    ctx.fillStyle = f.colour;
    ctx.beginPath(); ctx.arc(p.x, p.y, r, 0, Math.PI * 2); ctx.fill();
  }
  ctx.globalAlpha = 1;
}
