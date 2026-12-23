import type { Effect } from '../three/rgb';

export type LegendStyle = 'printstream' | 'classic' | 'retro' | 'petals';

export interface KeycapSet {
  id: string;
  name: string;
  note: string;
  legends: LegendStyle;
  /** Cuánta luz deja pasar la cara superior y los costados (0 opaco, 1 cristal). */
  top: number;
  side: number;
  rough: number;
  /** Intensidad del craquelado interior. */
  shard: number;
  /** 1 si la leyenda deja pasar la luz del LED, 0 si está impresa. */
  shine: number;
  ink: string;
  inkAccent: string;
  base: string;
  sideColor?: string;
  mods?: string;
  accent?: string;
  /** Degradado por fila, de la fila F a la barra espaciadora. */
  rows?: string[];
  metalEsc: boolean;
  /** Luz que mejor le queda. */
  palette: string[];
  effect: Effect;
  /** Penumbra del cuarto de noche: las keycaps opacas la necesitan para mostrar su color. */
  dim: number;
  chip: [string, string];
}

export const SETS: KeycapSet[] = [
  {
    id: 'printstream', name: 'Print Stream', note: 'Hielo craquelado con kana. Las que trae puestas este teclado.',
    legends: 'printstream', top: 0.86, side: 0.9, rough: 0.24, shard: 1, shine: 0,
    ink: '#0d1016', inkAccent: '#ff5fb0', base: '#e9f2f1', metalEsc: true,
    palette: ['#0a6bff', '#00b4ff', '#7a3cff', '#ff1fc0', '#ff2a4d', '#ff8a1f'], effect: 'wave', dim: 0, chip: ['#e8f3f2', '#8fd8ff'],
  },
  {
    id: 'brasa', name: 'Brasa', note: 'Policarbonato ahumado. La luz se ve como carbón encendido.',
    legends: 'classic', top: 0.72, side: 0.82, rough: 0.2, shard: 0.85, shine: 1,
    ink: '#ffd9b0', inkAccent: '#ffb347', base: '#3a2c2a', mods: '#2a2021', metalEsc: true,
    palette: ['#ff1a00', '#ff4a00', '#ff8c1a', '#ff2a00'], effect: 'fire', dim: 0.08, chip: ['#33262a', '#ff5a1f'],
  },
  {
    id: 'pudin', name: 'Pudín', note: 'Tapa negra opaca y costados lechosos que se tiñen enteros.',
    legends: 'classic', top: 0, side: 0.62, rough: 0.5, shard: 0.1, shine: 1,
    ink: '#ffffff', inkAccent: '#ffffff', base: '#121317', sideColor: '#f3f1ec', metalEsc: false,
    palette: ['#ff0040', '#ff7a00', '#ffe600', '#00ff6a', '#00c8ff', '#5b2bff', '#ff00c8'], effect: 'wave', dim: 0.2, chip: ['#15161a', '#f3f1ec'],
  },
  {
    id: 'glaciar', name: 'Glaciar', note: 'PBT en degradado, del fondo del mar a la superficie.',
    legends: 'classic', top: 0, side: 0.02, rough: 0.62, shard: 0, shine: 1,
    ink: '#f2fbff', inkAccent: '#f2fbff', base: '#2c6fa8', rows: ['#0b2447', '#123a66', '#1c5a8c', '#3587b5', '#6fb8d3', '#b9e2ea'],
    accent: '#ffb23e', metalEsc: false,
    palette: ['#00e0ff', '#0077ff', '#00ffc8', '#0040ff'], effect: 'wave', dim: 1, chip: ['#123a66', '#b9e2ea'],
  },
  {
    id: 'terminal', name: 'Terminal', note: 'Beige de oficina, 1984. Fósforo verde por debajo.',
    legends: 'retro', top: 0, side: 0.02, rough: 0.72, shard: 0, shine: 0,
    ink: '#2d2a26', inkAccent: '#2d2a26', base: '#d9d0bb', mods: '#a59d8c', accent: '#c8502e', metalEsc: false,
    palette: ['#22ff66', '#0bd84a', '#5bff8f'], effect: 'breathe', dim: 1, chip: ['#d9d0bb', '#22e060'],
  },
  {
    id: 'sakura', name: 'Sakura', note: 'Gelatina rosa con pétalos impresos de tecla a tecla.',
    legends: 'petals', top: 0.6, side: 0.72, rough: 0.3, shard: 0.25, shine: 0,
    ink: '#8a2150', inkAccent: '#ffffff', base: '#ffc9dc', mods: '#ff9dc0', accent: '#ffffff', metalEsc: false,
    palette: ['#ff3f98', '#ff7ac0', '#c45cff', '#ff5c8c'], effect: 'breathe', dim: 0.5, chip: ['#ffc4d9', '#ff5fa8'],
  },
];
