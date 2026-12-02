import { createServer } from 'vite';
import { spawn } from 'child_process';
import path from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const root = path.resolve(__dirname, '..');

// 1. Build electron main & preload
await import('./build-electron.mjs');
await import('./make-icon.mjs');

// 2. Start Vite dev server
const server = await createServer({ root });
await server.listen();
const address = server.httpServer?.address();
const port = typeof address === 'object' && address ? address.port : 5173;
const devUrl = `http://localhost:${port}`;
console.log(`[dev] Vite running at ${devUrl}`);

// 3. Launch Electron
const electronBin = path.join(
  root,
  'node_modules',
  'electron',
  'dist',
  process.platform === 'win32' ? 'electron.exe' : 'electron'
);

const child = spawn(electronBin, ['.'], {
  cwd: root,
  stdio: 'inherit',
  env: {
    ...process.env,
    VITE_DEV_SERVER_URL: devUrl,
  },
});

child.on('exit', async (code) => {
  await server.close();
  process.exit(code ?? 0);
});
