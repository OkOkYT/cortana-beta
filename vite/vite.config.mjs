import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vite';

const root = new URL('../', import.meta.url);
const file = (name) => fileURLToPath(new URL(name, root));

const DEV_CSP =
  "default-src 'self'; script-src 'self' 'unsafe-inline'; style-src 'self' 'unsafe-inline'; " +
  "img-src 'self' data: https: http: blob:; media-src 'self' data: https: blob: mediastream:; " +
  "worker-src 'self' blob:; connect-src 'self' https: http: ws: wss:";

export default defineConfig(({ command }) => ({
  base: './',
  server: { host: '127.0.0.1', port: 5173, strictPort: true },
  plugins:
    command === 'serve'
      ? [
          {
            name: 'dev-csp',
            transformIndexHtml(html) {
              return html.replace(
                /(<meta\s+http-equiv="Content-Security-Policy"\s+content=")[^"]*(")/,
                `$1${DEV_CSP}$2`
              );
            },
          },
        ]
      : [
          {
            name: 'copy-static-files',
            generateBundle() {
              for (const name of ['renderer.js', 'voice-bar/voice-bar.js']) {
                this.emitFile({ type: 'asset', fileName: name, source: fs.readFileSync(file(name), 'utf8') });
              }
              const assetsDir = file('assets');
              for (const name of fs.readdirSync(assetsDir)) {
                const full = `${assetsDir}/${name}`;
                if (!fs.statSync(full).isFile()) continue;
                this.emitFile({ type: 'asset', fileName: `assets/${name}`, source: fs.readFileSync(full) });
              }
            },
          },
        ],
  build: {
    outDir: 'dist',
    emptyOutDir: true,
    rollupOptions: {
      input: {
        main: file('index.html'),
        voicebar: file('voice-bar/voice-bar.html'),
      },
    },
  },
}));
