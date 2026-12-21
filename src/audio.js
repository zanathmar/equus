// A soft wind bed and filtered noise impulses triggered by actual hoof strikes.
export function audio() {
  let ctx,
    output,
    noise,
    enabled = false;
  const filter = (freq, type = 'lowpass', q = 0.8) => {
    const f = ctx.createBiquadFilter();
    f.type = type;
    f.frequency.value = freq;
    f.Q.value = q;
    return f;
  };
  function source() {
    const s = ctx.createBufferSource();
    s.buffer = noise;
    return s;
  }
  function init() {
    ctx = new AudioContext();
    output = ctx.createGain();
    output.gain.value = 0;
    output.connect(ctx.destination);
    noise = ctx.createBuffer(1, ctx.sampleRate * 6, ctx.sampleRate);
    const data = noise.getChannelData(0);
    for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
    const wind = source();
    wind.loop = true;
    const swell = filter(430);
    const air = ctx.createGain();
    air.gain.value = 0.29;
    wind.connect(swell).connect(filter(130, 'highpass')).connect(air).connect(output);
    const lfo = ctx.createOscillator(),
      depth = ctx.createGain();
    lfo.frequency.value = 0.115;
    depth.gain.value = 128;
    lfo.connect(depth).connect(swell.frequency);
    lfo.start();
    wind.start();
  }
  return {
    async toggle() {
      if (!ctx) init();
      if (ctx.state !== 'running') await ctx.resume();
      enabled = !enabled;
      output.gain.setTargetAtTime(enabled ? 0.61 : 0, ctx.currentTime, 0.075);
      return enabled;
    },
    hoof(leg, gait) {
      if (!enabled || document.hidden) return;
      const t = ctx.currentTime + Math.random() * 0.009;
      for (const [delay, f, level, duration] of [
        [0, leg.front ? 139 : 108, 1.64, 0.135],
        [0.014, 365, 0.51, 0.078],
        [0.009, 1170, 0.075, 0.16],
      ]) {
        const s = source(),
          env = ctx.createGain(),
          start = t + delay;
        s.connect(filter(f * (0.9 + Math.random() * 0.2), 'bandpass', 1.6))
          .connect(env)
          .connect(output);
        env.gain.setValueAtTime(0.0001, start);
        env.gain.exponentialRampToValueAtTime(level * (0.58 + 0.18 * gait), start + 0.003);
        env.gain.exponentialRampToValueAtTime(0.0001, start + duration);
        s.start(start, Math.random() * 5);
        s.stop(start + duration);
      }
    },
  };
}
