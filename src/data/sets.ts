import type { Effect } from '../three/rgb';

export type LegendStyle = 'printstream' | 'futura' | 'cherry' | 'kana' | 'mini' | 'centro' | 'sa' | 'retro' | 'frente' | 'puntos' | 'lisa';
export type Art = 'nada' | 'petalos' | 'olas' | 'estrellas' | 'mapa' | 'motas' | 'pixeles';
export type Material = 'hielo' | 'cristal' | 'gelatina' | 'pudin' | 'pbt' | 'abs' | 'ceramica' | 'metal' | 'madera';
export type Profile = 'oem' | 'cherry' | 'sa' | 'mt3' | 'asa' | 'dsa' | 'xda' | 'moa';

/** Cómo se comporta la luz en cada material. */
interface Look {
  name: string;
  /** Texto de la etiqueta en el despiece. */
  label: string;
  /** Cuánta luz deja pasar la cara superior y los costados (0 opaco, 1 cristal). */
  top: number; side: number; rough: number;
  /** Craquelado interior, metal y veta de madera. */
  shard: number; metal: number; grain: number;
  /** Penumbra del cuarto de noche: lo opaco la necesita para mostrar su color. */
  dim: number;
}
export const MATERIALS: Record<Material, Look> = {
  hielo: { name: 'Hielo', label: 'Policarbonato craquelado', top: 0.86, side: 0.9, rough: 0.24, shard: 1, metal: 0, grain: 0, dim: 0 },
  cristal: { name: 'Cristal', label: 'Policarbonato transparente', top: 0.93, side: 0.95, rough: 0.1, shard: 0, metal: 0, grain: 0, dim: 0.05 },
  gelatina: { name: 'Gelatina', label: 'Policarbonato teñido', top: 0.6, side: 0.72, rough: 0.32, shard: 0.2, metal: 0, grain: 0, dim: 0.45 },
  pudin: { name: 'Pudín', label: 'PBT con costados lechosos', top: 0, side: 0.62, rough: 0.5, shard: 0.1, metal: 0, grain: 0, dim: 0.25 },
  pbt: { name: 'PBT mate', label: 'PBT', top: 0, side: 0.02, rough: 0.68, shard: 0, metal: 0, grain: 0, dim: 1 },
  abs: { name: 'ABS', label: 'ABS de doble inyección', top: 0, side: 0.015, rough: 0.4, shard: 0, metal: 0, grain: 0, dim: 1 },
  ceramica: { name: 'Cerámica', label: 'Cerámica esmaltada', top: 0, side: 0, rough: 0.13, shard: 0, metal: 0, grain: 0, dim: 1.05 },
  metal: { name: 'Metal', label: 'Aluminio anodizado', top: 0, side: 0, rough: 0.34, shard: 0, metal: 1, grain: 0, dim: 1.6 },
  madera: { name: 'Madera', label: 'Madera maciza', top: 0, side: 0, rough: 0.6, shard: 0, metal: 0, grain: 1, dim: 1.1 },
};
export const PROFILES: Record<Profile, string> = { oem: 'OEM', cherry: 'Cherry', sa: 'SA', mt3: 'MT3', asa: 'ASA', dsa: 'DSA', xda: 'XDA', moa: 'MOA' };
export const LEGENDS: Record<LegendStyle, string> = {
  printstream: 'Print Stream', futura: 'Futurista', cherry: 'Clásica', kana: 'Con kana', mini: 'Mínima', centro: 'Al centro', sa: 'Grande', retro: 'Terminal', frente: 'Al frente', puntos: 'Puntos', lisa: 'Sin letras',
};
export const ARTS: Record<Art, string> = { nada: 'Ninguno', petalos: 'Pétalos', olas: 'Olas', estrellas: 'Estrellas', mapa: 'Curvas de nivel', motas: 'Granito', pixeles: 'Píxeles' };

export interface KeycapSet {
  id: string;
  name: string;
  group: string;
  note: string;
  mat: Material;
  profile: Profile;
  legends: LegendStyle;
  art: Art;
  /** Letras, modificadoras y teclas de acento (Esc y Enter). */
  base: string; mods: string; accent: string;
  ink: string; inkMods: string; inkHot: string;
  /** Segundo color de tinta: kana, puntos o el dibujo. */
  sub: string;
  side?: string;
  /** Degradado por fila, de la fila F a la barra espaciadora. */
  rows?: string[];
  /** Colores sueltos por tecla. */
  keys?: Record<string, string>;
  /** 1 si la leyenda deja pasar la luz del LED. */
  shine: number;
  metalEsc: boolean;
  /** Luz que mejor le queda. */
  palette: string[];
  effect: Effect;
}

type Opt = Partial<Omit<KeycapSet, 'id' | 'name' | 'note' | 'group' | 'base' | 'ink' | 'palette'>>;
/** `c` = letras, modificadoras y acento; `i` = tinta de cada una. */
function S(id: string, name: string, note: string, c: string, i: string, palette: string, o: Opt = {}): Omit<KeycapSet, 'group'> {
  const [base, mods = base, accent = mods] = c.split(' '), [ink, inkMods = ink, inkHot = inkMods] = i.split(' ');
  return { id, name, note, mat: 'abs', profile: 'cherry', legends: 'cherry', art: 'nada', base, mods, accent, ink, inkMods, inkHot, sub: ink, shine: 0, metalEsc: false, palette: palette.split(' '), effect: 'wave', ...o };
}
const ARROWS = (c: string) => ({ up: c, left: c, down: c, right: c });

const GROUPS_RAW: { id: string; name: string; sets: Omit<KeycapSet, 'group'>[] }[] = [
  { id: 'hielo', name: 'Transparentes', sets: [
    S('printstream', 'Print Stream', 'Hielo craquelado con kana. Las que trae puestas este teclado.', '#e9f2f1', '#0d1016', '#0a6bff #00b4ff #7a3cff #ff1fc0 #ff2a4d #ff8a1f', { mat: 'hielo', profile: 'oem', legends: 'printstream', metalEsc: true }),
    S('brasa', 'Brasa', 'Policarbonato ahumado. La luz se ve como carbón encendido.', '#3a2c2a #2a2021', '#ffd9b0 #ffb347', '#ff1a00 #ff4a00 #ff8c1a #ff2a00', { mat: 'hielo', profile: 'oem', legends: 'futura', shine: 1, metalEsc: true, effect: 'fire' }),
    S('cristal', 'Cristal puro', 'Transparentes del todo: se ve el switch por debajo.', '#f4fafb', '#10151d', '#ffffff #7fd4ff #ff9be0 #ffd27a', { mat: 'cristal', profile: 'oem', effect: 'aurora' }),
    S('cuarzo', 'Cuarzo negro', 'Ahumadas y con las letras al frente. La cara queda limpia.', '#23262d', '#ffffff', '#ff0040 #ff7a00 #ffe600 #00ff6a #00c8ff #5b2bff #ff00c8', { mat: 'cristal', profile: 'oem', legends: 'frente', shine: 1 }),
    S('escarcha', 'Escarcha', 'Blanco esmerilado. La tecla entera se vuelve lámpara.', '#eef4f8', '#4b5a68', '#00a2ff #8a5bff #ff5bd0', { mat: 'gelatina', profile: 'cherry', legends: 'centro', effect: 'cycle' }),
    S('sakura', 'Sakura', 'Gelatina rosa con pétalos impresos de tecla a tecla.', '#ffc9dc #ff9dc0 #ffffff', '#8a2150 #ffffff #8a2150', '#ff3f98 #ff7ac0 #c45cff #ff5c8c', { mat: 'gelatina', profile: 'oem', legends: 'futura', art: 'petalos', sub: '#ff6fa6', effect: 'breathe' }),
    S('lagoon', 'Laguna', 'Gelatina azul con olas japonesas.', '#a9e2f5 #5fc0e6 #ffffff', '#0b3f66 #ffffff #0b3f66', '#00c8ff #0077ff #00ffd0', { mat: 'gelatina', profile: 'oem', legends: 'futura', art: 'olas', sub: '#ffffff', effect: 'wave' }),
    S('uva', 'Uva', 'Morado de caramelo, con luz que gira.', '#b79cf0 #7a55d8 #ffd84a', '#2a1360 #ffffff #2a1360', '#7a2bff #c14bff #3a5bff', { mat: 'gelatina', profile: 'oem', effect: 'swirl' }),
    S('menta', 'Menta', 'Verde de vidrio de botella, fresco y parejo.', '#b5f0d6 #6fd6ae', '#0d4a37', '#00ff9a #7dff2a #00d0c0', { mat: 'gelatina', profile: 'cherry', effect: 'breathe' }),
    S('ambar', 'Ámbar', 'Resina color miel. De noche parece una vela.', '#ffcf7a #f09a2e', '#4a2400', '#ff8a00 #ffb52e #ff5a00', { mat: 'hielo', profile: 'sa', legends: 'sa', effect: 'fire' }),
  ] },
  { id: 'pudin', name: 'Pudín', sets: [
    S('pudin', 'Pudín negro', 'Tapa negra y costados lechosos que se tiñen enteros.', '#121317', '#ffffff', '#ff0040 #ff7a00 #ffe600 #00ff6a #00c8ff #5b2bff #ff00c8', { mat: 'pudin', profile: 'oem', legends: 'futura', side: '#f3f1ec', shine: 1 }),
    S('pudin-blanco', 'Pudín blanco', 'Todo blanco: la que más luz reparte.', '#f4f4f1', '#3a3f48', '#00b4ff #8a4bff #ff3fa8', { mat: 'pudin', profile: 'oem', side: '#ffffff' }),
    S('panda', 'Panda', 'Letras blancas, modificadoras negras.', '#f4f4f1 #17181c', '#17181c #ffffff', '#dfe9ff #ffffff #cfdcff', { mat: 'pudin', profile: 'oem', side: '#f6f5f1', effect: 'still' }),
    S('pudin-rosa', 'Pudín rosa', 'Fresa con leche.', '#ffb3cf #ff86b2', '#ffffff', '#ff3f98 #ff9ac8 #c45cff', { mat: 'pudin', profile: 'oem', side: '#fff0f5', shine: 1, effect: 'breathe' }),
    S('pudin-azul', 'Pudín azul', 'Tapa azul rey, costados blancos.', '#1f4fd1 #17389a', '#ffffff', '#00c8ff #0050ff #7ae0ff', { mat: 'pudin', profile: 'oem', side: '#eef4ff', shine: 1 }),
    S('pudin-lila', 'Pudín lila', 'Lila con base de nube.', '#b9a1f2 #8f72e0', '#ffffff', '#7a3cff #c77bff #ff7ae0', { mat: 'pudin', profile: 'oem', side: '#f4efff', shine: 1, effect: 'aurora' }),
    S('pudin-menta', 'Pudín menta', 'Verde agua sobre crema.', '#8fe0c4 #5cc3a2', '#ffffff', '#00ffa2 #00d0ff #9dff5a', { mat: 'pudin', profile: 'oem', side: '#f0fff9', shine: 1 }),
    S('pudin-rojo', 'Pudín rojo', 'Rojo de carreras con costado claro.', '#c31626 #7d0e1a', '#ffffff', '#ff0a1e #ff5a2a #ff0040', { mat: 'pudin', profile: 'oem', side: '#fff1ee', shine: 1, effect: 'scan' }),
  ] },
  { id: 'claras', name: 'GMK claras', sets: [
    S('minimal', 'Minimal', 'GMK. Blanco roto y letras diminutas.', '#f1ebe0', '#2a2b2e', '#fff1d8 #ffffff #ffe2b0', { legends: 'mini', effect: 'still' }),
    S('bento', 'Bento', 'GMK. Arroz, mar y salmón.', '#eee2d0 #356f8c #e76b4f', '#356f8c #f09a80 #eee2d0', '#ff6a4a #2f9fd0 #ffd9b0'),
    S('olivia', 'Olivia', 'GMK. Crema y negro con rosa pálido.', '#e1dbd1 #232120 #e9bcab', '#2a2624 #e9bcab #2a2624', '#ff9d8a #ffc4b0 #ff6f7f', { effect: 'breathe' }),
    S('muted', 'Muted', 'GMK. Gris sobre gris, sin levantar la voz.', '#dcdbd3 #c6c5bc', '#8b8a83', '#ffffff #dfe9ff', { effect: 'still' }),
    S('rainy', 'Rainy Day', 'GMK. Gris de lluvia con un charco celeste.', '#b4babc #5b6165 #cbe5e4', '#4a5054 #cbe5e4 #4a5054', '#5fd0e0 #a8d8ff #3f8fd0', { effect: 'rain' }),
    S('hanami', 'Hanami Dango', 'GMK. Los tres colores del dulce de primavera.', '#f1e6cf #8fae7f #e5737c', '#7d9a6d #f5eedd #f5eedd', '#ff7f9a #9fdc7a #ffe0c0', { sub: '#e5737c', legends: 'kana' }),
    S('lavanda', 'Lavender', 'GMK. Blanco lavado con lila.', '#efebf6 #cdc1ea #7f6cba', '#7a68b0 #5f4d96 #ffffff', '#8a5bff #d0a0ff #6f7bff', { effect: 'breathe' }),
    S('botanical', 'Botanical', 'GMK. Invernadero: blanco frío y verde hoja.', '#dfe6e3 #4a615c #7aa294', '#5f7f76 #c4d6cf #f2f7f5', '#2fe08a #7dffb8 #00b88a'),
    S('metaverse', 'Metaverse', 'GMK. Blanco y negro con un rojo que grita.', '#f3efe8 #1b1b1d #c9302c', '#1b1b1d #f3efe8 #ffffff', '#ff1a2e #ffffff #ff1a2e', { effect: 'scan' }),
    S('mizu', 'Mizu', 'GMK. Agua clara y fondo de lago.', '#a9cbe6 #2b3a52 #eff2f3', '#2b3a52 #a9cbe6 #2b3a52', '#2fa8ff #9fdcff #1f5fff', { legends: 'kana', sub: '#4f74a0' }),
    S('serika', 'Serika', 'GMK. Amarillo mostaza con gris carbón.', '#ebe2cf #f0be18 #393b3b', '#393b3b #393b3b #f0be18', '#ffc400 #ffe27a #ff9a00'),
    S('fuji', 'Fuji', 'GMK. Nieve, montaña y cerezo.', '#dce3ec #7c93aa #e7cde3', '#32495d #20303e #32495d', '#8fb8ff #ffb8e8 #5f8fd0', { legends: 'kana', sub: '#7c93aa' }),
    S('cafe', 'Café', 'GMK. Leche, espresso y caramelo.', '#d8d2c3 #45322c #d4b487', '#45322c #d8d2c3 #45322c', '#ffb060 #ff8a3a #ffd9a8', { effect: 'still' }),
    S('hyperfuse', 'HyperFuse', 'GMK. Gris lila con turquesa y morado.', '#c6c9c7 #727474 #00a4a9', '#5d437e #22c0c4 #3b2a55', '#00e0e0 #8a4bff #00a4ff'),
    S('noel', 'Noel', 'GMK. Glaseado de invierno en rosa y celeste.', '#efece4 #b0dce2 #edb9c1', '#5ab7d4 #3f9dbc #ffffff', '#7ae0ff #ff9ab8 #ffffff', { effect: 'stars' }),
    S('camping', 'Camping', 'GMK. Tienda crema en un bosque.', '#eee2d0 #5b7c5b #733636', '#5b7c5b #eee2d0 #eee2d0', '#ff9a3a #6fd06a #ffcf7a', { effect: 'fire' }),
  ] },
  { id: 'oscuras', name: 'GMK oscuras', sets: [
    S('dots', 'Dots', 'GMK. Sin letras: cada tecla lleva un punto de color.', '#1f2536', '#f2f2ee', '#ff4d6a #ffd23f #2fd6c0 #5b8bff', { legends: 'puntos' }),
    S('mdolch', 'Modern Dolch', 'GMK. El gris de los noventa, con turquesa.', '#5d6266 #33363a #56c3b6', '#f1efe8 #f1efe8 #22262a', '#1fe0cc #7af5ff #00a8a0', { keys: { esc: '#d24b4f' } }),
    S('laser', 'Laser', 'GMK. Neón de película de los ochenta.', '#3b2ba0 #231a4a #e2186a', '#36e0e8 #ff4fa3 #ffffff', '#ff1f8f #7a2bff #00e0ff', { effect: 'wave' }),
    S('sumi', 'Sumi', 'GMK. Tinta negra, papel y sello rojo.', '#26282d #f3efe6 #cf242c', '#f3efe6 #26282d #f3efe6', '#ff1a2a #ffffff #ff5a4a', { legends: 'kana', sub: '#b9b6ad' }),
    S('awaken', 'Awaken', 'GMK. Azul noche con letras amarillas y celestes.', '#252b3c', '#ffdf6c #a6ddf1 #ff5f7a', '#ffd23f #4fc8ff #ff4f78'),
    S('dracula', 'Dracula', 'GMK. El tema de los editores de código, hecho tecla.', '#44475a #282a36', '#f8f8f2 #bd93f9 #ff79c6', '#bd93f9 #ff79c6 #8be9fd #50fa7b', { keys: { up: '#50fa7b', left: '#8be9fd', down: '#ff79c6', right: '#f1fa8c' } }),
    S('metropolis', 'Metropolis', 'GMK. Plano de metro: cada línea con su color.', '#20303a #1b2830 #e5532d', '#35c9ae #f0b64c #ffffff', '#1fe0b8 #ffb52e #ff5a2a', { keys: { esc: '#f0b64c', enter: '#35c9ae' } }),
    S('nautilus', 'Nautilus', 'GMK. Submarino azul con válvulas amarillas.', '#1c5078 #1d2e4b #f0b000', '#1fb8bd #f0b000 #1d2e4b', '#00a8d8 #ffc21a #0060c8'),
    S('8008', '8008', 'GMK. Gris azulado con rosa chicle.', '#8c93a6 #484e63 #f0427c', '#2f3447 #c9cedd #ffffff', '#ff3f86 #8fa0ff #ff8ab8'),
    S('striker', 'Striker', 'GMK. Azul de selección japonesa.', '#2a57aa #234890 #f4f5f7', '#ffffff #ffffff #234890', '#2f7bff #ffffff #0040d0', { legends: 'kana', sub: '#a8c4f0' }),
    S('samurai', 'Red Samurai', 'GMK. Laca roja, hierro y oro.', '#7a2232 #2f3234 #c9a45c', '#d8b46c #c9a45c #7a2232', '#ff2a3a #ffb03a #b01020', { effect: 'fire' }),
    S('taro', 'Taro', 'GMK. Té de taro con perlas negras.', '#8e71a2 #1f1024 #f8c200', '#1f1024 #a98cc0 #1f1024', '#a05bff #ffcf3a #00c0c8'),
    S('miami', 'Miami Nights', 'GMK. Negro con letras de rótulo de hotel.', '#19191b', '#00c4c9 #ea4a8f #ebd400', '#00e0e8 #ff2f8f #00e0e8'),
    S('nord', 'Nord', 'GMK. Azul polar, apagado y elegante.', '#4c566a #2e3440 #88c0d0', '#d8dee9 #81a1c1 #2e3440', '#88c0d0 #5e81ac #b48ead', { effect: 'aurora' }),
    S('masterpiece', 'Masterpiece', 'GMK. Azul de estampa con olas talladas.', '#0f629a #0b4f80 #f4f1ea', '#f4f1ea #f4f1ea #0b4f80', '#1f9fff #7ad0ff #0060d0', { legends: 'kana', sub: '#8fc4e6', art: 'olas' }),
    S('mecha', 'Mecha-01', 'GMK. Morado y verde de robot gigante.', '#55299a #29262e #46d62f', '#6cf04a #6cf04a #29262e', '#6a1fff #4dff2a #ff7a1a', { effect: 'scan' }),
    S('vaporwave', 'Vaporwave', 'GMK. Atardecer digital en lila y celeste.', '#9f98e8 #4a2fb0 #39c4f0', '#ff6fc0 #ffa0dc #ffffff', '#ff5fc8 #7a5bff #2fe0ff'),
    S('firstlove', 'First Love', 'GMK. Carbón y lila, para escribir de noche.', '#2b2d31 #312b50 #948abe', '#948abe #948abe #26223c', '#9f7bff #6f5bff #d0b8ff', { effect: 'breathe' }),
    S('stargaze', 'Stargaze', 'GMK. Cielo azul marino con luna dorada.', '#14203f #0f1830 #e8d4a0', '#e8d4a0 #e8d4a0 #14203f', '#ffd98a #3f6fff #ffffff', { effect: 'stars', art: 'estrellas', sub: '#e8d4a0' }),
    S('terror', 'Terror Below', 'GMK. Verde abisal. Algo se mueve abajo.', '#1f6b58 #17302f #7fd0a8', '#0c2420 #38a888 #17302f', '#00ff9a #00a070 #7affc8', { effect: 'ripple' }),
    S('bushido', 'Bushido', 'GMK. Grafito y un filo rojo.', '#3a3f4a #2c303a #e0383f', '#d8dbe2 #d8dbe2 #ffffff', '#ff2434 #ffffff #a01020', { legends: 'kana', sub: '#8d94a3' }),
    S('pono', 'Pono', 'GMK. Gris oscuro con cobre rosado.', '#393b3b #2c2e2e #c87e74', '#d99a90 #d99a90 #2c2e2e', '#ff8a78 #ffb8a8 #ff5a4a', { effect: 'breathe' }),
  ] },
  { id: 'retro', name: 'Retro', sets: [
    S('terminal', 'Terminal', 'Beige de oficina, 1984. Fósforo verde por debajo.', '#d9d0bb #a59d8c #c8502e', '#2d2a26 #2d2a26 #fff4e6', '#22ff66 #0bd84a #5bff8f', { mat: 'pbt', profile: 'sa', legends: 'retro', effect: 'breathe' }),
    S('wob', 'Blanco sobre negro', 'WoB. El que nunca falla.', '#1b1b1d', '#f4f1ea', '#ffffff #dfe9ff', { effect: 'still' }),
    S('bow', 'Negro sobre blanco', 'BoW. Limpio como una hoja.', '#f3f0e9', '#1b1b1d', '#ffffff #cfe0ff', { effect: 'still' }),
    S('9009', '9009', 'Dos beiges con un botón rosa y otro verde.', '#d8d2c3 #aca693 #c87e74', '#2b2a28', '#ffd9a0 #ff9a8a #9fd8a0', { keys: { enter: '#768e72' } }),
    S('dolch', 'Dolch', 'El gris de las computadoras portátiles de maletín.', '#5a5c5e #3a3c3f #b8323a', '#f1efe8', '#ff2f3a #dfe9ff #00c0b8', { keys: { enter: '#2f9f98' } }),
    S('honeywell', 'Honeywell', 'Blanco y gris de sala de máquinas, con rojo.', '#eceae3 #727474 #b83228', '#55585a #eceae3 #ffffff', '#ffffff #ff4a3a #cfe0ff', { profile: 'sa', legends: 'sa' }),
    S('carbon', 'Carbon', 'Crema, carbón y naranja de señal.', '#d9cfb8 #4a4b4c #ee6900', '#4a4b4c #ee6900 #f7f2ea', '#ff7a00 #ffb050 #ff4a00', { profile: 'sa', legends: 'sa' }),
    S('godspeed', 'Godspeed', 'Panel de misión lunar: crema, celeste y amarillo.', '#eee6cf #6fa3c8 #ecca3a', '#4a5a68 #eee6cf #3a3a38', '#4fb0ff #ffd94a #ff5a4a', { profile: 'sa', legends: 'sa', keys: ARROWS('#c8413a') }),
    S('devtty', '/dev/tty', 'Drop MT3. Beige grisáceo de terminal vieja.', '#d6d0c0 #9d9a90 #5f7f9a', '#3a3a38 #2a2a29 #ffffff', '#ffcf8a #8ab8ff #ff9a6a', { mat: 'pbt', profile: 'mt3', legends: 'retro' }),
    S('susuwatari', 'Susuwatari', 'Drop MT3. Hollín, ceniza y un rojo travieso.', '#3b3c40 #6f7075 #b8343a', '#efe6cf #efe6cf #ffffff', '#ff3a4a #ffd9a0 #4fa0ff', { mat: 'pbt', profile: 'mt3', legends: 'kana', sub: '#6fb0d8' }),
    S('skiidata', 'Skiidata', 'Drop MT3. Gris oscuro con naranja en todo.', '#3a3b3d #2c2d2f #ef7a1a', '#ef7a1a #ef7a1a #2c2d2f', '#ff7a00 #ff9a3a #ff5000', { profile: 'mt3', legends: 'retro' }),
    S('noctua', 'Noctua', 'Drop MT3. Beige y marrón de ventilador silencioso.', '#e4d5c0 #6a4334 #b58a6c', '#6a4334 #e4d5c0 #ffffff', '#ffb070 #ffe0c0 #ff8a4a', { mat: 'pbt', profile: 'mt3', legends: 'sa', effect: 'swirl' }),
    S('c64', 'Computadora de 8 bits', 'Marrón de los ochenta, letras claras.', '#4b4038 #6b5d50', '#ede4d3', '#7a6cff #6fd0ff #ff8a5a', { mat: 'abs', profile: 'sa', legends: 'retro', effect: 'cycle' }),
    S('portatil', 'Consola portátil', 'Gris ladrillo con botones ciruela y píxeles.', '#c9c5ba #8d8b93 #8f2456', '#2b2f6b #2b2f6b #ffffff', '#9fd020 #5f9a1a #c8f05a', { mat: 'pbt', profile: 'xda', legends: 'centro', art: 'pixeles', sub: '#a7a398' }),
    S('granito', 'Granito', 'Blanco moteado, como encimera de cocina.', '#dcdad3 #a9a8a3 #55748f', '#3b3b3a #2b2b2a #ffffff', '#ffffff #a8d0ff', { mat: 'pbt', profile: 'dsa', legends: 'centro', art: 'motas', sub: '#6a6965', effect: 'still' }),
  ] },
  { id: 'pbt', name: 'PBT de color', sets: [
    S('negro-rosa', 'Black & Pink', 'Akko. Negro con letras rosa palo.', '#2a2b2e #2a2b2e #f3b4c0', '#f3a6b4 #f3a6b4 #2a2b2e', '#ff7a9a #ffb0c4 #ff4f80', { mat: 'pbt', profile: 'asa' }),
    S('negro-cian', 'Black & Cyan', 'Akko. Negro con teclas turquesa.', '#2b2d31 #2b2d31 #1aa7a2', '#e8f4f3 #e8f4f3 #ffffff', '#00e0d8 #00a0ff #7affea', { mat: 'pbt', profile: 'asa' }),
    S('negro-oro', 'Black & Gold', 'Akko. Negro con letras doradas.', '#29292b #29292b #efc21c', '#dfb84a #dfb84a #29292b', '#ffc400 #ffe08a #ff9a00', { mat: 'pbt', profile: 'asa', legends: 'kana', sub: '#a88a3a' }),
    S('carbon-retro', 'Carbon Retro', 'Akko. Hueso, gris y naranja.', '#d9d3c3 #45474a #e8821e', '#45474a #e8821e #ffffff', '#ff8a1f #ffd0a0 #ff5a00', { mat: 'pbt', profile: 'asa' }),
    S('chocolate', 'Chocolate', 'Akko. Cacao amargo y vainilla.', '#4b3023 #5f3d2a #f0b22c', '#f0c27a #f0c27a #4b3023', '#ff9a2a #ffd08a #ff6a00', { mat: 'pbt', profile: 'asa', effect: 'breathe' }),
    S('angeles', 'Los Angeles', 'Akko. Amarillo, blanco y morado de cancha.', '#f4eedc #f2b51a #5a2d82', '#5a2d82 #5a2d82 #f2b51a', '#ffc21a #8a3fff #ffe08a', { mat: 'pbt', profile: 'asa' }),
    S('macaw', 'Macaw', 'Akko. Azul guacamaya con pico amarillo.', '#1f5a96 #17375f #f2a40c', '#ffffff #f2b43a #17375f', '#ffb01a #1f8fff #00d0ff', { mat: 'pbt', profile: 'asa' }),
    S('marrs', 'Marrs Green', 'Akko. Verde marino, grafito y naranja.', '#34373b #006d62 #ee9f2d', '#d6ece8 #d6ece8 #34373b', '#00d0b0 #ffa030 #00ffa8', { mat: 'pbt', profile: 'cherry' }),
    S('midnight', 'Midnight', 'Akko. Negro con flechas rosas y celestes.', '#26272b #1e1f22 #ee4a9a', '#e9e9ec #e9e9ec #ffffff', '#ff3f9a #2fc8ff #8a4bff', { mat: 'pbt', profile: 'asa', keys: ARROWS('#35bfe0') }),
    S('eva', 'EVA-01', 'Akko. Morado con verde ácido.', '#5b2f96 #57b52f #ef7d1a', '#8ff04a #24123f #24123f', '#7a1fff #6cff2a #ff8a1f', { mat: 'pbt', profile: 'asa', effect: 'scan' }),
    S('tokyo', 'World Tour Tokyo', 'Akko. Blanco y rosa con olas.', '#f8ecee #f2b9c7 #4f8fc0', '#4a5f88 #ffffff #ffffff', '#ff8ab0 #ffffff #6fc0ff', { mat: 'pbt', profile: 'oem', art: 'olas', sub: '#f4a9bb' }),
    S('shanghai', 'World Tour Shanghai', 'Akko. Marfil, jade oscuro y rojo laca.', '#efe6d0 #3a4a40 #b8402a', '#3a4a40 #efe6d0 #f6dca0', '#ff4a2a #ffd070 #2fa070', { mat: 'pbt', profile: 'oem' }),
    S('uvas', 'Blueberry Grape Jam', 'Akko. Mermelada de uva sobre pan blanco.', '#f3eaf4 #d5bfe2 #6f3a78', '#6f3a78 #6f3a78 #f3eaf4', '#a85bff #ff8ae0 #6f7bff', { mat: 'pbt', profile: 'cherry' }),
    S('herb', 'Herb Garden', 'Akko. Porcelana y verde de botica.', '#eef0ea #2f6b5e #a9c9b8', '#2f6b5e #eef0ea #2f6b5e', '#3fe0a0 #c8ffd8 #00b080', { mat: 'pbt', profile: 'cherry' }),
    S('matcha', 'Matcha', 'Akko. Crema con té verde.', '#f1ecda #a5bd88 #8a4b46', '#6d8553 #f7f4e8 #f7f4e8', '#9fe05a #e8ffb8 #5fc04a', { mat: 'pbt', profile: 'moa', legends: 'centro' }),
    S('azul-blanco', 'Blue on White', 'Akko. Tinta azul de porcelana.', '#f0f1f3 #f0f1f3 #2b40ab', '#2b40ab #2b40ab #ffffff', '#2f5fff #ffffff #7aa8ff', { mat: 'pbt', profile: 'cherry' }),
    S('bred', 'Bred', 'Akko. Negro y rojo de tenis de básquet.', '#222225 #8b1b22 #ececec', '#ececec #ececec #8b1b22', '#ff1428 #ff5a4a #a00010', { mat: 'pbt', profile: 'asa' }),
    S('mahjong', 'Mahjong', 'Akko. Fichas de marfil con verde.', '#f5f4ec #d9ece6 #2f9c93', '#2f9c93 #2f9c93 #ffffff', '#2fe0b8 #ffffff #ff6a5a', { mat: 'pbt', profile: 'moa', legends: 'centro' }),
  ] },
  { id: 'degradadas', name: 'Degradadas', sets: [
    S('glaciar', 'Glaciar', 'PBT en degradado, del fondo del mar a la superficie.', '#2c6fa8 #2c6fa8 #ffb23e', '#f2fbff', '#00e0ff #0077ff #00ffc8 #0040ff', { mat: 'pbt', profile: 'cherry', legends: 'futura', shine: 1, rows: ['#0b2447', '#123a66', '#1c5a8c', '#3587b5', '#6fb8d3', '#b9e2ea'], keys: { space: '#ffb23e' } }),
    S('humo', 'Humo', 'De negro a gris claro, con las letras al frente.', '#4a4c50', '#ffffff', '#ff0040 #ff7a00 #ffe600 #00ff6a #00c8ff #5b2bff #ff00c8', { mat: 'pbt', profile: 'oem', legends: 'frente', shine: 1, rows: ['#17181b', '#25272b', '#3a3c41', '#5c5f65', '#8a8d93', '#b9bcc0'] }),
    S('atardecer', 'Atardecer', 'Del violeta al naranja, fila por fila.', '#c8466a', '#fff3e0', '#ff5a3a #ff2f80 #7a2bff #ffb03a', { mat: 'pbt', profile: 'cherry', shine: 1, rows: ['#2f1c5a', '#5a2470', '#96306f', '#cf4a5f', '#ef7a4a', '#f8b45a'] }),
    S('helado', 'Ice Cream', 'Akko. Menta, fresa y mantecado.', '#f7c3bd', '#8a5a5a', '#ff9ab0 #ffd9a0 #8fe8d8', { mat: 'pbt', profile: 'cherry', rows: ['#a8dcd4', '#a8dcd4', '#f4a9a4', '#f8c1ad', '#fbdcb2', '#fbe9c6'] }),
    S('arcoiris', 'Rainbow Gradient', 'Akko. Una fila, un color.', '#e08a3a', '#ffffff', '#ff0040 #ff7a00 #ffe600 #00ff6a #00c8ff #5b2bff', { mat: 'pbt', profile: 'cherry', rows: ['#7a2a8a', '#c02a86', '#d8364a', '#ee7a2a', '#e8b82a', '#7ab84a'] }),
    S('aurora', 'Aurora', 'Verde boreal que cae sobre azul noche.', '#1f7a78', '#eafff8', '#2fffb0 #00c8ff #8a4bff', { mat: 'pbt', profile: 'cherry', shine: 1, effect: 'aurora', rows: ['#1a1f4a', '#1c3a66', '#1c6078', '#26897f', '#4cb58a', '#9fe0a6'] }),
    S('durazno', 'Durazno', 'De melocotón a crema, suave.', '#f6b79a', '#7a3a2a', '#ff8a6a #ffc0a0 #ff6f9a', { mat: 'pbt', profile: 'xda', legends: 'centro', effect: 'breathe', rows: ['#ee8a74', '#f29a80', '#f6af92', '#f9c4a8', '#fbd8c0', '#fdeadb'] }),
    S('abismo', 'Abismo', 'Azul profundo con luz en el canto.', '#14335c', '#dff2ff', '#0060ff #00d0ff #3a2bff', { mat: 'pbt', profile: 'oem', legends: 'frente', shine: 1, effect: 'ripple', rows: ['#3f86c0', '#2f6ea8', '#22588e', '#184272', '#102d54', '#0a1c38'] }),
    S('volcan', 'Volcán', 'Lava arriba, roca abajo.', '#5a2420', '#ffe6c8', '#ff2a00 #ff8a1f #ff5000', { mat: 'pbt', profile: 'cherry', shine: 1, effect: 'fire', rows: ['#f08a2a', '#dc5a26', '#b03a26', '#742a26', '#432224', '#241b1f'] }),
  ] },
  { id: 'materiales', name: 'Otros materiales', sets: [
    S('ceramica', 'Cerámica blanca', 'Cerakey. Porcelana esmaltada, fría al tacto.', '#f5f4ef', '#26282c', '#ffffff #cfe0ff', { mat: 'ceramica', profile: 'cherry', effect: 'still' }),
    S('ceramica-negra', 'Cerámica negra', 'Cerakey. Negro brillante, como una taza.', '#17181b', '#f1f0ea', '#8a4bff #00c8ff #ff3f98', { mat: 'ceramica', profile: 'cherry' }),
    S('celadon', 'Celadón', 'Esmalte verde agua de las tazas de té.', '#a9cdbd #8bb6a4', '#2f5a4c', '#7affc8 #ffffff #4fd0a0', { mat: 'ceramica', profile: 'cherry', effect: 'breathe' }),
    S('cobalto', 'Porcelana y cobalto', 'Blanco con olas azules bajo el esmalte.', '#f4f6f8 #2546a8 #2546a8', '#2546a8 #ffffff #ffffff', '#2f6bff #ffffff #7ab0ff', { mat: 'ceramica', profile: 'cherry', art: 'olas', sub: '#8fa8e0' }),
    S('aluminio', 'Aluminio', 'Metal cepillado, frío y pesado.', '#c9ced3', '#22262b', '#dfe9ff #7fc0ff #ffffff', { mat: 'metal', profile: 'cherry' }),
    S('grafito', 'Aluminio negro', 'Anodizado oscuro que refleja la luz de las orillas.', '#3b3f45', '#eef1f4', '#ff2f5a #ff8a1f #7a2bff', { mat: 'metal', profile: 'cherry' }),
    S('laton', 'Latón', 'Dorado de instrumento musical.', '#d8a845', '#3a2608', '#ffb02a #ffe0a0 #ff8000', { mat: 'metal', profile: 'cherry', effect: 'breathe' }),
    S('cobre', 'Cobre', 'Rojizo, con flechas de latón.', '#c87a55', '#2f150a', '#ff7a3a #ffc09a #ff4a1a', { mat: 'metal', profile: 'cherry', keys: ARROWS('#d8a845') }),
    S('nogal', 'Nogal', 'Madera oscura, con la veta a la vista.', '#6b4630 #553524', '#f3dfc4', '#ffb060 #ffd9a8 #ff8a3a', { mat: 'madera', profile: 'xda', legends: 'centro', effect: 'still' }),
    S('arce', 'Arce', 'Madera clara con acentos de nogal.', '#d9b485 #cda371 #6b4630', '#4a2f1c #4a2f1c #f3dfc4', '#ffc98a #ffffff #ffa850', { mat: 'madera', profile: 'xda', legends: 'centro', effect: 'still' }),
  ] },
];

export const GROUPS = GROUPS_RAW.map((g) => ({ id: g.id, name: g.name, sets: g.sets.map((s): KeycapSet => ({ ...s, group: g.id })) }));
export const SETS: KeycapSet[] = GROUPS.flatMap((g) => g.sets);
export const byId = (id: string) => SETS.find((s) => s.id === id);
