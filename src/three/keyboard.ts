import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import { KEYS, BY_ID, ROWS, isMod, mm } from './keys';
import { Lights } from './rgb';
import { capMaterial, capUniforms, fieldLit, instancedLed, shared } from './materials';
import { drawLegends, legendTexture } from './legends';
import { labelTexture, pcbTexture, portsTexture } from './decals';
import type { KeycapSet } from '../data/sets';

const { smoothstep, clamp, lerp } = THREE.MathUtils;
const TRAVEL = mm(3.6);

/** Inclinación real de la carcasa: 17 mm al frente, 30.5 mm atrás en 143.2 mm. */
export const TILT = Math.atan((30.5 - 17) / 143.2);
export const DESK_Y = -mm(21.3);

/**
 * Capas del despiece, de arriba hacia abajo. `at` es la altura final en unidades
 * de tecla y `from` el momento (0 a 1) en que empieza a separarse.
 */
export const LAYERS = [
  { id: 'caps', parts: [], at: 5.0, from: 0, name: 'Keycaps', note: 'Policarbonato craquelado' },
  { id: 'switches', parts: [], at: 3.55, from: 0.1, name: 'Switches', note: 'LEOBOG Reaper, 80 lineales' },
  { id: 'frame', parts: ['case_top', 'lightbar', 'knob', 'knob_cap', 'knob_base'], at: 2.35, from: 0.18, name: 'Marco', note: 'Con la barra de luz y la perilla' },
  { id: 'plate', parts: ['plate', 'gaskets'], at: 1.45, from: 0.25, name: 'Placa', note: 'Cuelga de hojas de resorte' },
  { id: 'poron', parts: ['foam_plate'], at: 0.85, from: 0.3, name: 'Poron', note: 'Apaga el eco entre placa y PCB' },
  { id: 'ixpe', parts: ['ixpe'], at: 0.3, from: 0.34, name: 'IXPE', note: 'Almohadilla bajo cada switch' },
  { id: 'pet', parts: ['pet'], at: -0.25, from: 0.36, name: 'PET', note: 'Una lámina que aclara el golpe' },
  { id: 'pcb', parts: ['pcb', 'pcb_chips', 'sockets'], at: -0.85, from: 0.38, name: 'PCB', note: '1.2 mm, hot-swap, ranurado' },
  { id: 'poron2', parts: ['foam_bottom'], at: -1.45, from: 0.42, name: 'Poron', note: 'Segunda capa, bajo el PCB' },
  { id: 'silicone', parts: ['silicone'], at: -2.05, from: 0.46, name: 'Silicona', note: 'Quita el sonido hueco' },
  { id: 'battery', parts: ['battery'], at: -2.8, from: 0.5, name: 'Batería', note: '4000 mAh' },
  { id: 'case', parts: ['case_bottom', 'ports_panel', 'ports_metal', 'ports_toggle', 'foot_l', 'foot_r', 'rubber', 'label'], at: -3.65, from: 0.54, name: 'Base', note: 'Cuña de 17 a 30 mm' },
] as const;

const layerEase = (e: number, from: number) => { const t = clamp((e - from * 0.8) / 0.56, 0, 1); return t * t * (3 - 2 * t); };

export interface KeyboardState { explode: number; feet: number; glow: number; hs: number; hsOpen: number; hsPress: number }

export class Keyboard {
  readonly root = new THREE.Group();
  /** Switch grande que se abre en su propio capítulo. */
  readonly hero = new THREE.Group();
  readonly lights: Lights;
  readonly pickables: THREE.InstancedMesh[] = [];
  readonly metals: THREE.MeshStandardMaterial[] = [];
  set!: KeycapSet;
  /** Penumbra que pide el juego puesto, con transición. */
  dim = 0;
  /** Separación extra entre capas: en pantallas verticales sobra altura. */
  stretch = 1;

  private parts: Record<string, THREE.Mesh> = {};
  private capMeshes: { mesh: THREE.InstancedMesh; keys: number[] }[] = [];
  private switchMeshes: THREE.InstancedMesh[] = [];
  private stem!: THREE.InstancedMesh;
  private ledMesh!: THREE.InstancedMesh;
  private ledAttr: THREE.InstancedBufferAttribute;
  private cap = capUniforms(new THREE.DataTexture(new Uint8Array(4), 1, 1));
  private canvases: [HTMLCanvasElement?, HTMLCanvasElement?] = [];
  private slot = 0;
  private press = new Float32Array(KEYS.length);
  private target = new Float32Array(KEYS.length);
  private rnd = KEYS.map((_, i) => { const f = (n: number) => { const s = Math.sin((i + 1) * n) * 43758.5453; return (s - Math.floor(s)) * 2 - 1; }; return new THREE.Vector3(f(12.9), f(78.2), f(37.7)); });
  private swap: { t: number; set: KeycapSet; done: Uint8Array } | null = null;
  private o = new THREE.Object3D();

  constructor(first: KeycapSet, private quality: { transmissive: boolean; legendPx: number; aniso: number }) {
    this.lights = new Lights(first.palette, first.effect);
    shared.uField.value = this.lights.field;
    this.ledAttr = new THREE.InstancedBufferAttribute(this.lights.colors, 3).setUsage(THREE.DynamicDrawUsage);
    this.set = first;
  }

  async load(url: string, fonts: Promise<unknown>, onProgress: (f: number) => void) {
    const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);
    const gltf = await loader.loadAsync(url, (e) => onProgress(e.total ? e.loaded / e.total : 0));
    await fonts;
    gltf.scene.updateMatrixWorld(true);
    const geo: Record<string, THREE.BufferGeometry> = {};
    gltf.scene.traverse((n) => { if ((n as THREE.Mesh).isMesh) { const m = n as THREE.Mesh; geo[m.name || m.parent!.name] = bake(m); } });
    this.build(geo);
    this.applySet(this.set, 0);
  }

  private build(geo: Record<string, THREE.BufferGeometry>) {
    const std = (p: THREE.MeshStandardMaterialParameters) => new THREE.MeshStandardMaterial(p);
    const black = { color: 0x14161a, roughness: 0.52, metalness: 0.05 };
    const planar = (g: THREE.BufferGeometry, f: (x: number, y: number, z: number) => [number, number]) => {
      const p = g.attributes.position, uv = new Float32Array(p.count * 2);
      for (let i = 0; i < p.count; i++) { const [u, v] = f(p.getX(i), p.getY(i), p.getZ(i)); uv[i * 2] = u; uv[i * 2 + 1] = v; }
      g.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
    };
    // rótulos: puertos (visto desde atrás), etiqueta de la base y serigrafía del PCB
    const pw = mm(69), ph = mm(15.5), px = -mm(82), py = mm(4.8 - 14.6);
    planar(geo.ports_panel, (x, y) => [(px + pw / 2 - x) / pw, (y - py + ph / 2) / ph]);
    planar(geo.label, (x, _y, z) => [(x + mm(42.5)) / mm(85), (z - mm(1) - mm(1) + mm(21.5)) / mm(43)]);
    planar(geo.pcb, (x, _y, z) => [x / 17 + 0.5, z / 7.6 + 0.5]);

    const wall = 'float w = 1. - abs(vNrm.y); totalEmissiveRadiance += field * (w * smoothstep(.36, .0, vLoc.y) * .55 + .018) * uAttach;';
    const mats: Record<string, THREE.Material> = {
      case_bottom: std(black),
      case_top: fieldLit(std({ ...black, color: 0x15171b }), wall),
      lightbar: std({ color: 0xffffff, emissive: 0xeaf4ff, emissiveIntensity: 1, roughness: 0.4 }),
      knob: fieldLit(std({ color: 0xaeb4ba, metalness: 1, roughness: 0.3 }), 'totalEmissiveRadiance += field * (1. - abs(vNrm.y)) * smoothstep(1.1, .35, vLoc.y) * .22 * uAttach;'),
      knob_cap: std({ color: 0x17191d, roughness: 0.42, metalness: 0.3 }), knob_base: std(black),
      plate: fieldLit(std({ color: 0xe9e6da, roughness: 0.55 }), 'totalEmissiveRadiance += field * field * .34 * uAttach + field * .1 * uAttach;'),
      gaskets: std({ color: 0x3a3d44, roughness: 0.8 }),
      foam_plate: std({ color: 0x1b1c20, roughness: 0.98 }), ixpe: std({ color: 0xf2f2ee, roughness: 0.9 }),
      pet: new THREE.MeshPhysicalMaterial({ color: 0xcfe6ef, roughness: 0.08, transparent: true, opacity: 0.32, clearcoat: 1 }),
      pcb: std({ color: 0xffffff, map: pcbTexture(this.quality.aniso), roughness: 0.42, metalness: 0.15 }),
      pcb_chips: std({ color: 0x0c0d0f, roughness: 0.35 }), sockets: std({ color: 0x23262b, roughness: 0.5 }),
      foam_bottom: std({ color: 0x1d1e23, roughness: 0.98 }), silicone: std({ color: 0x70767c, roughness: 0.7 }),
      battery: std({ color: 0x2559c7, roughness: 0.38, metalness: 0.2 }),
      ports_panel: std({ color: 0xffffff, map: portsTexture(this.quality.aniso), roughness: 0.35 }), ports_metal: std({ color: 0xa6abb1, metalness: 1, roughness: 0.32 }),
      ports_toggle: std({ color: 0x24272c, roughness: 0.4 }), foot: std({ color: 0x1b1e23, roughness: 0.6 }), rubber: std({ color: 0x0d0e10, roughness: 0.95 }),
      label: std({ color: 0xffffff, map: labelTexture(this.quality.aniso), roughness: 0.36, metalness: 0.75 }),
    };
    for (const layer of LAYERS) for (const id of layer.parts) {
      const mesh = new THREE.Mesh(geo[id], mats[id.startsWith('foot_l') || id.startsWith('foot_r') ? 'foot' : id]);
      this.parts[id] = mesh; this.root.add(mesh);
    }
    // bisagra de las patas: el eje de giro va en el borde de atrás
    const fz = -(-mm(1) + mm(143.2) / 2 - mm(14)), fy = mm(4.8) - (mm(17) + mm(13.5) * ((mm(143.2) - mm(14)) / mm(143.2))) + mm(0.4);
    for (const [id, s] of [['foot_l', -1], ['foot_r', 1]] as const) {
      const pivot = new THREE.Vector3(s * mm(118), fy, fz);
      this.parts[id].geometry.translate(-pivot.x, -pivot.y, -pivot.z); this.parts[id].userData.pivot = pivot; this.parts[id].position.copy(pivot);
    }

    // switches
    const inst = (g: THREE.BufferGeometry, m: THREE.Material) => {
      const im = new THREE.InstancedMesh(g, m, KEYS.length);
      im.geometry.setAttribute('aLed', this.ledAttr); im.frustumCulled = false; im.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
      this.root.add(im); return im;
    };
    const cream = { color: 0xd9d2c2, roughness: 0.5 }, lime = { color: 0x9fdc3c, roughness: 0.36 };
    const housing = 'totalEmissiveRadiance += led * .3 * exp(-length(vLoc - vec3(0., .1, .3)) * 3.);';
    this.switchMeshes = [
      inst(geo.sw_bottom, instancedLed(std(cream), housing)), inst(geo.sw_top, instancedLed(std(cream), housing)),
      inst(geo.sw_diffuser, instancedLed(std({ color: 0xf4fbff, roughness: 0.2 }), 'totalEmissiveRadiance += led * 1.6;')), inst(geo.sw_pins, std({ color: 0xc98a4b, metalness: 1, roughness: 0.35 })),
    ];
    this.stem = inst(geo.sw_stem, instancedLed(std(lime), 'totalEmissiveRadiance += led * .16;'));
    this.ledMesh = inst(geo.led, instancedLed(std({ color: 0xffffff, roughness: 0.3 }), 'totalEmissiveRadiance += led * 3.2;'));

    // keycaps: una malla instanciada por forma (fila y ancho)
    const mat = capMaterial(this.cap, this.quality.transmissive);
    const groups = new Map<string, number[]>();
    for (const k of KEYS) { const id = k.id === 'esc' ? 'cap_r0_100' : `cap_r${k.row}_${Math.floor(k.w * 100)}`; groups.set(id, [...(groups.get(id) ?? []), k.i]); }
    groups.set('esc_core', [BY_ID.get('esc')!]);
    for (const [id, keys] of groups) {
      const g = geo[id], n = keys.length, mesh = new THREE.InstancedMesh(g, mat, n);
      for (const [name, size] of [['aLed', 3], ['aKey', 3], ['aTopC', 3], ['aSideC', 3], ['aSet', 1]] as const)
        g.setAttribute(name, new THREE.InstancedBufferAttribute(new Float32Array(n * size), size).setUsage(THREE.DynamicDrawUsage));
      keys.forEach((k, j) => g.attributes.aKey.setXYZ(j, KEYS[k].cx, KEYS[k].cz, KEYS[k].w));
      mesh.frustumCulled = false; mesh.name = id; mesh.renderOrder = 5 - KEYS[keys[0]].row; // de adelante hacia atrás: menos píxeles repetidos
      mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
      this.capMeshes.push({ mesh, keys }); this.pickables.push(mesh); this.root.add(mesh);
    }
    this.parts.esc_metal = new THREE.Mesh(geo.esc_metal, fieldLit(std({ color: 0xdfe5ea, metalness: 1, roughness: 0.13 }), 'totalEmissiveRadiance += field * .10 * (1. - abs(vNrm.y)) * uAttach;'));
    this.root.add(this.parts.esc_metal);

    this.metals.push(this.parts.esc_metal.material as THREE.MeshStandardMaterial, mats.knob as THREE.MeshStandardMaterial, mats.knob_cap as THREE.MeshStandardMaterial);

    // switch protagonista
    const H = (id: string, m: THREE.Material) => { const o = new THREE.Mesh(geo[id], m); this.parts[id] = o; this.hero.add(o); };
    H('hs_bottom', std(cream)); H('hs_top', std(cream)); H('hs_stem', std(lime));
    H('hs_diffuser', new THREE.MeshPhysicalMaterial({ color: 0xffffff, roughness: 0.12, transparent: true, opacity: 0.55, emissive: 0x9fdc3c, emissiveIntensity: 0, clearcoat: 1 }));
    H('hs_spring', std({ color: 0xd8dde2, metalness: 1, roughness: 0.22 })); H('hs_leaf', std({ color: 0xd9a263, metalness: 0.65, roughness: 0.36 })); H('hs_pins', std({ color: 0xd19a5c, metalness: 0.6, roughness: 0.42 }));
    this.hero.visible = false;
  }

  /** Vuelca un set en la ranura A (0) o B (1) del material. */
  private applySet(set: KeycapSet, slot: number) {
    const c = drawLegends(set, this.quality.legendPx, this.canvases[slot]); this.canvases[slot] = c;
    const u = slot ? this.cap.uLegB : this.cap.uLegA, f = slot ? 'y' : 'x';
    u.value.dispose(); u.value = legendTexture(c, this.quality.aniso); u.value.premultiplyAlpha = true;
    this.cap.uTop.value[f] = set.top; this.cap.uSide.value[f] = set.side; this.cap.uRough.value[f] = set.rough;
    this.cap.uShardK.value[f] = set.shard; this.cap.uShine.value[f] = set.shine;
    if (!this.swap) this.capMeshes.forEach(({ keys }, m) => keys.forEach((_, j) => this.paint(m, j, set, slot)));
  }

  private paint(m: number, j: number, set: KeycapSet, slot: number) {
    const { mesh, keys } = this.capMeshes[m], k = KEYS[keys[j]], a = mesh.geometry.attributes;
    let top = set.base;
    if (set.rows) top = set.rows[k.row];
    else if (set.mods && isMod(k.id)) top = set.mods;
    if (set.accent && (k.id === 'esc' || (k.id === 'enter' && set.id !== 'sakura') || (set.id === 'glaciar' && k.id === 'space'))) top = set.accent;
    const c = new THREE.Color(top), s = new THREE.Color(set.sideColor ?? top);
    a.aTopC.setXYZ(j, c.r, c.g, c.b); a.aSideC.setXYZ(j, s.r, s.g, s.b); a.aSet.setX(j, slot);
    a.aTopC.needsUpdate = a.aSideC.needsUpdate = a.aSet.needsUpdate = true;
  }

  /** Cambia las keycaps: cada una salta, gira y cae convertida en la nueva. */
  change(set: KeycapSet, instant = false) {
    if (this.swap) this.finishSwap();
    if (set.id === this.set.id) return;
    this.slot = 1 - this.slot;
    this.swap = { t: instant ? 99 : 0, set, done: new Uint8Array(KEYS.length) };
    this.applySet(set, this.slot); this.set = set;
  }
  private finishSwap() {
    const s = this.swap!;
    this.capMeshes.forEach(({ keys }, m) => keys.forEach((_, j) => this.paint(m, j, s.set, this.slot)));
    this.swap = null;
  }

  relight(palette: string[], effect: KeycapSet['effect']) { this.lights.set(palette, effect); }

  down(i: number, t: number) { if (this.target[i] === 1) return false; this.target[i] = 1; this.lights.pulse(i, t); return true; }
  up(i: number) { this.target[i] = 0; }
  releaseAll() { this.target.fill(0); }

  layerY(id: string, explode: number) { const l = LAYERS.find((x) => x.id === id)!; return l.at * this.stretch * layerEase(explode, l.from); }

  update(s: KeyboardState, t: number, dt: number, boot: number) {
    this.lights.settleAll(dt); this.lights.update(t, boot); this.ledAttr.needsUpdate = true;
    this.dim += (this.set.dim - this.dim) * (1 - Math.exp(-dt * 2.5));
    shared.uGlow.value = s.glow; shared.uAttach.value = 1 - 0.92 * layerEase(s.explode, 0.25);

    for (const l of LAYERS) { const y = l.at * this.stretch * layerEase(s.explode, l.from); for (const id of l.parts) this.parts[id].position.y = (this.parts[id].userData.pivot?.y ?? 0) + y; }
    const knobLift = 0.75 * layerEase(s.explode, 0.3);
    this.parts.knob.position.y += knobLift; this.parts.knob_cap.position.y += knobLift * 1.25;
    this.parts.foot_l.rotation.x = this.parts.foot_r.rotation.x = s.feet * 1.95;
    (this.parts.lightbar.material as THREE.MeshStandardMaterial).emissiveIntensity = 1.5 * s.glow * boot;

    if (this.swap) { this.swap.t += dt; if (this.swap.t > 1.9) this.finishSwap(); }
    const capY = LAYERS[0], swY = LAYERS[1], o = this.o;
    for (const k of KEYS) this.press[k.i] += (this.target[k.i] - this.press[k.i]) * (1 - Math.exp(-dt * (this.target[k.i] ? 55 : 22)));

    // switches y LED
    const pcbY = LAYERS[7].at * this.stretch * layerEase(s.explode, LAYERS[7].from);
    for (const k of KEYS) {
      const delay = (Math.abs(k.cx) / 8) * 0.1, y = swY.at * this.stretch * layerEase(s.explode - delay * 0.5, swY.from);
      o.rotation.set(0, 0, 0); o.scale.setScalar(1);
      o.position.set(k.cx, y, k.cz); o.updateMatrix();
      if (s.hs > 0 && k.id === 'h') o.matrix.makeScale(0, 0, 0);
      for (const m of this.switchMeshes) m.setMatrixAt(k.i, o.matrix);
      if (!(s.hs > 0 && k.id === 'h')) { o.position.y -= this.press[k.i] * TRAVEL; o.updateMatrix(); }
      this.stem.setMatrixAt(k.i, o.matrix);
      o.position.set(k.cx, pcbY, k.cz); o.updateMatrix(); this.ledMesh.setMatrixAt(k.i, o.matrix);
    }
    for (const m of [...this.switchMeshes, this.stem, this.ledMesh]) m.instanceMatrix.needsUpdate = true;

    // keycaps
    const c = this.lights.colors, metal = this.parts.esc_metal; let metalOn = this.set.metalEsc;
    this.capMeshes.forEach(({ mesh, keys }) => {
      const led = mesh.geometry.attributes.aLed;
      keys.forEach((i, j) => {
        const k = KEYS[i], r = this.rnd[i];
        const delay = Math.hypot(k.cx / 8, k.cz / 4) * 0.14, e = layerEase(s.explode - delay, capY.from), air = Math.sin(Math.PI * e);
        let y = capY.at * this.stretch * e + air * (0.5 + r.y * 0.5) - this.press[i] * TRAVEL, flip = 0, lift = e * 4;
        if (this.swap) {
          const st = this.swap.t - ((k.cx + 8) / 16) * 0.75 - Math.abs(k.cz) * 0.03, p = clamp(st / 0.8, 0, 1);
          const h = Math.sin(Math.PI * p); y += h * 1.7; lift += h * 1.2; flip = (p < 0.5 ? 2 * p * p : 1 - 2 * (1 - p) * (1 - p)) * Math.PI * 2;
          if (p >= 0.5 && !this.swap.done[i]) {
            for (let q = 0; q < this.capMeshes.length; q++) { const jj = this.capMeshes[q].keys.indexOf(i); if (jj >= 0) this.paint(q, jj, this.swap.set, this.slot); }
            this.swap.done[i] = 1;
          }
        }
        o.position.set(k.cx + r.x * air * 0.35, y, k.cz + r.z * air * 0.35);
        o.rotation.set(flip + r.x * air * 0.55, r.y * air * 0.3, r.z * air * 0.55); o.scale.setScalar(1);
        if (k.id === 'esc') {
          // el Esc de metal y el Esc normal comparten sitio: solo se ve uno
          const wantMetal = this.swap ? (this.swap.done[i] ? this.swap.set.metalEsc : !this.swap.set.metalEsc && metal.visible || (metal.visible && !this.swap.done[i])) : this.set.metalEsc;
          metalOn = wantMetal;
          const isCore = mesh.name === 'esc_core'; if (isCore !== wantMetal) o.scale.setScalar(0);
          if (isCore) { metal.position.copy(o.position); metal.rotation.copy(o.rotation); }
        }
        if (flip) { const cy = mm(11), off = new THREE.Vector3(0, cy, 0).applyEuler(o.rotation); o.position.y += cy - off.y; o.position.z -= off.z; o.position.x -= off.x; if (k.id === 'esc') metal.position.copy(o.position); }
        o.updateMatrix(); mesh.setMatrixAt(j, o.matrix);
        const g = Math.exp(-lift * 1.1); led.setXYZ(j, c[i * 3] * g, c[i * 3 + 1] * g, c[i * 3 + 2] * g);
      });
      mesh.instanceMatrix.needsUpdate = led.needsUpdate = true;
    });
    metal.visible = metalOn;

    this.updateHero(s);
  }

  private updateHero(s: KeyboardState) {
    this.hero.visible = s.hs > 0.001; if (!this.hero.visible) return;
    const p = this.parts, o = s.hsOpen, press = s.hsPress * TRAVEL;
    const e = (a: number, b: number) => smoothstep(o, a, b);
    p.hs_top.position.y = 0.52 * e(0.05, 0.6); p.hs_diffuser.position.y = 0.52 * e(0.05, 0.6); p.hs_diffuser.position.z = 0.32 * e(0.35, 0.9);
    p.hs_stem.position.y = 1.06 * e(0, 0.65) - press; p.hs_spring.position.y = lerp(0, 0.06, e(0.3, 1));
    p.hs_leaf.position.z = -0.42 * e(0.35, 0.95); p.hs_leaf.position.y = 0.06 * e(0.35, 0.95);
    p.hs_bottom.position.y = p.hs_pins.position.y = -0.34 * e(0.2, 0.9);
    // el resorte se comprime desde abajo
    const y0 = -mm(3.6), len = mm(5.2), k = 1 - (press / len) * 0.98; p.hs_spring.scale.y = k; p.hs_spring.position.y += y0 * (1 - k) - 0.1 * e(0.2, 0.9);
    const on = smoothstep(s.hsPress * 3.6, 1.7, 1.95);
    (p.hs_diffuser.material as THREE.MeshPhysicalMaterial).emissiveIntensity = on * 2.4;
    p.hs_leaf.rotation.x = -0.05 * (1 - on) * (1 - o);
  }

  /** Posición, en coordenadas del teclado, del switch que se convierte en protagonista. */
  heroHome(explode: number, out: THREE.Vector3) { const k = KEYS[BY_ID.get('h')!]; return out.set(k.cx, this.layerY('switches', explode), k.cz); }

  keyAt(mesh: THREE.Object3D, instance: number) { return this.capMeshes.find((c) => c.mesh === mesh)?.keys[instance] ?? -1; }
  get halfDepth() { return ROWS / 2; }
}

/** Deshace la cuantización del GLB y deja la geometría en unidades de tecla. */
function bake(m: THREE.Mesh) {
  const g = new THREE.BufferGeometry();
  for (const n of ['position', 'normal']) {
    const a = m.geometry.attributes[n], f = new Float32Array(a.count * 3);
    for (let i = 0; i < a.count; i++) { f[i * 3] = a.getX(i); f[i * 3 + 1] = a.getY(i); f[i * 3 + 2] = a.getZ(i); }
    g.setAttribute(n, new THREE.BufferAttribute(f, 3));
  }
  g.setIndex(m.geometry.index); g.applyMatrix4(m.matrixWorld); g.computeBoundingSphere();
  return g;
}
