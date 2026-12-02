import { build } from 'esbuild';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const root = path.resolve(__dirname, '..');
const outdir = path.join(root, 'dist-electron');

fs.mkdirSync(outdir, { recursive: true });

await build({
  entryPoints: [
    path.join(root, 'electron', 'main.ts'),
    path.join(root, 'electron', 'preload.ts'),
    path.join(root, 'electron', 'store.ts'),
  ],
  outdir,
  outExtension: { '.js': '.cjs' },
  bundle: true,
  platform: 'node',
  target: 'node22',
  format: 'cjs',
  external: ['electron', 'electron-updater'],
  sourcemap: false,
  logLevel: 'info',
});
