import { defineConfig, type Plugin } from 'vite';
import react from '@vitejs/plugin-react';
import { fileURLToPath, URL } from 'node:url';
import { readFileSync } from 'node:fs';

// CSP estricta solo en producción (en desarrollo Vite inyecta scripts inline para HMR).
const csp = (): Plugin => ({
  name: 'lumen-csp',
  apply: 'build',
  transformIndexHtml(html) {
    const policy =
      "default-src 'self'; script-src 'self' 'wasm-unsafe-eval'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; font-src 'self' data:; worker-src 'self' blob:; connect-src 'self' blob: data: https://raw.githubusercontent.com https://github.com https://release-assets.githubusercontent.com https://objects.githubusercontent.com https://api.github.com; frame-src blob:;";
    return html.replace('</title>', `</title>\n    <meta http-equiv="Content-Security-Policy" content="${policy}" />`);
  },
});

// La fuente se incrusta como bytes en un chunk diferido: no depende de fetch(file://) en Electron.
const fontBinary = (): Plugin => ({
  name: 'lumen-font-binary',
  enforce: 'pre',
  load(id) {
    const file = id.split('?')[0];
    if (!file.toLowerCase().endsWith('.ttf')) return null;
    const data = readFileSync(file).toString('base64');
    return `export default Uint8Array.from(atob(${JSON.stringify(data)}), (c) => c.charCodeAt(0));`;
  },
});

export default defineConfig({
  base: './',
  plugins: [fontBinary(), react(), csp()],
  resolve: {
    alias: { '@': fileURLToPath(new URL('./src', import.meta.url)) },
  },
  server: { port: 5173, strictPort: true },
  build: { target: 'es2022', outDir: 'dist', chunkSizeWarningLimit: 1500, assetsInlineLimit: 600_000 },
  optimizeDeps: { exclude: ['pdfjs-dist'] },
});
