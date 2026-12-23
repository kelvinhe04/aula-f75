import * as THREE from 'three';
import { KEYS, COLS } from './keys';

export type Effect = 'wave' | 'cycle' | 'breathe' | 'swirl' | 'aurora' | 'fire' | 'rain' | 'stars' | 'scan' | 'ripple' | 'still';

export const EFFECTS: { id: Effect; name: string }[] = [
  { id: 'wave', name: 'Ola' },
  { id: 'swirl', name: 'Remolino' },
  { id: 'cycle', name: 'Ciclo' },
  { id: 'breathe', name: 'Respiración' },
  { id: 'aurora', name: 'Aurora' },
  { id: 'fire', name: 'Fuego' },
  { id: 'rain', name: 'Lluvia' },
  { id: 'stars', name: 'Titileo' },
  { id: 'scan', name: 'Escáner' },
  { id: 'ripple', name: 'Al tocar' },
  { id: 'still', name: 'Fija' },
];

/** Todo lo que se puede ajustar de la luz. */
export interface LightSetup {
  colors: string[]; effect: Effect;
  /** Multiplicadores: 1 es lo normal. */
  speed: number; level: number;
  reverse: boolean;
  /** Color de la barra de luz y de las teclas pintadas una por una. */
  bar: string; keys: Record<string, string>;
}

interface Look { palette: THREE.Color[]; effect: Effect }
interface Pulse { x: number; z: number; t: number }

const FIELD_W = 64, FIELD_H = 32;
/** Brillo máximo de una tecla recién tocada; 1 es un LED encendido a pleno. */
const HIT_PEAK = 1.75;
/** Zona que cubre el campo de luz alrededor del teclado, en unidades de tecla. */
export const FIELD_SIZE = new THREE.Vector2(19, 9.5);

/**
 * Calcula el color de los 80 LED en cada cuadro y lo resume en una textura
 * pequeña (`field`) que usan la placa, el marco y la mesa para teñirse.
 */
export class Lights {
  readonly colors = new Float32Array(KEYS.length * 3);
  readonly field: THREE.DataTexture;
  readonly bar = new THREE.Color('#eaf4ff');
  private data = new Uint16Array(FIELD_W * FIELD_H * 4);
  private near: Int16Array;
  private weight: Float32Array;
  private from: Look;
  private to: Look;
  private mix = new Float32Array(KEYS.length).fill(1);
  private pulses: Pulse[] = [];
  /** Reloj propio: cambiar la velocidad no hace saltar el dibujo. */
  private clock = 0; private speed = 1; private level = 1; private levelTo = 1;
  private barTo = new THREE.Color('#eaf4ff');
  private painted: (THREE.Color | null)[] = KEYS.map(() => null);
  private c1 = new THREE.Color();
  private c2 = new THREE.Color();

  constructor(setup: LightSetup) {
    this.from = this.to = look(setup);
    this.field = new THREE.DataTexture(this.data, FIELD_W, FIELD_H, THREE.RGBAFormat, THREE.HalfFloatType);
    this.field.minFilter = this.field.magFilter = THREE.LinearFilter;
    this.field.wrapS = this.field.wrapT = THREE.ClampToEdgeWrapping;

    // para cada texel, los LED más cercanos y su peso
    const K = 6, n = FIELD_W * FIELD_H;
    this.near = new Int16Array(n * K); this.weight = new Float32Array(n * K);
    for (let j = 0; j < FIELD_H; j++) for (let i = 0; i < FIELD_W; i++) {
      const x = ((i + 0.5) / FIELD_W - 0.5) * FIELD_SIZE.x, z = ((j + 0.5) / FIELD_H - 0.5) * FIELD_SIZE.y;
      const best = KEYS.map((k) => ({ i: k.i, d: (k.cx - x) ** 2 + (k.cz + 0.22 - z) ** 2 })).sort((a, b) => a.d - b.d).slice(0, K);
      best.forEach((b, k) => { const o = (j * FIELD_W + i) * K + k; this.near[o] = b.i; this.weight[o] = Math.exp(-b.d / 0.38); });
    }
    this.set(setup); this.mix.fill(1); this.level = this.levelTo; this.bar.copy(this.barTo);
  }

  /** Cambia la luz. Solo hay transición si cambian los colores o el efecto. */
  set(s: LightSetup) {
    const next = look(s), same = next.effect === this.to.effect && next.palette.length === this.to.palette.length && next.palette.every((c, i) => c.equals(this.to.palette[i]));
    if (!same) { this.from = this.to; this.to = next; this.mix.fill(0); }
    this.speed = s.speed * (s.reverse ? -1 : 1); this.levelTo = s.level; this.barTo.set(s.bar);
    KEYS.forEach((k) => { this.painted[k.i] = s.keys[k.id] ? new THREE.Color(s.keys[k.id]) : null; });
  }

  pulse(i: number, t: number) {
    this.pulses.push({ x: KEYS[i].cx, z: KEYS[i].cz, t });
    if (this.pulses.length > 10) this.pulses.shift();
  }

  /** `t` es el reloj de la página; `still` congela los efectos (movimiento reducido). */
  update(t: number, dt: number, boot: number, still = false) {
    this.pulses = this.pulses.filter((p) => t - p.t < 1.6);
    if (!still) this.clock += dt * this.speed;
    const { c1, c2, colors, clock } = this, k7 = 1 - Math.exp(-dt * 7);
    this.level += (this.levelTo - this.level) * k7; this.bar.lerp(this.barTo, k7);
    for (const k of KEYS) {
      const m = (this.mix[k.i] = Math.min(1, this.mix[k.i] + dt * 1.6)), solid = this.painted[k.i];
      if (solid) c1.copy(solid);
      else {
        sample(this.to, k.cx, k.cz, clock, c1);
        if (m < 1) { sample(this.from, k.cx, k.cz, clock, c2); c1.lerp(c2, 1 - m); }
      }
      // cada golpe acerca la tecla a su brillo máximo, sin pasarse: escribir rápido no suma luz sin fin
      let hit = 0;
      for (const p of this.pulses) {
        const age = t - p.t, d = Math.hypot(k.cx - p.x, k.cz - p.z);
        hit += Math.exp(-(((d - age * 11) / 0.9) ** 2)) * Math.exp(-age * 2.4) * 0.5 + Math.exp(-d * d * 1.5) * Math.exp(-age * 4) * 1.4;
      }
      // solo se escala el color, no se le agrega blanco
      const v = Math.max(c1.r, c1.g, c1.b); let gain = v > 0 ? 1 + (Math.max(v, HIT_PEAK) / v - 1) * (1 - Math.exp(-hit)) : 1;
      // encendido: la luz entra desde la izquierda
      const e = THREE.MathUtils.smoothstep(boot * (COLS + 8) - (k.cx + COLS / 2) - Math.abs(k.cz) * 0.5, 0, 5);
      const flash = 1 + 1.4 * e * (1 - e) * 4;
      gain *= e * flash * this.level;
      colors[k.i * 3] = c1.r * gain; colors[k.i * 3 + 1] = c1.g * gain; colors[k.i * 3 + 2] = c1.b * gain;
    }
    const K = 6, h = THREE.DataUtils.toHalfFloat;
    for (let o = 0, n = FIELD_W * FIELD_H; o < n; o++) {
      let r = 0, g = 0, b = 0;
      for (let k = 0; k < K; k++) {
        const w = this.weight[o * K + k]; if (w < 0.002) break;
        const i = this.near[o * K + k] * 3; r += colors[i] * w; g += colors[i + 1] * w; b += colors[i + 2] * w;
      }
      this.data[o * 4] = h(r); this.data[o * 4 + 1] = h(g); this.data[o * 4 + 2] = h(b); this.data[o * 4 + 3] = h(1);
    }
    this.field.needsUpdate = true;
  }

  /** Color de un LED listo para CSS, a pleno brillo aunque ahora esté bajo. */
  css(i: number) {
    const [r, g, b] = this.colors.subarray(i * 3, i * 3 + 3), m = Math.max(r, g, b, 1e-4);
    return this.c1.setRGB(r / m, g / m, b / m).getStyle();
  }

  /** Color medio de una zona del teclado, para las luces que bañan la carcasa. */
  zone(x0: number, x1: number, out: THREE.Color) {
    let r = 0, g = 0, b = 0, n = 0;
    for (const k of KEYS) if (k.cx >= x0 && k.cx < x1) { r += this.colors[k.i * 3]; g += this.colors[k.i * 3 + 1]; b += this.colors[k.i * 3 + 2]; n++; }
    return out.setRGB(r / n, g / n, b / n);
  }
}

function look(s: LightSetup): Look {
  return { effect: s.effect, palette: s.colors.map((p) => new THREE.Color(p)) };
}

function ramp(p: THREE.Color[], u: number, out: THREE.Color, loop: boolean) {
  const n = p.length;
  if (loop) u = u - Math.floor(u); else u = Math.min(0.9999, Math.max(0, u));
  const f = u * (loop ? n : n - 1), i = Math.floor(f);
  return out.copy(p[i % n]).lerp(p[(i + 1) % n], f - i);
}

const hash = (x: number, y: number) => { const s = Math.sin(x * 127.1 + y * 311.7) * 43758.5453; return s - Math.floor(s); };
function noise(x: number, y: number) {
  const xi = Math.floor(x), yi = Math.floor(y), xf = x - xi, yf = y - yi;
  const u = xf * xf * (3 - 2 * xf), v = yf * yf * (3 - 2 * yf);
  return (hash(xi, yi) * (1 - u) + hash(xi + 1, yi) * u) * (1 - v) + (hash(xi, yi + 1) * (1 - u) + hash(xi + 1, yi + 1) * u) * v;
}

function sample(l: Look, x: number, z: number, t: number, out: THREE.Color) {
  const u = (x + 8) / 16;
  switch (l.effect) {
    case 'wave': return ramp(l.palette, u * 0.82 + z * 0.012 - t * 0.055, out, true);
    case 'still': return ramp(l.palette, u, out, false);
    case 'breathe': {
      const b = 0.5 + 0.5 * (0.5 + 0.5 * Math.sin(t * 1.15 - u * 1.2));
      return ramp(l.palette, u * 0.5 + t * 0.03, out, true).multiplyScalar(b);
    }
    case 'cycle': return ramp(l.palette, t * 0.07, out, true);
    // gira alrededor del centro, como agua por el desagüe
    case 'swirl': return ramp(l.palette, Math.atan2(z * 1.5, x) / (Math.PI * 2) + Math.hypot(x, z * 1.6) * 0.05 - t * 0.11, out, true);
    case 'aurora': {
      const a = noise(x * 0.22 + t * 0.25, z * 0.3 + t * 0.12), b = noise(x * 0.5 - t * 0.35 + 40, z * 0.45 + 9);
      return ramp(l.palette, a * 1.3 + t * 0.02, out, true).multiplyScalar(0.3 + 1.05 * b);
    }
    case 'rain': {
      // cada columna suelta su gota a destiempo
      const c = Math.floor(x + 8), h = hash(c, 3), f = t * (0.42 + h * 0.4) + h * 7, y = (f - Math.floor(f)) * 9.5 - 4.4, d = y - z;
      const drop = d < -0.45 ? 0 : d < 0 ? 1 : Math.exp(-d * 0.95);
      return ramp(l.palette, hash(c, Math.floor(f) + 11), out, true).multiplyScalar(0.07 + 1.25 * drop);
    }
    case 'stars': {
      const h = hash(Math.round(x * 4), Math.round(z * 4) + 5), f = t * (0.22 + h * 0.3) + h * 13, k = f - Math.floor(f);
      return ramp(l.palette, hash(Math.floor(f), h * 91), out, true).multiplyScalar(0.1 + 1.35 * Math.sin(Math.PI * k) ** 4);
    }
    case 'scan': {
      const f = Math.abs(((((t * 0.34) % 2) + 2) % 2) - 1), d = Math.abs(x - (f * 19 - 9.5));
      return ramp(l.palette, u * 0.6 + t * 0.03, out, true).multiplyScalar(0.1 + 1.5 * Math.exp(-d * d * 0.32));
    }
    case 'fire': {
      const h = (z + 3.15) / 6.3; // 0 atrás, 1 al frente
      const f = noise(x * 0.55, z * 0.7 + t * 1.7) * 0.65 + noise(x * 1.3 + 7, z * 1.2 + t * 2.9) * 0.35;
      return ramp(l.palette, f * 1.1, out, false).multiplyScalar(0.18 + 1.35 * f * (0.45 + 0.75 * h));
    }
    case 'ripple': return ramp(l.palette, u, out, false).multiplyScalar(0.16);
  }
}
