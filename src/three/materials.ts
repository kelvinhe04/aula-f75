import * as THREE from 'three';
import { FIELD_SIZE } from './rgb';
import { COLS, ROWS } from './keys';

const V2 = (v: THREE.Vector2) => `vec2(${v.x.toFixed(3)}, ${v.y.toFixed(3)})`;

/** Uniforms compartidos por todo lo que se ilumina con los LED. */
export const shared = {
  uGlow: { value: 1 },
  uField: { value: null as THREE.Texture | null },
  /** 1 cuando la placa está pegada al PCB; baja al separar las capas. */
  uAttach: { value: 1 },
};

/** Azulejo repetible de esquirlas: rg = orientación, b = brillo, a = cercanía al borde. */
export function shardTexture(size = 256, cells = 7) {
  const rnd = (() => { let s = 91; return () => (s = (s * 16807) % 2147483647) / 2147483647; })();
  const pts = Array.from({ length: cells * cells }, (_, i) => ({ x: (i % cells) + rnd(), y: Math.floor(i / cells) + rnd(), a: rnd() * 6.283, k: 0.35 + rnd() * 0.65, v: rnd(), sx: 0.55 + rnd() * 0.9 }));
  const data = new Uint8Array(size * size * 4);
  for (let j = 0; j < size; j++) for (let i = 0; i < size; i++) {
    const x = (i / size) * cells, y = (j / size) * cells, cx = Math.floor(x), cy = Math.floor(y);
    let d1 = 9, d2 = 9, best = pts[0];
    for (let oy = -1; oy <= 1; oy++) for (let ox = -1; ox <= 1; ox++) {
      const gx = cx + ox, gy = cy + oy, p = pts[((gy + cells) % cells) * cells + ((gx + cells) % cells)];
      const px = p.x - ((gx + cells) % cells) + gx, py = p.y - ((gy + cells) % cells) + gy;
      const d = Math.abs(px - x) * p.sx + Math.abs(py - y);
      if (d < d1) { d2 = d1; d1 = d; best = p; } else if (d < d2) d2 = d;
    }
    const o = (j * size + i) * 4;
    data[o] = 127 + Math.cos(best.a) * best.k * 127; data[o + 1] = 127 + Math.sin(best.a) * best.k * 127;
    data[o + 2] = best.v * 255; data[o + 3] = 255 * Math.max(0, 1 - (d2 - d1) * 7);
  }
  const t = new THREE.DataTexture(data, size, size);
  t.wrapS = t.wrapT = THREE.RepeatWrapping; t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter;
  t.generateMipmaps = true; t.anisotropy = 4; t.needsUpdate = true;
  return t;
}

export function capUniforms(blank: THREE.Texture) {
  return {
    uGlow: shared.uGlow,
    uShardTex: { value: shardTexture() },
    uLegA: { value: blank }, uLegB: { value: blank },
    // x = set anterior, y = set nuevo; cada tecla elige con aSet
    uTop: { value: new THREE.Vector2(1, 1) }, uSide: { value: new THREE.Vector2(1, 1) },
    uRough: { value: new THREE.Vector2(0.3, 0.3) }, uShardK: { value: new THREE.Vector2(1, 1) }, uShine: { value: new THREE.Vector2(0, 0) },
    uMetal: { value: new THREE.Vector2(0, 0) }, uGrain: { value: new THREE.Vector2(0, 0) },
    /** Altura de la leyenda en la cara frontal; 0 si va arriba, como siempre. */
    uFront: { value: new THREE.Vector2(0, 0) },
  };
}
export type CapUniforms = ReturnType<typeof capUniforms>;

/**
 * Keycap translúcida. El cuerpo refracta lo que tiene debajo (el switch se ve
 * borroso, como en la foto) y el LED se calcula dentro: un foco al frente de la
 * tecla que se rompe contra las esquirlas.
 */
export function capMaterial(u: CapUniforms, transmissive: boolean) {
  const m = new THREE.MeshPhysicalMaterial({ color: 0xffffff, roughness: 0.3, ior: 1.42, thickness: transmissive ? 0.42 : 0, transmission: transmissive ? 1 : 0, specularIntensity: 0.9 });
  if (!transmissive) { m.transparent = true; m.depthWrite = true; }
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, u);
    s.vertexShader = s.vertexShader
      .replace('#include <common>', `#include <common>
        attribute vec3 aLed, aKey, aTopC, aSideC, aPosB, aNrmB; attribute float aSet;
        varying vec3 vLed, vTopC, vSideC, vLoc, vNrm; varying vec2 vKeyP; varying float vSet, vWide;`)
      // las dos ranuras pueden tener formas distintas: la tecla se funde de una a otra
      .replace('#include <beginnormal_vertex>', 'vec3 objectNormal = normalize(mix(normal, aNrmB, aSet));')
      .replace('#include <begin_vertex>', `vec3 transformed = mix(position, aPosB, aSet);
        vLed = aLed; vKeyP = aKey.xy; vWide = aKey.z; vTopC = aTopC; vSideC = aSideC; vSet = aSet; vLoc = transformed; vNrm = objectNormal;`);
    s.fragmentShader = s.fragmentShader
      .replace('#include <common>', `#include <common>
        uniform sampler2D uShardTex, uLegA, uLegB; uniform float uGlow; uniform vec2 uTop, uSide, uRough, uShardK, uShine, uMetal, uGrain, uFront;
        varying vec3 vLed, vTopC, vSideC, vLoc, vNrm; varying vec2 vKeyP; varying float vSet, vWide;
        float vh(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
        float vn(vec2 p) { vec2 i = floor(p), f = fract(p); f *= f * (3. - 2. * f); return mix(mix(vh(i), vh(i + vec2(1., 0.)), f.x), mix(vh(i + vec2(0., 1.)), vh(i + 1.), f.x), f.y); }
        // el lienzo de leyendas se mira desde arriba o, si van al frente, de cara a la persona
        vec4 legend(sampler2D t, float front, float topM, float frontM) {
          vec2 off = front > 0. ? vec2(vLoc.x, front - vLoc.y) : vLoc.xz;
          vec2 uv = (vKeyP + off + vec2(${(COLS / 2).toFixed(3)}, ${(ROWS / 2).toFixed(3)})) / vec2(${COLS.toFixed(3)}, ${ROWS.toFixed(3)});
          return texture2D(t, uv) * (front > 0. ? frontM : topM);
        }`)
      .replace('#include <color_fragment>', `
        vec3 capN = normalize(vNrm);
        float topM = smoothstep(.55, .86, capN.y);
        float frontM = smoothstep(.6, .8, capN.z);
        vec4 ink = mix(legend(uLegA, uFront.x, topM, frontM), legend(uLegB, uFront.y, topM, frontM), vSet);
        float metal = mix(uMetal.x, uMetal.y, vSet), grain = mix(uGrain.x, uGrain.y, vSet);
        float shine = mix(uShine.x, uShine.y, vSet), shardK = mix(uShardK.x, uShardK.y, vSet);
        float trans = mix(mix(uSide.x, uSide.y, vSet), mix(uTop.x, uTop.y, vSet), topM);
        // esquirlas: una capa en la superficie y otra más adentro, con paralaje
        vec3 an = abs(capN);
        vec3 wv = inverseTransformDirection(normalize(vViewPosition), viewMatrix);
        vec2 suv = an.y > .6 ? vLoc.xz : (an.x > an.z ? vLoc.zy : vLoc.xy);
        vec2 par = an.y > .6 ? wv.xz : (an.x > an.z ? wv.zy : wv.xy);
        suv += fract(vKeyP * vec2(.371, .719));
        vec4 sh1 = texture2D(uShardTex, suv * .62), sh2 = texture2D(uShardTex, suv * .9 - par * .12 + .37);
        float crack = mix(1., .42 + 1.15 * sh2.b * (.6 + .5 * sh1.b) + sh2.a * .35, shardK);
        diffuseColor.rgb = mix(vSideC, vTopC, topM) * mix(1., .9 + .16 * sh2.b, shardK);
        if (grain > 0.) {
          // veta: anillos muy alargados, distintos en cada tecla
          vec2 gp = (an.y > .6 ? vLoc.xz : (an.x > an.z ? vLoc.zy : vLoc.xy)) + vKeyP * 3.7;
          float n = vn(gp * vec2(1.1, 3.4)), ring = .5 + .5 * sin(gp.y * 34. + n * 9. + gp.x * 1.4);
          float fine = vn(gp * vec2(7., 120.));
          diffuseColor.rgb *= mix(1., .7 + .34 * smoothstep(.15, .95, ring) + .16 * fine, grain);
        }
        diffuseColor.rgb = diffuseColor.rgb * (1. - ink.a) + ink.rgb;`)
      .replace('#include <roughnessmap_fragment>', `float roughnessFactor = mix(uRough.x, uRough.y, vSet) * mix(1., .72 + .5 * sh1.b, shardK);
        roughnessFactor += metal * (vn(vLoc.xz * vec2(3., 110.) + vKeyP * 9.) - .5) * .05;
        roughnessFactor = mix(roughnessFactor, .5, ink.a);`)
      .replace('#include <metalnessmap_fragment>', 'float metalnessFactor = metal * (1. - ink.a);')
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
        normal = normalize(normal + (viewMatrix * vec4((sh1.r - .5) * 2., 0., (sh1.g - .5) * 2., 0.)).xyz * shardK * mix(.34, .09, topM));`)
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
        vec3 dv = vLoc - vec3(0., .37, .25); dv.x *= .92 / (1. + (vWide - 1.) * .42);
        float dd = dot(dv, dv), core = exp(-dd * 24.), wide = exp(-sqrt(dd) * 3.1);
        vec3 led = vLed * uGlow;
        totalEmissiveRadiance += (led * (wide * wide * 1.9 + wide * .2 + core * 2.6) * mix(1., .8, topM) + vec3(dot(led, vec3(.33))) * core * core * 1.5) * crack * trans * (1. - ink.a);
        totalEmissiveRadiance += (led * 1.5 + dot(led, vec3(.33)) * .25) * ink.a * shine * (.3 + wide * 1.6);`);
    if (transmissive) {
      s.fragmentShader = s.fragmentShader.replace('#include <transmission_fragment>',
        THREE.ShaderChunk.transmission_fragment.replace('material.transmission = transmission;', 'material.transmission = trans * (1. - ink.a);'));
    } else {
      s.fragmentShader = s.fragmentShader.replace('#include <opaque_fragment>', `diffuseColor.a = mix(1., .62, trans * (1. - ink.a));
        #include <opaque_fragment>`);
    }
  };
  m.customProgramCacheKey = () => `cap-${transmissive}`;
  return m;
}

/** Piezas repetidas por tecla (switches, LED): cada una recibe la luz de su propio LED. */
export function instancedLed<T extends THREE.MeshStandardMaterial>(m: T, code: string) {
  m.onBeforeCompile = (s) => {
    s.uniforms.uGlow = shared.uGlow;
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute vec3 aLed; varying vec3 vLed, vLoc;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvLed = aLed; vLoc = position;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nuniform float uGlow; varying vec3 vLed, vLoc;')
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>\n{ vec3 led = vLed * uGlow; ${code} }`);
  };
  m.customProgramCacheKey = () => `led-${code}`;
  return m;
}

/** Piezas únicas (placa, marco, perilla): leen el campo de luz bajo su posición. */
export function fieldLit<T extends THREE.MeshStandardMaterial>(m: T, code: string) {
  m.onBeforeCompile = (s) => {
    s.uniforms.uGlow = shared.uGlow; s.uniforms.uField = shared.uField; s.uniforms.uAttach = shared.uAttach;
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vLoc, vNrm;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvLoc = position; vNrm = normal;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nuniform float uGlow, uAttach; uniform sampler2D uField; varying vec3 vLoc, vNrm;')
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
        { vec3 field = texture2D(uField, vLoc.xz / ${V2(FIELD_SIZE)} + .5).rgb * uGlow; ${code} }`);
  };
  m.customProgramCacheKey = () => `field-${code}`;
  return m;
}

/** Mesa: un mapa de curvas de nivel, como el tapete real, bañado por el teclado. */
export function deskMaterial() {
  return new THREE.ShaderMaterial({
    uniforms: {
      uField: shared.uField, uGlow: shared.uGlow,
      uBg: { value: new THREE.Color() }, uLine: { value: new THREE.Color() }, uRoom: { value: 0 },
      uAlpha: { value: 1 }, uShadow: { value: 1 }, uLift: { value: 0 }, uTime: { value: 0 }, uRot: { value: 0 }, uFade: { value: 1 },
    },
    vertexShader: `varying vec2 vP; void main() { vec4 w = modelMatrix * vec4(position, 1.); vP = w.xz; gl_Position = projectionMatrix * viewMatrix * w; }`,
    fragmentShader: `
      varying vec2 vP; uniform sampler2D uField; uniform vec3 uBg, uLine; uniform float uGlow, uRoom, uAlpha, uShadow, uLift, uTime, uRot, uFade;
      vec3 perm(vec3 x) { return mod(((x * 34.) + 1.) * x, 289.); }
      float sn(vec2 v) {
        const vec4 C = vec4(.211324865405187, .366025403784439, -.577350269189626, .024390243902439);
        vec2 i = floor(v + dot(v, C.yy)), x0 = v - i + dot(i, C.xx), i1 = x0.x > x0.y ? vec2(1., 0.) : vec2(0., 1.);
        vec4 x12 = x0.xyxy + C.xxzz; x12.xy -= i1; i = mod(i, 289.);
        vec3 p = perm(perm(i.y + vec3(0., i1.y, 1.)) + i.x + vec3(0., i1.x, 1.));
        vec3 m = max(.5 - vec3(dot(x0, x0), dot(x12.xy, x12.xy), dot(x12.zw, x12.zw)), 0.); m *= m; m *= m;
        vec3 x = 2. * fract(p * C.www) - 1., h = abs(x) - .5, a0 = x - floor(x + .5);
        m *= 1.79284291400159 - .85373472095314 * (a0 * a0 + h * h);
        vec3 g; g.x = a0.x * x0.x + h.x * x0.y; g.yz = a0.yz * x12.xz + h.yz * x12.yw; return 130. * dot(m, g);
      }
      float box(vec2 p, vec2 b, float r) { vec2 q = abs(p) - b + r; return length(max(q, 0.)) + min(max(q.x, q.y), 0.) - r; }
      void main() {
        float ca = cos(uRot), sa = sin(uRot);
        vec2 k = mat2(ca, -sa, sa, ca) * vP;
        float d = box(k, vec2(8.47, 3.74), .4);
        vec2 q = vP * .085 + vec2(3.1, 1.7);
        float n = sn(q) * .62 + sn(q * 2.1 + 4.) * .27 + sn(q * 4.3 + 9.) * .08 + uTime * .006;
        float f = n * 9., w = fwidth(f);
        float line = 1. - smoothstep(.0, 1.5, abs(fract(f) - .5) / max(w, 1e-4));
        line *= 1. - smoothstep(.25, .6, w);
        // cada quinta curva es maestra, como en un mapa topográfico
        line *= mod(floor(f), 5.) < .5 ? 1. : .5;
        vec2 e = clamp(k, vec2(-7.6, -2.9), vec2(7.6, 2.9));
        vec3 field = texture2D(uField, e / ${V2(FIELD_SIZE)} + .5).rgb * uGlow;
        float near = exp(-max(d, 0.) * .55);
        vec3 spill = field * near * near * .16 * (1. - uRoom * .8);
        float falloff = exp(-dot(vP, vP) * .0016);
        vec3 col = uBg + spill;
        col += uLine * line * falloff * mix(.25 + .9 * near, 1., uRoom) + field * line * near * .5 * (1. - uRoom);
        // sombra de contacto: la caja es un rectángulo redondeado, se difumina al elevarse
        float s1 = 1. - smoothstep(-.35 - uLift * .5, .28 + uLift * 1.6, d), s2 = 1. - smoothstep(-1., 2.4 + uLift * 2., d);
        float sh = (s1 * .78 / (1. + uLift * .8) + s2 * .34) * uShadow;
        col *= 1. - sh * mix(.75, 1., uRoom) * .8;
        gl_FragColor = vec4(mix(uBg, col, uAlpha * uFade), 1.);
        #include <colorspace_fragment>
      }`,
  });
}
