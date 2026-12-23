import data from './data/sounds.json';
import { BY_ID, KEYS } from './three/keys';

/**
 * Sonido de tecleo con grabaciones reales. Cada switch tiene un MP3 con todos
 * sus golpes seguidos; `sounds.json` dice dónde empieza cada uno y cuál le toca
 * a cada tecla, al bajar y al soltar. Los arma `tools/sound/build_sounds.py`;
 * de quién es cada grabación está en `public/licencias-sonido.txt`.
 */
export interface Voice { id: string; name: string; note: string }

export const VOICES: Voice[] = [
  { id: 'reaper', name: 'LEOBOG Reaper', note: 'Los que trae este teclado, grabados por Josh Comeau en un LEOBOG Hi75.' },
  { id: 'red', name: 'Cherry MX Red', note: 'Lineal clásico. Cada tecla con su propia grabación, de Mechvibes.' },
  { id: 'brown', name: 'Cherry MX Brown', note: 'Táctil suave. Cada tecla con su propia grabación, de Mechvibes.' },
  { id: 'blue', name: 'Cherry MX Blue', note: 'El clic agudo de siempre. Cada tecla con su propia grabación, de Mechvibes.' },
  { id: 'ink', name: 'Gateron Black Ink', note: 'Lineal grave y lleno. Grabación de kbsim.' },
  { id: 'cream', name: 'NovelKeys Cream', note: 'Todo de POM: golpe limpio. Grabación de kbsim.' },
  { id: 'panda', name: 'Holy Panda', note: 'Táctil fuerte, con mucho cuerpo. Grabación de kbsim.' },
  { id: 'navy', name: 'Kailh Box Navy', note: 'Clic grueso de barra. Grabación de kbsim.' },
  { id: 'topre', name: 'Topre', note: 'Domo de goma y resorte. Cada tecla con su propia grabación, de Mechvibes.' },
  { id: 'buckling', name: 'IBM Model M', note: 'El resorte que se dobla. Grabación de kbsim.' },
  { id: 'alps', name: 'Alps azules', note: 'El clic seco de los ochenta. Grabación de kbsim.' },
  { id: 'silent', name: 'Silent Pink', note: 'Silenciosos, para la madrugada. Grabados por Josh Comeau en un UHK 60.' },
  { id: 'typewriter', name: 'Máquina de escribir', note: 'Enter regresa el carro y toca la campana. Grabación de daktilo.' },
];

/** Cortes en décimas de milisegundo desde la marca del principio; `down` y `up` van en el orden de KEYS. */
interface Cuts { clips: number[][]; down: number[][]; up: number[][]; bell?: number }
interface Bank { buffer: AudioBuffer; from: number; cuts: Cuts }

const FILES = import.meta.glob<string>('./assets/sounds/*.mp3', { query: '?url', import: 'default', eager: true });
const banks = new Map<string, Promise<Bank>>(), loaded = new Map<string, Bank>();
let ctx: AudioContext | null = null, out: GainNode, on = false, voice = 'reaper', volume = 0.7, pitch = 1;
/** Avisa a la interfaz de cada golpe (la barrita del botón se mueve con él). */
export const heard = new EventTarget();

async function open(id: string): Promise<Bank> {
  const res = await fetch(FILES[`./assets/sounds/${id}.mp3`]); if (!res.ok) throw new Error(`Sonido ${id}: ${res.status}`);
  const buffer = await ctx!.decodeAudioData(await res.arrayBuffer()), x = buffer.getChannelData(0);
  // cada navegador deja un silencio distinto al abrir un MP3: la marca dice dónde empieza de verdad
  let i = 0; while (i < x.length && Math.abs(x[i]) < 0.4) i++;
  const bank = { buffer, from: i / buffer.sampleRate, cuts: (data as Record<string, Cuts>)[id] }; loaded.set(id, bank); return bank;
}
/** Espera a que la voz elegida esté lista. Devuelve false si no se pudo cargar. */
export async function ready() {
  if (!ctx) return false;
  const id = voice; let b = banks.get(id); if (!b) { b = open(id); banks.set(id, b); }
  try { await b; return true; } catch { banks.delete(id); return false; }
}

export const soundOn = () => on;
export function setSound(v: boolean) {
  on = v;
  if (v && !ctx) {
    ctx = new AudioContext({ latencyHint: 'interactive' }); out = ctx.createGain(); out.gain.value = volume * 1.3;
    // solo frena los picos cuando suenan varias teclas a la vez; una sola pasa intacta
    const c = ctx.createDynamicsCompressor(); c.threshold.value = -2; c.knee.value = 0; c.ratio.value = 20; c.attack.value = 0.001; c.release.value = 0.06; out.connect(c).connect(ctx.destination);
  }
  if (v) { void ctx?.resume(); void ready(); } else void ctx?.suspend();
}
export function setVoice(id: string) { voice = id in data ? id : 'reaper'; if (on) void ready(); }
export function setVolume(v: number) { volume = v; if (ctx) out.gain.setTargetAtTime(v * 1.3, ctx.currentTime, 0.02); }
/** Tono: 1 es la grabación tal cual; menos es más grave y más es más agudo. */
export function setPitch(v: number) { pitch = v; }

function play(b: Bank, clip: number, gain: number, pan: number, rate = 1) {
  const [at, long] = b.cuts.clips[clip], s = ctx!.createBufferSource(), g = ctx!.createGain(), p = ctx!.createStereoPanner();
  s.buffer = b.buffer; s.playbackRate.value = pitch * rate; g.gain.value = gain; p.pan.value = pan;
  s.connect(g).connect(p).connect(out); s.start(0, b.from + at / 1e4, long / 1e4);
}

const last = new Map<number, number>(), H = BY_ID.get('h')!;
/** Suena una tecla (su lugar en KEYS) al bajar o al soltar. */
export function thock(i = H, up = false) {
  const b = loaded.get(voice); if (!on || !ctx || !b) return;
  const takes = b.cuts[up ? 'up' : 'down'][i]; let t = Math.floor(Math.random() * takes.length);
  // con varias tomas, que no salga dos veces seguidas la misma
  if (takes.length > 1 && takes[t] === last.get(up ? -1 - i : i)) t = (t + 1) % takes.length;
  last.set(up ? -1 - i : i, takes[t]);
  // de la máquina de escribir hay una sola toma: varía apenas para que no suene a disco rayado
  const rate = voice === 'typewriter' ? 0.97 + Math.random() * 0.06 : 1;
  play(b, takes[t], 0.9 + Math.random() * 0.1, (KEYS[i].cx / 8) * 0.4, rate);
  if (b.cuts.bell !== undefined && !up && KEYS[i].id === 'enter') play(b, b.cuts.bell, 0.6, -0.2);
  if (!up) heard.dispatchEvent(new Event('hit'));
}
