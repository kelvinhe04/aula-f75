/**
 * Sonido de tecleo sintetizado. Cada switch se describe con lo que de verdad
 * vibra: los modos de la carcasa y la placa, el golpe del plástico, el clic (si
 * lo tiene) y el resorte. Con eso se prepara una muestra por tamaño de tecla.
 */
type Tone = [hz: number, level: number, decay: number];
type Burst = [at: number, hz: number, q: number, level: number, decay: number];

interface Voice {
  id: string; name: string; note: string;
  /** Al llegar al fondo: resonancias y golpe. `at` es cuándo toca fondo. */
  at: number; body: Tone[]; hit: Burst[];
  /** Clic o tope del mecanismo, al bajar y al soltar. */
  down?: Burst[]; up?: Burst[];
  ring?: Tone[];
  loud: number;
  /** Fuerza del regreso frente a la bajada. */
  back: number;
}

export const VOICES: Voice[] = [
  { id: 'reaper', name: 'LEOBOG Reaper', note: 'Lineal y cremoso. Los que trae este teclado.', at: 0, loud: 0.8, back: 0.34,
    body: [[212, 0.85, 0.021], [438, 0.62, 0.016], [985, 0.27, 0.009]], hit: [[0, 1600, 0.8, 0.65, 0.005]] },
  { id: 'red', name: 'Cherry MX Red', note: 'Lineal clásico: parejo y un poco seco.', at: 0, loud: 0.78, back: 0.46,
    body: [[318, 0.55, 0.014], [764, 0.42, 0.01], [1920, 0.24, 0.006]], hit: [[0, 3200, 0.7, 0.9, 0.004]], ring: [[2750, 0.018, 0.08]] },
  { id: 'brown', name: 'Cherry MX Brown', note: 'Táctil suave: un escalón que apenas se oye.', at: 0.009, loud: 0.78, back: 0.44,
    body: [[286, 0.6, 0.015], [690, 0.42, 0.011], [1700, 0.2, 0.006]], hit: [[0, 2700, 0.7, 0.75, 0.004]], down: [[0, 2100, 1.4, 0.32, 0.003]] },
  { id: 'blue', name: 'Cherry MX Blue', note: 'El clic agudo de siempre, al bajar y al subir.', at: 0.013, loud: 0.86, back: 0.6,
    body: [[330, 0.42, 0.013], [820, 0.32, 0.009]], hit: [[0, 2900, 0.8, 0.55, 0.004]], down: [[0, 4300, 3.2, 1.9, 0.0032], [0.0016, 6100, 3, 0.9, 0.002]], up: [[0, 3900, 3, 1.1, 0.0026]] },
  { id: 'ink', name: 'Gateron Black Ink', note: 'Lineal grave y lleno. Puro «thock».', at: 0, loud: 0.95, back: 0.3,
    body: [[148, 0.75, 0.03], [292, 0.85, 0.023], [618, 0.5, 0.015], [1180, 0.18, 0.008]], hit: [[0, 1100, 0.7, 0.6, 0.007]] },
  { id: 'cream', name: 'NovelKeys Cream', note: 'Todo de POM: golpe limpio y brillante.', at: 0, loud: 0.85, back: 0.42,
    body: [[262, 0.65, 0.018], [893, 0.6, 0.013], [1520, 0.36, 0.01]], hit: [[0, 2150, 0.8, 0.6, 0.005]] },
  { id: 'panda', name: 'Holy Panda', note: 'Táctil fuerte, con cuerpo y mucho remate.', at: 0.011, loud: 0.98, back: 0.42,
    body: [[188, 0.95, 0.025], [523, 0.66, 0.017], [1250, 0.3, 0.009]], hit: [[0, 1700, 0.8, 0.7, 0.006]], down: [[0, 1300, 1.2, 0.5, 0.004]] },
  { id: 'navy', name: 'Kailh Box Navy', note: 'Clic grueso de barra. Se oye en el cuarto de al lado.', at: 0.012, loud: 1, back: 0.75,
    body: [[240, 0.6, 0.018], [610, 0.45, 0.013]], hit: [[0, 2000, 0.8, 0.6, 0.005]], down: [[0, 2650, 2.4, 2.1, 0.0048], [0.001, 4800, 3, 1.4, 0.003]], up: [[0, 2900, 2.4, 1.7, 0.004]] },
  { id: 'topre', name: 'Topre', note: 'Domo de goma y resorte cónico: un «tok» redondo.', at: 0, loud: 0.85, back: 0.52,
    body: [[132, 0.7, 0.034], [243, 0.9, 0.026], [476, 0.55, 0.019], [905, 0.17, 0.01]], hit: [[0, 760, 0.6, 0.8, 0.009]] },
  { id: 'buckling', name: 'IBM Model M', note: 'Resorte que se dobla. Clac metálico con eco.', at: 0.007, loud: 1, back: 0.6,
    body: [[238, 0.7, 0.02], [692, 0.55, 0.015], [1480, 0.3, 0.012]], hit: [[0, 1900, 0.7, 0.6, 0.006]], down: [[0, 3400, 1.8, 1.7, 0.004]], up: [[0, 3000, 1.6, 0.9, 0.004]], ring: [[1184, 0.1, 0.13], [2368, 0.07, 0.1], [3560, 0.035, 0.07]] },
  { id: 'alps', name: 'Alps azules', note: 'Clic seco de los ochenta, más grave que el de Cherry.', at: 0.01, loud: 0.9, back: 0.55,
    body: [[302, 0.65, 0.016], [836, 0.5, 0.012]], hit: [[0, 2300, 0.8, 0.5, 0.005]], down: [[0, 3000, 1.6, 1.4, 0.004]], up: [[0, 2700, 1.6, 0.6, 0.003]] },
  { id: 'silent', name: 'Silenciosos', note: 'Con topes de silicona. Para escribir de madrugada.', at: 0, loud: 0.26, back: 0.5,
    body: [[142, 0.45, 0.02], [258, 0.45, 0.016], [530, 0.22, 0.011]], hit: [[0, 680, 0.6, 0.6, 0.01]] },
  { id: 'typewriter', name: 'Máquina de escribir', note: 'Tipo de acero contra el rodillo. Enter toca la campana.', at: 0.02, loud: 1, back: 0.3,
    body: [[182, 0.7, 0.04], [412, 0.6, 0.03], [1650, 0.28, 0.026], [2900, 0.18, 0.02]], hit: [[0, 2000, 0.6, 1.1, 0.01]], down: [[0, 900, 1, 0.5, 0.006]] },
];
export type VoiceId = string;

const rand = (seed: number) => () => (seed = (seed * 16807) % 2147483647) / 2147483647;

/** Dibuja una pulsación en un arreglo de muestras. Sin AudioContext, para poder medirla. */
export function render(v: Voice, sr: number, big: number, up: boolean, take: number) {
  const n = Math.round(sr * (v.ring ? 0.42 : 0.26)), out = new Float32Array(n), r = rand(7919 * (take + 1) + v.id.length * 131 + (up ? 53 : 0) + big * 17);
  const pitch = (up ? 1.22 : 1) * (1 - big * 0.24) * (0.985 + r() * 0.03);
  const tone = (at: number, [hz, level, decay]: Tone) => {
    const s = Math.round(at * sr), w = (2 * Math.PI * hz * pitch) / sr, d = Math.exp(-1 / (decay * (1 + big * 0.5) * sr)); let e = level;
    for (let i = s; i < n; i++) { const k = i - s; out[i] += Math.sin(w * k) * e * Math.min(1, k / (sr * 0.0005)); e *= d; if (e < 1e-5) break; }
  };
  const burst = (at: number, [lag, hz, q, level, decay]: Burst) => {
    // ruido por un filtro de banda: así suena el roce y el choque del plástico
    const s = Math.round((at + lag) * sr), w = (2 * Math.PI * Math.min(hz * (up ? 1.08 : 1), sr * 0.45)) / sr, a = Math.sin(w) / (2 * q), a0 = 1 + a, b = a / a0, c1 = (-2 * Math.cos(w)) / a0, c2 = (1 - a) / a0;
    const d = Math.exp(-1 / (decay * sr)); let e = level * Math.sqrt(q) * 1.6, x1 = 0, x2 = 0, y1 = 0, y2 = 0;
    for (let i = s; i < n; i++) { const x = (r() * 2 - 1) * e, y = b * (x - x2) - c1 * y1 - c2 * y2; x2 = x1; x1 = x; y2 = y1; y1 = y; out[i] += y; e *= d; if (e < 1e-6 && Math.abs(y) < 1e-6) break; }
  };
  if (up) { v.up?.forEach((b) => burst(0, b)); v.body.forEach((t) => tone(0.004, [t[0], t[1] * 0.8, t[2] * 0.7])); v.hit.forEach((b) => burst(0.004, b)); v.ring?.forEach((t) => tone(0, [t[0], t[1] * 0.4, t[2]])); }
  else { v.down?.forEach((b) => burst(0, b)); v.body.forEach((t) => tone(v.at, t)); v.hit.forEach((b) => burst(v.at, b)); v.ring?.forEach((t) => tone(v.at, t)); }
  let peak = 0; for (const x of out) peak = Math.max(peak, Math.abs(x));
  // una saturación leve da armónicos: así los graves también se oyen en bocinas chicas
  const k = (v.loud * (up ? v.back : 1)) / Math.tanh(1.7), tail = Math.round(sr * 0.03);
  for (let i = 0; i < n; i++) out[i] = Math.tanh((out[i] / (peak || 1)) * 1.7) * k * Math.min(1, (n - i) / tail);
  return out;
}

let ctx: AudioContext | null = null, out: GainNode, on = false, voice = VOICES[0], volume = 0.7, pitch = 1;
const bank = new Map<string, AudioBuffer>();
/** Avisa a la interfaz de cada golpe (la barrita del botón se mueve con él). */
export const heard = new EventTarget();

function sample(big: number, up: boolean, take: number) {
  const id = `${voice.id}_${big}_${up}_${take}`; let b = bank.get(id);
  if (!b) { const d = render(voice, ctx!.sampleRate, big, up, take); b = ctx!.createBuffer(1, d.length, ctx!.sampleRate); b.getChannelData(0).set(d); bank.set(id, b); }
  return b;
}
function play(b: AudioBuffer, gain: number, pan: number, rate = 1) {
  const s = ctx!.createBufferSource(), g = ctx!.createGain(), p = ctx!.createStereoPanner(); s.buffer = b; s.playbackRate.value = pitch * rate; g.gain.value = gain; p.pan.value = pan;
  s.connect(g).connect(p).connect(out); s.start();
}

export const soundOn = () => on;
export function setSound(v: boolean) {
  on = v;
  if (v && !ctx) {
    ctx = new AudioContext({ latencyHint: 'interactive' }); out = ctx.createGain(); out.gain.value = volume;
    // un compresor suave para que varias teclas a la vez no saturen
    const c = ctx.createDynamicsCompressor(); c.threshold.value = -10; c.ratio.value = 4; c.attack.value = 0.002; c.release.value = 0.09; out.connect(c).connect(ctx.destination);
  }
  void ctx?.resume();
}
export function setVoice(id: VoiceId) { voice = VOICES.find((v) => v.id === id) ?? VOICES[0]; }
export function setVolume(v: number) { volume = v; if (ctx) out.gain.setTargetAtTime(v, ctx.currentTime, 0.02); }
/** Tono: menos de 1 es más grave, más de 1 es más agudo. */
export function setPitch(v: number) { pitch = v; }

/** Una pulsación. `width` es el ancho de la tecla y `x` su lugar, de -1 a 1. */
export function thock(width = 1, up = false, x = 0, id = '') {
  if (!on || !ctx) return;
  const big = width > 5 ? 1 : width > 1.9 ? 0.6 : width > 1.2 ? 0.2 : 0;
  play(sample(big, up, Math.floor(Math.random() * 3)), 0.85 + Math.random() * 0.15, x * 0.45, 0.985 + Math.random() * 0.03);
  if (voice.id === 'typewriter' && id === 'enter' && !up) bell();
  if (!up) heard.dispatchEvent(new Event('hit'));
}
function bell() {
  const t = ctx!.currentTime + 0.05;
  for (const [hz, level, decay] of [[2093, 0.16, 1.3], [5270, 0.05, 0.6], [2110, 0.08, 1.1]]) {
    const o = ctx!.createOscillator(), g = ctx!.createGain(); o.frequency.value = hz; g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(level, t + 0.002); g.gain.exponentialRampToValueAtTime(0.0001, t + decay); o.connect(g).connect(out); o.start(t); o.stop(t + decay);
  }
}
