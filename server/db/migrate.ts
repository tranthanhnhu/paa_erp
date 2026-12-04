import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { readMigrationFiles } from 'drizzle-orm/migrator';
import { sql } from 'drizzle-orm';
import { db } from './client';

/** Thư mục migrations: cạnh file đang chạy (server/db/ khi dev, server-dist/ khi chạy bản build). */
export function migrationsDir(): string {
  if (process.env.MIGRATIONS_DIR) return path.resolve(process.env.MIGRATIONS_DIR);
  const here = path.dirname(fileURLToPath(import.meta.url));
  for (const p of [path.join(here, 'migrations'), path.join(here, 'db', 'migrations')]) if (fs.existsSync(p)) return p;
  throw new Error('Không tìm thấy thư mục migrations');
}

/** Lỗi "đã có rồi" — gặp khi lần chạy trước bị ngắt giữa chừng (DDL MySQL tự commit, không rollback được). */
const ALREADY = new Set(['ER_TABLE_EXISTS_ERROR', 'ER_DUP_KEYNAME', 'ER_DUP_FIELDNAME', 'ER_MULTIPLE_PRI_KEY']);
const errCode = (e: unknown): string | undefined => {
  for (let x: unknown = e; x; x = (x as { cause?: unknown }).cause) if ((x as { code?: string }).code) return (x as { code: string }).code;
  return undefined;
};

/** drizzle-kit sinh `serial AUTO_INCREMENT` — MySQL chấp nhận nhưng MariaDB (Hostinger) báo lỗi cú pháp.
 *  `serial` = BIGINT UNSIGNED NOT NULL AUTO_INCREMENT UNIQUE; cột đã là PRIMARY KEY nên bỏ UNIQUE thừa. */
export const mariaCompat = (stmt: string) => stmt.replace(/\bserial AUTO_INCREMENT\b/g, 'bigint unsigned AUTO_INCREMENT');

/**
 * Chạy migrations — tương thích bảng __drizzle_migrations của drizzle, nhưng CHẠY TIẾP ĐƯỢC:
 * câu lệnh nào đã làm xong ở lần chạy dở trước (bảng/index/cột đã có) thì bỏ qua thay vì dừng hẳn.
 * Câu lệnh lỗi thật thì báo kèm đầu câu SQL để biết hỏng ở đâu.
 */
export async function runMigrations() {
  // Tiếng Việt cần utf8mb4 — đặt mặc định cho database (bỏ qua nếu tài khoản không có quyền).
  await db.execute(sql`ALTER DATABASE CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci`).catch(() => undefined);
  await db.execute(sql`create table if not exists __drizzle_migrations (id serial primary key, hash text not null, created_at bigint)`);
  const [rows] = (await db.execute(sql`select created_at from __drizzle_migrations order by created_at desc limit 1`)) as unknown as [{ created_at: number | string }[]];
  const last = rows.length ? Number(rows[0].created_at) : -1;
  for (const m of readMigrationFiles({ migrationsFolder: migrationsDir() })) {
    if (m.folderMillis <= last) continue;
    for (const stmt of m.sql) {
      if (!stmt.trim()) continue;
      try {
        await db.execute(sql.raw(mariaCompat(stmt)));
      } catch (e) {
        if (ALREADY.has(errCode(e) ?? '')) continue;
        throw new Error(`Migration lỗi ở câu: ${stmt.trim().slice(0, 80)}…`, { cause: e });
      }
    }
    await db.execute(sql`insert into __drizzle_migrations (hash, created_at) values (${m.hash}, ${m.folderMillis})`);
    console.log(`Đã cập nhật cấu trúc database: ${m.folderMillis}`);
  }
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
    const st = await loadCollections(tx, ['plots', 'seasons', 'users', 'perms', 'permLog', 'trades']);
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
    // Một lần: IT (ADMIN) được nâng lên toàn quyền theo bộ quyền mẫu mới. Đánh dấu bằng dòng nhật ký để sau này chủ trại chỉnh tay không bị ghi đè.
    const MARK = 'pl-it-full-v1';
    if (!st.permLog!.some((l) => l.id === MARK)) {
      const { buildPermissionSet } = await import('../../src/lib/permissions');
      const its = st.users!.filter((u) => u.roles.includes('ADMIN') && !u.deleted);
      put.perms = its.map((u) => buildPermissionSet(u.id, u.roles));
      put.permLog = [{ id: MARK, at: farmClock().now, by: owner?.id ?? its[0]?.id ?? 'system', userId: its[0]?.id ?? 'system', text: 'Nâng IT lên toàn quyền' }];
    }
    // Quyền "Sổ mua bán bò" (module trade) mới thêm: bộ quyền cũ chưa có → chủ trại & IT toàn quyền, người khác tắt (chủ trại tự bật cho ai cần).
    const missing = (put.perms as typeof st.perms ?? st.perms!).filter((p) => !p.modules.trade);
    if (missing.length) {
      const top = new Set(st.users!.filter((u) => u.roles.some((r) => r === 'OWNER' || r === 'ADMIN')).map((u) => u.id));
      const on = top.size ? { view: true, create: true, edit: true, confirm: true, approve: true } : undefined;
      const off = { view: false, create: false, edit: false, confirm: false, approve: false };
      const fixed = missing.map((p) => ({ ...p, modules: { ...p.modules, trade: top.has(p.userId) && on ? on : off } }));
      put.perms = [...((put.perms as typeof st.perms) ?? []).filter((p) => !fixed.some((f) => f.userId === p.userId)), ...fixed];
    }
    // Dòng mua cũ chưa có mã đơn → mã mua lẻ ML-YYMMDD-01, -02… theo thứ tự trong ngày.
    const loose = st.trades!.filter((t) => t.kind === 'mua' && !t.orderNo).sort((a, b) => (a.at < b.at ? -1 : a.at > b.at ? 1 : a.id < b.id ? -1 : 1));
    if (loose.length) {
      const { nextOrderNo } = await import('../../src/domain/trade');
      const all = [...st.trades!];
      put.trades = loose.map((t) => {
        const row = { ...t, orderNo: nextOrderNo(all, t.at.slice(0, 10), 'ML') };
        all.push(row);
        return row;
      });
    }
    if (Object.keys(put).length) await writeChanges(tx, { put, del: {} });
  });
}
