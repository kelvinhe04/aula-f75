import type { Profile } from '../data/sets';
import { mm } from './keys';

/**
 * Keycaps generadas por código. Todos los perfiles comparten la misma malla
 * (mismos puntos, mismo orden), así una tecla puede pasar de una forma a otra
 * mezclando posiciones en la GPU.
 */
interface Shape {
  /** Alto (mm) e inclinación (grados) por fila, de la F a la barra espaciadora. */
  h: number[]; tilt: number[];
  /** Cuánto se estrecha la cara superior a lo ancho y a lo hondo, y cuánto se retrasa. */
  ix: number; iz: number; back: number;
  /** Hundimiento de la cara superior: cilíndrico (al dedo) o esférico (cuenco). */
  dish: number; bowl: boolean;
  /** Radio de las esquinas de arriba y curva de la pared (más de 1, hombros redondos). */
  r: number; curve: number;
}
const flat = [0, 0, 0, 0, 0, 0], same = (h: number) => [h, h, h, h, h, h];
const SHAPES: Record<Profile, Shape> = {
  oem: { h: [10.6, 10.6, 9.3, 8.9, 9.3, 9.6], tilt: [9, 7, 3.5, -1.5, -6, -8], ix: 5.9, iz: 4.3, back: 0.75, dish: 0.75, bowl: false, r: 1.9, curve: 0.92 },
  cherry: { h: [9.2, 9.0, 7.7, 7.1, 7.7, 7.8], tilt: [8, 6.5, 3, -1, -5.5, -6], ix: 5.7, iz: 3.9, back: 0.85, dish: 0.65, bowl: false, r: 1.7, curve: 0.95 },
  sa: { h: [15.4, 14.8, 13.0, 12.4, 13.0, 13.0], tilt: [11, 9, 4, 0, -5, -6], ix: 5.6, iz: 5.4, back: 0.2, dish: 1.15, bowl: true, r: 2.6, curve: 1.55 },
  mt3: { h: [14.2, 13.4, 11.2, 10.4, 11.0, 11.2], tilt: [13, 11, 5, 0, -7, -8], ix: 4.9, iz: 4.7, back: 0.3, dish: 1.7, bowl: true, r: 2.1, curve: 1.2 },
  asa: { h: [12.8, 12.4, 10.8, 10.3, 10.8, 11.0], tilt: [9, 7.5, 3.5, -0.5, -5, -6], ix: 5.5, iz: 4.9, back: 0.4, dish: 1.05, bowl: true, r: 2.7, curve: 1.3 },
  dsa: { h: same(7.7), tilt: flat, ix: 5.6, iz: 5.6, back: 0, dish: 0.8, bowl: true, r: 2.2, curve: 1.05 },
  xda: { h: same(9.2), tilt: flat, ix: 3.8, iz: 3.8, back: 0, dish: 0.5, bowl: true, r: 2.4, curve: 1.15 },
  moa: { h: [10.8, 10.6, 9.6, 9.3, 9.6, 9.6], tilt: [6, 5, 2, 0, -3, -3], ix: 5.2, iz: 5.0, back: 0.1, dish: 0.35, bowl: true, r: 4.4, curve: 1.75 },
};

/** Altura a la que descansa la base de la keycap sobre el switch. */
export const CAP_Y = mm(6.2);
/** Centro de la cara frontal, donde van las leyendas laterales. */
export const frontY = (p: Profile) => CAP_Y + mm(SHAPES[p].h.reduce((a, b) => a + b) / 6) * 0.5;

const N = 5, E = 3, RING = 4 * (N + E);
type P3 = [number, number, number];

/** Anillo rectangular redondeado, visto desde arriba en sentido antihorario. */
function ring(w: number, d: number, r: number, back: number, y: number): P3[] {
  const hw = w / 2, hd = d / 2, m = N + 1; r = Math.min(r, hw * 0.98, hd * 0.98);
  const pts: P3[] = [];
  for (const [sx, sb, a0] of [[1, -1, -90], [1, 1, 0], [-1, 1, 90], [-1, -1, 180]]) for (let k = 0; k <= N; k++) {
    const a = ((a0 + (90 * k) / N) * Math.PI) / 180;
    pts.push([sx * (hw - r) + r * Math.cos(a), y, back + sb * (hd - r) + r * Math.sin(a)]);
  }
  const out: P3[] = [];
  for (let c = 0; c < 4; c++) {
    out.push(...pts.slice(c * m, (c + 1) * m));
    const a = pts[(c + 1) * m - 1], b = pts[((c + 1) * m) % pts.length];
    for (let k = 1; k < E; k++) out.push([a[0] + ((b[0] - a[0]) * k) / E, y, a[2] + ((b[2] - a[2]) * k) / E]);
  }
  return out;
}

/** Índices de la malla: iguales para todas las keycaps. */
export const CAP_INDEX = (() => {
  const idx: number[] = [], OUT = 13;
  const bridge = (a: number, b: number, flip = false) => { for (let i = 0; i < RING; i++) { const j = (i + 1) % RING, q = [a + i, a + j, b + j, b + i]; idx.push(...(flip ? [q[0], q[2], q[1], q[0], q[3], q[2]] : [q[0], q[1], q[2], q[0], q[2], q[3]])); } };
  const fan = (a: number, c: number, flip = false) => { for (let i = 0; i < RING; i++) { const j = (i + 1) % RING; idx.push(...(flip ? [a + j, a + i, c] : [a + i, a + j, c])); } };
  for (let r = 0; r < OUT - 1; r++) bridge(r * RING, (r + 1) * RING);
  const c = OUT * RING, u = c + 1; fan((OUT - 1) * RING, c);
  bridge(u, u + RING, true); bridge(u + 2 * RING, u + 3 * RING, true); fan(u + 4 * RING, u + 5 * RING, true);
  return idx;
})();

export function capShape(wide: number, row: number, profile: Profile) {
  const s = SHAPES[profile], h = mm(s.h[row]), slope = Math.tan((s.tilt[row] * Math.PI) / 180), back = mm(s.back), convex = wide > 6;
  const W = wide - mm(0.95), D = 1 - mm(0.95), TW = W - mm(s.ix), TD = D - mm(s.iz), base = mm(0.7), R = mm(s.r);
  const rings = [ring(W, D, mm(1.1), 0, 0), ring(W, D, mm(1.1), 0, base)];
  for (const t of [0.35, 0.7, 0.93]) { const k = t ** s.curve; rings.push(ring(W + (TW + mm(0.5) - W) * k, D + (TD + mm(0.5) - D) * k, mm(1.1) + (R - mm(1.1)) * k, back * k, base + (h - base) * t)); }
  for (const a of [25, 50, 75]) { const sn = Math.sin((a * Math.PI) / 180), cs = Math.cos((a * Math.PI) / 180); rings.push(ring(TW + mm(0.5) * cs - mm(0.1), TD + mm(0.5) * cs - mm(0.1), R, back, h - mm(0.55) * (1 - sn))); }
  const top0 = rings.length;
  for (const t of [0.94, 0.8, 0.6, 0.4, 0.2]) rings.push(ring(TW * t, TD * t, R * t, back, h));

  // `b` crece hacia atrás; en la escena el eje z crece hacia el usuario
  const form = ([x, y, b]: P3, i: number): P3 => {
    if (i >= 2) { const f = Math.min(1, Math.max(0, (y - base) / (h - base))); y += (b - back) * slope * f * f; }
    if (i >= top0) y -= mm(0.02);
    if (i >= top0 - 1) {
      const nb = (b - back) / (TD / 2), nx = wide <= 1.3 ? Math.abs(x) / (TW / 2) : Math.max(0, (Math.abs(x) - TW / 2 + 0.32) / 0.32);
      if (convex) y += mm(0.5) * (1 - nb * nb);
      else y -= mm(s.dish) * (s.bowl ? Math.max(0, 1 - (nx * nx + nb * nb) / 2) : Math.max(0, 1 - nx * nx)) * (i >= top0 ? 1 : 0.15);
    }
    return [x, y, b];
  };
  const pts: P3[] = rings.flatMap((r, i) => r.map((p) => form(p, i)));
  pts.push(form([0, h, back], top0 + 4));
  const wall = mm(1.35), in0 = ring(W - 2 * wall, D - 2 * wall, mm(0.8), 0, 0);
  const in1 = ring(TW - 1.2 * wall, TD - 1.2 * wall, mm(1), back, h - mm(1.3 + s.dish)).map(([x, y, b]): P3 => [x, y + (b - back) * slope, b]);
  pts.push(...rings[0], ...in0, ...in0, ...in1, ...in1, [0, h - mm(1.3 + s.dish), back]);

  const pos = new Float32Array(pts.length * 3), nrm = new Float32Array(pts.length * 3);
  pts.forEach(([x, y, b], i) => { pos[i * 3] = x; pos[i * 3 + 1] = y + CAP_Y; pos[i * 3 + 2] = -b; });
  // normales pesadas por área: las caras grandes mandan y el filete queda limpio
  for (let t = 0; t < CAP_INDEX.length; t += 3) {
    const [a, b, c] = [CAP_INDEX[t] * 3, CAP_INDEX[t + 1] * 3, CAP_INDEX[t + 2] * 3];
    const ux = pos[b] - pos[a], uy = pos[b + 1] - pos[a + 1], uz = pos[b + 2] - pos[a + 2], vx = pos[c] - pos[a], vy = pos[c + 1] - pos[a + 1], vz = pos[c + 2] - pos[a + 2];
    const nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx;
    for (const q of [a, b, c]) { nrm[q] += nx; nrm[q + 1] += ny; nrm[q + 2] += nz; }
  }
  for (let i = 0; i < nrm.length; i += 3) { const l = Math.hypot(nrm[i], nrm[i + 1], nrm[i + 2]) || 1; nrm[i] /= l; nrm[i + 1] /= l; nrm[i + 2] /= l; }
  return { pos, nrm };
}
