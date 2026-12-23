# Aula F75, pieza por pieza

Página en 3D de un teclado Aula F75 que se desarma con el scroll y al que se le pueden cambiar las keycaps y la luz.

**[kelvinhe04.github.io/aula-f75](https://kelvinhe04.github.io/aula-f75/)**

## Cómo está hecha

- **Modelo**: `tools/blender/build_model.py` lo construye entero en Blender, con las medidas reales (1 unidad = 19.05 mm).
- **Escena**: Three.js. Las keycaps refractan lo que tienen debajo y cada tecla recibe la luz de su propio LED.
- **Scroll**: una línea de tiempo de GSAP (`src/story.ts`) que avanza con la página; Lenis la suaviza.
- **Letra**: `tools/font/build_font.py` dibuja la tipografía de los títulos a partir de las keycaps.
- **Keycaps y luces**: están en `src/data/sets.ts`. Para añadir un juego, basta con agregar una entrada.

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

Proyecto personal, sin relación con AULA, EPOMAKER ni LEOBOG.
