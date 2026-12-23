import { SETS, type KeycapSet } from '../data/sets';
import { EFFECTS, type Effect } from '../three/rgb';

/** Luces sueltas para quien no quiera la que viene a juego con las keycaps. */
const PALETTES: { id: string; name: string; colors: string[] | null }[] = [
  { id: 'match', name: 'A juego con las keycaps', colors: null },
  { id: 'rainbow', name: 'Arcoíris', colors: ['#ff0040', '#ff7a00', '#ffe600', '#00ff6a', '#00c8ff', '#5b2bff', '#ff00c8'] },
  { id: 'ocean', name: 'Azul', colors: ['#0050ff', '#00c8ff', '#0030ff'] },
  { id: 'cane', name: 'Verde caña', colors: ['#7dff2a', '#b8ff4a', '#38e01a'] },
  { id: 'lava', name: 'Rojo', colors: ['#ff0a1e', '#ff3c00', '#ff0040'] },
  { id: 'white', name: 'Blanco', colors: ['#dfe9ff', '#ffffff', '#cfdcff'] },
];

export interface StudioState { set: KeycapSet; palette: string[]; effect: Effect; room: boolean }

export function mountStudio(state: StudioState, on: { set(s: StudioState): void; light(s: StudioState): void; room(v: boolean): void }) {
  const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;
  let palette = PALETTES[0];
  const colors = () => palette.colors ?? state.set.palette;
  const ink = (s: KeycapSet) => (s.id === 'pudin' || s.id === 'brasa' || s.id === 'glaciar' ? '#fff' : s.ink);

  $('sets').innerHTML = SETS.map((s) => `<label class="set" style="--a:${s.chip[0]};--b:${s.id === 'pudin' ? s.chip[1] : s.chip[0]};--g:${s.palette[1]};--k:${ink(s)}">
    <input type="radio" name="set" value="${s.id}" ${s === state.set ? 'checked' : ''}><span class="key" aria-hidden="true"><i>${s.id === 'printstream' ? 'E' : 'A'}</i></span>${s.name}</label>`).join('');
  $('effects').innerHTML = EFFECTS.map((e) => `<label><input type="radio" name="effect" value="${e.id}"><span>${e.name}</span></label>`).join('');

  const paint = () => {
    $('set-note').textContent = state.set.note;
    $('palettes').innerHTML = PALETTES.map((p) => { const c = p.colors ?? state.set.palette; return `<label title="${p.name}"><input type="radio" name="palette" value="${p.id}" aria-label="${p.name}" ${p === palette ? 'checked' : ''}><span class="sw" style="--s:conic-gradient(${[...c, c[0]].join(',')})"></span></label>`; }).join('');
    document.querySelectorAll<HTMLInputElement>('[name=effect]').forEach((i) => { i.checked = i.value === state.effect; });
    document.documentElement.style.setProperty('--led', colors()[1]);
  };
  paint();

  $('sets').addEventListener('change', (e) => {
    state.set = SETS.find((s) => s.id === (e.target as HTMLInputElement).value)!;
    // cada juego trae su luz: al cambiarlo se vuelve a la que le corresponde
    palette = PALETTES[0]; state.palette = state.set.palette; state.effect = state.set.effect;
    paint(); on.set(state);
  });
  $('palettes').addEventListener('change', (e) => { const id = (e.target as HTMLInputElement).value; palette = PALETTES.find((p) => p.id === id)!; state.palette = colors(); document.documentElement.style.setProperty('--led', colors()[1]); on.light(state); });
  $('effects').addEventListener('change', (e) => { state.effect = (e.target as HTMLInputElement).value as Effect; on.light(state); });
  $<HTMLInputElement>('room').addEventListener('change', (e) => { state.room = (e.target as HTMLInputElement).checked; on.room(state.room); });
}
