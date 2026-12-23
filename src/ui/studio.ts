import { ARTS, GROUPS, LEGENDS, MATERIALS, PROFILES, SETS, type KeycapSet } from '../data/sets';
import { EFFECTS, type Effect } from '../three/rgb';
import { KEYS, isMod } from '../three/keys';
import { VOICES } from '../sound';
import { lightOf, linkOf, makeMine, save, type Setup } from './setup';

/** Luces sueltas para quien no quiera la que viene a juego con las keycaps. */
const PALETTES: { id: string; name: string; colors: string[] | null }[] = [
  { id: 'match', name: 'A juego con las keycaps', colors: null },
  { id: 'rainbow', name: 'Arcoíris', colors: ['#ff0040', '#ff7a00', '#ffe600', '#00ff6a', '#00c8ff', '#5b2bff', '#ff00c8'] },
  { id: 'ocean', name: 'Azul', colors: ['#0050ff', '#00c8ff', '#0030ff'] },
  { id: 'cane', name: 'Verde caña', colors: ['#7dff2a', '#b8ff4a', '#38e01a'] },
  { id: 'lava', name: 'Rojo', colors: ['#ff0a1e', '#ff3c00', '#ff0040'] },
  { id: 'violet', name: 'Violeta', colors: ['#7a2bff', '#c14bff', '#4a1fff'] },
  { id: 'pink', name: 'Rosa', colors: ['#ff3f98', '#ff9ac8', '#ff2f6a'] },
  { id: 'white', name: 'Blanco', colors: ['#dfe9ff', '#ffffff', '#cfdcff'] },
];

interface On {
  /** Cambio grande: las keycaps saltan. */
  set(s: KeycapSet): void;
  /** Retoque de color en el sitio. */
  tweak(s: KeycapSet, legends: boolean): void;
  light(): void; /** Color principal de la luz y del pincel, si hay uno activo. */ pointer(led: string, brush: string | null): void; room(v: boolean): void; voice(try_: boolean): void; photo(): void;
}

export interface Studio { /** Pinta una tecla si el pincel está activo. */ brush(key: number): boolean; readonly painting: boolean }

export function mountStudio(st: Setup, on: On): Studio {
  const $ = <T extends HTMLElement = HTMLElement>(id: string) => document.getElementById(id) as T;
  const all = <T extends HTMLElement>(q: string, root: ParentNode = document) => [...root.querySelectorAll<T>(q)];
  let group = st.set.group, brush: 'cap' | 'led' | null = null;
  const own = (c: string[]) => ({ id: 'own', name: 'Tus colores', colors: c });
  const touch = () => { save(st); };

  // ----------------------------------------------------------------- pestañas
  const tabs = all<HTMLButtonElement>('[role=tab]');
  const open = (t: HTMLButtonElement) => {
    for (const x of tabs) { const me = x === t; x.setAttribute('aria-selected', String(me)); x.tabIndex = me ? 0 : -1; $(x.getAttribute('aria-controls')!).hidden = !me; }
    setBrush(null); if (t.id === 'tab-caps') reveal();
  };
  tabs.forEach((t, i) => {
    t.addEventListener('click', () => open(t));
    t.addEventListener('keydown', (e) => { const d = e.key === 'ArrowRight' ? 1 : e.key === 'ArrowLeft' ? -1 : 0; if (d) { e.preventDefault(); const n = tabs[(i + d + tabs.length) % tabs.length]; n.focus(); open(n); } });
  });

  // ------------------------------------------------------------------ keycaps
  const card = (s: KeycapSet) => {
    const bg = s.rows ? `linear-gradient(${s.rows.join(',')})` : s.base, side = s.side ?? s.rows?.[4] ?? s.base;
    return `<label class="set m-${s.mat}" style="--a:${bg};--b:${side};--m:${s.keys?.back ?? s.rows?.[1] ?? s.mods};--h:${s.keys?.enter ?? s.rows?.[5] ?? s.accent};--g:${s.palette[1] ?? s.palette[0]};--k:${s.ink}">
      <input type="radio" name="set" value="${s.id}" ${s.id === st.set.id ? 'checked' : ''}><span class="trio" aria-hidden="true"><i>${s.legends === 'puntos' ? '•' : s.legends === 'lisa' || s.legends === 'frente' ? '' : 'A'}</i><i></i><i></i></span><span class="nm">${s.name}</span></label>`;
  };
  $('groups').innerHTML = [...GROUPS.map((g) => ({ id: g.id, name: g.name })), { id: 'mia', name: 'Crea la tuya' }]
    .map((g) => `<button type="button" class="chip" data-group="${g.id}">${g.name}</button>`).join('');

  function paintSets() {
    const mine = group === 'mia';
    for (const b of all('[data-group]')) b.setAttribute('aria-pressed', String(b.dataset.group === group));
    $('strip').hidden = mine; $('editor').hidden = !mine;
    if (mine) paintEditor(); else { $('sets').innerHTML = GROUPS.find((g) => g.id === group)!.sets.map(card).join(''); reveal(); }
  }
  const nudges = all<HTMLButtonElement>('.nudge'), strip = $('sets');
  const edges = () => { nudges[0].disabled = strip.scrollLeft < 4; nudges[1].disabled = strip.scrollLeft > strip.scrollWidth - strip.clientWidth - 4; };
  function reveal() {
    const c = strip.querySelector<HTMLElement>('.set:has(:checked)');
    strip.scrollLeft = c ? c.offsetLeft - strip.clientWidth / 2 + c.offsetWidth / 2 : 0; edges();
    const b = document.querySelector<HTMLElement>(`[data-group="${group}"]`)!, box = $('groups'); box.scrollLeft = b.offsetLeft - box.clientWidth / 2 + b.offsetWidth / 2;
  }
  nudges.forEach((b) => b.addEventListener('click', () => strip.scrollBy({ left: +b.dataset.dir! * strip.clientWidth * 0.75, behavior: 'smooth' })));
  strip.addEventListener('scroll', edges, { passive: true }); addEventListener('resize', edges);
  for (const box of all('.drag')) dragScroll(box);

  /** Pone un juego del catálogo con la luz que le va; los ajustes de velocidad y brillo se respetan. */
  function wear(s: KeycapSet) {
    st.set = s; st.palette = 'match'; st.light = lightOf(s, st.light);
    paintNote(); paintLight(); on.set(s); on.light(); touch();
  }
  strip.addEventListener('change', (e) => wear(SETS.find((s) => s.id === (e.target as HTMLInputElement).value)!));
  $('groups').addEventListener('click', (e) => {
    const g = (e.target as HTMLElement).closest<HTMLElement>('[data-group]')?.dataset.group; if (!g) return;
    group = g; setBrush(null);
    if (g === 'mia' && st.set.id !== 'mia') { const from = st.set; st.mine ??= makeMine(from); st.set = st.mine; if (sameLook(from, st.mine)) on.tweak(st.mine, false); else on.set(st.mine); paintNote(); paintLight(); touch(); }
    paintSets();
  });

  // ------------------------------------------------------------- crea la tuya
  const pick = (name: string, label: string, list: Record<string, string>, v: string) => `<label class="field"><span>${label}</span><select name="${name}">${Object.entries(list).map(([k, n]) => `<option value="${k}" ${k === v ? 'selected' : ''}>${n}</option>`).join('')}</select></label>`;
  const ink = (name: string, label: string, v: string) => `<label class="dye"><input type="color" name="${name}" value="${v}"><span>${label}</span></label>`;
  const flag = (name: string, label: string, v: boolean) => `<label class="flag"><input type="checkbox" role="switch" name="${name}" ${v ? 'checked' : ''}><span>${label}</span></label>`;
  let capBrush = '#ff4d6a', ledBrush = '#ff1f6a';
  function paintEditor() {
    const m = st.mine!, names = Object.fromEntries(Object.entries(MATERIALS).map(([k, v]) => [k, v.name]));
    $('editor').innerHTML = `<div class="fields">${pick('mat', 'Material', names, m.mat)}${pick('profile', 'Forma', PROFILES, m.profile)}${pick('legends', 'Letras', LEGENDS, m.legends)}${pick('art', 'Dibujo', ARTS, m.art)}</div>
      <div class="dyes drag">${ink('base', 'Teclas', m.base)}${ink('mods', 'Modificadoras', m.mods)}${ink('accent', 'Esc y Enter', m.accent)}${ink('ink', 'Tinta', m.ink)}${ink('inkMods', 'Tinta modif.', m.inkMods)}${ink('inkHot', 'Tinta Enter', m.inkHot)}${ink('sub', 'Dibujo', m.sub)}${ink('side', 'Costados', m.side ?? m.base)}</div>
      <div class="flags">${flag('metalEsc', 'Esc de metal', m.metalEsc)}${flag('shine', 'Letras con luz', !!m.shine)}
        <span class="brush"><button type="button" class="chip" data-brush="cap" aria-pressed="${brush === 'cap'}">Pintar teclas</button><input type="color" name="capBrush" value="${capBrush}" aria-label="Color del pincel"></span>
        <button type="button" class="chip" data-clear="cap" ${Object.keys(m.keys ?? {}).length ? '' : 'hidden'}>Borrar lo pintado</button></div>`;
    dragScroll($('editor').querySelector('.dyes')!);
  }
  $('editor').addEventListener('input', (e) => {
    const i = e.target as HTMLInputElement, n = i.name; if (i.type !== 'color') return;
    if (n === 'capBrush') { capBrush = i.value; setBrush('cap'); return; }
    const m = (st.mine = st.set = { ...st.mine!, [n]: i.value });
    // un color por grupo manda sobre los degradados y sobre lo pintado en ese grupo
    if (n === 'base' || n === 'mods' || n === 'accent') { m.rows = undefined; m.keys = Object.fromEntries(Object.entries(m.keys ?? {}).filter(([k]) => role(k) !== n)); }
    on.tweak(m, n === 'ink' || n === 'inkMods' || n === 'inkHot' || n === 'sub'); touch();
  });
  $('editor').addEventListener('change', (e) => {
    const i = e.target as HTMLInputElement, n = i.name; if (i.type === 'color') return;
    const m = (st.mine = st.set = { ...st.mine!, [n]: n === 'shine' ? +i.checked : i.type === 'checkbox' ? i.checked : i.value });
    if (n === 'art') on.tweak(m, true); else on.set(m); touch();
  });

  // --------------------------------------------------------------------- luz
  const shades = () => PALETTES.find((p) => p.id === st.palette)?.colors ?? (st.palette === 'own' ? st.light.colors : st.set.palette);
  function paintLight() {
    const L = st.light, list = [...PALETTES, own(st.palette === 'own' ? L.colors : ['#ff2f6a', '#ffd23f', '#2fd6ff'])];
    $('palettes').innerHTML = list.map((p) => { const c = p.colors ?? st.set.palette; return `<label title="${p.name}" class="${p.id}"><input type="radio" name="palette" value="${p.id}" aria-label="${p.name}" ${p.id === st.palette ? 'checked' : ''}><span class="sw" style="--s:conic-gradient(${[...c, c[0]].join(',')})"></span>${p.id === 'own' ? '<span>Tus colores</span>' : ''}</label>`; }).join('');
    $('mix').innerHTML = L.colors.map((c, i) => `<input type="color" data-i="${i}" value="${c}" aria-label="Color ${i + 1} de la luz">`).join('')
      + `<button type="button" class="chip" data-mix="1" aria-label="Añadir un color" ${L.colors.length > 7 ? 'disabled' : ''}>+</button><button type="button" class="chip" data-mix="-1" aria-label="Quitar el último color" ${L.colors.length < 2 ? 'disabled' : ''}>−</button>`;
    for (const i of all<HTMLInputElement>('[name=effect]')) i.checked = i.value === L.effect;
    for (const [id, v] of [['speed', L.speed], ['level', L.level], ['volume', st.volume], ['pitch', st.pitch]] as const) slide($(id), v);
    $<HTMLInputElement>('reverse').checked = L.reverse; $<HTMLInputElement>('barra').value = L.bar;
    $('unpaint').hidden = !Object.keys(L.keys).length;
    tint();
  }
  const point = () => { const c = st.light.colors; on.pointer(c[1] ?? c[0], brush === 'cap' ? capBrush : brush === 'led' ? ledBrush : null); };
  const tint = () => { const c = st.light.colors; document.documentElement.style.setProperty('--led', c[1] ?? c[0]); point(); };
  const lit = () => { tint(); on.light(); touch(); };
  $('effects').innerHTML = EFFECTS.map((e) => `<label class="chip"><input type="radio" name="effect" value="${e.id}"><span>${e.name}</span></label>`).join('');
  $('palettes').addEventListener('change', (e) => { st.palette = (e.target as HTMLInputElement).value; st.light.colors = st.palette === 'own' ? ['#ff2f6a', '#ffd23f', '#2fd6ff'] : [...shades()]; paintLight(); lit(); });
  // tocar cualquier color convierte la paleta en propia
  const mine = () => { if (st.palette !== 'own') st.palette = 'own'; };
  $('mix').addEventListener('input', (e) => { const i = e.target as HTMLInputElement; mine(); st.light.colors = st.light.colors.map((c, n) => (n === +i.dataset.i! ? i.value : c)); lit(); });
  $('mix').addEventListener('change', () => paintLight());
  $('mix').addEventListener('click', (e) => {
    const d = +((e.target as HTMLElement).closest<HTMLElement>('[data-mix]')?.dataset.mix ?? 0); if (!d) return; mine();
    st.light.colors = d > 0 ? [...st.light.colors, '#ffffff'] : st.light.colors.slice(0, -1); paintLight(); lit();
  });
  $('effects').addEventListener('change', (e) => { st.light.effect = (e.target as HTMLInputElement).value as Effect; lit(); });
  const slide = (el: HTMLElement, v: number) => { const i = el as HTMLInputElement; i.value = String(v); i.style.setProperty('--f', `${((v - +i.min) / (+i.max - +i.min)) * 100}%`); };
  for (const id of ['speed', 'level'] as const) $(id).addEventListener('input', (e) => { const i = e.target as HTMLInputElement; st.light[id] = +i.value; slide(i, +i.value); lit(); });
  $('reverse').addEventListener('change', (e) => { st.light.reverse = (e.target as HTMLInputElement).checked; lit(); });
  $('barra').addEventListener('input', (e) => { st.light.bar = (e.target as HTMLInputElement).value; lit(); });
  $('ledBrush').addEventListener('input', (e) => { ledBrush = (e.target as HTMLInputElement).value; setBrush('led'); });
  $('unpaint').addEventListener('click', () => { st.light.keys = {}; paintLight(); lit(); });
  $<HTMLInputElement>('room').checked = st.room;
  $('room').addEventListener('change', (e) => { st.room = (e.target as HTMLInputElement).checked; on.room(st.room); touch(); });

  // ------------------------------------------------------------------- pincel
  function setBrush(b: typeof brush) { brush = b; for (const x of all('[data-brush]')) x.setAttribute('aria-pressed', String(x.dataset.brush === b)); document.documentElement.classList.toggle('painting', !!b); paintNote(); point(); }
  $('dock').addEventListener('click', (e) => {
    const t = e.target as HTMLElement, b = t.closest<HTMLElement>('[data-brush]')?.dataset.brush as 'cap' | 'led' | undefined;
    if (b) setBrush(brush === b ? null : b);
    if (t.closest('[data-clear]')) { st.mine = st.set = { ...st.mine!, keys: {} }; paintEditor(); on.tweak(st.mine, true); touch(); }
  });

  // ------------------------------------------------------------------- sonido
  $('voices').innerHTML = VOICES.map((v) => `<label class="voice"><input type="radio" name="voice" value="${v.id}" ${v.id === st.voice ? 'checked' : ''}><b>${v.name}</b></label>`).join('');
  const describe = () => { $('voice-note').textContent = VOICES.find((v) => v.id === st.voice)!.note; };
  describe();
  $('voices').addEventListener('change', (e) => { st.voice = (e.target as HTMLInputElement).value; describe(); on.voice(true); touch(); });
  // volver a tocar el que ya está puesto lo hace sonar otra vez
  $('voices').addEventListener('click', (e) => { const i = (e.target as HTMLElement).closest('.voice')?.querySelector('input'); if (i && e.target === i && i.value === st.voice) on.voice(true); });
  for (const id of ['volume', 'pitch'] as const) { $(id).addEventListener('input', (e) => { const i = e.target as HTMLInputElement; st[id] = +i.value; slide(i, +i.value); on.voice(false); touch(); }); $(id).addEventListener('change', () => on.voice(true)); }

  // ----------------------------------------------------------------- acciones
  $('lucky').addEventListener('click', () => {
    let s: KeycapSet; do s = SETS[Math.floor(Math.random() * SETS.length)]; while (s === st.set);
    group = s.group; setBrush(null); wear(s); paintSets();
  });
  const share = $('share'), shareText = share.innerHTML; let back = 0;
  share.addEventListener('click', async () => {
    const say = (t: string) => { share.textContent = t; clearTimeout(back); back = window.setTimeout(() => { share.innerHTML = shareText; }, 2200); };
    try { await navigator.clipboard.writeText(linkOf(st)); say('Enlace copiado'); } catch { history.replaceState(null, '', linkOf(st)); say('Está en la barra'); }
  });
  $('photo').addEventListener('click', () => on.photo());

  function paintNote() {
    $('set-note').textContent = brush === 'cap' ? 'Pincel de keycaps: toca o arrastra sobre las teclas.' : brush === 'led' ? 'Pincel de luz: toca o arrastra sobre las teclas.' : st.set.id === 'mia' ? st.set.note : `${st.set.name}. ${st.set.note}`;
  }
  paintNote(); paintLight(); paintSets(); open(tabs[0]);

  return {
    get painting() { return brush !== null; },
    brush(i) {
      if (!brush || i < 0) return false; const id = KEYS[i].id;
      if (brush === 'led') { if (st.light.keys[id] === ledBrush) return true; st.light.keys = { ...st.light.keys, [id]: ledBrush }; $('unpaint').hidden = false; lit(); }
      else { if (st.mine!.keys?.[id] === capBrush) return true; st.mine = st.set = { ...st.mine!, keys: { ...st.mine!.keys, [id]: capBrush } }; const c = $('editor').querySelector<HTMLElement>('[data-clear]'); if (c) c.hidden = false; on.tweak(st.mine, true); touch(); }
      return true;
    },
  };
}

const role = (id: string) => (id === 'esc' || id === 'enter' ? 'accent' : isMod(id) ? 'mods' : 'base');
const sameLook = (a: KeycapSet, b: KeycapSet) => (['mat', 'profile', 'legends', 'art', 'base', 'ink', 'mods', 'accent'] as const).every((k) => a[k] === b[k]) && JSON.stringify(a.rows) === JSON.stringify(b.rows);


/** Arrastrar con el mouse para recorrer una tira, como se hace con el dedo. */
function dragScroll(box: HTMLElement) {
  let from = 0, left = 0, live = false, moved = false;
  box.addEventListener('pointerdown', (e) => { if (e.pointerType !== 'mouse' || (e.target as HTMLElement).matches('input[type=range]')) return; live = true; moved = false; from = e.clientX; left = box.scrollLeft; });
  addEventListener('pointermove', (e) => { if (!live) return; const d = e.clientX - from; if (Math.abs(d) > 5) { moved = true; box.classList.add('dragging'); } if (moved) box.scrollLeft = left - d; });
  addEventListener('pointerup', () => { live = false; setTimeout(() => box.classList.remove('dragging')); });
  box.addEventListener('click', (e) => { if (moved) { e.preventDefault(); e.stopPropagation(); moved = false; } }, true);
  box.addEventListener('dragstart', (e) => e.preventDefault());
}
