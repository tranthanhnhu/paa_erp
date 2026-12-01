// Cấu hình từ biến môi trường (Hostinger hPanel → Node.js → Environment variables, hoặc file .env).
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

/** Thư mục chứa file đang chạy (server/ khi dev, server-dist/ khi chạy bản build). */
const HERE = path.dirname(fileURLToPath(import.meta.url));

/** Nạp file .env (nếu có) — không ghi đè biến đã đặt sẵn. */
function loadDotEnv() {
  for (const file of [path.resolve(process.cwd(), '.env'), path.resolve(HERE, '..', '.env')]) {
    if (!fs.existsSync(file)) continue;
    for (const line of fs.readFileSync(file, 'utf8').split(/\r?\n/)) {
      const m = line.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*?)\s*$/);
      if (!m || line.trim().startsWith('#')) continue;
      const v = m[2].replace(/^(['"])(.*)\1$/, '$2');
      if (process.env[m[1]] === undefined) process.env[m[1]] = v;
    }
  }
}
loadDotEnv();

const isProd = process.env.NODE_ENV === 'production';

function required(name: string, devDefault?: string): string {
  const v = process.env[name];
  if (v) return v;
  if (!isProd && devDefault !== undefined) return devDefault;
  throw new Error(`Thiếu biến môi trường ${name}`);
}

/** DATABASE_URL, hoặc từng phần DB_HOST / DB_PORT / DB_USER / DB_PASSWORD / DB_NAME (khỏi lo mã hoá ký tự đặc biệt). */
function databaseUrl(): string {
  const { DB_HOST, DB_PORT, DB_USER, DB_PASSWORD, DB_NAME } = process.env;
  if (!process.env.DATABASE_URL && DB_USER && DB_NAME) {
    const e = encodeURIComponent;
    return `mysql://${e(DB_USER)}:${e(DB_PASSWORD ?? '')}@${DB_HOST ?? '127.0.0.1'}:${DB_PORT ?? '3306'}/${e(DB_NAME)}`;
  }
  return required('DATABASE_URL', 'mysql://paa:paa_dev_pw@127.0.0.1:3307/paa_farm');
}

const jwtSecret = required('JWT_SECRET', 'dev-only-secret-change-me-0123456789abcdef');
if (isProd && jwtSecret.length < 32) throw new Error('JWT_SECRET phải dài ít nhất 32 ký tự');

export const env = {
  isProd,
  port: Number(process.env.PORT ?? 3000),
  databaseUrl: databaseUrl(),
  jwtSecret,
  /** Thư mục lưu ảnh — đặt NGOÀI thư mục ứng dụng để không mất ảnh khi deploy lại. */
  uploadDir: path.resolve(process.env.UPLOAD_DIR ?? path.join(process.cwd(), 'uploads')),
  /** Thư mục bản build giao diện (vite build). */
  staticDir: path.resolve(process.env.STATIC_DIR ?? path.join(HERE, '..', 'dist')),
  /** Bật đăng nhập nhanh bằng avatar + nút đặt lại dữ liệu mẫu. KHÔNG bật khi dùng thật. */
  demoMode: process.env.DEMO_MODE === '1' || process.env.DEMO_MODE === 'true',
  /** Múi giờ trang trại — mọi ngày/giờ ghi phiếu theo giờ này. */
  timeZone: process.env.FARM_TZ ?? 'Asia/Vientiane',
  /** Đặt "1" khi chạy sau HTTPS (Hostinger có SSL) để cookie chỉ gửi qua https. */
  secureCookie: process.env.COOKIE_SECURE ? process.env.COOKIE_SECURE === '1' : isProd,
  /** Database trống khi khởi động → tự nạp: 'clean' (dùng thật) hoặc 'demo' (dữ liệu mẫu). */
  seedOnEmpty: (process.env.SEED_ON_EMPTY ?? 'clean') as 'clean' | 'demo' | 'off',
  /** Mật khẩu ban đầu của tài khoản chủ trại (huna) khi tự nạp dữ liệu dùng thật. */
  ownerPassword: process.env.OWNER_PASSWORD ?? '',
};
