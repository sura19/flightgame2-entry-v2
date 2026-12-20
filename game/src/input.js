// input.js — keyboard and mouse flight controls.
// W/S throttle · A/D or ←/→ bank · ↑ climb, ↓ descend · SPACE drop crate
// C camera · P pause · R restart · M mute · B brake. Moving the mouse
// away from screen centre also banks and pitches, for mouse pilots.

export function createInput(canvas) {
  const keys = new Set();
  const pressed = new Set(); // one-shot keys, consumed each frame
  const mouse = { x: 0, y: 0, active: false, clicked: null };

  window.addEventListener('keydown', (e) => {
    if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(e.code)) e.preventDefault();
    if (!e.repeat) pressed.add(e.code);
    keys.add(e.code);
  });
  window.addEventListener('keyup', (e) => keys.delete(e.code));
  window.addEventListener('blur', () => keys.clear());
  canvas.addEventListener('pointermove', (e) => {
    const r = canvas.getBoundingClientRect();
    mouse.x = ((e.clientX - r.left) / r.width) * 2 - 1;
    mouse.y = ((e.clientY - r.top) / r.height) * 2 - 1;
    mouse.active = true;
  });
  canvas.addEventListener('pointerdown', (e) => {
    const r = canvas.getBoundingClientRect();
    mouse.clicked = { x: e.clientX - r.left, y: e.clientY - r.top };
  });

  const down = (...codes) => codes.some((c) => keys.has(c));

  return {
    /** Continuous flight controls for this frame. */
    controls() {
      let bank = (down('KeyD', 'ArrowRight') ? 1 : 0) - (down('KeyA', 'ArrowLeft') ? 1 : 0);
      let pitch = (down('ArrowUp') ? 1 : 0) - (down('ArrowDown') ? 1 : 0);
      if (bank === 0 && mouse.active && Math.abs(mouse.x) > 0.14) bank = Math.max(-1, Math.min(1, mouse.x * 1.5));
      if (pitch === 0 && mouse.active && Math.abs(mouse.y) > 0.18) pitch = Math.max(-1, Math.min(1, -mouse.y * 1.4));
      return {
        throttleDelta: (down('KeyW') ? 1 : 0) - (down('KeyS') ? 1 : 0),
        bankInput: bank,
        pitchInput: pitch,
        brake: down('KeyB'),
      };
    },
    /** True once per physical press of `code`. */
    consume(code) {
      const hit = pressed.has(code);
      pressed.delete(code);
      return hit;
    },
    /** A canvas click since last frame, or null. */
    takeClick() { const c = mouse.clicked; mouse.clicked = null; return c; },
    clearFrame() { pressed.clear(); },
  };
}
