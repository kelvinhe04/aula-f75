/**
 * Cursor propio. La punta es un trozo del hielo de las keycaps, teñido con la
 * luz elegida; la dibuja el sistema (`cursor: url()`), así que nunca va por
 * detrás de la mano. El marco son las esquinas que llevan impresas las teclas:
 * sale de la punta y se engancha a lo que tenga forma de keycap, sea en 3D o en
 * el panel. Los textos y los demás botones solo encienden la punta.
 */
export interface Pt { x: number; y: number }
/** Lo que la escena 3D le cuenta al cursor. */
export interface World {
  /** Tecla que hay en un punto de la pantalla, o -1. */
  pick(x: number, y: number): number;
  /** Sus cuatro esquinas en la pantalla, en orden. */
  corners(key: number): Pt[] | null;
  /** Color de su LED ahora mismo. */
  color(key: number): string;
  /** Se está girando el teclado. */
  turning: boolean;
  /** Aquí el teclado se puede girar. */
  spin: boolean;
}

const root = document.documentElement;
/** Solo con mouse, y nunca encima de los ajustes de accesibilidad del sistema. */
const wanted = matchMedia('(hover: hover) and (pointer: fine)').matches && !matchMedia('(forced-colors: active), (prefers-contrast: more)').matches;

const mix = (a: string, b: string, t: number) => {
  const p = (c: string, i: number) => parseInt(c.slice(1 + i * 2, 3 + i * 2), 16);
  return `#${[0, 1, 2].map((i) => Math.round(p(a, i) + (p(b, i) - p(a, i)) * t).toString(16).padStart(2, '0')).join('')}`;
};
const url = (body: string, x: number, y: number, or: string) => `url("data:image/svg+xml,${encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" width="32" height="32" viewBox="0 0 32 32">${body}</svg>`)}") ${x} ${y}, ${or}`;
const NEAR = [[-7, 0], [7, 0], [0, 7], [0, -7]];
const EDGE = 'stroke="#050913" stroke-linejoin="round"';

/** La punta. `lit` va de 0 (hielo apagado) a 1 (encendido por dentro). */
function shard(led: string, lit: number, down = false, or = 'auto') {
  const f = (ice: string, k: number) => mix(ice, led, Math.min(1, k + lit * 0.42)), shape = 'M3 2L4.6 26.4L11.4 20.2L23 18.6Z';
  const body = `${lit ? `<path d="${shape}" fill="none" stroke="${led}" stroke-opacity=".38" stroke-width="6" stroke-linejoin="round"/>` : ''}<path d="${shape}" fill="#050913" ${EDGE} stroke-width="3"/>`
    + `<path d="M3 2L4.6 26.4L9.2 14.8Z" fill="${f('#ffffff', 0)}"/><path d="M4.6 26.4L11.4 20.2L9.2 14.8Z" fill="${f('#7fa6c4', 0.5)}"/><path d="M11.4 20.2L23 18.6L9.2 14.8Z" fill="${f('#a9cbe2', 0.36)}"/>`
    + `<path d="M3 2L9.2 14.8L14.6 11.6Z" fill="${f('#e6f3fb', 0.05)}"/><path d="M14.6 11.6L9.2 14.8L23 18.6Z" fill="${f('#c6e0f0', 0.18)}"/><path d="M3 2L9.2 14.8M9.2 14.8L14.6 11.6" stroke="#fff" stroke-opacity=".7" stroke-width=".7" fill="none"/>`;
  return url(down ? `<g transform="translate(3 2) scale(.84) translate(-3 -2)">${body}</g>` : body, 3, 2, or);
}
/** Dos puntas opuestas, para lo que se arrastra. Al agarrar se juntan. */
function heads(led: string, held: boolean, or: string) {
  const g = held ? 2.6 : 0, half = `<path d="M${2 + g} 16L${11.5 + g} 8.6L${9.6 + g} 16L${11.5 + g} 23.4Z" fill="#050913" ${EDGE} stroke-width="3"/><path d="M${2 + g} 16L${11.5 + g} 8.6L${9.6 + g} 16Z" fill="${mix('#ffffff', led, held ? 0.35 : 0.04)}"/><path d="M${2 + g} 16L${9.6 + g} 16L${11.5 + g} 23.4Z" fill="${mix('#8db4d0', led, held ? 0.85 : 0.5)}"/>`;
  return url(`${half}<g transform="rotate(180 16 16)">${half}</g>`, 16, 16, or);
}

/** Lo que en el panel tiene forma de tecla. */
function capOf(t: Element | null): Element | null {
  if (!t || root.classList.contains('dragging')) return null;
  const set = t.closest('.set'); if (set) return set.querySelector('.trio');
  const thumb = t.closest('.thumb'); if (thumb) return thumb;
  const box = t.closest('label, .brush') ?? t, input = box.matches('input') ? box : box.querySelector('input[type=color], input[type=range]');
  return input?.matches('input[type=color], input[type=range]') && (t === input || box.matches('.slider, .dye')) ? input : null;
}
function boxOf(el: Element): Pt[] {
  let { left: l, top: t, right: r, bottom: b } = el.getBoundingClientRect(), m = 4;
  if (el instanceof HTMLInputElement && el.type === 'range') {
    // el marco va con la perilla, no con toda la barra
    const w = 21.6, f = (+el.value - +el.min) / (+el.max - +el.min), x = l + f * (r - l - w), y = (t + b) / 2; l = x; r = x + w; t = y - w / 2; b = y + w / 2;
  } else if (el.matches('.thumb')) m = 3;
  return [{ x: l - m, y: t - m }, { x: r + m, y: t - m }, { x: r + m, y: b + m }, { x: l - m, y: b + m }];
}
/** Cuatro esquinas con la perspectiva de lo que enmarcan. */
function brackets(q: Pt[]) {
  let d = '';
  for (let i = 0; i < 4; i++) {
    const p = q[i]; let s = '';
    for (const o of [q[(i + 3) % 4], q[(i + 1) % 4]]) {
      const len = Math.hypot(o.x - p.x, o.y - p.y) || 1, L = Math.min(18, Math.max(5, len * 0.27), len * 0.4), r = L * 0.34;
      const at = (k: number) => `${(p.x + ((o.x - p.x) / len) * k).toFixed(1)} ${(p.y + ((o.y - p.y) / len) * k).toFixed(1)}`;
      s = s ? `${s}Q${p.x.toFixed(1)} ${p.y.toFixed(1)} ${at(r)}L${at(L)}` : `M${at(L)}L${at(r)}`;
    }
    d += s;
  }
  return d;
}

export function mountCursor(calm: boolean) {
  let led = '#00b4ff', dye: string | null = null, queued = 0;
  const style = (k: string, v: string) => root.style.setProperty(k, v);
  const draw = () => {
    queued = 0;
    style('--c0', shard(led, 0)); style('--c1', shard(led, 0.3, true)); style('--h0', shard(led, 1, false, 'pointer')); style('--h1', shard(mix(led, '#ffffff', 0.25), 1, true, 'pointer'));
    style('--x0', heads(led, false, 'grab')); style('--x1', heads(led, true, 'grabbing'));
    if (dye) style('--dye', shard(dye, 1.6, false, 'crosshair'));
  };
  /** Color de la luz y, si hay pincel, el suyo. */
  const tint = (l: string, d: string | null) => { if (!wanted || (l === led && d === dye && root.style.getPropertyValue('--c0'))) return; led = l; dye = d; if (!queued) queued = requestAnimationFrame(draw); };
  if (!wanted) return { tint, key: -1, frame() {} };
  draw();

  const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg'); svg.setAttribute('class', 'frame'); svg.setAttribute('aria-hidden', 'true');
  const paths = ['halo', 'edge', 'line'].map((c) => { const p = document.createElementNS('http://www.w3.org/2000/svg', 'path'); p.setAttribute('class', c); svg.append(p); return p; });
  document.body.append(svg);
  const canvas = document.getElementById('stage')!;
  const tip: Pt = { x: 0, y: 0 }, off: Pt[] = [0, 1, 2, 3].map(() => ({ x: 0, y: 0 })), at: Pt[] = off.map(() => ({ x: 0, y: 0 }));
  let over: Element | null = null, inside = false, moved = false, down = false, held: number | Element | null = null, alpha = 0, push = 0, was = '';

  addEventListener('pointermove', (e) => { inside = e.pointerType === 'mouse'; tip.x = e.clientX; tip.y = e.clientY; moved = true; if (down && !e.buttons) press(false); if (!down) over = e.target as Element; }, { passive: true });
  // al hacer scroll cambia lo que hay debajo aunque la mano no se mueva
  addEventListener('pointerover', (e) => { if (!down) over = e.target as Element; }, { passive: true });
  root.addEventListener('pointerleave', () => { inside = false; });
  const press = (v: boolean) => { down = v; root.classList.toggle('press', v); };
  addEventListener('pointerdown', (e) => { if (e.pointerType === 'mouse' && !e.button) { over = e.target as Element; press(true); } }, true);
  addEventListener('pointerup', () => press(false), true); addEventListener('pointercancel', () => press(false), true); addEventListener('blur', () => press(false));

  /** Está sobre la tecla ya enganchada o en la ranura que la separa de la siguiente. */
  const onto = (q: Pt[]) => {
    const cx = (q[0].x + q[2].x) / 2, cy = (q[0].y + q[2].y) / 2, x = cx + (tip.x - cx) / 1.45, y = cy + (tip.y - cy) / 1.45; let s = 0;
    for (let i = 0; i < 4; i++) { const a = q[i], b = q[(i + 1) % 4], c = Math.sign((b.x - a.x) * (y - a.y) - (b.y - a.y) * (x - a.x)); if (s && c && c !== s) return false; s ||= c; }
    return true;
  };

  return {
    tint,
    /** Tecla enganchada, o -1. Hacer clic la aprieta aunque la punta esté en la ranura. */
    get key() { return typeof held === 'number' && alpha > 0.3 ? held : -1; },
    /** Una vez por cuadro, después de mover la cámara. */
    frame(dt: number, world?: World) {
      if (over && !over.isConnected) over = document.elementFromPoint(tip.x, tip.y);
      const stage = over === canvas; let next: number | Element | null = null, goal: Pt[] | null = null;
      if (inside && stage && world) {
        let k = world.turning ? -1 : world.pick(tip.x, tip.y);
        if (k < 0 && !world.turning) {
          // entre dos teclas hay una ranura: se queda en la que estaba o toma la que tenga más cerca
          const q = typeof held === 'number' ? world.corners(held) : null; if (q && onto(q)) k = held as number;
          else if (moved) for (const [x, y] of NEAR) if ((k = world.pick(tip.x + x, tip.y + y)) >= 0) break;
        }
        moved = false; if (k >= 0 && (goal = world.corners(k))) next = k;
        canvas.classList.toggle('key', k >= 0); canvas.classList.toggle('spin', k < 0 && world.spin); canvas.classList.toggle('turn', world.turning && world.spin);
      } else if (inside) { const el = capOf(over); if (el) { next = el; goal = boxOf(el); } }

      push += ((down ? 1 : 0) - push) * (calm ? 1 : 1 - Math.exp(-dt * 34));
      if (goal) { const k = 1.04 - push * 0.1, cx = (goal[0].x + goal[1].x + goal[2].x + goal[3].x) / 4, cy = (goal[0].y + goal[1].y + goal[2].y + goal[3].y) / 4; for (const p of goal) { p.x = cx + (p.x - cx) * k; p.y = cy + (p.y - cy) * k; } }
      // se guarda la distancia al destino, no la posición: enganchado, el marco no se atrasa aunque la tecla se mueva
      if (next !== held) {
        if (alpha < 0.02) for (const p of at) Object.assign(p, tip);
        off.forEach((o, i) => { const g = goal?.[i] ?? tip; o.x = at[i].x - g.x; o.y = at[i].y - g.y; }); held = next;
      }
      const ease = calm ? 0 : Math.exp(-dt * 19);
      off.forEach((o, i) => { const g = goal?.[i] ?? tip; o.x *= ease; o.y *= ease; at[i].x = g.x + o.x; at[i].y = g.y + o.y; });
      alpha += ((next === null ? 0 : 1) - alpha) * (calm ? 1 : 1 - Math.exp(-dt * (next === null ? 16 : 26)));
      if (alpha < 0.01) { if (svg.style.visibility !== 'hidden') svg.style.visibility = 'hidden'; return; }
      const d = brackets(at); if (d !== was) { was = d; for (const p of paths) p.setAttribute('d', d); }
      svg.style.visibility = 'visible'; svg.style.opacity = alpha.toFixed(2);
      if (next !== null) paths[0].style.stroke = dye && stage ? dye : typeof next === 'number' && world ? world.color(next) : led;
    },
  };
}
export type Cursor = ReturnType<typeof mountCursor>;
