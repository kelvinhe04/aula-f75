import { defineConfig } from 'vite';

export default defineConfig({
  // rutas relativas: funciona igual en local y en kelvinhe04.github.io/aula-f75/
  base: './',
  build: { target: 'es2022', chunkSizeWarningLimit: 900 },
});
