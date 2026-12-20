// audio.js — every sound is synthesised with WebAudio: the radial engine,
// ring chime, crate release, touchdown thump and stall warning. No files.

export function createAudio() {
  let ctx = null, engine = null, engineGain = null, muted = false;

  function ensure() {
    if (ctx) { if (ctx.state === 'suspended') ctx.resume(); return true; }
    try {
      ctx = new (window.AudioContext || window.webkitAudioContext)();
    } catch { return false; }
    engine = ctx.createOscillator();
    engine.type = 'sawtooth';
    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass'; filter.frequency.value = 420;
    engineGain = ctx.createGain(); engineGain.gain.value = 0;
    engine.connect(filter).connect(engineGain).connect(ctx.destination);
    engine.start();
    return true;
  }

  function tone(freq, dur, type = 'sine', vol = 0.16, slideTo = null) {
    if (muted || !ensure()) return;
    const osc = ctx.createOscillator(), gain = ctx.createGain();
    osc.type = type; osc.frequency.value = freq;
    if (slideTo) osc.frequency.exponentialRampToValueAtTime(slideTo, ctx.currentTime + dur);
    gain.gain.setValueAtTime(vol, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + dur);
    osc.connect(gain).connect(ctx.destination);
    osc.start(); osc.stop(ctx.currentTime + dur);
  }

  return {
    unlock() { if (!muted) ensure(); },
    /** Engine note follows throttle and airspeed. */
    setEngine(throttle, speed, running) {
      if (!ctx || !engine) return;
      const target = muted || !running ? 0 : 0.015 + throttle * 0.05;
      engineGain.gain.setTargetAtTime(target, ctx.currentTime, 0.1);
      engine.frequency.setTargetAtTime(46 + throttle * 74 + speed * 0.35, ctx.currentTime, 0.1);
    },
    ring() { tone(880, 0.22); setTimeout(() => tone(1318, 0.3), 90); },
    drop() { tone(520, 0.35, 'triangle', 0.14, 180); },
    delivered() { tone(659, 0.18); setTimeout(() => tone(988, 0.32), 110); },
    thump() { tone(72, 0.32, 'sine', 0.34, 38); },
    crash() { tone(160, 0.8, 'sawtooth', 0.24, 34); },
    warning() { tone(1174, 0.14, 'square', 0.05); },
    click() { tone(740, 0.07, 'triangle', 0.1); },
    toggleMute() { muted = !muted; if (muted && engineGain) engineGain.gain.value = 0; return muted; },
    get muted() { return muted; },
  };
}
