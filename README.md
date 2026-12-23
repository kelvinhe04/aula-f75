# Aula F75, pieza por pieza

Página en 3D de un teclado Aula F75 que se desarma con el scroll y al que se le pueden cambiar las keycaps, la luz y el sonido.

**[kelvinhe04.github.io/aula-f75](https://kelvinhe04.github.io/aula-f75/)**

## Cómo está hecha

- **Modelo**: `tools/blender/build_model.py` lo construye entero en Blender, con las medidas reales (1 unidad = 19.05 mm).
- **Escena**: Three.js. Las keycaps refractan lo que tienen debajo y cada tecla recibe la luz de su propio LED.
- **Scroll**: una línea de tiempo de GSAP (`src/story.ts`) que avanza con la página; Lenis la suaviza.
- **Letra**: `tools/font/build_font.py` dibuja la tipografía de los títulos a partir de las keycaps.
- **Keycaps**: los 108 juegos están en `src/data/sets.ts`, con su material, perfil, letras y colores. Para añadir uno, basta con agregar una entrada. Las ocho formas (OEM, Cherry, SA, MT3, ASA, DSA, XDA, MOA) se generan en `src/three/caps.ts`.
- **Luz**: once efectos en `src/three/rgb.ts`, con colores, velocidad, brillo y tecla por tecla.
- **Sonido**: trece switches con grabaciones reales, una por tecla en los Cherry y el Topre. `tools/sound/build_sounds.py` las recorta y las nivela; las fuentes y licencias están en `public/licencias-sonido.txt`.
- **Cursor**: `src/ui/cursor.ts`. La punta la dibuja el sistema con `cursor: url()`, así que no se atrasa; el marco que se engancha a las teclas va en un SVG encima. No aparece en pantallas táctiles ni con alto contraste.
- **Configuración**: `src/ui/setup.ts` la guarda en el navegador y la mete en un enlace para compartir.

## Comandos

```sh
npm install
npm run dev
npm run build
```

Para regenerar el modelo:

```sh
blender -b --factory-startup -P tools/blender/build_model.py -- build/f75-raw.glb
npx gltf-transform optimize build/f75-raw.glb public/models/f75.glb --compress meshopt --instance false --join false --flatten false --palette false --simplify false --texture-compress false
```

`npm run deploy` compila la página y la publica en GitHub Pages (rama `gh-pages`).

Proyecto personal, sin relación con AULA, EPOMAKER ni LEOBOG. Los juegos de keycaps son recreaciones con colores aproximados; sus nombres y diseños son de sus autores.
