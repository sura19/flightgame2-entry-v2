// flight-model.js — how the rescue plane flies: throttle, bank, pitch,
// stall, fuel burn, ground roll, touchdown judgement and crash damage.
// One step function advances the plane; it returns event names the game
// shell turns into banners, sounds and score.

import { heightAt, onRunway, RUNWAY } from './terrain.js';
import { headingDir } from './camera.js';

export const MAX_SPEED = 82;      // m/s at full throttle, level
export const STALL_SPEED = 30;
export const TAKEOFF_SPEED = 46;

export function createPlane() {
  return {
    x: RUNWAY.x, y: heightAt(RUNWAY.x, RUNWAY.z + 330) + 3, z: RUNWAY.z + 330,
    heading: 0, pitch: 0, bank: 0,
    speed: 0, vy: 0, throttle: 0,
    fuel: 100, hull: 100,
    airborne: false, crashed: false, crashReason: '',
    propAngle: 0, gearDown: true,
  };
}

const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
const wrapAngle = (a) => Math.atan2(Math.sin(a), Math.cos(a));

/**
 * Advance the plane by dt seconds. `controls` is {throttleDelta, bankInput,
 * pitchInput} in [-1, 1]. Returns an array of event strings.
 */
export function stepPlane(plane, controls, dt) {
  const events = [];
  if (plane.crashed) return events;
  plane.propAngle += dt * (4 + plane.throttle * 46);

  plane.throttle = clamp(plane.throttle + controls.throttleDelta * dt * 0.55, 0, 1);
  if (plane.fuel <= 0) plane.throttle = 0;
  plane.fuel = Math.max(0, plane.fuel - dt * (0.22 + plane.throttle * 1.05));

  const ground = heightAt(plane.x, plane.z);
  const agl = plane.y - Math.max(ground, 0);

  if (!plane.airborne) {
    // Ground roll: throttle accelerates, brakes and grass slow you down,
    // rudder steers, and enough speed plus a pull lifts you off.
    const onStrip = onRunway(plane.x, plane.z);
    const accel = plane.throttle * 15 - plane.speed * (onStrip ? 0.055 : 0.16)
      - (controls.brake ? 16 : 0);
    plane.speed = Math.max(0, plane.speed + accel * dt);
    plane.heading += controls.bankInput * dt * clamp(plane.speed / 40, 0, 1) * 0.55;
    plane.bank += (0 - plane.bank) * Math.min(1, dt * 6);
    plane.pitch += ((controls.pitchInput > 0 ? 0.16 : 0) - plane.pitch) * Math.min(1, dt * 4);
    const dir = headingDir(plane.heading);
    plane.x += dir.x * plane.speed * dt;
    plane.z += dir.z * plane.speed * dt;
    plane.y = Math.max(heightAt(plane.x, plane.z), 0) + 3;
    plane.vy = 0;
    if (plane.speed >= TAKEOFF_SPEED && controls.pitchInput > 0.15) {
      plane.airborne = true;
      plane.vy = 6;
      events.push('takeoff');
    }
    if (onStrip && plane.speed < 4) {
      // Parked on the strip: the ground crew refuels and patches the hull.
      if (plane.fuel < 100) { plane.fuel = Math.min(100, plane.fuel + dt * 14); events.push('refuelling'); }
      if (plane.hull < 100) plane.hull = Math.min(100, plane.hull + dt * 9);
    }
    return events;
  }

  // Airborne: bank turns you, pitch trades speed for height, throttle
  // fights drag and gravity. Too slow and the wing stalls.
  const authority = clamp(plane.speed / 55, 0.25, 1.15);
  plane.bank += (controls.bankInput * 1.05 - plane.bank) * Math.min(1, dt * 3.2);
  plane.heading = wrapAngle(plane.heading + Math.sin(plane.bank) * dt * 0.62 * authority);
  const pitchTarget = controls.pitchInput * 0.42;
  plane.pitch += (pitchTarget - plane.pitch) * Math.min(1, dt * 2.6);

  const stalled = plane.speed < STALL_SPEED;
  if (stalled) plane.pitch += (-0.34 - plane.pitch) * Math.min(1, dt * 1.8);

  const thrust = plane.throttle * MAX_SPEED;
  plane.speed += ((thrust - plane.speed) * 0.32 - Math.sin(plane.pitch) * 21) * dt;
  plane.speed = clamp(plane.speed, 8, 108);

  const liftSink = stalled ? -13 : -1.6;
  plane.vy = Math.sin(plane.pitch) * plane.speed * 0.82 + liftSink
    + (plane.speed - 52) * 0.045;
  const dir = headingDir(plane.heading);
  const horiz = Math.cos(plane.pitch) * plane.speed;
  plane.x += dir.x * horiz * dt;
  plane.z += dir.z * horiz * dt;
  plane.y += plane.vy * dt;
  plane.y = Math.min(plane.y, 1250);

  // Touchdown judgement: gentle, slow, wings level on the strip is a
  // landing; anything else bends metal, and the sea or a cliff ends it.
  const newGround = Math.max(heightAt(plane.x, plane.z), 0);
  if (plane.y <= newGround + 3) {
    plane.y = newGround + 3;
    const inSea = heightAt(plane.x, plane.z) < 1.5;
    const onStrip = onRunway(plane.x, plane.z);
    const aligned = Math.abs(wrapAngle(plane.heading)) < 0.35
      || Math.abs(Math.abs(wrapAngle(plane.heading)) - Math.PI) < 0.35;
    const hard = plane.vy < -11 || plane.speed > 74 || Math.abs(plane.bank) > 0.62;
    if (inSea || plane.vy < -20 || plane.speed > 96) {
      plane.crashed = true;
      plane.crashReason = inSea ? 'Ditched in the sea' : 'Came down far too hard';
      plane.hull = 0;
      events.push('crash');
    } else if (hard || !onStrip) {
      const damage = hard ? 34 : 16;
      plane.hull -= damage;
      plane.airborne = false;
      plane.pitch = 0; plane.bank = 0; plane.vy = 0;
      events.push(onStrip ? 'hard-landing' : 'rough-landing');
      if (plane.hull <= 0) {
        plane.crashed = true; plane.hull = 0;
        plane.crashReason = 'The airframe gave up';
        events.push('crash');
      }
    } else {
      plane.airborne = false;
      plane.pitch = 0; plane.bank = 0; plane.vy = 0;
      events.push(aligned && plane.speed < 62 ? 'smooth-landing' : 'landing');
    }
  }
  if (agl < 26 && plane.vy < -9 && plane.airborne) events.push('pull-up');
  return events;
}

export const altitudeM = (plane) => Math.max(0, Math.round(plane.y));
export const speedKmh = (plane) => Math.round(plane.speed * 3.6);
export const headingDeg = (plane) =>
  Math.round(((plane.heading * 180 / Math.PI) % 360 + 360) % 360);
