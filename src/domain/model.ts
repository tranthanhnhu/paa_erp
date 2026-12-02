import type { SettingRow } from './settings';
// Mô hình dữ liệu dùng chung cho trình duyệt và máy chủ.
// Mỗi "collection" là một bảng MySQL; server trả về / nhận các bản ghi đúng kiểu này.

import type { User } from '@/mock/users';
import type { Animal, HerdMovement } from '@/mock/herd';
import type { FeedCheck, MixBatch } from '@/mock/feed';
import type { MorningRound, VetSchedule, MedicalCase } from '@/mock/vet';
import type { Trade } from './trade';
import type { Plot, Fertilizing, Inspection, HarvestLog, Season, PlotCost } from '@/mock/crop';
import type { Delegation, Routine, RoutineLog } from './org';
import type { Item, StockLot, ToolLoan, StockTxn, FuelCount, WhCode } from '@/mock/warehouse';
import type { CashEntry, Attendance } from '@/mock/finance';
import type { WorkReport, Task, ReportSchedule } from '@/mock/work';
import type { Approval } from '@/mock/approvals';
import type { PermissionSet, PermissionChange } from '@/lib/permissions';

export interface StockCount {
  id: string;
  wh: WhCode;
  date: string;
  by: string;
  lines: { itemId: string; book: number; actual: number; photos: string[]; note?: string }[];
  overviewPhotos: string[];
  status: 'nhap' | 'da_gui';
}

export interface Notification {
  id: string;
  at: string;
  title: string;
  body: string;
  kind: 'canh_bao' | 'cho_duyet' | 'he_thong';
  level: 'cao' | 'tb' | 'thap';
  /** userIds, hoặc ['*'] cho tất cả */
  to: string[];
  link?: string;
  linkLabel?: string;
}

export interface CashLock {
  id: string; // YYYY-MM
  by: string;
  at: string;
}

export interface NotifRead {
  id: string; // `${userId}|${notifId}`
  userId: string;
  notifId: string;
}

export interface AttendanceRow extends Attendance {
  id: string;
}

/** Toàn bộ dữ liệu nghiệp vụ, dạng mảng bản ghi. */
export interface Collections {
  users: User[];
  perms: PermissionSet[];
  permLog: PermissionChange[];
  animals: Animal[];
  movements: HerdMovement[];
  feedChecks: FeedCheck[];
  rounds: MorningRound[];
  vetSchedules: VetSchedule[];
  medical: MedicalCase[];
  plots: Plot[];
  fert: Fertilizing[];
  inspections: Inspection[];
  harvests: HarvestLog[];
  items: Item[];
  lots: StockLot[];
  loans: ToolLoan[];
  txns: StockTxn[];
  counts: StockCount[];
  fuelCounts: FuelCount[];
  cash: CashEntry[];
  cashLocks: CashLock[];
  attendance: AttendanceRow[];
  reports: WorkReport[];
  tasks: Task[];
  schedules: ReportSchedule[];
  approvals: Approval[];
  notifications: Notification[];
  notifReads: NotifRead[];
  /** Cấu hình trại (src/domain/settings.ts) — id = khoá cấu hình. */
  settings: SettingRow[];
  /** Ủy quyền mảng việc cho người khác (src/domain/org.ts). */
  delegations: Delegation[];
  /** Việc định kỳ + nhật ký từng lần làm. */
  routines: Routine[];
  routineLogs: RoutineLog[];
  /** Mẻ phối trộn thức ăn. */
  mixes: MixBatch[];
  /** Mùa vụ từng lô + chi phí lô. */
  seasons: Season[];
  plotCosts: PlotCost[];
  /** Sổ mua bán bò (src/domain/trade.ts). */
  trades: Trade[];
}

export type CollKey = keyof Collections;
export type Rec<K extends CollKey> = Collections[K][number];

export const COLL_KEYS: CollKey[] = [
  'users', 'perms', 'permLog', 'animals', 'movements', 'feedChecks', 'rounds', 'vetSchedules', 'medical', 'plots', 'fert', 'inspections',
  'harvests', 'items', 'lots', 'loans', 'txns', 'counts', 'fuelCounts', 'cash', 'cashLocks', 'attendance', 'reports', 'tasks', 'schedules',
  'approvals', 'notifications', 'notifReads', 'settings', 'delegations', 'routines', 'routineLogs', 'mixes', 'seasons', 'plotCosts', 'trades',
];

/** Khóa chính của từng collection (perms khóa theo userId). */
export function keyOf<K extends CollKey>(k: K, r: Rec<K>): string {
  return k === 'perms' ? (r as PermissionSet).userId : (r as { id: string }).id;
}

/** Collection hiển thị theo thứ tự thêm vào (bản ghi mới nằm cuối); còn lại bản mới nằm đầu. */
export const APPEND_COLLS = new Set<CollKey>(['users', 'perms', 'animals', 'plots', 'fert', 'harvests', 'items', 'lots', 'schedules', 'attendance', 'notifReads', 'routines', 'seasons']);

/** Thay đổi do một lệnh tạo ra: thêm mới / ghi đè (upsert) / xóa theo khóa. */
export interface ChangeSet {
  put: Partial<Collections>;
  del: Partial<Record<CollKey, string[]>>;
}

/** Áp ChangeSet vào bộ dữ liệu trong bộ nhớ (dùng ở trình duyệt). */
export function applyChanges<K extends CollKey>(k: K, list: Collections[K], put: Collections[K] | undefined, del: string[] | undefined): Collections[K] {
  if (!put?.length && !del?.length) return list;
  const removed = new Set(del ?? []);
  const incoming = new Map<string, Rec<K>>();
  for (const r of (put ?? []) as Rec<K>[]) incoming.set(keyOf(k, r), r);
  const out: Rec<K>[] = [];
  for (const r of list as Rec<K>[]) {
    const id = keyOf(k, r);
    if (removed.has(id)) continue;
    if (incoming.has(id)) {
      out.push(incoming.get(id)!);
      incoming.delete(id);
    } else out.push(r);
  }
  const fresh = [...incoming.values()];
  return (APPEND_COLLS.has(k) ? [...out, ...fresh] : [...fresh.reverse(), ...out]) as Collections[K];
}

/** Ảnh đã tải lên máy chủ: /uploads/<uuid>.<ext>. Chuỗi khác là nhãn ảnh mẫu. */
export const PHOTO_URL_RE = /^\/uploads\/[0-9a-f-]{36}\.(?:jpg|png|webp|pdf)$/;
export const isPhotoUrl = (s: string) => PHOTO_URL_RE.test(s);
