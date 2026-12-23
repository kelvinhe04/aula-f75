import { ARTS, LEGENDS, MATERIALS, PROFILES, SETS, byId, type KeycapSet } from '../data/sets';
import { EFFECTS, type LightSetup } from '../three/rgb';
import { BY_ID } from '../three/keys';
import { VOICES } from '../sound';

/** Todo lo que la persona puede cambiar. Se guarda en el navegador y cabe en un enlace. */
export interface Setup {
  set: KeycapSet;
  /** Juego propio, si hizo uno. */
  mine: KeycapSet | null;
  palette: string;
  light: LightSetup;
  voice: string; volume: number; pitch: number;
  room: boolean;
}

export const BAR = '#eaf4ff';
export const lightOf = (s: KeycapSet, keep?: LightSetup): LightSetup => ({ speed: 1, level: 1, reverse: false, bar: BAR, ...keep, colors: s.palette, effect: s.effect, keys: {} });
export const fresh = (): Setup => ({ set: SETS[0], mine: null, palette: 'match', light: lightOf(SETS[0]), voice: 'reaper', volume: 0.7, pitch: 1, room: false });
export const makeMine = (from: KeycapSet): KeycapSet => ({ ...structuredClone(from), id: 'mia', name: 'La tuya', group: 'mia', note: 'La tuya. Cambia el material, la forma y cada color.' });

const HEX = /^#[0-9a-f]{6}$/i, STORE = 'f75', TAG = 'f75=';

export function pack(s: Setup) {
  const { id: _i, name: _n, group: _g, note: _t, ...m } = s.mine ?? s.set;
  return JSON.stringify({ s: s.set.id, m: s.mine ? m : undefined, p: s.palette, l: s.light, v: s.voice, a: [s.volume, s.pitch], r: s.room ? 1 : 0 });
}

/** Lee una configuración guardada o recibida por enlace. Nada pasa sin revisarse: un enlace lo puede escribir cualquiera. */
export function unpack(text: string): Setup | null {
  try {
    const d = JSON.parse(text), out = fresh();
    const hex = (v: unknown, or: string) => (typeof v === 'string' && HEX.test(v) ? v : or);
    const num = (v: unknown, a: number, b: number, or: number) => (typeof v === 'number' && Number.isFinite(v) ? Math.min(b, Math.max(a, v)) : or);
    const one = <T extends string>(v: unknown, list: object, or: T): T => (typeof v === 'string' && Object.hasOwn(list, v) ? (v as T) : or);
    const keys = (v: unknown) => Object.fromEntries(Object.entries(v && typeof v === 'object' ? v : {}).filter(([k, c]) => BY_ID.has(k) && typeof c === 'string' && HEX.test(c))) as Record<string, string>;
    const colors = (v: unknown, or: string[], max = 8) => { const c = Array.isArray(v) ? v.filter((x) => typeof x === 'string' && HEX.test(x)).slice(0, max) : []; return c.length ? c : or; };
    if (d.m && typeof d.m === 'object') {
      const m = d.m, b = makeMine(SETS[0]);
      out.mine = { ...b, mat: one(m.mat, MATERIALS, 'pbt'), profile: one(m.profile, PROFILES, 'cherry'), legends: one(m.legends, LEGENDS, 'cherry'), art: one(m.art, ARTS, 'nada'),
        base: hex(m.base, b.base), mods: hex(m.mods, b.mods), accent: hex(m.accent, b.accent), ink: hex(m.ink, b.ink), inkMods: hex(m.inkMods, b.inkMods), inkHot: hex(m.inkHot, b.inkHot), sub: hex(m.sub, b.sub),
        side: m.side ? hex(m.side, b.base) : undefined, rows: Array.isArray(m.rows) && colors(m.rows, []).length === 6 ? colors(m.rows, []) : undefined, keys: keys(m.keys), shine: m.shine ? 1 : 0, metalEsc: !!m.metalEsc };
    }
    out.set = d.s === 'mia' && out.mine ? out.mine : byId(d.s) ?? SETS[0];
    const l = d.l ?? {};
    out.light = { colors: colors(l.colors, out.set.palette), effect: EFFECTS.some((e) => e.id === l.effect) ? l.effect : out.set.effect, speed: num(l.speed, 0, 3, 1), level: num(l.level, 0, 1.6, 1), reverse: !!l.reverse, bar: hex(l.bar, BAR), keys: keys(l.keys) };
    out.palette = typeof d.p === 'string' ? d.p : 'match';
    out.voice = VOICES.some((v) => v.id === d.v) ? d.v : 'reaper'; out.volume = num(d.a?.[0], 0, 1, 0.7); out.pitch = num(d.a?.[1], 0.7, 1.4, 1); out.room = !!d.r;
    return out;
  } catch { return null; }
}

const to64 = (s: string) => btoa(String.fromCharCode(...new TextEncoder().encode(s))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
const from64 = (s: string) => new TextDecoder().decode(Uint8Array.from(atob(s.replace(/-/g, '+').replace(/_/g, '/')), (c) => c.charCodeAt(0)));

/** El juego propio solo viaja en el enlace si es el que está puesto. */
export const linkOf = (s: Setup) => `${location.origin}${location.pathname}#${TAG}${to64(pack(s.set.id === 'mia' ? s : { ...s, mine: null }))}`;
/** Primero manda el enlace; si no hay, lo último que se dejó puesto. */
export function restore(): { setup: Setup; shared: boolean } {
  if (location.hash.startsWith(`#${TAG}`)) {
    let s: Setup | null = null; try { s = unpack(from64(location.hash.slice(TAG.length + 1))); } catch { /* enlace cortado */ }
    history.replaceState(null, '', `${location.pathname}#keycaps`); if (s) return { setup: s, shared: true };
  }
  let saved: string | null = null; try { saved = localStorage.getItem(STORE); } catch { /* sin almacenamiento */ }
  return { setup: (saved && unpack(saved)) || fresh(), shared: false };
}
let later = 0;
export function save(s: Setup) { clearTimeout(later); later = window.setTimeout(() => { try { localStorage.setItem(STORE, pack(s)); } catch { /* sin almacenamiento */ } }, 300); }
