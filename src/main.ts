import '@fontsource-variable/m-plus-1/index.css';
import './style.css';
import Lenis from 'lenis';
import * as THREE from 'three';
import { SETS } from './data/sets';
import { BY_CODE, BY_ID, KEYS } from './three/keys';
import { Keyboard, LAYERS } from './three/keyboard';
import { KANA_TEXT } from './three/legends';
import { Stage } from './three/stage';
import { REST, buildStory, type Shot } from './story';
import { mountStudio } from './ui/studio';
import { setSound, soundOn, thock } from './sound';

const root = document.documentElement;
const $ = (id: string) => document.getElementById(id)!;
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

function paintText(t: number) {
  for (const b of blocks) {
    const p = t - b.ch, f = 0.055;
    const o = Math.min(b.from === -Infinity ? 1 : smoothstep(p, b.from, b.from + f), 1 - smoothstep(p, b.to, b.to + f));
    if (Math.abs(o - b.last) < 0.004 && (o > 0) === (b.last > 0)) continue;
    b.last = o; b.el.style.setProperty('--o', o.toFixed(3)); b.el.style.setProperty('--v', o > 0.01 ? 'visible' : 'hidden');
  }
}

async function start() {
  measure(); paintText(storyTime(scrollY));
  const first = SETS[0], studio = { set: first, palette: first.palette, effect: first.effect, room: false };
  mountStudio(studio, {
    set: (s) => { kb?.change(s.set); kb?.relight(s.palette, s.effect); },
    light: (s) => kb?.relight(s.palette, s.effect),
    room: (v) => { roomGoal = v ? 1 : 0; },
  });
  let kb: Keyboard | null = null, roomGoal = 0, roomNow = 0;

  const probe = document.createElement('canvas').getContext('webgl2');
  if (!probe) throw new Error('Sin WebGL 2');
  probe.getExtension('WEBGL_lose_context')?.loseContext();

  const board = new Keyboard(first, { transmissive: true, legendPx: lite ? 128 : 256, aniso: lite ? 4 : 12 });
  // las leyendas se pintan en un lienzo: las fuentes tienen que estar antes
  const fonts = Promise.all([['400 40px "F75 Legend"', 'F75'], ['600 40px "M PLUS 1 Variable"', KANA_TEXT], ['800 40px "M PLUS 1 Variable"', 'PRINT STREAM'], ['500 40px "M PLUS 1 Variable"', '型号']]
    .map(([f, s]) => document.fonts.load(f, s))).catch(() => []);
  await board.load('./models/f75.glb', fonts, (f) => { $('pct').textContent = String(Math.round(f * 100)); });
  $('boot').textContent = 'Encendiendo';
  const stage = new Stage($('stage') as HTMLCanvasElement, board, lite);
  kb = board;

  // ----------------------------------------------------------------- historia
  const shot: Shot = { ...REST };
  const tallNow = () => innerWidth / innerHeight < 1;
  // tres encuadres: ancho, vertical y teléfono acostado
  const shortNow = () => innerHeight < 500 && !tallNow();
  const spread = () => { board.stretch = clamp(1 + (innerHeight / innerWidth - 1) * 0.85, 1, 2); };
  let tall = tallNow(), short = shortNow(), story = buildStory(shot, tall, short); spread();
  const lenis = calm ? null : new Lenis({ lerp: 0.12, anchors: true });
  let now = calm ? pose(storyTime(scrollY)) : storyTime(scrollY);
  const refit = () => {
    measure(); stage.resize();
    if (tallNow() !== tall || shortNow() !== short) { tall = tallNow(); short = shortNow(); story.kill(); story = buildStory(shot, tall, short); }
    spread();
  };
  let lastW = innerWidth;
  addEventListener('resize', () => { if (!lite || innerWidth !== lastW) { lastW = innerWidth; refit(); } else measure(); });
  addEventListener('orientationchange', () => setTimeout(refit, 250));

  // ------------------------------------------------------------------- teclas
  const clock = new THREE.Timer(); clock.connect(document);
  let time = 0, touched = -99;
  const hit = (i: number) => { touched = time; if (board.down(i, time)) thock(KEYS[i].w); };
  const lift = (i: number) => { board.up(i); thock(KEYS[i].w, true); };
  addEventListener('keydown', (e) => { const i = BY_CODE.get(e.code); if (i !== undefined && !e.repeat) hit(i); });
  addEventListener('keyup', (e) => { const i = BY_CODE.get(e.code); if (i !== undefined) lift(i); });
  addEventListener('blur', () => board.releaseAll());

  let drag: { id: number; x: number; y: number; key: number; moved: boolean } | null = null;
  const canvas = $('stage');
  canvas.addEventListener('pointerdown', (e) => {
    const key = stage.pick(e.clientX, e.clientY); if (key >= 0) hit(key);
    drag = { id: e.pointerId, x: e.clientX, y: e.clientY, key, moved: false };
    if (e.pointerType === 'mouse') canvas.setPointerCapture(e.pointerId);
  });
  addEventListener('pointermove', (e) => {
    if (!drag || drag.id !== e.pointerId) return;
    const dx = e.clientX - drag.x, dy = e.clientY - drag.y;
    if (!drag.moved && Math.hypot(dx, dy) < 6) return;
    if (!drag.moved && drag.key >= 0) { board.up(drag.key); drag.key = -1; }
    drag.moved = true; drag.x = e.clientX; drag.y = e.clientY;
    if (shot.user > 0.5) { const turn = -dx * 0.32, tip = e.pointerType === 'mouse' ? dy * 0.2 : 0; stage.orbit.az += turn; stage.orbit.el = clamp(stage.orbit.el + tip, -38, 36); stage.orbit.vaz = clamp(turn, -2, 2); stage.orbit.vel = clamp(tip, -1, 1); }
  });
  const drop = () => { if (drag && drag.key >= 0) lift(drag.key); drag = null; };
  addEventListener('pointerup', drop); addEventListener('pointercancel', drop);

  const sound = $('sound');
  sound.addEventListener('click', () => { setSound(!soundOn()); sound.setAttribute('aria-pressed', String(soundOn())); if (soundOn()) { hit(BY_ID.get('s')!); setTimeout(() => lift(BY_ID.get('s')!), 90); } });

  // el teclado escribe su nombre mientras nadie lo toca
  const word = ['a', 'u', 'l', 'a', 'f', '7', '5'].map((k) => BY_ID.get(k)!); let ghost = 2.6, letter = 0;
  function autotype() {
    if (calm || time < ghost || now > 0.4 || time - touched < 6) return;
    const i = word[letter]; board.down(i, time); setTimeout(() => board.up(i), 95);
    letter = (letter + 1) % word.length; ghost = time + (letter ? 0.17 + Math.random() * 0.12 : 7);
  }

  // -------------------------------------------------------------------- cuadro
  const p = new THREE.Vector3(), gauge = $('gauge'), mmOut = $('mm'); let boot = calm ? 1 : 0, room = -1;
  await stage.compile();
  root.classList.add('ready');

  function frame(ms: number) {
    lenis?.raf(ms); clock.update(ms);
    const dt = Math.min(clock.getDelta(), 0.05); time += dt;
    const goal = storyTime(scrollY);
    now = calm ? pose(goal) : now + (goal - now) * (1 - Math.exp(-dt * 9));
    story.time(now); boot = Math.min(1, boot + dt / 1.9);

    roomNow += (roomGoal - roomNow) * (1 - Math.exp(-dt * 7));
    if (now > 4.9) { const k = roomNow * smoothstep(now, 4.92, 5.02) * (1 - smoothstep(now, 5.5, 5.62)); shot.room = Math.max(shot.room, k); shot.glow = THREE.MathUtils.lerp(shot.glow, 0.55, k); }
    if (!drag) { stage.orbit.vaz *= Math.exp(-dt * 3.2); stage.orbit.vel *= Math.exp(-dt * 6); stage.orbit.az += stage.orbit.vaz * dt * 60; stage.orbit.el = clamp(stage.orbit.el + stage.orbit.vel * dt * 60, -38, 36); }
    if (shot.user < 0.01) stage.orbit.az = stage.orbit.el = stage.orbit.vaz = stage.orbit.vel = 0;

    autotype();
    board.update(shot, calm ? 0 : time, dt, boot); stage.frame(shot, time, dt); stage.pace(dt);
    paintText(calm ? goal : now);
    if (Math.abs(shot.room - room) > 0.002) { room = shot.room; root.style.setProperty('--room', room.toFixed(3)); }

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
    if (now > 3.6 && now < 4) { gauge.style.setProperty('--p', shot.hsPress.toFixed(3)); mmOut.textContent = (shot.hsPress * 3.6).toFixed(1); gauge.classList.toggle('on', shot.hsPress >= 0.5); }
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
}

start().catch(flat);
