/** Sonido de tecla sintetizado: un golpe grave amortiguado más el clic del plástico. */
let ctx: AudioContext | null = null, noise: AudioBuffer, out: GainNode;
let on = false;

export function setSound(v: boolean) {
  on = v;
  if (v && !ctx) {
    ctx = new AudioContext(); out = ctx.createGain(); out.gain.value = 0.55; out.connect(ctx.destination);
    noise = ctx.createBuffer(1, ctx.sampleRate * 0.12, ctx.sampleRate); const d = noise.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = (Math.random() * 2 - 1) * Math.exp(-i / (d.length * 0.16));
  }
  void ctx?.resume();
}
export const soundOn = () => on;

export function thock(width = 1, up = false) {
  if (!on || !ctx) return;
  const t = ctx.currentTime, big = Math.min(1, (width - 1) / 3), k = up ? 0.28 : 1, r = 0.94 + Math.random() * 0.12;
  const o = ctx.createOscillator(), og = ctx.createGain(); o.type = 'sine';
  o.frequency.setValueAtTime((230 - big * 80) * r, t); o.frequency.exponentialRampToValueAtTime((105 - big * 30) * r, t + 0.06);
  og.gain.setValueAtTime(0.5 * k, t); og.gain.exponentialRampToValueAtTime(0.001, t + 0.09 + big * 0.05); o.connect(og).connect(out); o.start(t); o.stop(t + 0.16);
  const n = ctx.createBufferSource(), f = ctx.createBiquadFilter(), g = ctx.createGain(); n.buffer = noise;
  f.type = 'bandpass'; f.frequency.value = (up ? 2600 : 1250 - big * 400) * r; f.Q.value = 0.9; g.gain.value = 0.42 * k; n.connect(f).connect(g).connect(out); n.start(t);
}
