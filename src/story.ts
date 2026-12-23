import gsap from 'gsap';

/** Todo lo que cambia con el scroll. La cámara orbita alrededor de (tx, ty, tz). */
export const REST = {
  az: 0, el: 50, dist: 24, tx: 0, ty: 0, tz: 0, fov: 28, sx: 0, sy: 0, fit: 1, user: 0,
  y: 0, rx: 0, ry: 0, rz: 0, room: 0, glow: 1, desk: 1, explode: 0, part: 0, feet: 0,
  hs: 0, hy: 0, hr: 0, hsOpen: 0, hsPress: 0,
};
export type Shot = typeof REST;

/**
 * Una unidad de tiempo por capítulo: 0 portada, 1 keycaps, 2 despiece,
 * 3 switch, 4 conexión, 5 configurador, 6 ficha.
 */
export function buildStory(shot: Shot, tall: boolean, short = false) {
  const v = (wide: number, narrow: number) => (tall ? narrow : wide);
  Object.assign(shot, REST, { az: v(-9, -52), el: v(47, 40), dist: v(23.5, 15.5), ty: v(0, 0), sy: v(-0.06, -0.09), sx: v(0, 0) });
  const tl = gsap.timeline({ paused: true, defaults: { ease: 'sine.inOut', duration: 1 } });

  // 0 → 1: se acerca hasta el Esc de metal y luego baja a ras de las teclas
  tl.to(shot, { az: -20, el: 31, dist: v(5.4, 5), tx: v(-6.7, -7), ty: 0.4, tz: -2.45, sx: 0, sy: 0, fit: v(1, 0.2), glow: 1.1, duration: 0.66, ease: 'power2.inOut' }, 0);
  tl.to(shot, { az: -31, el: 27, ease: 'none', duration: 0.18 }, 0.66);
  tl.to(shot, { az: v(-38, -40), el: v(17, 24), dist: v(9.4, 6.4), tx: v(-3.4, -4.4), ty: 0.5, tz: 0.4, sy: v(0.25, 0.17), fit: v(1, 0.35), duration: 0.3 }, 0.84);
  // 1: recorre las keycaps
  tl.to(shot, { az: v(26, 22), el: v(15, 22), tx: v(3.2, 3.4), tz: 0.4, ease: 'none', duration: 0.64 }, 1.14);
  // 1 → 2: se enciende el cuarto y el teclado se eleva
  tl.to(shot, { room: 1, glow: 0.32, duration: 0.3, ease: 'power2.inOut' }, 1.78);
  tl.to(shot, { desk: 0, duration: 0.22 }, 1.98);
  tl.to(shot, { az: v(-31, -62), el: v(15, 18), dist: v(38, 26.5), tx: 0, ty: v(0.7, 0.6), tz: 0, sx: v(0.075, 0), sy: v(0, 0.05), fit: 1, y: 0.2, duration: 0.42 }, 1.8);
  // 2: se separa en capas y gira despacio
  tl.to(shot, { explode: 1, ease: 'none', duration: 0.5 }, 2.08);
  tl.to(shot, { az: v(-22, -54), ease: 'none', duration: 0.62 }, 2.22);
  // el título se va y el despiece ocupa su sitio, con las etiquetas a la derecha
  tl.to(shot, { sx: v(-0.07, -0.075), dist: v(35, 26.5), duration: 0.24 }, 2.26);
  // 2 → 3: un switch se queda; el resto sale de cuadro
  // las keycaps se abren, el switch pasa por el hueco y el resto cae
  tl.to(shot, { part: 1, duration: 0.13, ease: 'none' }, 2.76);
  tl.to(shot, { y: v(-19, -36), duration: 0.32, ease: 'power1.in' }, 2.86);
  tl.to(shot, { hs: 1, duration: 0.36, ease: 'power2.inOut' }, 2.86);
  tl.to(shot, { az: 0, el: 14, dist: v(4.4, 4.4), tx: 0, ty: v(0.12, 0.16), sx: v(0.19, 0), sy: v(0, -0.13), fit: v(1, 0.62), hr: 32, duration: 0.36, ease: 'power2.inOut' }, 2.86);
  // 3: se abre, se vuelve a cerrar y se pulsa
  tl.to(shot, { hsOpen: 1, duration: 0.24 }, 3.22);
  if (!tall) tl.to(shot, { dist: 6, ty: 0.36, duration: 0.24 }, 3.22).to(shot, { dist: 4.4, ty: 0.12, duration: 0.18 }, 3.5);
  tl.to(shot, { hr: 78, ease: 'none', duration: 0.5 }, 3.1);
  tl.to(shot, { hsOpen: 0, duration: 0.18 }, 3.5);
  tl.to(shot, { hr: 26, duration: 0.24 }, 3.54);
  tl.to(shot, { hsPress: 1, duration: 0.13, ease: 'none' }, 3.7);
  tl.to(shot, { hsPress: 0, duration: 0.07, ease: 'power2.out' }, 3.87);
  // 3 → 4: vuelve el teclado entero, visto por detrás
  tl.set(shot, { explode: 0, part: 0 }, 3.9);
  tl.to(shot, { hy: 6, duration: 0.14, ease: 'power2.in' }, 3.88);
  tl.set(shot, { hs: 0 }, 4.03);
  tl.set(shot, { az: 214 }, 3.93).set(shot, { az: 180 + v(24, 24) }, 3.94);
  tl.fromTo(shot, { y: -9 }, { y: 0, duration: 0.2, ease: 'power2.out', immediateRender: false }, 3.94);
  tl.to(shot, { el: v(13, 15), dist: v(13.5, 10.5), tx: v(-3.6, -4.2), ty: -0.3, tz: -3.2, sx: 0, sy: v(-0.1, -0.12), fit: v(1, 0.6), duration: 0.12, ease: 'none' }, 3.92);
  tl.to(shot, { desk: 1, duration: 0.14 }, 4.02);
  // 4: baja las patas y rodea la esquina
  tl.to(shot, { feet: 1, duration: 0.24, ease: 'power2.inOut' }, 4.18);
  tl.to(shot, { az: 180 + v(-24, -14), dist: v(15, 11.5), ease: 'none', duration: 0.62 }, 4.16);
  // 4 → 5: de noche otra vez, listo para personalizar
  tl.to(shot, { room: 0, glow: 1, duration: 0.24, ease: 'power2.inOut' }, 4.78);
  tl.to(shot, { az: v(0, -58), el: v(50, 44), dist: short ? 35 : v(25.5, 15.5), tx: 0, ty: 0, tz: 0, sx: short ? 0.205 : 0, sy: short ? 0.03 : v(-0.045, -0.13), fit: 1, feet: 0, duration: 0.28, ease: 'power2.inOut' }, 4.7);
  tl.to(shot, { user: 1, duration: 0.04 }, 4.95);
  // 5 → 6: se aleja mientras entra la ficha
  tl.to(shot, { user: 0, duration: 0.15 }, 5.72);
  tl.to(shot, { el: v(24, 26), az: v(-16, -50), dist: v(30, 20), sy: v(-0.24, -0.27), duration: 0.5, ease: 'power2.inOut' }, 5.72);
  tl.set({}, {}, 7);
  return tl;
}
