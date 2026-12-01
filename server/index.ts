// Điểm chạy chính: node server-dist/index.mjs (bản build) hoặc `npm run dev:server`.
import { env } from './env';
import { runMigrations, upgradeData } from './db/migrate';
import { createApp } from './app';
import { db, pool } from './db/client';
import * as schema from './db/schema';
import { seedDatabase } from './db/seed';

/** Lần chạy đầu (database trống): tự nạp dữ liệu để dùng được ngay, không cần SSH. */
async function seedIfEmpty() {
  if (env.seedOnEmpty === 'off') return;
  const any = await db.select({ id: schema.users.id }).from(schema.users).limit(1);
  if (any.length) return;
  const demo = env.seedOnEmpty === 'demo';
  if (!demo && env.isProd && env.ownerPassword.length < 8) throw new Error('Database trống: đặt OWNER_PASSWORD (≥ 8 ký tự) cho tài khoản huna rồi khởi động lại');
  const creds = await seedDatabase(db, { mode: demo ? 'demo' : 'clean', passwords: demo ? 'demo' : 'random', ownerPassword: demo ? undefined : env.ownerPassword || undefined });
  console.log(`Đã tạo dữ liệu ban đầu (${demo ? 'mẫu' : 'dùng thật'}). Tài khoản: ${creds.map((c) => c.username).join(', ')}`);
  if (!demo) console.log('→ Đăng nhập huna bằng OWNER_PASSWORD, vào Quản trị → từng người → "Đặt lại mật khẩu" để lấy mật khẩu tạm gửi cho họ.');
}

async function main() {
  await runMigrations();
  await seedIfEmpty();
  await upgradeData();
  const app = createApp();
  const server = app.listen(env.port, () => {
    console.log(`PAA Farm ERP chạy ở cổng ${env.port}${env.demoMode ? ' (DEMO_MODE)' : ''}`);
  });
  const stop = () => {
    server.close(() => {
      pool.end().finally(() => process.exit(0));
    });
    setTimeout(() => process.exit(0), 5000).unref();
  };
  process.on('SIGTERM', stop);
  process.on('SIGINT', stop);
}

main().catch((e) => {
  console.error('Không khởi động được:', e);
  process.exit(1);
});
