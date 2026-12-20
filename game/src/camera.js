// camera.js — chase and cockpit cameras plus the 3D→2D projection every
// renderer shares. Heading 0 is north (-z), increasing clockwise (east).

/** Unit forward vector on the ground plane for a heading. */
export const headingDir = (heading) => ({ x: Math.sin(heading), z: -Math.cos(heading) });

/**
 * Build a camera for this frame. Chase sits behind and above the aircraft;
 * cockpit sits at the pilot's eyes. Returns project(x, y, z) → {x, y, d}
 * in screen pixels with d = distance ahead, or null when behind.
 */
export function makeCamera(plane, view, width, height) {
  const dir = headingDir(plane.heading);
  const right = { x: Math.cos(plane.heading), z: Math.sin(plane.heading) };
  let eye, pitchAim;
  if (view === 'cockpit') {
    eye = { x: plane.x + dir.x * 6, y: plane.y + 4, z: plane.z + dir.z * 6 };
    pitchAim = plane.pitch * 0.85;
  } else {
    eye = { x: plane.x - dir.x * 134, y: plane.y + 42, z: plane.z - dir.z * 134 };
    pitchAim = plane.pitch * 0.45 - 0.10; // look slightly down at the world
  }
  const fwd = { x: dir.x * Math.cos(pitchAim), y: Math.sin(pitchAim), z: dir.z * Math.cos(pitchAim) };
  // Camera up = fwd × right (right is horizontal, so this stays well-behaved).
  const up = {
    x: fwd.y * right.z,
    y: fwd.z * right.x - fwd.x * right.z,
    z: -fwd.y * right.x,
  };
  const ul = Math.hypot(up.x, up.y, up.z) || 1;
  up.x /= ul; up.y /= ul; up.z /= ul;
  if (up.y < 0) { up.x *= -1; up.y *= -1; up.z *= -1; }

  const focal = height * 1.08;
  const project = (x, y, z) => {
    const rx = x - eye.x, ry = y - eye.y, rz = z - eye.z;
    const cz = rx * fwd.x + ry * fwd.y + rz * fwd.z;
    if (cz < 6) return null;
    const cx = rx * right.x + rz * right.z;
    const cy = rx * up.x + ry * up.y + rz * up.z;
    return { x: width / 2 + (cx / cz) * focal, y: height / 2 - (cy / cz) * focal, d: cz };
  };
  /** Screen size of a world length `size` at depth `d`. */
  const scaleAt = (size, d) => (size / Math.max(d, 1)) * focal;
  return { eye, fwd, right, up, project, scaleAt, focal };
}
