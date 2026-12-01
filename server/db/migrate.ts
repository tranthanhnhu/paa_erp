import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { migrate } from 'drizzle-orm/mysql2/migrator';
import { sql } from 'drizzle-orm';
import { db } from './client';

/** Thư mục migrations: cạnh file đang chạy (server/db/ khi dev, server-dist/ khi chạy bản build). */
export function migrationsDir(): string {
  if (process.env.MIGRATIONS_DIR) return path.resolve(process.env.MIGRATIONS_DIR);
  const here = path.dirname(fileURLToPath(import.meta.url));
  for (const p of [path.join(here, 'migrations'), path.join(here, 'db', 'migrations')]) if (fs.existsSync(p)) return p;
  throw new Error('Không tìm thấy thư mục migrations');
}

export async function runMigrations() {
  // Tiếng Việt cần utf8mb4 — đặt mặc định cho database (bỏ qua nếu tài khoản không có quyền).
  await db.execute(sql`ALTER DATABASE CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci`).catch(() => undefined);
  await migrate(db, { migrationsFolder: migrationsDir() });
}

/**
 * Bổ sung dữ liệu khi nâng cấp bản đang dùng thật (chạy mỗi lần khởi động, chỉ làm khi còn thiếu):
 *  - Chưa có mùa vụ nào → tạo vụ đang trồng cho các lô đã trồng (theo ngày trồng của lô).
 *  - Chưa ai có cấp trên → mọi tài khoản (trừ chủ trại) đặt cấp trên là chủ trại.
 */
export async function upgradeData() {
  const { loadCollections, writeChanges } = await import('./repo');
  const { farmClock } = await import('../time');
  const today = farmClock().today;
  await db.transaction(async (tx) => {
    const st = await loadCollections(tx, ['plots', 'seasons', 'users']);
    const put: Record<string, unknown[]> = {};
    if (!st.seasons!.length && st.plots!.length) {
      put.seasons = st.plots!.filter((p) => p.crop !== 'trong' && p.plantDate && p.plantDate <= today).map((p) => ({
        id: `MV-${p.code}-${p.plantDate.slice(2, 4)}${p.plantDate.slice(5, 7)}`, plotId: p.id, crop: p.crop, cropName: p.cropName, variety: p.variety, startDate: p.plantDate, status: 'dang_trong',
      }));
    }
    const owner = st.users!.find((u) => u.roles.includes('OWNER') && !u.deleted);
    if (owner && !st.users!.some((u) => u.managerId)) {
      put.users = st.users!.filter((u) => u.id !== owner.id && !u.deleted).map((u) => ({ ...u, managerId: owner.id }));
    }
    if (Object.keys(put).length) await writeChanges(tx, { put, del: {} });
  });
}
