// npm run seed                → dữ liệu mẫu đầy đủ, mật khẩu "demo" (khi DEMO_MODE=1) hoặc mật khẩu tạm ngẫu nhiên
// npm run seed -- --clean     → chỉ danh mục để dùng thật, mật khẩu tạm ngẫu nhiên (bắt đổi khi đăng nhập lần đầu)
import { runMigrations } from './db/migrate';
import { seedDatabase } from './db/seed';
import { db, pool } from './db/client';
import { env } from './env';

const args = new Set(process.argv.slice(2));
const mode = args.has('--clean') ? 'clean' : 'demo';
const passwords = args.has('--demo-passwords') || (mode === 'demo' && env.demoMode) ? 'demo' : 'random';

if (!args.has('--yes') && env.isProd) {
  console.error('Lệnh này XOÁ TOÀN BỘ dữ liệu hiện có. Chạy lại với --yes để xác nhận.');
  process.exit(1);
}

await runMigrations();
const creds = await seedDatabase(db, { mode, passwords });
console.log(`\nĐã nạp dữ liệu ${mode === 'demo' ? 'MẪU' : 'DANH MỤC (dùng thật)'}.\n`);
console.log('Tài khoản đăng nhập:');
for (const c of creds) console.log(`  ${c.username.padEnd(8)} ${c.name.padEnd(10)} mật khẩu: ${c.password}`);
if (passwords === 'random') console.log('\n→ Gửi riêng mật khẩu tạm cho từng người. Lần đăng nhập đầu sẽ phải đổi mật khẩu.');
await pool.end();
