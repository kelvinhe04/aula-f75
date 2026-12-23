// Genera src/data/layout.json: posición (en unidades de tecla, 1u = 19.05 mm),
// ancho, fila de perfil y código físico de cada una de las 80 teclas del F75.
import { writeFileSync } from 'node:fs';

const keys = [];
const GAP = 1.3; // la fila F va separada 0.3u del bloque principal
const add = (row, x, w, id, code) =>
  keys.push({ id, code, row, x: +(x + w / 2).toFixed(4), y: row === 0 ? 0.5 : +(row - 1 + GAP + 0.5).toFixed(4), w });
const run = (row, x, list) => { for (const [w, id, code] of list) { add(row, x, w, id, code); x += w; } };
const F = (a, b) => Array.from({ length: b - a + 1 }, (_, i) => [1, `f${a + i}`, `F${a + i}`]);
const L = (s) => [...s].map((c) => [1, c, `Key${c.toUpperCase()}`]);

run(0, 0, [[1, 'esc', 'Escape']]);
run(0, 2, F(1, 4));
run(0, 2 + 4 + 1 / 3, F(5, 8));
run(0, 2 + 8 + 2 / 3, F(9, 12));
run(1, 0, [[1, 'grave', 'Backquote'], ...[...'1234567890'].map((d) => [1, d, `Digit${d}`]),
  [1, 'minus', 'Minus'], [1, 'equal', 'Equal'], [2, 'back', 'Backspace'], [1, 'del', 'Delete']]);
run(2, 0, [[1.5, 'tab', 'Tab'], ...L('qwertyuiop'), [1, 'lbr', 'BracketLeft'], [1, 'rbr', 'BracketRight'],
  [1.5, 'bslash', 'Backslash'], [1, 'pgup', 'PageUp']]);
run(3, 0, [[1.75, 'caps', 'CapsLock'], ...L('asdfghjkl'), [1, 'semi', 'Semicolon'], [1, 'quote', 'Quote'],
  [2.25, 'enter', 'Enter'], [1, 'pgdn', 'PageDown']]);
run(4, 0, [[2.25, 'lshift', 'ShiftLeft'], ...L('zxcvbnm'), [1, 'comma', 'Comma'], [1, 'dot', 'Period'],
  [1, 'slash', 'Slash'], [1.75, 'rshift', 'ShiftRight'], [1, 'up', 'ArrowUp'], [1, 'end', 'End']]);
run(5, 0, [[1.25, 'lctrl', 'ControlLeft'], [1.25, 'lwin', 'MetaLeft'], [1.25, 'lalt', 'AltLeft'],
  [6.25, 'space', 'Space'], [1.25, 'fn', 'AltRight'], [1.25, 'rctrl', 'ControlRight']]);
run(5, 13, [[1, 'left', 'ArrowLeft'], [1, 'down', 'ArrowDown'], [1, 'right', 'ArrowRight']]);

if (keys.length !== 80) throw new Error(`Se esperaban 80 teclas, hay ${keys.length}`);
writeFileSync(new URL('../src/data/layout.json', import.meta.url),
  JSON.stringify({ unit: 19.05, cols: 16, rows: 6.3, keys }, null, 1));
console.log('80 teclas');
