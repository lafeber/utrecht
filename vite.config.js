import { defineConfig } from 'vite';

// 3DBAG through our own address, for browsers that may not call it directly. netlify.toml does the same in production.
const proxy = {
  '/3dbag': { target: 'https://api.3dbag.nl', changeOrigin: true, rewrite: p => p.replace(/^\/3dbag/, '') },
};

export default defineConfig({
  // every address relative to the page, so that the game also works in a folder, such as lafeber.github.io/utrecht/
  base: './',
  define: { __BUILD__: JSON.stringify(Date.now().toString(36)) },
  server: { port: 8080, proxy },
  preview: { port: 8080, proxy },
  worker: { format: 'es' },
  build: { target: 'es2022', chunkSizeWarningLimit: 900 },
});
