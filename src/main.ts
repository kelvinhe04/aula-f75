import '@fontsource-variable/m-plus-1/index.css';
import './style.css';
import Lenis from 'lenis';
import * as THREE from 'three';
import { MATERIALS, PROFILES, type KeycapSet } from './data/sets';
import { BY_CODE, BY_ID } from './three/keys';
import { Keyboard, LAYERS } from './three/keyboard';
import { KANA_TEXT } from './three/legends';
import { Stage } from './three/stage';
import { REST, buildStory, type Shot } from './story';
import { mountStudio } from './ui/studio';
import { mountRail } from './ui/rail';
import { mountCursor } from './ui/cursor';
import { restore, type Setup } from './ui/setup';
import { VOICES, heard, ready, setPitch, setSound, setVoice, setVolume, soundOn, thock } from './sound';
import model from './assets/f75.glb?url'; // con huella en el nombre: el modelo y el código siempre van a la par

const root = document.documentElement;
const $ = <T extends HTMLElement = HTMLElement>(id: string) => document.getElementById(id) as T;
const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
const lite = matchMedia('(pointer: coarse)').matches || Math.min(innerWidth, innerHeight) < 600;
const { clamp, smoothstep } = THREE.MathUtils;

// ------------------------------------------------------------------- capítulos
const chapters = [...document.querySelectorAll<HTMLElement>('.ch')];
const blocks = [...document.querySelectorAll<HTMLElement>('[data-to]')].map((el) => ({
  el, ch: chapters.indexOf(el.closest('.ch')!), from: el.dataset.from === undefined ? -Infinity : +el.dataset.from, to: +el.dataset.to!, last: -1,
}));
let marks: { top: number; h: number }[] = [];
const measure = () => { marks = chapters.map((c) => ({ top: c.offsetTop, h: c.offsetHeight })); };
/** Convierte el scroll en tiempo de la historia: una unidad por capítulo. */
function storyTime(y: number) {
  let i = 0; while (i < marks.length - 1 && y >= marks[i + 1].top) i++;
  return i + clamp((y - marks[i].top) / marks[i].h, 0, 1);
}
/** Con movimiento reducido, cada texto tiene una pose fija: [desde, pose]. */
const POSES = [[0, 0], [0.9, 1.36], [1.9, 2.2], [2.36, 2.74], [2.95, 3.46], [3.62, 3.8], [3.96, 4.4], [4.9, 5.2], [5.7, 6.5]];
const pose = (t: number) => POSES.reduce((p, [from, at]) => (t >= from ? at : p), 0);

const layersList = $('layers'), labelBox = $('labels');
layersList.innerHTML = LAYERS.map((l) => `<li>${l.name}: ${l.note}</li>`).join('');
labelBox.innerHTML = LAYERS.map((l) => `<div><b>${l.name}</b><span>${l.note}</span></div>`).join('');
const labels = [...labelBox.children] as HTMLElement[];
/** La etiqueta de las keycaps dice de qué están hechas las que hay puestas. */
const capsNote = (s: KeycapSet) => { const t = `${MATERIALS[s.mat].name}, perfil ${PROFILES[s.profile]}`; labels[0].querySelector('span')!.textContent = t; layersList.children[0].textContent = `Keycaps: ${t}`; };

let glide: ((y: number, instant: boolean) => void) | null = null;
mountRail(chapters, ['Portada', 'Keycaps', 'Despiece', 'Switch', 'Conexión', 'Personalizar', 'Ficha'], (y, instant) => (glide ? glide(y, instant) : scrollTo({ top: y, behavior: instant || calm ? 'instant' : 'smooth' })));

function paintText(t: number) {
  for (const b of blocks) {
    const p = t - b.ch, f = 0.055;
    const o = Math.min(b.from === -Infinity ? 1 : smoothstep(p, b.from, b.from + f), 1 - smoothstep(p, b.to, b.to + f));
    if (Math.abs(o - b.last) < 0.004 && (o > 0) === (b.last > 0)) continue;
    b.last = o; b.el.style.setProperty('--o', o.toFixed(3)); b.el.style.setProperty('--v', o > 0.01 ? 'visible' : 'hidden');
  }
}

const cursor = mountCursor(calm);
let demo = () => {};
async function start() {
  measure(); paintText(storyTime(scrollY));
  const { setup, shared } = restore() as { setup: Setup; shared: boolean };
  let kb: Keyboard | null = null, roomGoal = setup.room ? 1 : 0, roomNow = roomGoal, snap = false;
  const studio = mountStudio(setup, {
    set: (s) => { kb?.change(s); capsNote(s); },
    tweak: (s, legends) => { kb?.tweak(s, legends); capsNote(s); },
    light: () => kb?.relight(setup.light),
    pointer: cursor.tint,
    room: (v) => { roomGoal = v ? 1 : 0; },
    voice: (listen) => { setVoice(setup.voice); setVolume(setup.volume); setPitch(setup.pitch); if (listen) demo(); },
    photo: () => { snap = true; },
  });
  capsNote(setup.set); setVoice(setup.voice); setVolume(setup.volume); setPitch(setup.pitch);
  // un enlace compartido abre directo en el configurador
  if (shared) { history.scrollRestoration = 'manual'; scrollTo(0, marks[5].top + 1); }

  const probe = document.createElement('canvas').getContext('webgl2');
  if (!probe) throw new Error('Sin WebGL 2');
  probe.getExtension('WEBGL_lose_context')?.loseContext();

  const board = new Keyboard(setup.set, setup.light, { transmissive: true, legendPx: lite ? 128 : 256, aniso: lite ? 4 : 12 });
  // las leyendas se pintan en un lienzo: las fuentes tienen que estar antes
  const fonts = Promise.all([['400 40px "F75 Legend"', 'F75'], ['600 40px "M PLUS 1 Variable"', KANA_TEXT], ['600 40px "M PLUS 1 Variable"', 'Shift←↑→↓'], ['800 40px "M PLUS 1 Variable"', 'PRINT STREAM'], ['500 40px "M PLUS 1 Variable"', '型号']]
    .map(([f, s]) => document.fonts.load(f, s))).catch(() => []);
  await board.load(model, fonts, (f) => { $('pct').textContent = String(Math.round(f * 100)); });
  $('boot').textContent = 'Encendiendo';
  const stage = new Stage($('stage') as HTMLCanvasElement, board, lite);
  kb = board;

  // ----------------------------------------------------------------- historia
  const shot: Shot = { ...REST }, view: Shot = { ...REST };
  const tallNow = () => innerWidth / innerHeight < 1;
  // tres encuadres: ancho, vertical y teléfono acostado
  const shortNow = () => innerHeight < 500 && !tallNow();
  const spread = () => { board.stretch = clamp(1 + (innerHeight / innerWidth - 1) * 0.85, 1, 2); };
  let tall = tallNow(), short = shortNow(), story = buildStory(shot, tall, short); spread();
  const lenis = calm ? null : new Lenis({ lerp: 0.12, anchors: true });
  glide = (y, instant) => { if (lenis) lenis.scrollTo(y, { immediate: instant, force: true }); else scrollTo({ top: y, behavior: 'instant' }); };
  let now = calm ? pose(storyTime(scrollY)) : storyTime(scrollY);
  // al girar el teléfono o cambiar la ventana, la página se queda en el mismo punto de la historia
  let spot = now;
  const refit = () => {
    const keep = spot, i = Math.min(marks.length - 1, Math.floor(keep));
    measure(); stage.resize(); lenis?.resize(); glide?.(marks[i].top + (keep - i) * marks[i].h, true);
    if (tallNow() !== tall || shortNow() !== short) { tall = tallNow(); short = shortNow(); story.kill(); story = buildStory(shot, tall, short); }
    spread();
  };
  let lastW = innerWidth;
  addEventListener('resize', () => { if (!lite || innerWidth !== lastW) { lastW = innerWidth; refit(); } else measure(); });
  addEventListener('orientationchange', () => setTimeout(refit, 250));

  // ------------------------------------------------------------------- teclas
  const clock = new THREE.Timer(); clock.connect(document);
  let time = 0, touched = -99;
  const hit = (i: number) => { touched = time; if (board.down(i, time)) thock(i); };
  const lift = (i: number) => { board.up(i); thock(i, true); };
  addEventListener('keydown', (e) => { const i = BY_CODE.get(e.code); if (i !== undefined && !e.repeat) hit(i); });
  addEventListener('keyup', (e) => { const i = BY_CODE.get(e.code); if (i !== undefined) lift(i); });
  addEventListener('blur', () => board.releaseAll());

  let drag: { id: number; x: number; y: number; key: number; moved: boolean } | null = null;
  const canvas = $('stage');
  canvas.addEventListener('pointerdown', (e) => {
    let key = stage.pick(e.clientX, e.clientY); if (key < 0 && e.pointerType === 'mouse') key = cursor.key; if (key >= 0) hit(key);
    if (shot.user > 0.5) studio.brush(key);
    drag = { id: e.pointerId, x: e.clientX, y: e.clientY, key, moved: false };
    if (e.pointerType === 'mouse') canvas.setPointerCapture(e.pointerId);
  });
  addEventListener('pointermove', (e) => {
    if (!drag || drag.id !== e.pointerId) return;
    const dx = e.clientX - drag.x, dy = e.clientY - drag.y;
    // con el pincel activo, arrastrar pinta en vez de girar
    if (studio.painting && shot.user > 0.5) {
      // un trazo rápido llega con pocos puntos: se recorre lo que hay entre uno y otro
      const n = Math.min(24, Math.ceil(Math.hypot(dx, dy) / 12)); for (let i = 1; i <= n; i++) studio.brush(stage.pick(drag.x + (dx * i) / n, drag.y + (dy * i) / n));
      if (n) { drag.x = e.clientX; drag.y = e.clientY; } return;
    }
    if (!drag.moved && Math.hypot(dx, dy) < 6) return;
    if (!drag.moved && drag.key >= 0) { board.up(drag.key); drag.key = -1; }
    drag.moved = true; drag.x = e.clientX; drag.y = e.clientY;
    if (shot.user > 0.5) { const turn = -dx * 0.32, tip = e.pointerType === 'mouse' ? dy * 0.2 : 0; stage.orbit.az += turn; stage.orbit.el = clamp(stage.orbit.el + tip, -38, 36); stage.orbit.vaz = clamp(turn, -2, 2); stage.orbit.vel = clamp(tip, -1, 1); }
  });
  const drop = () => { if (drag && drag.key >= 0) lift(drag.key); drag = null; };
  addEventListener('pointerup', drop); addEventListener('pointercancel', drop);

  const sound = $('sound');
  const power = (v: boolean) => { setSound(v); sound.setAttribute('aria-pressed', String(v)); };
  const tap = (id: string, at: number) => setTimeout(() => { const i = BY_ID.get(id)!; hit(i); setTimeout(() => lift(i), 85); }, at);
  /** Muestra un sonido: unas teclas al vuelo, de las chicas a la barra espaciadora. */
  demo = async () => {
    if (!soundOn()) power(true);
    const id = setup.voice, ok = await ready(); if (setup.voice !== id) return;
    $('voice-note').textContent = ok ? VOICES.find((v) => v.id === id)!.note : 'No se pudo cargar este sonido. Revisa tu conexión y tócalo otra vez.'; if (!ok) return;
    [['f', 0], ['7', 120], ['5', 235], ['space', 400]].forEach(([id, at]) => tap(id as string, at as number));
  };
  sound.addEventListener('click', () => { power(!soundOn()); if (soundOn()) void ready().then((ok) => { if (ok) tap('s', 0); }); });
  heard.addEventListener('hit', () => { for (const [n, i] of [...sound.querySelectorAll('i')].entries()) i.animate([{ transform: 'scaleY(1)' }, { transform: `scaleY(${1.5 + Math.random() * 1.3})` }, { transform: 'scaleY(1)' }], { duration: 170 + n * 40, easing: 'ease-out' }); });

  // el teclado escribe su nombre mientras nadie lo toca
  const word = ['a', 'u', 'l', 'a', 'f', '7', '5'].map((k) => BY_ID.get(k)!); let ghost = 2.6, letter = 0;
  function autotype() {
    if (calm || time < ghost || now > 0.4 || time - touched < 6) return;
    const i = word[letter]; board.down(i, time); setTimeout(() => board.up(i), 95);
    letter = (letter + 1) % word.length; ghost = time + (letter ? 0.17 + Math.random() * 0.12 : 7);
  }

  // hueco libre entre el título y el panel del configurador, en fracciones de pantalla
  const hole = { top: 0.18, bottom: 0.74 }, fitted = { ...hole }, dock = $('dock'), head = document.querySelector<HTMLElement>('.studio-head')!;
  const clear = () => { const H = innerHeight; hole.top = (head.offsetTop + head.offsetHeight) / H; hole.bottom = (dock.offsetTop) / H; };
  const watch = new ResizeObserver(clear); watch.observe(dock); watch.observe(head); clear(); Object.assign(fitted, hole);

  // -------------------------------------------------------------------- cuadro
  const p = new THREE.Vector3(), gauge = $('gauge'), mmOut = $('mm'); let boot = calm ? 1 : 0, room = -1, clicked = false;
  await stage.compile();
  root.classList.add('ready');

  const aim = { pick: (x: number, y: number) => stage.pick(x, y), corners: (i: number) => stage.corners(i), color: (i: number) => board.lights.css(i), turning: false, spin: false };

  function frame(ms: number) {
    lenis?.raf(ms); clock.update(ms);
    const dt = Math.min(clock.getDelta(), 0.05); time += dt;
    const goal = storyTime(scrollY); spot = goal;
    now = calm ? pose(goal) : now + (goal - now) * (1 - Math.exp(-dt * 9));
    story.time(now); boot = Math.min(1, boot + dt / 1.9);

    roomNow += (roomGoal - roomNow) * (1 - Math.exp(-dt * 7));
    // la historia escribe en `shot` solo cuando avanza; los retoques del cuadro van en una copia
    Object.assign(view, shot);
    if (now > 4.9) { const k = roomNow * smoothstep(now, 4.92, 5.02) * (1 - smoothstep(now, 5.5, 5.62)); view.room = Math.max(shot.room, k); view.glow = THREE.MathUtils.lerp(shot.glow, 0.55, k); }
    // en el configurador la cámara se acomoda al hueco que deja el panel, que cambia de alto
    const w = short ? 0 : smoothstep(now, 4.78, 5) * (1 - smoothstep(now, 5.55, 5.78));
    fitted.top += (hole.top - fitted.top) * (1 - Math.exp(-dt * 6)); fitted.bottom += (hole.bottom - fitted.bottom) * (1 - Math.exp(-dt * 6));
    if (w > 0) {
      const f = stage.fitBetween(shot, fitted.top - (tall ? 0.02 : 0), fitted.bottom - (tall ? 0 : 0.012));
      view.dist = THREE.MathUtils.lerp(shot.dist, f.dist, w); view.sy = THREE.MathUtils.lerp(shot.sy, f.sy, w);
    }
    if (!drag) { stage.orbit.vaz *= Math.exp(-dt * 3.2); stage.orbit.vel *= Math.exp(-dt * 6); stage.orbit.az += stage.orbit.vaz * dt * 60; stage.orbit.el = clamp(stage.orbit.el + stage.orbit.vel * dt * 60, -38, 36); }
    if (shot.user < 0.01) stage.orbit.az = stage.orbit.el = stage.orbit.vaz = stage.orbit.vel = 0;

    autotype();
    board.update(view, time, dt, boot, calm); stage.frame(view, time, dt); stage.pace(dt);
    if (snap) { snap = false; $<HTMLCanvasElement>('stage').toBlob((b) => { if (!b) return; const a = document.createElement('a'); a.href = URL.createObjectURL(b); a.download = 'mi-aula-f75.png'; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 4000); }, 'image/png'); }
    paintText(calm ? goal : now);
    if (Math.abs(view.room - room) > 0.002) { room = view.room; root.style.setProperty('--room', room.toFixed(3)); }

    root.classList.toggle('end', now > 6.02);

    const show = smoothstep(now, 2.42, 2.54) * (1 - smoothstep(now, 2.78, 2.84));
    labelBox.style.visibility = show > 0.01 ? 'visible' : 'hidden';
    let edge = 0;
    if (show > 0.01) LAYERS.forEach((l, i) => {
      const y = board.layerY(l.id, shot.explode), side = 8.45;
      p.set(side, y + (l.id === 'caps' ? 0.55 : l.id === 'case' ? -0.45 : 0), 3.3); const s = stage.project(p); edge = Math.max(edge, s.x);
      labels[i].style.transform = `translate(${s.x.toFixed(1)}px, ${s.y.toFixed(1)}px)`; labels[i].style.opacity = (show * smoothstep(shot.explode, l.from + 0.18, l.from + 0.42)).toFixed(2);
    });
    if (edge) labelBox.classList.toggle('short', edge + 300 > innerWidth);
    // el switch del capítulo 3 también se oye
    if (now > 3.6 && now < 4) { if (!clicked && shot.hsPress > 0.6) { clicked = true; thock(); } else if (clicked && shot.hsPress < 0.35) { clicked = false; thock(undefined, true); } }
    if (now > 3.6 && now < 4) { gauge.style.setProperty('--p', shot.hsPress.toFixed(3)); mmOut.textContent = (shot.hsPress * 3.6).toFixed(1); gauge.classList.toggle('on', shot.hsPress >= 0.5); }
    aim.turning = !!drag?.moved && !studio.painting; aim.spin = shot.user > 0.5; cursor.frame(dt, aim);
    if (!document.hidden) requestAnimationFrame(frame);
  }
  document.addEventListener('visibilitychange', () => { if (!document.hidden) requestAnimationFrame(frame); });
  requestAnimationFrame(frame);

  if (import.meta.env.DEV) Object.assign(window, { f75: { stage, board, shot, jump: (t: number) => { const i = Math.floor(t); lenis?.scrollTo(marks[i].top + (t - i) * marks[i].h, { immediate: true, force: true }); scrollTo(0, marks[i].top + (t - i) * marks[i].h); now = t; }, get now() { return now; } } });
}

/** Sin 3D (navegador viejo o modelo que no bajó): la misma historia sobre una imagen fija. */
function flat(why: unknown) {
  console.warn('La escena 3D no pudo arrancar:', why);
  root.classList.add('ready', 'no3d');
  root.style.setProperty('--poster', `url(${new URL('./poster.jpg', document.baseURI).href})`);
  $('set-note').textContent = 'Para probarlas hace falta la vista en 3D, y este navegador no pudo abrirla. Recarga la página o prueba en otro.';
  addEventListener('scroll', () => paintText(storyTime(scrollY)), { passive: true });
  addEventListener('resize', measure);
  // sin escena, el cursor lleva su propio reloj
  let last = 0; const tick = (ms: number) => { cursor.frame(Math.min((ms - last) / 1000, 0.05)); last = ms; requestAnimationFrame(tick); }; requestAnimationFrame(tick);
}

start().catch(flat);
