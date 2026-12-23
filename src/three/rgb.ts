import * as THREE from 'three';
import { KEYS, COLS } from './keys';

export type Effect = 'wave' | 'breathe' | 'fire' | 'ripple' | 'still';

export const EFFECTS: { id: Effect; name: string }[] = [
  { id: 'wave', name: 'Ola' },
  { id: 'breathe', name: 'Respiración' },
  { id: 'fire', name: 'Fuego' },
  { id: 'ripple', name: 'Al tocar' },
  { id: 'still', name: 'Fija' },
];

interface Look { palette: THREE.Color[]; effect: Effect }
interface Pulse { x: number; z: number; t: number }

const FIELD_W = 64, FIELD_H = 32;
/** Zona que cubre el campo de luz alrededor del teclado, en unidades de tecla. */
export const FIELD_SIZE = new THREE.Vector2(19, 9.5);

/**
 * Calcula el color de los 80 LED en cada cuadro y lo resume en una textura
 * pequeña (`field`) que usan la placa, el marco y la mesa para teñirse.
 */
export class Lights {
  readonly colors = new Float32Array(KEYS.length * 3);
  readonly field: THREE.DataTexture;
  private data = new Uint16Array(FIELD_W * FIELD_H * 4);
  private near: Int16Array;
  private weight: Float32Array;
  private from: Look;
  private to: Look;
  private mix = new Float32Array(KEYS.length).fill(1);
  private pulses: Pulse[] = [];
  private c1 = new THREE.Color();
  private c2 = new THREE.Color();

  constructor(palette: string[], effect: Effect) {
    this.from = this.to = look(palette, effect);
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
  }

  /** Cambia el aspecto; cada tecla hace la transición cuando se lo indique `settle`. */
  set(palette: string[], effect: Effect, instant = false) {
    this.from = this.to; this.to = look(palette, effect);
    this.mix.fill(instant ? 1 : 0);
  }
  settle(i: number, v: number) { this.mix[i] = v; }
  settleAll(dt: number) { for (let i = 0; i < this.mix.length; i++) this.mix[i] = Math.min(1, this.mix[i] + dt * 1.6); }

  pulse(i: number, t: number) {
    this.pulses.push({ x: KEYS[i].cx, z: KEYS[i].cz, t });
    if (this.pulses.length > 10) this.pulses.shift();
  }

  update(t: number, boot: number) {
    this.pulses = this.pulses.filter((p) => t - p.t < 1.6);
    const { c1, c2, colors } = this;
    for (const k of KEYS) {
      const m = this.mix[k.i];
      sample(this.to, k.cx, k.cz, t, c1);
      if (m < 1) { sample(this.from, k.cx, k.cz, t, c2); c1.lerp(c2, 1 - m); }
      let gain = 1;
      for (const p of this.pulses) {
        const age = t - p.t, d = Math.hypot(k.cx - p.x, k.cz - p.z);
        const ring = Math.exp(-(((d - age * 11) / 0.9) ** 2)) * Math.exp(-age * 2.4);
        const core = Math.exp(-d * d * 1.5) * Math.exp(-age * 4);
        const a = ring * 1.5 + core * 2.2;
        gain += a; c1.r += a * 0.12; c1.g += a * 0.12; c1.b += a * 0.12;
      }
      // encendido: la luz entra desde la izquierda
      const e = THREE.MathUtils.smoothstep(boot * (COLS + 8) - (k.cx + COLS / 2) - Math.abs(k.cz) * 0.5, 0, 5);
      const flash = 1 + 1.4 * e * (1 - e) * 4;
      gain *= e * flash;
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

  /** Color medio de una zona del teclado, para las luces que bañan la carcasa. */
  zone(x0: number, x1: number, out: THREE.Color) {
    let r = 0, g = 0, b = 0, n = 0;
    for (const k of KEYS) if (k.cx >= x0 && k.cx < x1) { r += this.colors[k.i * 3]; g += this.colors[k.i * 3 + 1]; b += this.colors[k.i * 3 + 2]; n++; }
    return out.setRGB(r / n, g / n, b / n);
  }
}

function look(palette: string[], effect: Effect): Look {
  return { effect, palette: palette.map((p) => new THREE.Color(p)) };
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
    case 'fire': {
      const h = (z + 3.15) / 6.3; // 0 atrás, 1 al frente
      const f = noise(x * 0.55, z * 0.7 + t * 1.7) * 0.65 + noise(x * 1.3 + 7, z * 1.2 + t * 2.9) * 0.35;
      return ramp(l.palette, f * 1.1, out, false).multiplyScalar(0.18 + 1.35 * f * (0.45 + 0.75 * h));
    }
    case 'ripple': return ramp(l.palette, u, out, false).multiplyScalar(0.16);
  }
}
