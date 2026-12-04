// Tổ chức trang trại: bộ phận (menu lớn), mảng việc (để ủy quyền), cấp trên – cấp dưới, việc định kỳ.
// Dùng chung trình duyệt + máy chủ (thuần TypeScript, không phụ thuộc React).
import { canDo, type Level, type ModuleKey, type PermissionSet } from '@/lib/permissions';
import type { User } from '@/mock/users';

// ===================== Bộ phận (menu chính) =====================
export type DeptKey = 'dieu_hanh' | 'bo' | 'thu_y' | 'trong_trot' | 'kho' | 'tai_chinh' | 'cong_viec' | 'quan_tri' | 'mua_ban';

export interface Dept {
  key: DeptKey;
  name: string;
  color: string;
  desc: string;
  /** Module thuộc bộ phận — có quyền ở module nào thì thấy bộ phận đó. */
  modules: ModuleKey[];
  /** Trang mở khi bấm vào bộ phận. */
  home: string;
  /** Mục chính là một trang (không phải nhóm module) — không dùng để suy ra bộ phận của module. */
  page?: boolean;
}

export const DEPTS: Dept[] = [
  { key: 'dieu_hanh', name: 'Điều hành', color: '#166534', desc: 'Tổng quan trại, phê duyệt, cảnh báo, báo cáo', modules: ['farm', 'reports'], home: '/d/dieu_hanh' },
  { key: 'mua_ban', name: 'Mua bán bò & trâu', color: '#B45309', desc: 'Mua theo đơn, bán ra — tự tính lãi từng con', modules: ['trade'], home: '/admin/trades', page: true },
  { key: 'bo', name: 'Bò & thức ăn', color: '#92400E', desc: 'Đàn, chuồng, chế độ ăn, phối trộn, cho ăn', modules: ['herd', 'feed'], home: '/d/bo' },
  { key: 'thu_y', name: 'Thú y & ATSH', color: '#DC2626', desc: 'Đánh giá đàn, ca bệnh, tiêm phòng, ngừng thuốc', modules: ['vet'], home: '/d/thu_y' },
  { key: 'trong_trot', name: 'Trồng trọt', color: '#65A30D', desc: 'Vùng trồng, mùa vụ, thu hoạch, chi phí, năng suất', modules: ['crop'], home: '/d/trong_trot' },
  { key: 'kho', name: 'Kho', color: '#2563EB', desc: '4 kho, nhập xuất, kiểm kê, xăng dầu', modules: ['warehouse'], home: '/d/kho' },
  { key: 'tai_chinh', name: 'Kế toán & mua hàng', color: '#0F766E', desc: 'Đề xuất mua, thu chi, chi phí, chấm công', modules: ['accounting', 'cash'], home: '/d/tai_chinh' },
  { key: 'cong_viec', name: 'Công việc', color: '#7C3AED', desc: 'Việc định kỳ, việc giao, báo cáo, đội của tôi', modules: ['work'], home: '/d/cong_viec' },
  { key: 'quan_tri', name: 'Quản trị', color: '#334155', desc: 'Tài khoản, phân quyền, danh mục', modules: ['admin'], home: '/d/quan_tri' },
];
export const DEPT = Object.fromEntries(DEPTS.map((d) => [d.key, d])) as Record<DeptKey, Dept>;
export const deptOfModule = (m: ModuleKey): Dept => DEPTS.find((d) => !d.page && d.modules.includes(m)) ?? DEPTS[0];

// ===================== Mảng việc (giao lại / ủy quyền) =====================
export interface WorkArea {
  key: string;
  dept: DeptKey;
  label: string;
  /** Module chính: ai có quyền "Sửa" ở module này là người phụ trách mảng. */
  module: ModuleKey;
  /** Quyền cấp cho người được ủy quyền trong thời gian ủy quyền. */
  grants: [ModuleKey, Level][];
  to: string;
}

const VC = (m: ModuleKey): [ModuleKey, Level][] => [[m, 'view'], [m, 'create']];
export const AREAS: WorkArea[] = [
  { key: 'cho_an', dept: 'bo', label: 'Cho ăn hằng ngày', module: 'feed', grants: VC('feed'), to: '/feed/today' },
  { key: 'phoi_tron', dept: 'bo', label: 'Phối trộn thức ăn', module: 'feed', grants: VC('feed'), to: '/feed/mix' },
  { key: 'dan', dept: 'bo', label: 'Đàn: nhập, chuyển nhóm, báo chết', module: 'herd', grants: VC('herd'), to: '/herd' },
  { key: 'danh_gia', dept: 'thu_y', label: 'Đánh giá đàn sáng & ca bệnh', module: 'vet', grants: VC('vet'), to: '/vet/round' },
  { key: 'tiem_phong', dept: 'thu_y', label: 'Tiêm phòng', module: 'vet', grants: VC('vet'), to: '/vet/schedule' },
  { key: 'kiem_tra_vung', dept: 'trong_trot', label: 'Kiểm tra vùng trồng', module: 'crop', grants: VC('crop'), to: '/crop/inspect' },
  { key: 'thu_hoach', dept: 'trong_trot', label: 'Thu hoạch & phiếu thành phẩm', module: 'crop', grants: VC('crop'), to: '/crop/harvest' },
  { key: 'bon_phan', dept: 'trong_trot', label: 'Bón phân', module: 'crop', grants: VC('crop'), to: '/crop/fert' },
  { key: 'nhap_xuat', dept: 'kho', label: 'Phiếu nhập / xuất kho', module: 'warehouse', grants: [...VC('warehouse'), ['warehouse', 'confirm']], to: '/warehouse/txns' },
  { key: 'kiem_ke', dept: 'kho', label: 'Kiểm kê & đo dầu', module: 'warehouse', grants: VC('warehouse'), to: '/warehouse/count' },
  { key: 'mua_hang', dept: 'tai_chinh', label: 'Xử lý đề xuất mua', module: 'accounting', grants: [['accounting', 'view'], ['accounting', 'approve']], to: '/purchase' },
];
export const AREA = Object.fromEntries(AREAS.map((a) => [a.key, a])) as Record<string, WorkArea>;

/** Người phụ trách mảng = có quyền "Sửa" ở module chính và có đủ quyền sẽ cấp. */
export const ownsArea = (p: PermissionSet | undefined, a: WorkArea) => canDo(p, a.module, 'edit') && a.grants.every(([m, l]) => canDo(p, m, l));

export interface Delegation {
  id: string;
  area: string;
  from: string;
  to: string;
  /** Từ ngày (YYYY-MM-DD). */
  since: string;
  /** Đến hết ngày; trống = đến khi thu hồi. */
  until?: string;
  note?: string;
  status: 'active' | 'revoked';
  at: string;
  revokedAt?: string;
  revokedBy?: string;
}

export const isActiveDelegation = (d: Delegation, today: string) => d.status === 'active' && d.since <= today && (!d.until || d.until >= today);

/** Quyền hiệu lực = quyền gốc + quyền của các mảng đang được ủy quyền cho người này. */
export function withDelegations(p: PermissionSet | undefined, delegations: readonly Delegation[], userId: string, today: string): PermissionSet | undefined {
  const mine = delegations.filter((d) => d.to === userId && isActiveDelegation(d, today) && AREA[d.area]);
  if (!p || !mine.length) return p;
  const modules = JSON.parse(JSON.stringify(p.modules)) as PermissionSet['modules'];
  for (const d of mine) for (const [m, l] of AREA[d.area].grants) modules[m][l] = true;
  return { ...p, modules };
}

// ===================== Cấp trên – cấp dưới =====================
/** Cấp dưới trực tiếp (users.managerId = tôi). */
export const teamOf = (users: readonly User[], me: string) => users.filter((u) => u.managerId === me && !u.deleted);

/** Người phải gửi báo cáo ngày: mọi tài khoản đang dùng trừ chủ trại và IT. */
export const reporterIds = (users: readonly User[]) => users.filter((u) => u.active && !u.deleted && !u.roles.some((r) => r === 'OWNER' || r === 'ADMIN')).map((u) => u.id);

/** Được giao việc cho những người này không: có quyền giao việc toàn trại, hoặc tất cả là cấp dưới trực tiếp. */
export function mayAssign(p: PermissionSet | undefined, users: readonly User[], me: string, assignees: readonly string[]) {
  if (canDo(p, 'work', 'approve')) return true;
  return assignees.length > 0 && assignees.every((a) => users.find((u) => u.id === a)?.managerId === me);
}

/** Người được kiểm tra (nghiệm thu) kết quả: người giao, cấp trên trực tiếp của người làm, hoặc quản lý toàn trại. */
export function mayReview(p: PermissionSet | undefined, users: readonly User[], me: string, giver: string, doer: string | undefined) {
  if (canDo(p, 'work', 'approve') || giver === me) return !!doer && doer !== me;
  return !!doer && doer !== me && users.find((u) => u.id === doer)?.managerId === me;
}

export interface Review {
  ok: boolean;
  note?: string;
  by: string;
  at: string;
}

// ===================== Việc định kỳ =====================
export type Freq = 'ngay' | 'tuan' | 'thang';
export const FREQ_LABEL: Record<Freq, string> = { ngay: 'Hằng ngày', tuan: 'Hằng tuần', thang: 'Hằng tháng' };
export const WEEKDAY_LABEL = ['', 'T2', 'T3', 'T4', 'T5', 'T6', 'T7', 'CN'];

export interface Routine {
  id: string;
  title: string;
  /** Mảng việc (AREAS) — người được ủy quyền mảng này làm thay. */
  area?: string;
  assignees: string[];
  freq: Freq;
  /** Tuần: thứ 1–7 (T2…CN). Tháng: ngày 1–31 (tháng ngắn hơn → ngày cuối tháng). Hằng ngày: bỏ trống. */
  days: number[];
  time?: string;
  checklist: string[];
  requirePhoto: boolean;
  link?: string;
  note?: string;
  active: boolean;
  createdBy: string;
  at: string;
}

export interface RoutineLog {
  /** `${routineId}|${date}` */
  id: string;
  routineId: string;
  date: string;
  by: string;
  at: string;
  note?: string;
  photos: string[];
  /** Người làm thực tế (kể cả người không có tài khoản). */
  workers?: string[];
  review?: Review;
}

const dow = (d: string) => {
  const n = new Date(`${d}T00:00:00Z`).getUTCDay();
  return n === 0 ? 7 : n;
};
const lastDay = (d: string) => new Date(Date.UTC(Number(d.slice(0, 4)), Number(d.slice(5, 7)), 0)).getUTCDate();

/** Việc định kỳ có phải làm vào ngày d không. */
export function routineDueOn(r: Pick<Routine, 'freq' | 'days' | 'active'>, d: string): boolean {
  if (!r.active) return false;
  if (r.freq === 'ngay') return true;
  if (r.freq === 'tuan') return r.days.includes(dow(d));
  const day = Number(d.slice(8, 10));
  const last = lastDay(d);
  return r.days.some((x) => x === day || (x > last && day === last));
}

export function routineRule(r: Pick<Routine, 'freq' | 'days' | 'time'>): string {
  const at = r.time ? ` · ${r.time}` : '';
  if (r.freq === 'ngay') return `Hằng ngày${at}`;
  if (r.freq === 'tuan') return `Hằng tuần: ${[...r.days].sort((a, b) => a - b).map((x) => WEEKDAY_LABEL[x]).join(', ')}${at}`;
  return `Hằng tháng: ngày ${[...r.days].sort((a, b) => a - b).join(', ')}${at}`;
}

export const routineLogId = (routineId: string, date: string) => `${routineId}|${date}`;

/** Ai đang phải làm việc định kỳ này hôm nay: người được giao + người đang được ủy quyền mảng từ họ. */
export function routineDoers(r: Routine, delegations: readonly Delegation[], today: string): string[] {
  const out = new Set(r.assignees);
  if (r.area) for (const d of delegations) if (d.area === r.area && r.assignees.includes(d.from) && isActiveDelegation(d, today)) out.add(d.to);
  return [...out];
}
