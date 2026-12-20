// aircraft.js — the rescue plane itself, drawn big and built-looking:
// red-orange fuselage with cream cheatline, glass canopy, strut-braced
// wings, tail feathers, spinning propeller arc, blinking nav lights and
// a soft shadow on the ground below. Chase view sees her from behind and
// above; cockpit view sees the nose, prop arc and wing roots.

import { heightAt } from './terrain.js';

const BODY = '#d8432b';
const BODY_DARK = '#a82e1c';
const CREAM = '#f7ead2';
const GLASS = '#9fd8e8';

/** Ground shadow: tells the pilot how high they really are. */
export function drawPlaneShadow(ctx, cam, plane) {
  const gy = Math.max(heightAt(plane.x, plane.z), 0);
  const p = cam.project(plane.x, gy + 1, plane.z);
  if (!p) return;
  const agl = plane.y - gy;
  const s = cam.scaleAt(46, p.d) * Math.max(0.35, 1 - agl / 900);
  ctx.fillStyle = `rgba(20,24,30,${Math.max(0.08, 0.4 - agl / 1600)})`;
  ctx.beginPath();
  ctx.ellipse(p.x, p.y, s, s * 0.3, 0, 0, Math.PI * 2);
  ctx.fill();
}

/**
 * Chase view: the aircraft centred low in frame, rolled with her bank,
 * pitched a little with her climb. `w`, `h` are canvas size.
 */
export function drawChasePlane(ctx, plane, w, h, now) {
  const cx = w / 2, cy = h * 0.665;
  const span = Math.min(w * 0.405, 560); // wingspan on screen
  const u = span / 100;                 // one drawing unit
  // Wingtip vortices when she is working: two fading ribbons that sell
  // speed and bank before the fuselage is even drawn.
  const effort = Math.min(1, Math.max(0, Math.abs(plane.bank) - 0.28) * 1.9);
  if (effort > 0.18) {
    for (const side of [-1, 1]) {
      for (let i = 0; i < 7; i++) {
        const t = i / 7;
        ctx.strokeStyle = `rgba(255,244,224,${0.22 * effort * (1 - t)})`;
        ctx.lineWidth = u * (0.7 + t * 2.4);
        ctx.beginPath();
        ctx.moveTo(cx + side * span * 0.5, cy - span * 0.06 + plane.bank * side * -span * 0.1);
        ctx.quadraticCurveTo(
          cx + side * span * (0.5 + t * 0.03), cy + span * (0.02 + t * 0.07),
          cx + side * span * (0.48 - t * 0.03), cy + span * (0.06 + t * 0.15));
        ctx.stroke();
      }
    }
  }
  ctx.save();
  ctx.translate(cx, cy + Math.sin(now * 2.1) * u * 0.5);
  ctx.rotate(-plane.bank * 0.82);

  // Tailplane and fin, behind the fuselage.
  ctx.fillStyle = BODY_DARK;
  ctx.beginPath();
  ctx.moveTo(-26 * u, 7 * u); ctx.lineTo(26 * u, 7 * u);
  ctx.lineTo(20 * u, 12 * u); ctx.lineTo(-20 * u, 12 * u);
  ctx.closePath(); ctx.fill();
  ctx.fillStyle = BODY;
  ctx.beginPath();
  ctx.moveTo(-2.4 * u, 9 * u); ctx.lineTo(0, -13 * u); ctx.lineTo(4.6 * u, 8 * u);
  ctx.closePath(); ctx.fill();
  ctx.fillStyle = CREAM;
  ctx.beginPath();
  ctx.moveTo(-1.2 * u, 2 * u); ctx.lineTo(0, -13 * u); ctx.lineTo(2.4 * u, 1 * u);
  ctx.closePath(); ctx.fill();

  // Main wings with slight dihedral, cream tips, aileron lines.
  for (const side of [-1, 1]) {
    const grad = ctx.createLinearGradient(0, -6 * u, 0, 8 * u);
    grad.addColorStop(0, '#e8573a');
    grad.addColorStop(1, BODY_DARK);
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.moveTo(side * 4 * u, -3.4 * u);
    ctx.lineTo(side * 50 * u, -8.6 * u);
    ctx.lineTo(side * 50 * u, -3.2 * u);
    ctx.lineTo(side * 5 * u, 4.6 * u);
    ctx.closePath(); ctx.fill();
    ctx.fillStyle = CREAM;
    ctx.beginPath();
    ctx.moveTo(side * 43 * u, -7.9 * u);
    ctx.lineTo(side * 50 * u, -8.6 * u);
    ctx.lineTo(side * 50 * u, -3.2 * u);
    ctx.lineTo(side * 43 * u, -2.6 * u);
    ctx.closePath(); ctx.fill();
    // Rescue cross on each wing.
    const crossX = side * 30 * u, crossY = -3.4 * u;
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(crossX - 0.9 * u, crossY - 2.7 * u, 1.8 * u, 5.4 * u);
    ctx.fillRect(crossX - 2.7 * u, crossY - 0.9 * u, 5.4 * u, 1.8 * u);
    // Struts down to the fuselage.
    ctx.strokeStyle = 'rgba(70,40,30,0.85)';
    ctx.lineWidth = 0.55 * u;
    ctx.beginPath();
    ctx.moveTo(side * 20 * u, -2 * u); ctx.lineTo(side * 4.5 * u, 7.5 * u);
    ctx.moveTo(side * 20 * u, -5.4 * u); ctx.lineTo(side * 4.5 * u, 7.5 * u);
    ctx.stroke();
    // Fixed landing gear with spats.
    ctx.strokeStyle = '#3a3f47';
    ctx.lineWidth = 0.8 * u;
    ctx.beginPath();
    ctx.moveTo(side * 6 * u, 6 * u); ctx.lineTo(side * 11 * u, 13.5 * u);
    ctx.stroke();
    ctx.fillStyle = BODY;
    ctx.beginPath();
    ctx.ellipse(side * 11.5 * u, 14.6 * u, 3.4 * u, 1.9 * u, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#22262d';
    ctx.beginPath();
    ctx.arc(side * 11.5 * u, 15.6 * u, 1.7 * u, 0, Math.PI * 2);
    ctx.fill();
  }

  // Fuselage: tapered body from tail (near us) to cowling (far, up-frame).
  const bodyGrad = ctx.createLinearGradient(-7 * u, 0, 7 * u, 0);
  bodyGrad.addColorStop(0, BODY_DARK);
  bodyGrad.addColorStop(0.42, '#e8573a');
  bodyGrad.addColorStop(0.62, '#f06a45');
  bodyGrad.addColorStop(1, BODY_DARK);
  ctx.fillStyle = bodyGrad;
  ctx.beginPath();
  ctx.moveTo(0, -24 * u);                       // cowling top
  ctx.bezierCurveTo(6.4 * u, -20 * u, 7.4 * u, -8 * u, 6.2 * u, 2 * u);
  ctx.bezierCurveTo(5 * u, 10 * u, 2.6 * u, 14 * u, 0, 14.5 * u);
  ctx.bezierCurveTo(-2.6 * u, 14 * u, -5 * u, 10 * u, -6.2 * u, 2 * u);
  ctx.bezierCurveTo(-7.4 * u, -8 * u, -6.4 * u, -20 * u, 0, -24 * u);
  ctx.closePath(); ctx.fill();
  // Cream cheatline along the spine.
  ctx.fillStyle = CREAM;
  ctx.beginPath();
  ctx.moveTo(0, -23 * u);
  ctx.bezierCurveTo(2.2 * u, -16 * u, 2.4 * u, -4 * u, 1.4 * u, 8 * u);
  ctx.lineTo(-1.4 * u, 8 * u);
  ctx.bezierCurveTo(-2.4 * u, -4 * u, -2.2 * u, -16 * u, 0, -23 * u);
  ctx.closePath(); ctx.fill();
  // Glass canopy with a sunset glint.
  const glass = ctx.createLinearGradient(-4 * u, -18 * u, 4 * u, -6 * u);
  glass.addColorStop(0, '#cfeef7');
  glass.addColorStop(0.55, GLASS);
  glass.addColorStop(1, '#4d7d96');
  ctx.fillStyle = glass;
  ctx.beginPath();
  ctx.ellipse(0, -12.5 * u, 4.1 * u, 6.4 * u, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = 'rgba(60,40,34,0.7)';
  ctx.lineWidth = 0.45 * u;
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(0, -18.9 * u); ctx.lineTo(0, -6.1 * u);
  ctx.stroke();
  ctx.fillStyle = 'rgba(255,255,255,0.75)';
  ctx.beginPath();
  ctx.ellipse(-1.5 * u, -15 * u, 1.1 * u, 2.6 * u, 0.35, 0, Math.PI * 2);
  ctx.fill();
  // Cowling and the spinning propeller disc ahead of it.
  ctx.fillStyle = '#8f2716';
  ctx.beginPath();
  ctx.ellipse(0, -23.4 * u, 4.6 * u, 2.6 * u, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.save();
  ctx.translate(0, -24.6 * u);
  ctx.rotate(plane.propAngle);
  ctx.fillStyle = 'rgba(40,36,34,0.55)';
  for (const a of [0, Math.PI / 2]) {
    ctx.save(); ctx.rotate(a);
    ctx.beginPath();
    ctx.ellipse(0, -8.6 * u, 1.15 * u, 8.6 * u, 0, 0, Math.PI * 2);
    ctx.ellipse(0, 8.6 * u, 1.15 * u, 8.6 * u, 0, 0, Math.PI * 2);
    ctx.fill(); ctx.restore();
  }
  ctx.restore();
  ctx.beginPath();
  ctx.ellipse(0, -24.6 * u, 17.5 * u, 4.4 * u, 0, 0, Math.PI * 2);
  ctx.strokeStyle = 'rgba(255,244,220,0.28)';
  ctx.lineWidth = 1.5 * u;
  ctx.stroke();
  ctx.fillStyle = CREAM;
  ctx.beginPath();
  ctx.arc(0, -24.6 * u, 1.5 * u, 0, Math.PI * 2);
  ctx.fill();

  // Nav lights: red port, green starboard, white strobe on the tail.
  const blink = (now % 1.1) < 0.12;
  const light = (x, y, colour, r) => {
    const g = ctx.createRadialGradient(x, y, 0, x, y, r * 3.2);
    g.addColorStop(0, colour);
    g.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = g;
    ctx.beginPath(); ctx.arc(x, y, r * 3.2, 0, Math.PI * 2); ctx.fill();
  };
  light(-50 * u, -6 * u, 'rgba(255,60,50,0.95)', 1.1 * u);
  light(50 * u, -6 * u, 'rgba(60,255,130,0.95)', 1.1 * u);
  if (blink) light(0, 13.5 * u, 'rgba(255,255,255,0.95)', 1.3 * u);

  ctx.restore();
}

/** Cockpit view: nose, prop arc, wing roots and the instrument coaming. */
export function drawCockpitFrame(ctx, plane, w, h, now) {
  const cx = w / 2;
  // Nose and cowling.
  const nose = ctx.createLinearGradient(0, h * 0.62, 0, h);
  nose.addColorStop(0, '#e8573a');
  nose.addColorStop(1, BODY_DARK);
  ctx.fillStyle = nose;
  ctx.beginPath();
  ctx.moveTo(cx - w * 0.085, h);
  ctx.quadraticCurveTo(cx - w * 0.055, h * 0.7, cx, h * 0.665);
  ctx.quadraticCurveTo(cx + w * 0.055, h * 0.7, cx + w * 0.085, h);
  ctx.closePath(); ctx.fill();
  ctx.fillStyle = CREAM;
  ctx.beginPath();
  ctx.moveTo(cx - w * 0.012, h);
  ctx.quadraticCurveTo(cx - w * 0.008, h * 0.74, cx, h * 0.675);
  ctx.quadraticCurveTo(cx + w * 0.008, h * 0.74, cx + w * 0.012, h);
  ctx.closePath(); ctx.fill();
  // Propeller disc.
  ctx.save();
  ctx.translate(cx, h * 0.66);
  ctx.rotate(plane.propAngle);
  ctx.fillStyle = 'rgba(40,36,34,0.26)';
  for (const a of [0, Math.PI / 2]) {
    ctx.save(); ctx.rotate(a);
    ctx.beginPath();
    ctx.ellipse(0, -h * 0.14, w * 0.006, h * 0.14, 0, 0, Math.PI * 2);
    ctx.ellipse(0, h * 0.14, w * 0.006, h * 0.14, 0, 0, Math.PI * 2);
    ctx.fill(); ctx.restore();
  }
  ctx.restore();
  ctx.beginPath();
  ctx.arc(cx, h * 0.66, h * 0.315, 0, Math.PI * 2);
  ctx.strokeStyle = 'rgba(255,244,220,0.22)';
  ctx.lineWidth = 5;
  ctx.stroke();
  // Wing roots sweeping out of frame, rolled with the bank.
  ctx.save();
  ctx.translate(cx, h * 0.86);
  ctx.rotate(-plane.bank * 0.55);
  for (const side of [-1, 1]) {
    ctx.fillStyle = BODY;
    ctx.beginPath();
    ctx.moveTo(side * w * 0.05, 0);
    ctx.lineTo(side * w * 0.52, h * 0.045);
    ctx.lineTo(side * w * 0.52, h * 0.14);
    ctx.lineTo(side * w * 0.06, h * 0.14);
    ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#ffffff';
    const crossX = side * w * 0.33;
    ctx.fillRect(crossX - 4, h * 0.055, 8, 26);
    ctx.fillRect(crossX - 13, h * 0.055 + 9, 26, 8);
  }
  ctx.restore();
  // Windshield pillars and top frame.
  ctx.fillStyle = '#2b2f36';
  ctx.beginPath();
  ctx.moveTo(0, 0); ctx.lineTo(w * 0.03, 0); ctx.lineTo(w * 0.095, h); ctx.lineTo(0, h);
  ctx.closePath(); ctx.fill();
  ctx.beginPath();
  ctx.moveTo(w, 0); ctx.lineTo(w * 0.97, 0); ctx.lineTo(w * 0.905, h); ctx.lineTo(w, h);
  ctx.closePath(); ctx.fill();
  ctx.fillRect(0, 0, w, h * 0.035);
  ctx.fillRect(cx - 3, 0, 6, h * 0.16);
}
