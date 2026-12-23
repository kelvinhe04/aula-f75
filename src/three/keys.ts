import layout from '../data/layout.json';

export interface Key { id: string; code: string; row: number; x: number; y: number; w: number; cx: number; cz: number; i: number }

export const COLS = layout.cols;
export const ROWS = layout.rows;
/** Milímetros a unidades de tecla. */
export const mm = (v: number) => v / layout.unit;

export const KEYS: Key[] = layout.keys.map((k, i) => ({ ...k, i, cx: k.x - COLS / 2, cz: k.y - ROWS / 2 }));
export const BY_CODE = new Map(KEYS.map((k) => [k.code, k.i]));
export const BY_ID = new Map(KEYS.map((k) => [k.id, k.i]));

const MODS = new Set(['esc', 'grave', 'back', 'del', 'tab', 'bslash', 'pgup', 'caps', 'enter', 'pgdn', 'lshift', 'rshift', 'up', 'end',
  'lctrl', 'lwin', 'lalt', 'fn', 'rctrl', 'left', 'down', 'right', 'f5', 'f6', 'f7', 'f8']);
export const isMod = (id: string) => MODS.has(id);
