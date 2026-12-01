// Điểm chạy chính: node server-dist/index.mjs (bản build) hoặc `npm run dev:server`.
import http from 'node:http';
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

/** Gom cả chuỗi lỗi gốc (drizzle bọc lỗi MySQL trong `cause`). */
function describe(e: unknown): string {
  const parts: string[] = [];
  for (let x: unknown = e, i = 0; x && i < 5; x = (x as { cause?: unknown }).cause, i++) {
    const o = x as { code?: string; sqlMessage?: string; message?: string };
    parts.push([o.code, o.sqlMessage ?? o.message?.split('\n')[0]].filter(Boolean).join(': '));
  }
  return parts.join(' ← ');
}

// Mở cổng NGAY (Hostinger đòi listen() trong 3 giây), rồi mới tạo bảng / nạp dữ liệu.
// Trong lúc khởi động hoặc khi khởi động lỗi: trả 503 kèm lý do, không tắt tiến trình (tránh khởi động lại liên tục).
let handler: import('express').Express | null = null;
let failure: string | null = null;

const server = http.createServer((req, res) => {
  if (handler) return handler(req, res);
  res.writeHead(503, { 'content-type': 'text/plain; charset=utf-8', 'retry-after': '5' });
  res.end(failure ? `PAA Farm khởi động lỗi: ${failure}` : 'PAA Farm đang khởi động, thử lại sau vài giây…');
});
server.listen(env.port, () => console.log(`PAA Farm ERP mở cổng ${env.port}${env.demoMode ? ' (DEMO_MODE)' : ''}, đang khởi động…`));

async function main() {
  await runMigrations();
  await seedIfEmpty();
  await upgradeData();
  handler = createApp();
  console.log('PAA Farm ERP sẵn sàng');
}

const stop = () => {
  server.close(() => {
    pool.end().finally(() => process.exit(0));
  });
  setTimeout(() => process.exit(0), 5000).unref();
};
process.on('SIGTERM', stop);
process.on('SIGINT', stop);

main().catch((e) => {
  failure = describe(e);
  console.error('Không khởi động được:', failure);
  console.error(e);
});
