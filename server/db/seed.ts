// Dữ liệu ban đầu.
//  - demo  : dữ liệu mẫu đầy đủ (400 con, kho, thu chi T11…), ngày mẫu dịch theo ngày hôm nay.
//  - clean : chỉ danh mục để đưa vào dùng thật (tài khoản, quyền, lô trồng, danh mục kho tồn = 0).
import { TRADES_SEED } from '../../src/mock/trade';
import bcrypt from 'bcryptjs';
import { sql } from 'drizzle-orm';
import { USERS } from '../../src/mock/users';
import { ANIMALS_SEED, MOVEMENTS_SEED } from '../../src/mock/herd';
import { FEED_CHECKS_SEED, MIX_BATCHES_SEED } from '../../src/mock/feed';
import { ROUNDS_SEED, VET_SCHEDULES_SEED, MEDICAL_SEED } from '../../src/mock/vet';
import { PLOTS, FERT_SEED, INSPECT_SEED, HARVEST_SEED, SEASONS_SEED, PLOT_COSTS_SEED } from '../../src/mock/crop';
import { ITEMS_SEED, TY_DEMO_ITEMS, LOTS_SEED, LOANS_SEED, TXNS_SEED, FUEL_COUNTS_SEED } from '../../src/mock/warehouse';
import { CASH_SEED, CASH_HISTORY_SEED, ATTENDANCE, ASSETS_SAMPLE } from '../../src/mock/finance';
import { REPORTS_SEED, TASKS_SEED, SCHEDULES_SEED, ROUTINES_SEED, ROUTINE_LOGS_SEED } from '../../src/mock/work';
import { APPROVALS_SEED } from '../../src/mock/approvals';
import { NOTIFICATIONS_SEED } from '../../src/mock/notifications';
import { buildPermissionSet } from '../../src/lib/permissions';
import { COLL_KEYS, type Collections } from '../../src/domain/model';
import { shiftDate } from '../../src/domain/commands';
import type { DB } from './client';
import { TABLES } from './schema';
import * as schema from './schema';
import { writeChanges } from './repo';
import { farmClock } from '../time';
import { tempPassword } from '../commands';

/** Ngày "hôm nay" của bộ dữ liệu mẫu. */
export const SEED_DAY = '2026-11-30';

const daysBetween = (a: string, b: string) => Math.round((Date.parse(`${b}T00:00:00Z`) - Date.parse(`${a}T00:00:00Z`)) / 86400000);
const DATE_RE = /^(\d{4}-\d{2}-\d{2})/;

/** Dịch mọi ngày trong dữ liệu mẫu (giá trị và khoá dạng YYYY-MM-DD…) thêm n ngày. */
export function shiftDates<T>(v: T, n: number): T {
  if (!n) return v;
  const fix = (s: string) => s.replace(DATE_RE, (d) => shiftDate(d, n));
  const walk = (x: unknown): unknown => {
    if (typeof x === 'string') return DATE_RE.test(x) ? fix(x) : x;
    if (Array.isArray(x)) return x.map(walk);
    if (x && typeof x === 'object') return Object.fromEntries(Object.entries(x).map(([k, val]) => [DATE_RE.test(k) ? fix(k) : k, walk(val)]));
    return x;
  };
  return walk(v) as T;
}

/** Phiếu kiểm kê kho thức ăn tuần trước (lệch 2 cuộn rơm ướt mốc — khớp báo cáo của Tuấn). */
const COUNTS_DEMO: Collections['counts'] = [
  {
    id: 'KK-TA-1123', wh: 'TA', date: '2026-11-23', by: 'u-tuan', status: 'da_gui', overviewPhotos: ['Toàn cảnh kho thức ăn'],
    lines: [
      { itemId: 'TA-CAM', book: 2100, actual: 2100, photos: [] },
      { itemId: 'TA-ROM', book: 128, actual: 126, photos: ['Rơm ướt mốc'], note: '2 cuộn ướt mốc do dột mái' },
      { itemId: 'TA-MATRI', book: 420, actual: 420, photos: [] },
      { itemId: 'TA-KHOANG', book: 42, actual: 42, photos: [] },
    ],
  },
];
/** Giờ vào ca sáng nay của người có tài khoản (A Pư chưa vào ca để thử nút). */
const SHIFTS_DEMO: Record<string, Collections['attendance'][number]['shifts']> = {
  'u-chien': { '2026-11-30': { in: '05:52' }, '2026-11-29': { in: '05:48', out: '17:10' } },
  'u-tuan': { '2026-11-30': { in: '06:40' }, '2026-11-29': { in: '06:35', out: '17:05' } },
  'u-tung': { '2026-11-30': { in: '06:05' } },
  'u-thuy': { '2026-11-30': { in: '06:20' } },
  'u-quang': { '2026-11-30': { in: '07:55' } },
};

export function demoCollections(): Collections {
  const users = USERS.map((u) => ({ ...u, lastLogin: '' }));
  return {
    users,
    perms: users.map((u) => buildPermissionSet(u.id, u.roles)),
    permLog: [
      { id: 'pl-1', at: '2026-11-20T10:12', by: 'u-huna', userId: 'u-chien', text: 'Bật “Kho · Xem” (để xem tồn thức ăn)' },
      { id: 'pl-2', at: '2026-11-30T08:00', by: 'u-huna', userId: 'u-quang', text: 'Chỉ Kế toán (Quang) được ghi thu/chi' },
    ],
    animals: ANIMALS_SEED,
    movements: MOVEMENTS_SEED,
    feedChecks: FEED_CHECKS_SEED,
    rounds: ROUNDS_SEED,
    vetSchedules: VET_SCHEDULES_SEED,
    medical: MEDICAL_SEED,
    plots: PLOTS,
    fert: FERT_SEED,
    inspections: INSPECT_SEED,
    harvests: HARVEST_SEED,
    items: [...ITEMS_SEED, ...TY_DEMO_ITEMS],
    lots: LOTS_SEED,
    loans: LOANS_SEED,
    txns: TXNS_SEED,
    counts: COUNTS_DEMO,
    fuelCounts: FUEL_COUNTS_SEED,
    cash: [...CASH_SEED, ...CASH_HISTORY_SEED],
    cashLocks: [],
    attendance: ATTENDANCE.map((a, i) => {
      const shifts = SHIFTS_DEMO[a.userId ?? ''];
      return { ...a, id: a.userId ?? `staff-${i + 1}`, shifts, days: shifts?.[SEED_DAY] ? { ...a.days, [SEED_DAY]: 'x' as const } : a.days };
    }),
    reports: REPORTS_SEED,
    tasks: TASKS_SEED,
    schedules: SCHEDULES_SEED,
    approvals: APPROVALS_SEED,
    notifications: NOTIFICATIONS_SEED,
    notifReads: [],
    settings: [{ id: 'assets', value: ASSETS_SAMPLE }],
    delegations: [
      { id: 'UQ-1128-01', area: 'cho_an', from: 'u-chien', to: 'u-apu', since: '2026-11-28', until: '2026-12-02', note: 'Chiến đi nhận bò ở Paksan', status: 'active', at: '2026-11-28T17:00' },
    ],
    routines: ROUTINES_SEED,
    routineLogs: ROUTINE_LOGS_SEED,
    mixes: MIX_BATCHES_SEED,
    seasons: SEASONS_SEED,
    plotCosts: PLOT_COSTS_SEED,
    trades: TRADES_SEED,
  };
}

export function cleanCollections(): Collections {
  const empty = Object.fromEntries(COLL_KEYS.map((k) => [k, []])) as unknown as Collections;
  const users = USERS.map((u) => ({ ...u, lastLogin: '', primaryDemo: false }));
  return {
    ...empty,
    users,
    perms: users.map((u) => buildPermissionSet(u.id, u.roles)),
    plots: PLOTS.map((p) => ({ ...p })),
    items: ITEMS_SEED.map((i) => ({ ...i, opening: 0, inQty: 0, outQty: 0, photo: undefined })),
    schedules: SCHEDULES_SEED,
    // Việc định kỳ mẫu + vụ đang trồng theo ngày trồng của từng lô (sửa được trong app).
    routines: ROUTINES_SEED,
    seasons: SEASONS_SEED.filter((x) => x.status === 'dang_trong'),
  };
}

export interface SeedOptions {
  mode: 'demo' | 'clean';
  /** 'demo' = mọi tài khoản mật khẩu "demo"; 'random' = mật khẩu tạm ngẫu nhiên (bắt đổi khi đăng nhập). */
  passwords: 'demo' | 'random';
  /** Mật khẩu đặt sẵn cho chủ trại (OWNER) — không bắt đổi. */
  ownerPassword?: string;
}

/** Xoá toàn bộ dữ liệu nghiệp vụ rồi nạp lại. Trả về danh sách tài khoản + mật khẩu. */
export async function seedDatabase(db: DB, opts: SeedOptions) {
  const base = opts.mode === 'demo' ? demoCollections() : cleanCollections();
  const data = opts.mode === 'demo' ? shiftDates(base, daysBetween(SEED_DAY, farmClock().today)) : base;
  const creds: { username: string; name: string; password: string }[] = [];
  await db.transaction(async (tx) => {
    for (const k of COLL_KEYS) await tx.delete(TABLES[k]);
    // Bảng rỗng → writeChanges giữ nguyên thứ tự mảng mẫu.
    await writeChanges(tx, { put: data, del: {} });
    for (const u of data.users) {
      const owner = !!opts.ownerPassword && u.roles.includes('OWNER');
      const password = owner ? opts.ownerPassword! : opts.passwords === 'demo' ? 'demo' : tempPassword();
      creds.push({ username: u.username, name: u.name, password: owner ? '(OWNER_PASSWORD)' : password });
      await tx.update(schema.users)
        .set({ passwordHash: await bcrypt.hash(password, 10), mustChangePassword: opts.passwords !== 'demo' && !owner, tokenVersion: sql`${schema.users.tokenVersion} + 1` })
        .where(sql`${schema.users.id} = ${u.id}`);
    }
  });
  return creds;
}
