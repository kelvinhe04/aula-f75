import * as THREE from 'three';
import { KEYS } from './keys';

const K = '"M PLUS 1 Variable", "Microsoft YaHei", "PingFang SC", "Noto Sans SC", sans-serif';

function tex(w: number, h: number, aniso: number, flipY: boolean, draw: (g: CanvasRenderingContext2D) => void) {
  const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d')!);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = aniso; t.flipY = flipY;
  return t;
}

/** Panel trasero: rótulos en chino como en la unidad real, grano del plástico y sombra dentro de los huecos. */
export const portsTexture = (aniso: number) => tex(2048, 445, aniso, true, (g) => {
  const k = 2048 / 69, F = 'Inter, "Segoe UI", "Microsoft YaHei", "PingFang SC", "Noto Sans SC", sans-serif';
  g.fillStyle = '#222326'; g.fillRect(0, 0, 2048, 445);
  let s = 7; const r = () => (s = (s * 16807) % 2147483647) / 2147483647;
  for (let i = 0; i < 26000; i++) { g.fillStyle = r() > 0.5 ? 'rgba(255,255,255,.035)' : 'rgba(0,0,0,.09)'; g.fillRect(r() * 2048, r() * 445, 2 + r() * 2, 2 + r() * 2); }
  // los cantos biselados atrapan la luz; dentro de cada hueco no llega
  const hole = (x: number, y: number, w: number, h: number, c: number) => { g.beginPath(); g.roundRect((x - w / 2) * k, (y - h / 2) * k, w * k, h * k, c * k); g.fill(); };
  g.strokeStyle = '#4a4c51'; g.lineWidth = 0.42 * k; g.beginPath(); g.roundRect(0.45 * k, 0.45 * k, 68.1 * k, 14.1 * k, 1.7 * k); g.stroke();
  g.fillStyle = '#44464b'; hole(12.75, 8.45, 16.4, 8.7, 1.1); hole(35.15, 8.45, 15.1, 7.2, 3.6); hole(55.6, 8.45, 15, 9, 1.7);
  g.fillStyle = '#0c0d0f'; hole(12.75, 8.45, 15.1, 7.4, 0.6); hole(35.15, 8.45, 13.8, 5.9, 2.9); hole(55.6, 8.45, 13.7, 7.7, 1.1);
  g.fillStyle = '#e4e9f2'; g.textAlign = 'center';
  const text = (label: string, x: number, y: number, w: number) => { g.font = `400 56px ${F}`; g.font = `400 ${(56 * w * k) / g.measureText(label).width}px ${F}`; g.fillText(label, x * k, y * k); };
  text('USB接收器', 12.2, 3.45, 10.4); text('BT', 28.5, 3.3, 2.3); text('有线', 34.4, 3.45, 4.2); text('2.4G', 41.4, 3.3, 4.5); text('Type-C接口', 56.1, 3.2, 11.6);
});

/** Placa de la base. Sin número de serie: ese dato es de una unidad concreta. */
export const labelTexture = (aniso: number) => tex(1024, 518, aniso, false, (g) => {
  const bg = g.createLinearGradient(0, 0, 1024, 518); bg.addColorStop(0, '#c9d0d2'); bg.addColorStop(0.5, '#e6ebec'); bg.addColorStop(1, '#b9c1c4');
  g.fillStyle = bg; g.fillRect(0, 0, 1024, 518); g.strokeStyle = '#8b9498'; g.lineWidth = 5; g.strokeRect(16, 16, 992, 486);
  g.fillStyle = '#5b6468'; g.textAlign = 'center'; g.font = '400 96px "F75 Legend"'; g.fillText('AULA', 222, 262);
  g.fillRect(418, 70, 3, 378); g.textAlign = 'left';
  g.font = `700 50px ${K}`; g.fillText('三模机械键盘', 462, 128);
  g.font = `500 27px ${K}`; g.fillText('Three-mode mechanical keyboard', 462, 176); g.fillText('型号: F75', 462, 246); g.fillText('DC 5V  700mA', 462, 294); g.fillText('Made in China', 462, 342);
});

/** Serigrafía y pistas del PCB. */
export const pcbTexture = (aniso: number) => tex(2048, 916, aniso, false, (g) => {
  const sx = 2048 / 17, sy = 916 / 7.6, X = (x: number) => (x + 8.5) * sx, Y = (z: number) => (z + 3.8) * sy;
  g.fillStyle = '#0d1a16'; g.fillRect(0, 0, 2048, 916);
  let s = 11; const r = () => (s = (s * 16807) % 2147483647) / 2147483647;
  g.strokeStyle = '#1d3a2f'; g.lineWidth = 2.2;
  for (const k of KEYS) for (let n = 0; n < 5; n++) {
    let x = X(k.cx) + (r() - 0.5) * 90, y = Y(k.cz) + (r() - 0.5) * 90; g.beginPath(); g.moveTo(x, y);
    for (let i = 0; i < 4; i++) { const d = Math.floor(r() * 4), l = 18 + r() * 70; x += [l, -l, 0, l * 0.7][d]; y += [0, 0, l, l * 0.7][d]; g.lineTo(x, y); } g.stroke();
  }
  g.strokeStyle = g.fillStyle = '#cfd8d2'; g.lineWidth = 2; g.textAlign = 'left'; g.font = `600 15px ${K}`;
  for (const k of KEYS) {
    g.strokeRect(X(k.cx) - 44, Y(k.cz) - 44, 88, 88); g.fillText(`SW${k.i + 1}`, X(k.cx) - 40, Y(k.cz) - 28);
    g.fillStyle = '#c79a4a'; for (const [dx, dy] of [[24, -32], [-16, -32]]) { g.beginPath(); g.arc(X(k.cx) + dx, Y(k.cz) + dy, 6, 0, 7); g.fill(); } g.fillStyle = '#cfd8d2';
  }
  g.font = '400 30px "F75 Legend"'; g.fillText('F75', X(5.9), Y(-1.86));
});
