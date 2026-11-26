// Skyline Courier — synthesised sound, no audio files.
// A WebAudio engine hum follows the throttle; rings chime, landings thump,
// crashes rumble. Everything is generated, so the game stays offline.
export function createAudio() {
  let ctx = null;
  let engineOsc = null;
  let engineGain = null;
  let enabled = true;

  function ensure() {
    if (ctx) return true;
    try {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return false;
      ctx = new AC();
      engineOsc = ctx.createOscillator();
      engineOsc.type = 'sawtooth';
      engineOsc.frequency.value = 55;
      const filter = ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.value = 320;
      engineGain = ctx.createGain();
      engineGain.gain.value = 0;
      engineOsc.connect(filter);
      filter.connect(engineGain);
      engineGain.connect(ctx.destination);
      engineOsc.start();
      return true;
    } catch {
      return false;
    }
  }

  function unlock() {
    if (ensure() && ctx.state === 'suspended') ctx.resume();
  }

  function setEngine(throttle, flying) {
    if (!ctx || !engineGain || !enabled) return;
    const target = flying ? 0.02 + throttle * 0.05 : 0;
    engineGain.gain.setTargetAtTime(target, ctx.currentTime, 0.15);
    engineOsc.frequency.setTargetAtTime(48 + throttle * 70, ctx.currentTime, 0.2);
  }

  function blip(freq, dur, type = 'sine', vol = 0.12) {
    if (!ensure() || !enabled) return;
    const t = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.value = freq;
    gain.gain.setValueAtTime(vol, t);
    gain.gain.exponentialRampToValueAtTime(0.001, t + dur);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(t);
    osc.stop(t + dur);
  }

  function chime() {
    blip(880, 0.25, 'sine', 0.14);
    setTimeout(() => blip(1318, 0.35, 'sine', 0.12), 90);
  }

  function thump() {
    blip(70, 0.3, 'sine', 0.25);
  }

  function crash() {
    if (!ensure() || !enabled) return;
    const t = ctx.currentTime;
    const buffer = ctx.createBuffer(1, ctx.sampleRate * 0.6, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < data.length; i += 1) {
      data[i] = (Math.random() * 2 - 1) * (1 - i / data.length);
    }
    const src = ctx.createBufferSource();
    src.buffer = buffer;
    const gain = ctx.createGain();
    gain.gain.value = 0.3;
    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = 400;
    src.connect(filter);
    filter.connect(gain);
    gain.connect(ctx.destination);
    src.start(t);
  }

  function toggle() {
    enabled = !enabled;
    if (!enabled && engineGain) engineGain.gain.value = 0;
    return enabled;
  }

  return { unlock, setEngine, chime, thump, crash, toggle };
}
