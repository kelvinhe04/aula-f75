import * as THREE from 'three';
import { KEYS, COLS, ROWS, isMod, type Key } from './keys';
import type { Art, KeycapSet } from '../data/sets';

/**
 * Las leyendas se dibujan en un solo lienzo con la forma del teclado visto desde
 * arriba: cada keycap toma el trozo que tiene debajo. Así un dibujo puede cruzar
 * de una tecla a otra.
 */
const L = '"F75 Legend"', K = '"M PLUS 1 Variable"';

const KANA: Record<string, string> = {
  1: 'ぬ', 2: 'ふ', 3: 'あ', 4: 'う', 5: 'え', 6: 'お', 7: 'や', 8: 'ゆ', 9: 'よ', 0: 'わ', minus: 'ほ', equal: 'へ',
  q: 'た', w: 'て', e: 'い', r: 'す', t: 'か', y: 'ん', u: 'な', i: 'に', o: 'ら', p: 'せ', lbr: '゛', rbr: '゜',
  a: 'ち', s: 'と', d: 'し', f: 'は', g: 'き', h: 'く', j: 'ま', k: 'の', l: 'り', semi: 'れ', quote: 'け',
  z: 'つ', x: 'さ', c: 'そ', v: 'ひ', b: 'こ', n: 'み', m: 'も', comma: 'ね', dot: 'る', slash: 'め',
};
const PAIR: Record<string, [string, string]> = {
  1: ['!', '1'], 2: ['@', '2'], 3: ['#', '3'], 4: ['$', '4'], 5: ['%', '5'], 6: ['^', '6'], 7: ['&', '7'], 8: ['*', '8'], 9: ['(', '9'], 0: [')', '0'],
  minus: ['_', '-'], equal: ['+', '='], lbr: ['{', '['], rbr: ['}', ']'], bslash: ['|', '\\'], semi: [':', ';'], quote: ['"', "'"],
  comma: ['<', ','], dot: ['>', '.'], slash: ['?', '/'], grave: ['~', '`'],
};
const WORD: Record<string, string> = {
  esc: 'Esc', back: 'Back', del: 'Del', tab: 'Tab', pgup: 'PgUp', caps: 'Caps', enter: 'Enter', pgdn: 'PgDn', lshift: 'Shift', rshift: 'Shift',
  end: 'End', lctrl: 'Ctrl', lwin: 'Win', lalt: 'Alt', fn: 'Fn', rctrl: 'Ctrl',
};
/** Letras cuya forma en las teclas es distinta a la de los titulares. */
const PRINTED: Record<string, string> = { b: '\ue000', p: '\ue001', r: '\ue002', w: '\ue003' };

export const KANA_TEXT = Object.values(KANA).join('');

export function drawLegends(set: KeycapSet, px: number, canvas = document.createElement('canvas')) {
  canvas.width = COLS * px; canvas.height = Math.round(ROWS * px);
  const g = canvas.getContext('2d')!;
  g.clearRect(0, 0, canvas.width, canvas.height);
  const P = new Pen(g, px, set);
  if (set.legends !== 'frente') P.art(set.art);
  for (const k of KEYS) {
    if (k.id === 'esc' && set.metalEsc) continue;
    P.at(k);
    switch (set.legends) {
      case 'printstream': P.printstream(k); break;
      case 'futura': P.futura(k); break;
      case 'retro': P.retro(k); break;
      case 'puntos': P.puntos(k); break;
      case 'lisa': break;
      case 'mini': P.corner(k, 0.105, 0.1, 500); break;
      case 'kana': P.corner(k, 0.2, 0.128, 700); P.sub(k); break;
      case 'cherry': P.corner(k, 0.25, 0.128, 700); break;
      case 'sa': P.middle(k, 0.29, 0.12, 720); break;
      case 'centro': P.middle(k, 0.22, 0.118, 600); break;
      case 'frente': P.middle(k, 0.17, 0.12, 700); break;
    }
  }
  return canvas;
}

const isHot = (id: string) => id === 'esc' || id === 'enter';
/** Color de una tecla: pintada a mano, por fila o por su papel en el teclado. */
export function keyColor(set: KeycapSet, k: Key) {
  return set.keys?.[k.id] ?? set.rows?.[k.row] ?? (isHot(k.id) ? set.accent : isMod(k.id) ? set.mods : set.base);
}
const lum = (c: string) => { const { r, g, b } = new THREE.Color(c); return 0.2126 * r + 0.7152 * g + 0.0722 * b; };
/** Tinta de una tecla. Si se pierde contra el color de fondo, pasa a blanco o negro. */
export function keyInk(set: KeycapSet, k: Key) {
  const ink = isHot(k.id) ? set.inkHot : isMod(k.id) ? set.inkMods : set.ink;
  if (!set.keys?.[k.id]) return ink;
  const a = lum(ink) + 0.05, b = lum(set.keys[k.id]) + 0.05;
  return Math.max(a, b) / Math.min(a, b) > 2.1 ? ink : b > 0.32 ? '#17181b' : '#f7f4ee';
}

export function legendTexture(canvas: HTMLCanvasElement, aniso: number) {
  const t = new THREE.CanvasTexture(canvas);
  t.colorSpace = THREE.SRGBColorSpace; t.flipY = false; t.anisotropy = aniso;
  t.generateMipmaps = true; t.minFilter = THREE.LinearMipmapLinearFilter;
  return t;
}

class Pen {
  // esquina superior izquierda y tamaño de la cara superior, en px
  private x = 0; private y = 0; private w = 0; private h = 0; private cx = 0; private cy = 0;
  constructor(private g: CanvasRenderingContext2D, private u: number, private set: KeycapSet) { g.lineJoin = 'miter'; }

  at(k: Key) {
    const u = this.u;
    this.w = (k.w - 0.42) * u; this.h = 0.66 * u;
    this.cx = k.x * u; this.cy = (k.y - 0.04) * u;
    this.x = this.cx - this.w / 2; this.y = this.cy - this.h / 2;
    this.g.fillStyle = this.g.strokeStyle = keyInk(this.set, k);
  }

  /** Texto anclado por su esquina; `s` es el alto de mayúscula en unidades de tecla. */
  private text(str: string, x: number, y: number, s: number, font = L, align: CanvasTextAlign = 'left', weight = 500) {
    const g = this.g; g.textAlign = align; g.textBaseline = 'alphabetic';
    g.font = `${font === L ? 400 : weight} ${(s * this.u) / (font === L ? 0.7 : 0.74)}px ${font}`;
    g.fillText(str, x, y + s * this.u);
  }
  private line(x0: number, y0: number, x1: number, y1: number, t: number) {
    const g = this.g; g.lineWidth = t * this.u; g.beginPath(); g.moveTo(x0, y0); g.lineTo(x1, y1); g.stroke();
  }
  private brackets(x: number, y: number, s: number, t = 0.018) {
    const g = this.g, a = s * 0.3; g.lineWidth = t * this.u; g.beginPath();
    for (const [sx, sy] of [[0, 0], [1, 0], [1, 1], [0, 1]]) {
      const px = x + sx * s, py = y + sy * s, dx = sx ? -a : a, dy = sy ? -a : a;
      g.moveTo(px + dx, py); g.lineTo(px, py); g.lineTo(px, py + dy);
    }
    g.stroke();
  }
  private heart(x: number, y: number, s: number, fill: boolean) {
    const g = this.g; g.beginPath();
    g.moveTo(x, y + s * 0.5); g.lineTo(x - s * 0.5, y); g.lineTo(x - s * 0.5, y - s * 0.28); g.lineTo(x - s * 0.28, y - s * 0.46);
    g.lineTo(x, y - s * 0.2); g.lineTo(x + s * 0.28, y - s * 0.46); g.lineTo(x + s * 0.5, y - s * 0.28); g.lineTo(x + s * 0.5, y); g.closePath();
    if (fill) g.fill(); else { g.lineWidth = 0.014 * this.u; g.stroke(); g.beginPath(); g.moveTo(x - s * 0.4, y - s * 0.36); g.lineTo(x + s * 0.26, y + s * 0.26); g.stroke(); }
  }
  private cross(x: number, y: number, s: number, fill: boolean, t = 0.3) {
    const g = this.g; g.save(); g.translate(x, y); g.beginPath();
    const a = s / 2, b = (s * t) / 2, sk = 0.86;
    const pts = [[-a, -a], [-a + b * 2, -a], [0, -b], [a - b * 2, -a], [a, -a], [b, 0], [a, a], [a - b * 2, a], [0, b], [-a + b * 2, a], [-a, a], [-b, 0]];
    pts.forEach(([px, py], i) => (i ? g.lineTo(px * sk, py) : g.moveTo(px * sk, py))); g.closePath();
    if (fill) g.fill(); else { g.lineWidth = 0.013 * this.u; g.stroke(); }
    g.restore();
  }
  private boxX(x: number, y: number, s: number) {
    const g = this.g; g.lineWidth = 0.011 * this.u; g.strokeRect(x, y, s, s);
    g.beginPath(); g.moveTo(x + s * 0.28, y + s * 0.28); g.lineTo(x + s * 0.72, y + s * 0.72); g.moveTo(x + s * 0.72, y + s * 0.28); g.lineTo(x + s * 0.28, y + s * 0.72); g.stroke();
  }
  /** Texto diminuto con tinta irisada, como el "precise_flick;" de las teclas F. */
  private iris(str: string, x: number, y: number, s: number, align: CanvasTextAlign = 'left') {
    const g = this.g, keep = g.fillStyle, w = 0.42 * this.u, x0 = align === 'center' ? x - w / 2 : align === 'right' ? x - w : x;
    const gr = g.createLinearGradient(x0, 0, x0 + w, 0);
    gr.addColorStop(0, '#2fb7d6'); gr.addColorStop(0.5, '#5a9bd8'); gr.addColorStop(0.75, '#e0559b'); gr.addColorStop(1, '#d8465f');
    g.fillStyle = gr; this.text(str, x, y, s, K, align, 700); g.fillStyle = keep;
  }
  private checker(x: number, y: number, s: number, cols: number, rows: number) {
    for (let j = 0; j < rows; j++) for (let i = 0; i < cols; i++) if ((i + j) % 2 === 0) this.g.fillRect(x + i * s - j * s * 0.35, y + j * s, s, s);
  }

  printstream(k: Key) {
    const { u, x, y, w, h, cx, cy } = this, id = k.id, m = 0.03 * u;
    if (/^f\d+$/.test(id)) { this.text(id.toUpperCase(), cx, y + 0.02 * u, 0.17, L, 'center'); this.iris('precise_flick;', cx, y + 0.235 * u, 0.062, 'center'); return; }
    if (PAIR[id] && id !== 'bslash' && id !== 'grave') {
      const [a, b] = PAIR[id], digit = /\d/.test(id);
      if (digit || id === 'minus' || id === 'equal') { this.text(a, x + m * 1.4, y, 0.1); this.text(b, x, y + 0.27 * u, 0.185); this.text(KANA[id], x + w, y + 0.27 * u, 0.19, K, 'right', 600); }
      else { this.text(a, x + m, y + 0.01 * u, 0.15); this.text(b, x + m, y + 0.36 * u, 0.15); this.text(KANA[id], x + w, y + 0.35 * u, 0.19, K, 'right', 600); }
      return;
    }
    if (id.length === 1) { this.text(PRINTED[id] ?? id, x - m, y - 0.02 * u, 0.2); this.text(KANA[id], x + w, y + 0.35 * u, 0.21, K, 'right', 600); return; }
    const g = this.g;
    switch (id) {
      case 'grave': this.brackets(cx - 0.24 * u, cy - 0.24 * u, 0.48 * u, 0.028); this.line(cx - 0.13 * u, cy - 0.12 * u, cx + 0.13 * u, cy - 0.12 * u, 0.026); this.line(cx, cy - 0.17 * u, cx, cy + 0.19 * u, 0.026);
        this.line(cx - 0.14 * u, cy, cx + 0.14 * u, cy, 0.026); this.line(cx - 0.12 * u, cy + 0.02 * u, cx - 0.05 * u, cy + 0.15 * u, 0.026); this.line(cx + 0.12 * u, cy + 0.02 * u, cx + 0.05 * u, cy + 0.12 * u, 0.026); break;
      case 'back': this.checker(cx - 0.42 * u, y + 0.02 * u, 0.055 * u, 4, 3); this.text('\ue000ack', cx - 0.16 * u, y + 0.02 * u, 0.165);
        for (let i = 0; i < 9; i++) { g.strokeStyle = `hsl(${320 - i * 14} 62% 62%)`; this.line(cx - 0.36 * u + i * 0.1 * u, y + 0.38 * u, cx - 0.31 * u + i * 0.1 * u, y + 0.27 * u, 0.026); } break;
      case 'del': case 'end': this.text(id, x + w, y + 0.08 * u, 0.15, L, 'right'); this.iris('precise_flick;', x + w, y + 0.285 * u, 0.055, 'right'); break;
      case 'pgup': this.text('\ue001u', x + w, y + 0.08 * u, 0.15, L, 'right'); this.iris('steady_aim;', x + w, y + 0.285 * u, 0.055, 'right'); break;
      case 'pgdn': this.text('\ue001d', x + w, y + 0.08 * u, 0.15, L, 'right'); this.iris('steady_aim;', x + w, y + 0.285 * u, 0.055, 'right'); break;
      case 'tab': this.text('ta\ue000', x + 0.02 * u, y + 0.08 * u, 0.175); g.fillRect(x, y + 0.31 * u, 0.5 * u, 0.1 * u); this.iris('precise_flick;', x + 0.03 * u, y + 0.33 * u, 0.055);
        for (const [i, j] of [[0, 0], [1, 0], [0, 1], [1, 1]]) g.fillRect(x + (0.6 + i * 0.09) * u, y + (0.1 + j * 0.09) * u, 0.05 * u, 0.05 * u); this.boxX(x + 0.6 * u, y + 0.3 * u, 0.12 * u); break;
      case 'bslash': this.text('|', x + 0.12 * u, y + 0.02 * u, 0.14); this.text('\\', x + 0.1 * u, y + 0.36 * u, 0.14);
        g.lineWidth = 0.014 * u; g.beginPath(); g.arc(x + w - 0.12 * u, y + 0.1 * u, 0.05 * u, 0, 7); g.moveTo(x + w - 0.2 * u, y + 0.1 * u); g.lineTo(x + w - 0.04 * u, y + 0.1 * u); g.moveTo(x + w - 0.12 * u, y + 0.02 * u); g.lineTo(x + w - 0.12 * u, y + 0.18 * u); g.stroke();
        for (let i = 0; i < 4; i++) this.line(x + w - (0.2 - i * 0.045) * u, y + 0.5 * u, x + w - (0.16 - i * 0.045) * u, y + 0.36 * u, 0.02); break;
      case 'caps': this.text('HANDLE_', x + 0.06 * u, y + 0.12 * u, 0.105, K, 'left', 800); this.heart(x + 0.76 * u, y + 0.185 * u, 0.13 * u, false); this.text('WITH_CARE;', x + 0.06 * u, y + 0.31 * u, 0.105, K, 'left', 800); break;
      case 'enter': this.xxxy(x + 0.24 * u, cy - 0.02 * u, 0.3 * u); break;
      case 'lshift': this.quad(x + 0.26 * u, y + 0.15 * u, 0.13 * u); this.text('shift', x + 0.68 * u, y + 0.08 * u, 0.165); this.iris('_steady_aim;', x + 0.68 * u, y + 0.34 * u, 0.075); this.text('>', x + 1.24 * u, y + 0.325 * u, 0.09); break;
      case 'rshift': this.text('shift', cx + 0.03 * u, y + 0.06 * u, 0.165, L, 'center'); this.text('<', cx - 0.36 * u, y + 0.315 * u, 0.09); this.iris('steady_aim;', cx - 0.2 * u, y + 0.33 * u, 0.075); break;
      case 'up': this.text('^', cx, cy - 0.12 * u, 0.2, L, 'center'); break;
      case 'left': this.text('<', cx, cy - 0.09 * u, 0.17, L, 'center'); break;
      case 'right': this.text('>', cx, cy - 0.09 * u, 0.17, L, 'center'); break;
      case 'down': this.cross(cx, cy, 0.4 * u, false, 0.24); this.cross(cx, cy, 0.26 * u, false, 0.18); break;
      case 'lctrl': for (const [i, j] of [[0, -1], [1, 0], [0, 1], [-1, 0]]) this.diamond(cx + i * 0.09 * u, cy + j * 0.09 * u, 0.06 * u); break;
      case 'lwin': g.lineWidth = 0.034 * u; g.beginPath(); g.arc(cx, cy, 0.09 * u, -1.2, 2.6); g.stroke(); break;
      case 'lalt': this.checker(cx - 0.16 * u, cy - 0.07 * u, 0.07 * u, 5, 2); break;
      case 'fn': for (const [i, j] of [[0, -1], [-1, 0.6], [1, 0.6]]) { g.beginPath(); g.arc(cx + i * 0.07 * u, cy + j * 0.07 * u, 0.042 * u, 0, 7); g.fill(); } break;
      case 'rctrl': this.heart(cx, cy, 0.26 * u, false); g.save(); g.beginPath(); g.rect(cx - u, cy - u, u, 2 * u); g.clip(); this.heart(cx, cy, 0.26 * u, true); g.restore(); break;
      case 'space': {
        this.brackets(x + 0.18 * u, cy - 0.21 * u, 0.42 * u, 0.026); this.heart(x + 0.39 * u, cy + 0.01 * u, 0.22 * u, true);
        this.xxxy(x + 0.72 * u, cy, 0.42 * u);
        for (let i = 0; i < 4; i++) this.line(x + (2.98 + i * 0.075) * u, y + 0.13 * u, x + (3.05 + i * 0.075) * u, y + 0.02 * u, 0.016);
        this.line(x + 3.36 * u, y + 0.04 * u, x + w - 0.3 * u, y + 0.04 * u, 0.012); this.boxX(x + w - 0.28 * u, y + 0.01 * u, 0.13 * u);
        this.text('PRINT', x + 3.36 * u, y + 0.12 * u, 0.13, K, 'left', 800); this.heart(x + 4.02 * u, y + 0.19 * u, 0.13 * u, false); this.cross(x + 4.24 * u, y + 0.19 * u, 0.11 * u, true); this.text('Ø', x + 4.38 * u, y + 0.125 * u, 0.12, K, 'left', 600);
        this.text('STREAM', x + 3.36 * u, y + 0.35 * u, 0.13, K, 'left', 800);
        for (let i = 0; i < 4; i++) { const gr = g.createLinearGradient(x + 4.1 * u, 0, x + 5 * u, 0); gr.addColorStop(0, '#2fb7d6'); gr.addColorStop(0.6, '#5a78d8'); gr.addColorStop(1, '#e0559b'); g.strokeStyle = gr; this.line(x + (4.06 + i * 0.05) * u, y + (0.38 + i * 0.028) * u, x + (4.86 + i * 0.05) * u, y + (0.38 + i * 0.028) * u, 0.012); }
        g.strokeStyle = g.fillStyle; this.quad(x + w - 0.44 * u, y + 0.2 * u, 0.13 * u); h; break;
      }
    }
  }
  private diamond(x: number, y: number, s: number) { const g = this.g; g.beginPath(); g.moveTo(x, y - s); g.lineTo(x + s, y); g.lineTo(x, y + s); g.lineTo(x - s, y); g.fill(); }
  /** Tres cuadros con marco en L, como el logotipo repetido del set. */
  private quad(x: number, y: number, s: number) {
    const t = 0.012, cell = (px: number, py: number) => { this.brackets(px, py, s, t); this.line(px + s * 0.3, py + s / 2, px + s * 0.7, py + s / 2, t); this.line(px + s / 2, py + s * 0.3, px + s / 2, py + s * 0.7, t); };
    cell(x, y); cell(x, y + s * 1.18); cell(x - s * 1.18, y + s * 1.18);
  }
  private xxxy(x: number, cy: number, s: number) {
    const d = s * 1.04; this.cross(x + s / 2, cy, s, true, 0.25); this.cross(x + s / 2 + d, cy, s, true, 0.25);
    this.cross(x + s / 2 + d * 2, cy, s, false, 0.24); const g = this.g, cx = x + s / 2 + d * 3, a = s / 2, b = s * 0.12, k = 0.86;
    g.lineWidth = 0.013 * this.u; g.beginPath();
    [[-a, -a], [-a + b * 2, -a], [0, -b], [a - b * 2, -a], [a, -a], [-a + b * 2, a], [-a, a], [-b, b * 0.4]].forEach(([px, py], i) => (i ? g.lineTo(cx + px * k, cy + py) : g.moveTo(cx + px * k, cy + py)));
    g.closePath(); g.stroke(); this.boxX(cx + a * 0.72, cy + a * 0.55, s * 0.22);
  }

  /** Leyenda limpia con la fuente de los títulos: letra arriba a la izquierda, palabra en las modificadoras. */
  futura(k: Key) {
    const { u, x, y, cx, cy } = this, id = k.id;
    if (id === 'space') { this.line(cx - 0.5 * u, cy, cx + 0.5 * u, cy, 0.035); return; }
    if (/^f\d+$/.test(id)) { this.text(id.toUpperCase(), cx, cy - 0.09 * u, 0.18, L, 'center'); return; }
    const arrow = { up: '^', left: '<', right: '>' }[id];
    if (arrow) { this.text(arrow, cx, cy - 0.1 * u, 0.2, L, 'center'); return; }
    if (id === 'down') { this.g.save(); this.g.translate(cx, cy); this.g.rotate(Math.PI); this.text('^', 0, -0.08 * u, 0.2, L, 'center'); this.g.restore(); return; }
    if (PAIR[id]) { this.text(PAIR[id][0], x + 0.02 * u, y + 0.02 * u, 0.16); this.text(PAIR[id][1], x + 0.02 * u, y + 0.38 * u, 0.18); return; }
    if (WORD[id]) { const small = k.w === 1; this.text(WORD[id], small ? cx : x + 0.02 * u, cy - 0.07 * u, small ? 0.115 : 0.14, L, small ? 'center' : 'left'); return; }
    this.text(id, x + 0.02 * u, y + 0.02 * u, 0.27);
  }

  /** Flecha dibujada: triángulo con asta, como en los juegos de doble inyección. */
  private arrow(id: string, s: number) {
    const turn = { up: 0, right: 1, down: 2, left: 3 }[id]; if (turn === undefined) return false;
    const g = this.g, a = s * this.u; g.save(); g.translate(this.cx, this.cy); g.rotate((turn * Math.PI) / 2);
    g.beginPath(); g.moveTo(0, -a); g.lineTo(a * 0.62, -a * 0.1); g.lineTo(-a * 0.62, -a * 0.1); g.closePath(); g.fill();
    g.fillRect(-a * 0.14, -a * 0.12, a * 0.28, a * 1.0); g.restore(); return true;
  }
  /** Leyenda clásica: arriba a la izquierda, mayúscula grande y palabras pequeñas. */
  corner(k: Key, s: number, ws: number, weight: number) {
    const { u, x, y, h } = this, id = k.id, x0 = x + 0.03 * u, y0 = y + 0.03 * u;
    if (id === 'space' || this.arrow(id, 0.15)) return;
    if (/^f\d+$/.test(id)) { this.text(id.toUpperCase(), x0, y0, Math.min(s, 0.15), K, 'left', weight); return; }
    if (PAIR[id]) { const m = Math.min(s, 0.18); this.text(PAIR[id][0], x0, y0, m, K, 'left', weight); this.text(PAIR[id][1], x0, y + h - (m + 0.05) * u, m, K, 'left', weight); return; }
    this.text(WORD[id] ?? id.toUpperCase(), x0, y0, WORD[id] ? ws : s, K, 'left', weight);
  }
  /** Segunda leyenda en kana, abajo a la derecha, con su propio color. */
  sub(k: Key) {
    const c = KANA[k.id]; if (!c) return;
    const keep = this.g.fillStyle; this.g.fillStyle = this.set.sub; this.text(c, this.x + this.w - 0.02 * this.u, this.y + 0.42 * this.u, 0.17, K, 'right', 640); this.g.fillStyle = keep;
  }
  /** Leyenda centrada; en los números solo queda el número. */
  middle(k: Key, s: number, ws: number, weight: number) {
    const { u, cx, cy } = this, id = k.id;
    if (id === 'space' || this.arrow(id, s * 0.72)) return;
    const str = PAIR[id]?.[1] ?? WORD[id] ?? id.toUpperCase(), z = WORD[id] ? ws : /^f\d+$/.test(id) ? Math.min(s, 0.15) : s;
    this.text(str, cx, cy - (z / 2) * u, z, K, 'center', weight);
  }
  /** Sin letras: un punto por tecla y una raya de color en las modificadoras. */
  puntos(k: Key) {
    const { g, u, cx, cy } = this; if (k.id === 'space') return;
    if (isMod(k.id)) { g.fillStyle = ['#ff4d6a', '#ffd23f', '#2fd6c0', '#5b8bff'][(k.row + Math.round(k.x)) % 4]; const w = Math.min(0.3, 0.16 * k.w) * u; g.beginPath(); g.roundRect(cx - w / 2, cy - 0.045 * u, w, 0.09 * u, 0.045 * u); g.fill(); return; }
    g.beginPath(); g.arc(cx, cy, 0.052 * u, 0, 7); g.fill();
  }

  /** Impresión de terminal: letras rectas y pequeñas, palabras completas. */
  retro(k: Key) {
    const { u, x, y } = this, id = k.id;
    if (id === 'space' || this.arrow(id, 0.15)) return;
    if (/^f\d+$/.test(id)) { this.text(id.toUpperCase(), x + 0.02 * u, y + 0.03 * u, 0.14, K, 'left', 600); return; }
    if (PAIR[id]) { this.text(PAIR[id][0], x + 0.05 * u, y + 0.03 * u, 0.17, K, 'left', 600); this.text(PAIR[id][1], x + 0.05 * u, y + 0.38 * u, 0.17, K, 'left', 600); return; }
    if (WORD[id]) { this.text(WORD[id].toUpperCase(), x + 0.03 * u, y + 0.05 * u, k.w === 1 ? 0.105 : 0.125, K, 'left', 600); return; }
    this.text(id.toUpperCase(), x + 0.05 * u, y + 0.03 * u, 0.24, K, 'left', 600);
  }

  // ------------------------------------------------ dibujos que cruzan todo el teclado
  art(kind: Art) {
    const { g, u } = this, W = COLS * u, H = ROWS * u; let seed = 7;
    const r = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
    g.save(); g.fillStyle = g.strokeStyle = this.set.sub;
    if (kind === 'petalos') this.petals(r);
    if (kind === 'olas') {
      // seigaiha: abanicos que se pisan, la fila de adelante tapa a la de atrás
      const R = 0.78 * u; g.lineWidth = 0.035 * u; g.globalAlpha = 0.75;
      for (let j = -1; j * R * 0.5 < H + R; j++) for (let i = -1; i * R * 2 < W + R * 2; i++) {
        const cx = i * R * 2 + (j % 2 ? R : 0), cy = j * R * 0.5 + R;
        g.globalCompositeOperation = 'destination-out'; g.globalAlpha = 1; g.beginPath(); g.arc(cx, cy, R, 0, 7); g.fill();
        g.globalCompositeOperation = 'source-over'; g.globalAlpha = 0.75;
        for (const q of [0.98, 0.7, 0.42]) { g.beginPath(); g.arc(cx, cy, R * q, 0, 7); g.stroke(); }
      }
    }
    if (kind === 'estrellas') {
      for (let i = 0; i < 420; i++) { g.globalAlpha = 0.3 + r() * 0.7; const s = (r() ** 4 * 0.035 + 0.006) * u; g.beginPath(); g.arc(r() * W, r() * H, s, 0, 7); g.fill(); }
      g.lineWidth = 0.012 * u; g.globalAlpha = 0.55;
      for (let c = 0; c < 9; c++) {
        let x = r() * W, y = r() * H; g.beginPath(); g.moveTo(x, y); const pts = [[x, y]];
        for (let n = 0; n < 4; n++) { x += (r() - 0.35) * 1.5 * u; y += (r() - 0.5) * 1.3 * u; g.lineTo(x, y); pts.push([x, y]); } g.stroke();
        for (const [px, py] of pts) { g.beginPath(); g.arc(px, py, 0.035 * u, 0, 7); g.fill(); }
      }
    }
    if (kind === 'mapa') {
      // curvas de nivel de un relieve inventado, como el tapete de la mesa
      const f = (x: number, y: number) => Math.sin(x * 0.52 + 1.3 * Math.sin(y * 0.61)) + Math.sin(y * 0.83 + x * 0.31) * 0.7 + Math.sin(x * 1.21 - y * 0.9) * 0.35;
      const q = 0.1, nx = COLS / q, ny = Math.ceil(ROWS / q); g.globalAlpha = 0.6;
      for (let lv = -8; lv <= 8; lv++) {
        const c = lv * 0.22; g.lineWidth = (lv % 4 ? 0.014 : 0.03) * u; g.beginPath();
        for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) {
          const x = i * q, y = j * q, v = [f(x, y), f(x + q, y), f(x + q, y + q), f(x, y + q)], cs = [[x, y], [x + q, y], [x + q, y + q], [x, y + q]], hit: number[][] = [];
          for (let e = 0; e < 4; e++) { const a = v[e], b = v[(e + 1) % 4]; if (a < c !== b < c) { const k = (c - a) / (b - a), p = cs[e], n = cs[(e + 1) % 4]; hit.push([p[0] + (n[0] - p[0]) * k, p[1] + (n[1] - p[1]) * k]); } }
          for (let h = 0; h + 1 < hit.length; h += 2) { g.moveTo(hit[h][0] * u, hit[h][1] * u); g.lineTo(hit[h + 1][0] * u, hit[h + 1][1] * u); }
        }
        g.stroke();
      }
    }
    if (kind === 'motas') for (let i = 0; i < 9000; i++) { g.globalAlpha = 0.25 + r() * 0.6; const s = (0.008 + r() ** 3 * 0.02) * u; g.fillRect(r() * W, r() * H, s, s * (0.6 + r())); }
    if (kind === 'pixeles') { const s = u / 8; for (let i = 0; i < 1500; i++) { g.globalAlpha = 0.12 + r() * 0.5; g.fillRect(Math.floor((r() * W) / s) * s, Math.floor((r() * H) / s) * s, s, s); } }
    g.restore();
  }

  private petals(r: () => number) {
    const { g, u } = this;
    for (let i = 0; i < 120; i++) {
      const px = r() * COLS * u, py = (r() * 0.9 + 0.05) * ROWS * u, a = r() * 6.3, k = (0.16 + r() * 0.34) * u;
      // más densos hacia la derecha: el árbol queda fuera de cuadro
      if (r() > 0.25 + (px / (COLS * u)) * 0.75) continue;
      g.save(); g.translate(px, py); g.rotate(a); g.globalAlpha = 0.35 + r() * 0.6; g.fillStyle = r() > 0.35 ? '#ffffff' : this.set.sub;
      g.beginPath(); g.moveTo(0, k * 0.5); g.bezierCurveTo(k * 0.62, k * 0.1, k * 0.36, -k * 0.55, k * 0.07, -k * 0.5); g.lineTo(0, -k * 0.38); g.lineTo(-k * 0.07, -k * 0.5);
      g.bezierCurveTo(-k * 0.36, -k * 0.55, -k * 0.62, k * 0.1, 0, k * 0.5); g.fill(); g.restore();
    }
  }
}
