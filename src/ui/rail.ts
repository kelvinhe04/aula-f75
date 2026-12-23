/**
 * Barra de desplazamiento propia: una keycap que corre por un riel, con una
 * marca por capítulo. En pantallas táctiles se queda la del sistema, que ya es
 * discreta y no tiene flechas.
 */
export function mountRail(chapters: HTMLElement[], names: string[], go: (y: number, instant: boolean) => void) {
  const rail = document.getElementById('rail')!, thumb = rail.querySelector<HTMLElement>('.thumb')!, ticks = rail.querySelector<HTMLElement>('.ticks')!;
  const max = () => document.documentElement.scrollHeight - innerHeight;
  let H = 1, T = 1, hold: number | null = null;
  ticks.innerHTML = names.map((n, i) => `<button type="button" tabindex="-1" data-i="${i}" aria-label="${n}"><span>${n}</span></button>`).join('');
  const marks = [...ticks.children] as HTMLElement[];

  function layout() {
    H = rail.clientHeight; T = thumb.offsetHeight; const m = max();
    chapters.forEach((c, i) => { marks[i].style.top = `${(Math.min(1, c.offsetTop / m) * (H - T) + T / 2).toFixed(1)}px`; });
    paint();
  }
  function paint() {
    const p = Math.min(1, Math.max(0, scrollY / (max() || 1)));
    thumb.style.transform = `translateY(${(p * (H - T)).toFixed(1)}px)`; thumb.setAttribute('aria-valuenow', String(Math.round(p * 100)));
    let on = 0; chapters.forEach((c, i) => { if (scrollY >= c.offsetTop - 2) on = i; });
    marks.forEach((m, i) => m.classList.toggle('here', i === on)); thumb.setAttribute('aria-valuetext', names[on]);
  }
  const at = (y: number) => go((Math.min(H - T, Math.max(0, y)) / (H - T)) * max(), true);

  thumb.addEventListener('pointerdown', (e) => { hold = e.clientY - thumb.getBoundingClientRect().top; thumb.setPointerCapture(e.pointerId); rail.classList.add('held'); e.preventDefault(); });
  thumb.addEventListener('pointermove', (e) => { if (hold !== null) at(e.clientY - rail.getBoundingClientRect().top - hold); });
  const drop = () => { hold = null; rail.classList.remove('held'); };
  thumb.addEventListener('pointerup', drop); thumb.addEventListener('pointercancel', drop);
  thumb.addEventListener('keydown', (e) => {
    const page = innerHeight * 0.9, d = { ArrowDown: 80, ArrowUp: -80, PageDown: page, PageUp: -page, Home: -1e9, End: 1e9 }[e.key]; if (!d) return;
    e.preventDefault(); go(Math.min(max(), Math.max(0, scrollY + d)), false);
  });
  ticks.addEventListener('click', (e) => { const b = (e.target as HTMLElement).closest<HTMLElement>('[data-i]'); if (b) go(chapters[+b.dataset.i!].offsetTop + (b.dataset.i === '0' ? 0 : innerHeight * 0.35), false); });
  addEventListener('scroll', paint, { passive: true }); addEventListener('resize', layout); new ResizeObserver(layout).observe(document.body); layout();
}
