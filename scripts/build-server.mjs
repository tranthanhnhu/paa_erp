// Đóng gói máy chủ thành 1 file ESM (kèm thư viện) → server-dist/. Không cần npm install trên hosting.
import { build } from 'esbuild';
import fs from 'node:fs';
import path from 'node:path';

const out = 'server-dist';
fs.rmSync(out, { recursive: true, force: true });
await build({
  entryPoints: { index: 'server/index.ts', seed: 'server/seed-cli.ts' },
  outdir: out,
  outExtension: { '.js': '.mjs' },
  bundle: true,
  platform: 'node',
  format: 'esm',
  target: 'node18',
  tsconfig: 'tsconfig.server.json',
  sourcemap: 'linked',
  legalComments: 'none',
  logLevel: 'warning',
  // Thư viện CommonJS cần `require` trong bundle ESM.
  banner: { js: "import { createRequire as __cr } from 'node:module'; const require = __cr(import.meta.url);" },
});
fs.cpSync('server/db/migrations', path.join(out, 'migrations'), { recursive: true });
const kb = (f) => Math.round(fs.statSync(path.join(out, f)).size / 1024);
console.log(`server-dist/index.mjs ${kb('index.mjs')} KB · seed.mjs ${kb('seed.mjs')} KB · migrations ✓`);
