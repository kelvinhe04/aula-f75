import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import { KEYS, BY_ID, ROWS, mm, type Key } from './keys';
import { Lights, type LightSetup } from './rgb';
import { capMaterial, capUniforms, fieldLit, instancedLed, shared } from './materials';
import { drawLegends, keyColor, legendTexture } from './legends';
import { CAP_INDEX, capShape, frontY } from './caps';
import { labelTexture, pcbTexture, portsTexture } from './decals';
import { MATERIALS, type KeycapSet, type Profile } from '../data/sets';

const { smoothstep, clamp, lerp } = THREE.MathUtils;
const TRAVEL = mm(3.6);

/** Inclinación real de la carcasa: 17 mm al frente, 30.5 mm atrás en 143.2 mm. */
export const TILT = Math.atan((30.5 - 17) / 143.2);
export const DESK_Y = -mm(21.3);
const FEET = [['foot_l', -1], ['foot_r', 1], ['footpad_l', -1], ['footpad_r', 1]] as const;

/**
 * Capas del despiece, de arriba hacia abajo. `at` es la altura final en unidades
 * de tecla y `from` el momento (0 a 1) en que empieza a separarse. El orden de
 * salida importa: arriba sale primero la de más arriba y abajo la de más abajo,
 * así ninguna pieza atraviesa a otra.
 */
export const LAYERS = [
  { id: 'caps', parts: [], at: 5.0, from: 0, name: 'Keycaps', note: '' },
  { id: 'switches', parts: [], at: 3.55, from: 0.16, name: 'Switches', note: 'LEOBOG Reaper, 80 lineales' },
  { id: 'frame', parts: ['case_top', 'lightbar', 'knob', 'knob_cap', 'knob_base'], at: 2.35, from: 0.27, name: 'Marco', note: 'Con la barra de luz y la perilla' },
  { id: 'plate', parts: ['plate', 'gaskets'], at: 1.45, from: 0.32, name: 'Placa', note: 'Cuelga de hojas de resorte' },
  { id: 'poron', parts: ['foam_plate'], at: 0.85, from: 0.36, name: 'Poron', note: 'Apaga el eco entre placa y PCB' },
  { id: 'ixpe', parts: ['ixpe'], at: 0.3, from: 0.4, name: 'IXPE', note: 'Almohadilla bajo cada switch' },
  { id: 'pet', parts: ['pet'], at: -0.25, from: 0.42, name: 'PET', note: 'Una lámina que aclara el golpe' },
  { id: 'pcb', parts: ['pcb', 'pcb_chips', 'sockets'], at: -0.85, from: 0.39, name: 'PCB', note: '1.2 mm, hot-swap, ranurado' },
  { id: 'poron2', parts: ['foam_bottom'], at: -1.45, from: 0.36, name: 'Poron', note: 'Segunda capa, bajo el PCB' },
  { id: 'silicone', parts: ['silicone'], at: -2.05, from: 0.33, name: 'Silicona', note: 'Quita el sonido hueco' },
  { id: 'battery', parts: ['battery'], at: -2.8, from: 0.3, name: 'Batería', note: '4000 mAh' },
  { id: 'case', parts: ['case_bottom', 'ports_panel', 'ports_inner', 'ports_metal', 'ports_toggle', 'foot_l', 'foot_r', 'footpad_l', 'footpad_r', 'rubber', 'label'], at: -3.65, from: 0.27, name: 'Base', note: 'Cuña de 17 a 30 mm' },
] as const;

const ease = (t: number) => { t = clamp(t, 0, 1); return t * t * (3 - 2 * t); };
const layerEase = (e: number, from: number) => ease((e - from * 0.8) / 0.56);
/** Retraso por tecla: las de la orilla salen primero y dejan sitio a las del centro. */
const keyDelay = (cx: number, cz: number) => Math.max(0, 0.082 - Math.hypot(cx / 8, cz / 4) * 0.07);

export interface KeyboardState { explode: number; part: number; feet: number; glow: number; hs: number; hsOpen: number; hsPress: number }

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
  /** Cuánto baña la luz del teclado a sus propias teclas: sobre lo opaco y el metal deja manchas. */
  wash = 1;
  /** Separación extra entre capas: en pantallas verticales sobra altura. */
  stretch = 1;

  private parts: Record<string, THREE.Mesh> = {};
  private capMeshes: { mesh: THREE.InstancedMesh; keys: number[]; w: number; row: number; made: boolean }[] = [];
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
  private swap: { t: number; old: KeycapSet } | null = null;
  private redraw = 0;
  private shapes = new Map<string, ReturnType<typeof capShape>>();
  private o = new THREE.Object3D();
  private pivot = new THREE.Vector3();

  constructor(first: KeycapSet, light: LightSetup, private quality: { transmissive: boolean; legendPx: number; aniso: number }) {
    this.lights = new Lights(light);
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
    this.applySet(this.set, 0); this.applyShape(this.set.profile, 0); this.applyShape(this.set.profile, 1); this.repaint();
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
    const pw = mm(69), ph = mm(15), px = -mm(82), py = mm(4.8 - 16.2);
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
      ports_panel: std({ color: 0xffffff, map: portsTexture(this.quality.aniso), roughness: 0.58 }), ports_metal: std({ color: 0xa09a8e, metalness: 1, roughness: 0.3 }),
      ports_inner: std({ color: 0x060708, roughness: 0.5, envMapIntensity: 0.35 }),
      ports_toggle: std({ color: 0x15171a, roughness: 0.34 }), foot: std({ color: 0x3b3e43, roughness: 0.42, metalness: 0.15 }), footpad: std({ color: 0x08090a, roughness: 0.9 }), rubber: std({ color: 0x0d0e10, roughness: 0.95 }),
      label: std({ color: 0xffffff, map: labelTexture(this.quality.aniso), roughness: 0.36, metalness: 0.75 }),
    };
    for (const layer of LAYERS) for (const id of layer.parts) {
      const mesh = new THREE.Mesh(geo[id], mats[/^foot/.test(id) ? id.slice(0, -2) : id]);
      this.parts[id] = mesh; this.root.add(mesh);
    }
    // bisagra de las patas: el eje de giro va en el borde de atrás
    const fz = -(-mm(1) + mm(143.2) / 2 - mm(16)), fy = mm(4.8) - (mm(17) + mm(13.5) * ((mm(143.2) - mm(16)) / mm(143.2))) + mm(0.4);
    for (const [id, s] of FEET) {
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

    // keycaps: una malla instanciada por forma (fila y ancho), con dos ranuras de geometría
    const mat = capMaterial(this.cap, this.quality.transmissive);
    // el núcleo del Esc es blanco lechoso: reparte la luz de su LED en vez de dejar ver el switch
    const milk = instancedLed(new THREE.MeshPhysicalMaterial({ color: 0xccd4d0, roughness: 0.55, transmission: this.quality.transmissive ? 0.5 : 0, thickness: 0.5, ior: 1.4 }),
      'vec3 dv = vLoc - vec3(0., .42, .3); float near = exp(-dot(dv, dv) * 7.); led *= min(1., uGlow); totalEmissiveRadiance += led * (.3 + near * 1.5) + vec3(dot(led, vec3(.33))) * near * near * .7;');
    const groups = new Map<string, number[]>();
    for (const k of KEYS) { const id = k.id === 'esc' ? 'esc' : `${k.row}_${k.w}`; groups.set(id, [...(groups.get(id) ?? []), k.i]); }
    groups.set('esc_core', [BY_ID.get('esc')!]);
    for (const [id, keys] of groups) {
      const made = id !== 'esc_core', n = keys.length, { w, row } = KEYS[keys[0]]; let g: THREE.BufferGeometry;
      if (made) {
        const v = capShape(w, row, 'oem').pos.length; g = new THREE.BufferGeometry(); g.setIndex(CAP_INDEX);
        for (const name of ['position', 'normal', 'aPosB', 'aNrmB']) g.setAttribute(name, new THREE.BufferAttribute(new Float32Array(v), 3));
      } else { g = geo.esc_core; g.setAttribute('aPosB', g.attributes.position); g.setAttribute('aNrmB', g.attributes.normal); }
      const mesh = new THREE.InstancedMesh(g, made ? mat : milk, n);
      for (const [name, size] of [['aLed', 3], ['aKey', 3], ['aTopC', 3], ['aSideC', 3], ['aSet', 1]] as const)
        g.setAttribute(name, new THREE.InstancedBufferAttribute(new Float32Array(n * size), size).setUsage(THREE.DynamicDrawUsage));
      keys.forEach((k, j) => g.attributes.aKey.setXYZ(j, KEYS[k].cx, KEYS[k].cz, KEYS[k].w));
      mesh.frustumCulled = false; mesh.name = id; mesh.renderOrder = 5 - row; // de adelante hacia atrás: menos píxeles repetidos
      mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
      this.capMeshes.push({ mesh, keys, w, row, made }); this.pickables.push(mesh); this.root.add(mesh);
    }
    this.parts.esc_metal = new THREE.Mesh(geo.esc_metal, fieldLit(std({ color: 0xf1f0ec, metalness: 1, roughness: 0.27 }), 'totalEmissiveRadiance += field * .10 * (1. - abs(vNrm.y)) * uAttach;'));
    this.root.add(this.parts.esc_metal);

    Object.assign((this.parts.esc_metal.material as THREE.Material).userData, { night: 0.32, day: 1.4 });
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
    this.drawSet(set, slot);
    const m = MATERIALS[set.mat], c = this.cap, f = slot ? 'y' : 'x';
    c.uTop.value[f] = m.top; c.uSide.value[f] = m.side; c.uRough.value[f] = m.rough; c.uShardK.value[f] = m.shard;
    c.uMetal.value[f] = m.metal; c.uGrain.value[f] = m.grain; c.uShine.value[f] = set.shine; c.uFront.value[f] = set.legends === 'frente' ? frontY(set.profile) : 0;
  }
  private drawSet(set: KeycapSet, slot: number) {
    const c = drawLegends(set, this.quality.legendPx, this.canvases[slot]); this.canvases[slot] = c;
    const u = slot ? this.cap.uLegB : this.cap.uLegA;
    u.value.dispose(); u.value = legendTexture(c, this.quality.aniso); u.value.premultiplyAlpha = true;
  }
  /** Pone una forma de keycap en la ranura A o B de todas las mallas. */
  private applyShape(profile: Profile, slot: number) {
    for (const { mesh, w, row, made } of this.capMeshes) {
      if (!made) continue;
      const id = `${profile}_${row}_${w}`, a = mesh.geometry.attributes; let s = this.shapes.get(id); if (!s) this.shapes.set(id, (s = capShape(w, row, profile)));
      const p = (slot ? a.aPosB : a.position) as THREE.BufferAttribute, n = (slot ? a.aNrmB : a.normal) as THREE.BufferAttribute;
      p.set(s.pos); n.set(s.nrm); p.needsUpdate = n.needsUpdate = true;
      if (!slot) mesh.geometry.computeBoundingSphere();
    }
  }

  /** Color y ranura de una tecla; `k` va de 0 (juego anterior) a 1 (juego puesto). */
  private paint(m: number, j: number, k = 1, old = this.set) {
    const { mesh, keys } = this.capMeshes[m], key = KEYS[keys[j]], a = mesh.geometry.attributes;
    const top = new THREE.Color(keyColor(this.set, key)), side = new THREE.Color(this.set.side ?? top);
    if (k < 1) { const t = new THREE.Color(keyColor(old, key)); side.lerp(new THREE.Color(old.side ?? t), 1 - k); top.lerp(t, 1 - k); }
    a.aTopC.setXYZ(j, top.r, top.g, top.b); a.aSideC.setXYZ(j, side.r, side.g, side.b); a.aSet.setX(j, this.slot ? k : 1 - k);
    a.aTopC.needsUpdate = a.aSideC.needsUpdate = a.aSet.needsUpdate = true;
  }
  private repaint() { this.capMeshes.forEach(({ keys }, m) => keys.forEach((_, j) => this.paint(m, j))); }

  /** Cambia las keycaps: cada una salta, gira y cae convertida en la nueva. */
  change(set: KeycapSet) {
    if (this.swap) this.finishSwap();
    const old = this.set; this.slot = 1 - this.slot; this.set = set; this.swap = { t: 0, old };
    this.applySet(set, this.slot); this.applyShape(set.profile, this.slot);
  }
  /** Retoque en el sitio (colores, letras): se ve al instante y sin animación. */
  tweak(set: KeycapSet, legends: boolean) {
    if (this.swap) this.finishSwap();
    this.set = set; this.repaint(); if (legends) this.redraw = 0.09;
  }
  private finishSwap() { this.swap = null; this.repaint(); this.applyShape(this.set.profile, 1 - this.slot); }

  relight(light: LightSetup) { this.lights.set(light); }

  down(i: number, t: number) { if (this.target[i] === 1) return false; this.target[i] = 1; this.lights.pulse(i, t); return true; }
  up(i: number) { this.target[i] = 0; }
  releaseAll() { this.target.fill(0); }

  /** Contorno de una keycap en coordenadas del teclado: las cuatro esquinas de su cara, en orden, y las cuatro de su base. */
  outline(i: number, out: THREE.Vector3[]) {
    const k = KEYS[i], y = this.capHeight(k), x = k.w / 2, z = 0.5;
    const c = this.capMeshes.find((m) => m.keys.includes(i))!; c.mesh.getMatrixAt(c.keys.indexOf(i), this.o.matrix);
    if (k.id === 'esc' && this.parts.esc_metal.visible) this.o.matrix.copy(this.parts.esc_metal.matrix);
    [[-1, -1], [1, -1], [1, 1], [-1, 1]].forEach(([a, b], n) => {
      out[n].set(a * (x - mm(1.9)), y, b * (z - mm(1.7)) - mm(0.5)).applyMatrix4(this.o.matrix);
      out[n + 4].set(a * (x - mm(0.5)), 0, b * (z - mm(0.5))).applyMatrix4(this.o.matrix);
    });
  }
  private heights = new Map<string, number>();
  private capHeight(k: Key) {
    const id = `${this.set.profile}_${k.row}_${k.w}`; let h = this.heights.get(id);
    if (h === undefined) { h = 0; const p = this.shapes.get(id)?.pos; if (p) for (let n = 1; n < p.length; n += 3) h = Math.max(h, p[n]); this.heights.set(id, h ||= mm(9)); }
    return h;
  }

  layerY(id: string, explode: number) { const l = LAYERS.find((x) => x.id === id)!; return l.at * this.stretch * layerEase(explode, l.from); }

  update(s: KeyboardState, t: number, dt: number, boot: number, still = false) {
    this.lights.update(t, dt, boot, still); this.ledAttr.needsUpdate = true;
    if (this.redraw > 0 && (this.redraw -= dt) <= 0) this.drawSet(this.set, this.slot);
    const look = MATERIALS[this.set.mat], soft = 1 - Math.exp(-dt * 2.5);
    this.dim += (look.dim - this.dim) * soft; this.wash += ((look.metal ? 0 : look.top || look.dim < 0.5 ? 1 : 0.14) - this.wash) * soft;
    shared.uGlow.value = s.glow; shared.uAttach.value = 1 - 0.92 * layerEase(s.explode, 0.25);

    for (const l of LAYERS) { const y = l.at * this.stretch * layerEase(s.explode, l.from); for (const id of l.parts) this.parts[id].position.y = (this.parts[id].userData.pivot?.y ?? 0) + y; }
    const knobLift = 0.75 * layerEase(s.explode, 0.3);
    this.parts.knob.position.y += knobLift; this.parts.knob_cap.position.y += knobLift * 1.25;
    // al abrirse, la pata se hunde en su hueco lo justo para que la punta apoye en la mesa
    const turn = s.feet * 1.95, { y: py, z: pz } = this.parts.foot_l.userData.pivot, tip = [mm(3.5), mm(25.6)], phi = this.root.rotation.x;
    const ty = py + tip[0] * Math.cos(turn) - tip[1] * Math.sin(turn), tz = pz + tip[0] * Math.sin(turn) + tip[1] * Math.cos(turn);
    const sink = s.feet > 0 ? Math.max(0, DESK_Y - this.root.position.y - ty * Math.cos(phi) + tz * Math.sin(phi)) / Math.cos(phi) : 0;
    for (const [id] of FEET) { this.parts[id].rotation.x = turn; this.parts[id].position.y += sink; }
    const bar = this.parts.lightbar.material as THREE.MeshStandardMaterial; bar.emissive.copy(this.lights.bar); bar.emissiveIntensity = 1.5 * s.glow * boot;

    if (this.swap) { this.swap.t += dt; if (this.swap.t > 1.8) this.finishSwap(); }
    const capY = LAYERS[0], swY = LAYERS[1], o = this.o;
    for (const k of KEYS) this.press[k.i] += (this.target[k.i] - this.press[k.i]) * (1 - Math.exp(-dt * (this.target[k.i] ? 55 : 22)));

    // switches y LED
    const pcbY = LAYERS[7].at * this.stretch * layerEase(s.explode, LAYERS[7].from);
    for (const k of KEYS) {
      const y = swY.at * this.stretch * layerEase(s.explode - keyDelay(k.cx, k.cz), swY.from);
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
    const c = this.lights.colors, metal = this.parts.esc_metal, swap = this.swap, home = KEYS[BY_ID.get('h')!]; let metalOn = this.set.metalEsc;
    this.capMeshes.forEach(({ mesh, keys }, m) => {
      const led = mesh.geometry.attributes.aLed;
      keys.forEach((i, j) => {
        const k = KEYS[i], r = this.rnd[i], late = s.explode - keyDelay(k.cx, k.cz);
        const e = layerEase(late, capY.from), air = Math.sin(Math.PI * e);
        // aire que ya hay entre la keycap y su switch: sin él, ni se inclina ni se mueve de lado
        const gap = (capY.at * e - swY.at * layerEase(late, swY.from)) * this.stretch, loose = air * smoothstep(gap, 0.45, 1.25);
        let y = capY.at * this.stretch * e + loose * (0.4 + r.y * 0.4) - this.press[i] * TRAVEL, flip = 0, lift = e * 4;
        // en el vuelo se abren un poco para girar sin tocarse
        let x = k.cx * (1 + loose * 0.4), z = k.cz * (1 + loose * 0.5);
        const turn = 1 / Math.max(1, k.w * 0.85), rot = o.rotation.set(r.x * loose * 0.42, r.y * loose * 0.18 * turn, r.z * loose * 0.42 * turn * turn);
        if (s.part > 0) {
          // antes de que suba el switch, la capa se abre a su alrededor y su keycap se quita de en medio
          const dx = k.cx - home.cx, dz = k.cz - home.cz, d = Math.hypot(dx, dz), q = ease(s.part / 0.8);
          if (d < 0.01) { y += 1.9 * ease(s.part / 0.55); z -= 3.1 * ease((s.part - 0.35) / 0.65); rot.x -= 0.9 * ease((s.part - 0.3) / 0.7); }
          else { const f = (q * (1.05 - d * 0.03)) / d; x += dx * f; z += dz * f; }
        }
        if (swap) {
          const p = clamp((swap.t - ((k.cx + 8) / 16) * 0.75 - Math.abs(k.cz) * 0.03) / 0.8, 0, 1), h = Math.sin(Math.PI * p);
          y += h * 1.8; lift += h * 1.2; z *= 1 + h * 0.24; flip = (p < 0.5 ? 2 * p * p : 1 - 2 * (1 - p) * (1 - p)) * Math.PI * 2; rot.x += flip;
          this.paint(m, j, smoothstep(p, 0.34, 0.66), swap.old);
        }
        o.position.set(x, y, z); o.scale.setScalar(1);
        if (k.id === 'esc') {
          // el Esc de metal y el normal comparten sitio: solo se ve uno
          metalOn = swap && flip < Math.PI ? swap.old.metalEsc : this.set.metalEsc;
          const isCore = mesh.name === 'esc_core'; if (isCore !== metalOn) o.scale.setScalar(0);
        }
        // giran sobre su centro, no sobre la base
        if (rot.x || rot.y || rot.z) { const cy = mm(11), off = this.pivot.set(0, cy, 0).applyEuler(rot); o.position.y += cy - off.y; o.position.z -= off.z; o.position.x -= off.x; }
        if (k.id === 'esc') { metal.position.copy(o.position); metal.rotation.copy(rot); }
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
    // se abre en el orden real: la carcasa de arriba primero, luego el vástago y el resorte
    p.hs_top.position.y = p.hs_diffuser.position.y = 1.08 * e(0, 0.62); p.hs_diffuser.position.z = 0.32 * e(0.45, 0.95);
    p.hs_stem.position.y = 0.52 * e(0.08, 0.7) - press; p.hs_spring.position.y = lerp(0, 0.06, e(0.3, 1));
    // la lámina sube hasta librar la pared y solo entonces sale
    p.hs_leaf.position.y = 0.4 * e(0.12, 0.5); p.hs_leaf.position.z = -0.46 * e(0.5, 0.98);
    p.hs_bottom.position.y = p.hs_pins.position.y = -0.34 * e(0.1, 0.7);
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
