// Tạo gói upload lên Hostinger: ../paa-farm-hostinger.zip
// Gói đã build sẵn (giao diện + máy chủ 1 file kèm thư viện) → trên hosting KHÔNG cần npm install / build.
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';

for (const need of ['dist/index.html', 'server-dist/index.mjs', 'server-dist/migrations']) {
  if (!fs.existsSync(need)) throw new Error(`Thiếu ${need} — chạy "npm run build" trước`);
}
const stage = path.resolve('node_modules/.tmp/hostinger');
fs.rmSync(stage, { recursive: true, force: true });
fs.mkdirSync(stage, { recursive: true });

fs.cpSync('dist', path.join(stage, 'dist'), { recursive: true });
fs.cpSync('server-dist', path.join(stage, 'server-dist'), { recursive: true, filter: (f) => !f.endsWith('.map') });
fs.copyFileSync('.env.example', path.join(stage, '.env.example'));
fs.copyFileSync('DEPLOY.md', path.join(stage, 'DEPLOY.md'));
const pkg = JSON.parse(fs.readFileSync('package.json', 'utf8'));
fs.writeFileSync(
  path.join(stage, 'package.json'),
  JSON.stringify(
    {
      name: pkg.name,
      version: pkg.version,
      private: true,
      type: 'module',
      main: 'server-dist/index.mjs',
      scripts: { start: 'node server-dist/index.mjs', seed: 'node server-dist/seed.mjs' },
      engines: { node: '>=18.18' },
      dependencies: {},
    },
    null,
    2,
  ) + '\n',
);

const out = path.resolve('..', 'paa-farm-hostinger.zip');
fs.rmSync(out, { force: true });
execFileSync('zip', ['-qr', out, '.'], { cwd: stage });
console.log(`Đã tạo ${out} (${Math.round(fs.statSync(out).size / 1024)} KB)`);
