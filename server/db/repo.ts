// Đọc / ghi collection nghiệp vụ một cách tổng quát (bảng ↔ bản ghi cùng tên trường).
import { asc, eq, inArray, sql, getTableColumns } from 'drizzle-orm';
import type { MySqlColumn, MySqlTable } from 'drizzle-orm/mysql-core';
import { TABLES } from './schema';
import type { DB, Tx } from './client';
import { APPEND_COLLS, COLL_KEYS, keyOf, type ChangeSet, type Collections, type CollKey, type Rec } from '../../src/domain/model';

type Conn = DB | Tx;
/** Trường chỉ có ở máy chủ — không bao giờ trả ra ngoài. */
const SERVER_ONLY = new Set(['sortPos', 'passwordHash', 'tokenVersion', 'mustChangePassword']);

const tableOf = (k: CollKey) => TABLES[k] as unknown as MySqlTable;
const columnsOf = (k: CollKey) => getTableColumns(tableOf(k)) as Record<string, MySqlColumn>;
const pkOf = (k: CollKey): MySqlColumn => {
  const pk = Object.values(columnsOf(k)).find((c) => c.primary);
  if (!pk) throw new Error(`Bảng ${k} thiếu khóa chính`);
  return pk;
};

export function rowToRec<K extends CollKey>(_k: K, row: Record<string, unknown>): Rec<K> {
  const out: Record<string, unknown> = {};
  for (const [key, v] of Object.entries(row)) if (v !== null && v !== undefined && !SERVER_ONLY.has(key)) out[key] = v;
  return out as unknown as Rec<K>;
}

function recToRow(k: CollKey, rec: Record<string, unknown>): Record<string, unknown> {
  const row: Record<string, unknown> = {};
  for (const [key, col] of Object.entries(columnsOf(k)) as [string, { notNull: boolean; hasDefault: boolean; default: unknown }][]) {
    if (SERVER_ONLY.has(key)) continue;
    // Trường bỏ trống: cột NOT NULL có mặc định → dùng mặc định (vd users.deleted = false), còn lại NULL.
    row[key] = rec[key] !== undefined ? rec[key] : col.notNull && col.hasDefault ? col.default : null;
  }
  return row;
}

export async function loadCollection<K extends CollKey>(conn: Conn, k: K): Promise<Collections[K]> {
  const t = tableOf(k);
  const cols = columnsOf(k);
  const rows = (await conn.select().from(t).orderBy(asc(cols.sortPos), asc(pkOf(k)))) as Record<string, unknown>[];
  return rows.map((r) => rowToRec(k, r)) as Collections[K];
}

export async function loadCollections(conn: Conn, keys: readonly CollKey[]): Promise<Partial<Collections>> {
  const out: Partial<Collections> = {};
  for (const k of keys) (out as Record<string, unknown>)[k] = await loadCollection(conn, k);
  return out;
}

export const loadAll = (conn: Conn) => loadCollections(conn, COLL_KEYS) as Promise<Collections>;

/**
 * Ghi ChangeSet: bản ghi đã có → UPDATE, bản mới → INSERT (sort_pos đầu/cuối), del → DELETE.
 * Trả về ChangeSet đã chuẩn hoá (đúng như dữ liệu đọc lại từ DB) để gửi cho trình duyệt.
 */
export async function writeChanges(tx: Tx, ch: ChangeSet): Promise<ChangeSet> {
  const out: ChangeSet = { put: {}, del: {} };
  for (const k of Object.keys(ch.put) as CollKey[]) {
    const recs = (ch.put[k] ?? []) as Rec<typeof k>[];
    if (!recs.length) continue;
    const t = tableOf(k);
    const cols = columnsOf(k);
    const pk = pkOf(k);
    const ids = recs.map((r) => keyOf(k, r));
    if (new Set(ids).size !== ids.length) throw new Error(`Trùng khóa trong ${k}`);
    const existing = new Set(((await tx.select({ id: pk }).from(t).where(inArray(pk, ids))) as { id: string }[]).map((r) => r.id));
    const fresh = recs.filter((r) => !existing.has(keyOf(k, r)));
    for (const r of recs) {
      if (!existing.has(keyOf(k, r))) continue;
      await tx.update(t).set(recToRow(k, r as unknown as Record<string, unknown>)).where(eq(pk, keyOf(k, r)));
    }
    if (fresh.length) {
      const [{ lo, hi }] = (await tx.select({ lo: sql<number>`coalesce(min(${cols.sortPos}), 0)`, hi: sql<number>`coalesce(max(${cols.sortPos}), 0)` }).from(t)) as { lo: number; hi: number }[];
      const append = APPEND_COLLS.has(k);
      // Bản mới nằm đầu: phần tử đầu mảng nhận sort_pos nhỏ nhất.
      const rows = fresh.map((r, i) => ({ ...recToRow(k, r as unknown as Record<string, unknown>), sortPos: append ? Number(hi) + 1 + i : Number(lo) - fresh.length + i }));
      for (let i = 0; i < rows.length; i += 200) await tx.insert(t).values(rows.slice(i, i + 200));
    }
    (out.put as Record<string, unknown>)[k] = recs.map((r) => rowToRec(k, JSON.parse(JSON.stringify(r)) as Record<string, unknown>));
  }
  for (const k of Object.keys(ch.del) as CollKey[]) {
    const ids = ch.del[k] ?? [];
    if (!ids.length) continue;
    await tx.delete(tableOf(k)).where(inArray(pkOf(k), ids));
    out.del[k] = ids;
  }
  return out;
}
