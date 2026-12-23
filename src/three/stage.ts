import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { deskMaterial } from './materials';
import { DESK_Y, TILT, type Keyboard } from './keyboard';
import type { Shot } from '../story';

const NIGHT = new THREE.Color('#03040a'), DAY = new THREE.Color('#ccd6d5');
const LINE_NIGHT = new THREE.Color('#1c38ff').multiplyScalar(0.42), LINE_DAY = new THREE.Color('#ffffff').multiplyScalar(0.16);
const { lerp, degToRad, clamp } = THREE.MathUtils;

export class Stage {
  readonly renderer: THREE.WebGLRenderer;
  readonly scene = new THREE.Scene();
  readonly camera = new THREE.PerspectiveCamera(28, 1, 0.1, 160);
  /** Giro que añade la persona al arrastrar en el configurador. */
  readonly orbit = { az: 0, el: 0, vaz: 0, vel: 0 };
  private composer: EffectComposer;
  private bloom: UnrealBloomPass;
  private desk: THREE.Mesh<THREE.PlaneGeometry, THREE.ShaderMaterial>;
  private bg = new THREE.Color();
  private key = new THREE.DirectionalLight(0xffffff, 0);
  private rim = new THREE.DirectionalLight(0xbfd4ff, 0);
  private wash: THREE.PointLight[] = [];
  private target = new THREE.Vector3();
  private home = new THREE.Vector3();
  private w = 1; private h = 1; private dpr: number; private slow = 0;

  constructor(canvas: HTMLCanvasElement, private kb: Keyboard, lite: boolean) {
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance', stencil: false });
    this.renderer.toneMapping = THREE.NeutralToneMapping; this.renderer.toneMappingExposure = 1.05;
    this.renderer.transmissionResolutionScale = 0.5;
    this.dpr = Math.min(devicePixelRatio, lite ? 1.5 : 1.75);
    this.scene.background = this.bg; this.scene.environment = studio(this.renderer);
    for (const m of kb.metals) m.envMap = this.scene.environment;

    this.desk = new THREE.Mesh(new THREE.PlaneGeometry(150, 150).rotateX(-Math.PI / 2), deskMaterial());
    this.desk.renderOrder = 1; // al final de lo opaco: no se calcula lo que tapa el teclado
    this.scene.add(this.desk, kb.root, kb.hero);
    kb.root.rotation.order = 'YXZ';

    this.key.position.set(-7, 14, 6); this.rim.position.set(9, 6, -12); this.scene.add(this.key, this.rim);
    if (!lite) {
      this.key.castShadow = true; this.key.shadow.mapSize.set(2048, 2048); this.key.shadow.radius = 5; this.key.shadow.bias = -0.0006; this.key.shadow.normalBias = 0.03;
      Object.assign(this.key.shadow.camera, { left: -11, right: 11, top: 9, bottom: -9, near: 1, far: 40 });
      this.renderer.shadowMap.enabled = true; this.renderer.shadowMap.autoUpdate = false; this.renderer.shadowMap.type = THREE.PCFShadowMap;
      kb.root.traverse((o) => { const m = o as THREE.Mesh; if (m.isMesh) { m.castShadow = m.receiveShadow = !(m.material as THREE.MeshPhysicalMaterial).transparent; } });
      kb.hero.traverse((o) => { o.castShadow = o.receiveShadow = true; });
    }
    for (let i = 0; i < 2; i++) { const p = new THREE.PointLight(0xffffff, 0, 13, 1.6); p.position.set(-4 + i * 8, 2.6, 0.4); kb.root.add(p); this.wash.push(p); }

    const rt = new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType, samples: this.dpr > 1.4 ? 2 : 4 });
    this.composer = new EffectComposer(this.renderer, rt);
    this.composer.addPass(new RenderPass(this.scene, this.camera));
    this.bloom = new UnrealBloomPass(new THREE.Vector2(1, 1), 0.5, 0.65, 0.75);
    this.composer.addPass(this.bloom); this.composer.addPass(new OutputPass());
    this.resize();
  }

  resize() {
    this.w = innerWidth; this.h = this.renderer.domElement.clientHeight || innerHeight;
    this.renderer.setPixelRatio(this.dpr); this.renderer.setSize(this.w, this.h, false);
    this.composer.setPixelRatio(this.dpr); this.composer.setSize(this.w, this.h);
    this.bloom.setSize((this.w * this.dpr) / 2, (this.h * this.dpr) / 2);
    this.camera.aspect = this.w / this.h;
  }

  /** Baja la resolución si el equipo no llega a un ritmo fluido. */
  pace(dt: number) {
    this.slow = dt > 1 / 38 ? this.slow + 1 : Math.max(0, this.slow - 2);
    if (this.slow > 50 && this.dpr > 0.9) { this.dpr = Math.max(0.85, this.dpr * 0.82); this.slow = 0; this.resize(); }
  }

  frame(s: Shot, t: number, dt: number) {
    const { kb } = this, u = this.desk.material.uniforms, room = s.room;
    this.bg.copy(NIGHT).lerp(DAY, room);
    this.scene.environmentIntensity = lerp(0.05 + kb.dim * 0.33, 0.95, room);
    // el metal vive de los reflejos: conserva los suyos cuando el cuarto se apaga
    for (const m of kb.metals) m.envMapIntensity = lerp(m.userData.night ?? 0.4, m.userData.day ?? 0.95, room);
    this.key.intensity = 2.5 * room + kb.dim * 1.35 * (1 - room);
    this.renderer.shadowMap.needsUpdate = this.key.intensity > 0.01; this.rim.intensity = lerp(0.22, 0.9, room);
    this.bloom.strength = lerp(0.42, 0.0, room) * clamp(s.glow, 0, 1); this.bloom.enabled = this.bloom.strength > 0.01;
    this.wash.forEach((p, i) => { kb.lights.zone(-8 + i * 8, i * 8, p.color); p.intensity = 5 * kb.wash * s.glow * (1 - room * 0.75) * (1 - clamp(s.explode * 2, 0, 1)); });

    // teclado
    const feet = s.feet * 0.093;
    kb.root.position.set(0, s.y + feet * 2.95, 0);
    kb.root.rotation.set(TILT + feet + degToRad(s.rx), degToRad(s.ry), degToRad(s.rz));

    // mesa
    this.desk.position.y = DESK_Y - s.explode * 5; this.desk.visible = s.desk > 0.004;
    u.uBg.value.copy(this.bg); u.uLine.value.copy(LINE_NIGHT).lerp(LINE_DAY, room); u.uRoom.value = room; u.uAlpha.value = s.desk;
    u.uLift.value = Math.max(0, s.y) + s.explode * 4; u.uShadow.value = clamp(1 - s.explode * 1.6, 0, 1); u.uTime.value = t; u.uRot.value = degToRad(s.ry);

    // switch protagonista: sale de su sitio y viaja al centro
    if (s.hs > 0) {
      // su punto de partida no cae con el teclado: así el switch sube respecto a lo que lo rodea
      kb.heroHome(s.explode, this.home).applyEuler(kb.root.rotation).add(kb.root.position); this.home.y -= Math.min(0, s.y);
      const k = s.hs * s.hs * (3 - 2 * s.hs);
      kb.hero.position.copy(this.home).lerp(new THREE.Vector3(0, s.hy, 0), k);
      kb.hero.rotation.set(lerp(kb.root.rotation.x, 0, k), lerp(kb.root.rotation.y, degToRad(s.hr), k), 0);
    }

    // cámara
    this.place(this.camera, s, s.dist, this.orbit.az * s.user, this.orbit.el * s.user);
    this.camera.setViewOffset(this.w, this.h, -s.sx * this.w, -s.sy * this.h, this.w, this.h);
    this.composer.render(dt);
  }

  private place(cam: THREE.PerspectiveCamera, s: Shot, dist: number, turn = 0, tip = 0) {
    const portrait = clamp(1.62 / this.camera.aspect, 1, 4), fit = lerp(1, portrait, s.fit);
    const az = degToRad(s.az + turn), el = degToRad(clamp(s.el + tip, -80, 88));
    this.target.set(s.tx, s.ty, s.tz);
    cam.position.set(Math.sin(az) * Math.cos(el), Math.sin(el), Math.cos(az) * Math.cos(el)).multiplyScalar(dist * fit).add(this.target);
    cam.fov = s.fov; cam.lookAt(this.target);
  }

  /** Aleja y centra el plano para que el teclado quepa entre dos alturas de la pantalla (0 arriba, 1 abajo). */
  private probe = new THREE.PerspectiveCamera();
  private corner = new THREE.Vector3();
  fitBetween(s: Shot, top: number, bottom: number) {
    const cam = this.probe, free = Math.max(0.2, bottom - top); let dist = s.dist, lo = 0, hi = 1;
    cam.aspect = this.camera.aspect; cam.near = this.camera.near; cam.far = this.camera.far;
    for (let i = 0; i < 4; i++) {
      this.place(cam, s, dist); cam.updateProjectionMatrix(); cam.updateMatrixWorld(); lo = 9; hi = -9;
      for (let c = 0; c < 8; c++) {
        this.corner.set(c & 1 ? 8.35 : -8.35, c & 2 ? 0.8 : -0.85, c & 4 ? 3.6 : -3.45).applyMatrix4(this.kb.root.matrixWorld).project(cam);
        const y = 0.5 - this.corner.y / 2; lo = Math.min(lo, y); hi = Math.max(hi, y);
      }
      dist = Math.max(s.dist, dist * (hi - lo) / free);
    }
    return { dist, sy: (top + bottom) / 2 - (lo + hi) / 2 };
  }

  /** Coordenadas de pantalla de un punto del teclado. */
  project(p: THREE.Vector3, local = true) {
    if (local) this.kb.root.localToWorld(p);
    p.project(this.camera);
    return { x: (p.x * 0.5 + 0.5) * this.w, y: (-p.y * 0.5 + 0.5) * this.h };
  }

  private quad = [0, 1, 2, 3, 4, 5, 6, 7].map(() => new THREE.Vector3());
  private eye = new THREE.Vector3(); private face = new THREE.Vector3(); private edge = new THREE.Vector3();
  /** Esquinas de una keycap en la pantalla; null si alguna queda detrás de la cámara. */
  corners(i: number) {
    const c = this.quad; this.kb.outline(i, c);
    // cuánto mira la cara hacia la cámara: 1 de frente, 0 de canto
    const see = this.kb.root.worldToLocal(this.eye.copy(this.camera.position)).sub(c[0]).normalize();
    const flat = 1 - THREE.MathUtils.smoothstep(Math.abs(see.dot(this.face.subVectors(c[1], c[0]).cross(this.edge.subVectors(c[3], c[0])).normalize())), 0.22, 0.38);
    const all = c.map((p) => this.project(p)), q = all.slice(0, 4); if (c.some((p) => p.z > 1)) return null;
    // de canto la cara es una rayita: ahí se enmarca la tecla entera
    if (flat <= 0) return q;
    const xs = all.map((p) => p.x), ys = all.map((p) => p.y), l = Math.min(...xs), r = Math.max(...xs), t = Math.min(...ys), b = Math.max(...ys);
    const box = [{ x: l, y: t }, { x: r, y: t }, { x: r, y: b }, { x: l, y: b }];
    // cada esquina de la cara va a la del recuadro que le queda más cerca, sin cruzarse
    let best = 0, near = Infinity, way = 1;
    for (const w of [1, -1]) for (let n = 0; n < 4; n++) { const d = q.reduce((a, p, k) => { const o = box[(n + w * k + 8) % 4]; return a + (p.x - o.x) ** 2 + (p.y - o.y) ** 2; }, 0); if (d < near) { near = d; best = n; way = w; } }
    return q.map((p, k) => { const o = box[(best + way * k + 8) % 4]; return { x: lerp(p.x, o.x, flat), y: lerp(p.y, o.y, flat) }; });
  }

  private ray = new THREE.Raycaster();
  pick(x: number, y: number) {
    this.ray.setFromCamera(new THREE.Vector2((x / this.w) * 2 - 1, -(y / this.h) * 2 + 1), this.camera);
    for (const m of this.kb.pickables) m.computeBoundingSphere();
    const hit = this.ray.intersectObjects(this.kb.pickables, false)[0];
    return hit ? this.kb.keyAt(hit.object, hit.instanceId!) : -1;
  }

  /** Compila contra el mismo destino que usa el compositor; si no, el primer cuadro se congela. */
  async compile() {
    this.renderer.setRenderTarget(this.composer.renderTarget1);
    const done = this.renderer.compileAsync(this.scene, this.camera);
    this.renderer.setRenderTarget(null);
    await done;
  }
}

/** Estudio de producto: cajas de luz sobre un cuarto oscuro, para los reflejos. */
function studio(r: THREE.WebGLRenderer) {
  const s = new THREE.Scene(); s.background = new THREE.Color(0.1, 0.105, 0.115);
  const add = (w: number, h: number, x: number, y: number, z: number, k: number, tint = 0xffffff) => {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ color: new THREE.Color(tint).multiplyScalar(k), side: THREE.DoubleSide }));
    m.position.set(x, y, z); m.lookAt(0, 0, 0); s.add(m);
  };
  add(9, 5, 0, 9, 1, 5.5); add(2.2, 9, -9, 3.5, -2, 6, 0xeaf2ff); add(2.2, 9, 9, 3.5, -3, 4.5, 0xf4f8ff);
  add(12, 1.6, 0, 3.2, -10, 5); add(10, 1.1, 0, 2.2, 10, 2.2); add(30, 30, 0, -9, 0, 0.12);
  const p = new THREE.PMREMGenerator(r), t = p.fromScene(s, 0.035).texture; p.dispose();
  return t;
}
