// Permission model — spec §3.2 (role matrix) and §3.4 (5 levels per module + special settings).

export type Role =
  | 'OWNER'
  | 'ADMIN'
  | 'FARM_MGR'
  | 'HERD'
  | 'VET'
  | 'CROP'
  | 'WAREHOUSE'
  | 'ACCOUNTANT'
  | 'OPERATOR'
  | 'WORKER';

export const ROLE_LABEL: Record<Role, string> = {
  OWNER: 'Chủ trại (toàn quyền)',
  ADMIN: 'Quản trị hệ thống (IT)',
  FARM_MGR: 'Quản lý Farm',
  HERD: 'Bò & thức ăn',
  VET: 'Thú y & ATSH',
  CROP: 'Trồng trọt',
  WAREHOUSE: 'Quản lý kho',
  ACCOUNTANT: 'Kế toán – hành chính',
  OPERATOR: 'Vận hành máy / tài xế',
  WORKER: 'Công nhân',
};

export const ROLE_SHORT: Record<Role, string> = {
  OWNER: 'Sếp',
  ADMIN: 'IT',
  FARM_MGR: 'Quản lý Farm',
  HERD: 'Bò & thức ăn',
  VET: 'Thú y',
  CROP: 'Trồng trọt',
  WAREHOUSE: 'Quản lý kho',
  ACCOUNTANT: 'Kế toán',
  OPERATOR: 'Lái máy',
  WORKER: 'Công nhân',
};

export type ModuleKey =
  | 'farm'
  | 'herd'
  | 'vet'
  | 'feed'
  | 'crop'
  | 'warehouse'
  | 'accounting'
  | 'cash'
  | 'work'
  | 'reports'
  | 'trade'
  | 'admin';

export type Level = 'view' | 'create' | 'edit' | 'confirm' | 'approve';
export const LEVELS: Level[] = ['view', 'create', 'edit', 'confirm', 'approve'];
export const LEVEL_LABEL: Record<Level, string> = {
  view: 'Xem',
  create: 'Tạo / Ghi',
  edit: 'Sửa / Xóa (nháp hoặc của mình)',
  confirm: 'Xác nhận',
  approve: 'Duyệt',
};

/** Module-specific wording for the 5 switches (§3.4 wireframe). */
export const LEVEL_HINT: Partial<Record<ModuleKey, Partial<Record<Level, string>>>> = {
  herd: { create: 'Nhập bò, chuyển nhóm/khu, đề nghị bán, báo chết', approve: 'Duyệt xuất bán / bò chết' },
  vet: { create: 'Đánh giá đàn sáng, ghi bệnh, tiêm phòng', confirm: 'Xác nhận sức khỏe trước khi bán, nguyên nhân chết' },
  feed: { view: 'Xem chế độ ăn', create: 'Ghi “đã cho ăn” kèm ảnh' },
  crop: { create: 'Kiểm tra vùng, bón phân, cắt & cân cỏ, chuyển kho ảo', confirm: 'Xác nhận lượng cắt / chuyển' },
  warehouse: { create: 'Phiếu nhập / xuất, kiểm kê, đo mức dầu', confirm: 'Xác nhận đã nhận hàng', approve: 'Duyệt mua hàng' },
  cash: { create: 'Ghi thu/chi, lưu hoá đơn', confirm: 'Đánh dấu đã kiểm, khóa sổ', approve: 'Duyệt chi' },
  work: { create: 'Gửi báo cáo', approve: 'Giao việc, xử lý vấn đề' },
  reports: { create: 'Đặt lịch báo cáo tự gửi' },
  admin: { edit: 'Tạo tài khoản, phân quyền, danh mục' },
};

export interface ModuleDef {
  key: ModuleKey;
  name: string;
  color: string;
  path: string;
  desc: string;
}

/** Module colors — spec §2.2 "Màu theo module". */
export const MODULES: ModuleDef[] = [
  { key: 'farm', name: 'Quản lý Farm', color: '#166534', path: '/farm', desc: 'Dashboard, định mức, phê duyệt, cảnh báo' },
  { key: 'herd', name: 'Đàn & chuồng', color: '#92400E', path: '/herd', desc: 'Sơ đồ ô, cá thể, biến động, cân' },
  { key: 'vet', name: 'Thú y & ATSH', color: '#DC2626', path: '/vet', desc: 'Tiêm phòng, bệnh án, khóa xuất bán' },
  { key: 'feed', name: 'Thức ăn', color: '#D97706', path: '/feed', desc: 'Chế độ ăn, cho ăn có ảnh' },
  { key: 'crop', name: 'Vùng trồng', color: '#65A30D', path: '/crop', desc: 'Kiểm tra, bón phân, kho ảo' },
  { key: 'warehouse', name: 'Kho', color: '#2563EB', path: '/warehouse', desc: '4 kho, nhập xuất, kiểm kê, xăng dầu' },
  { key: 'accounting', name: 'Kế toán – HC', color: '#0F766E', path: '/accounting', desc: 'Chi phí 4 vùng, công, TSCĐ' },
  { key: 'cash', name: 'Thu chi & hoá đơn', color: '#BE123C', path: '/cash', desc: 'Phiếu thu chi ₭, hóa đơn' },
  { key: 'work', name: 'Báo cáo công việc', color: '#7C3AED', path: '/work', desc: 'Báo cáo ngày, vấn đề, giao việc' },
  { key: 'reports', name: 'Báo cáo & xuất file', color: '#0369A1', path: '/reports', desc: 'Dashboard, PDF, Excel' },
  { key: 'trade', name: 'Sổ mua bán bò & trâu', color: '#B45309', path: '/admin/trades', desc: 'Mua theo đơn hàng, bán ra, lãi lỗ từng con, theo dõi nuôi' },
  { key: 'admin', name: 'Quản trị', color: '#334155', path: '/admin', desc: 'Tài khoản, phân quyền, danh mục' },
];
export const MODULE_BY_KEY = Object.fromEntries(MODULES.map((m) => [m.key, m])) as Record<ModuleKey, ModuleDef>;

export type LevelSet = Record<Level, boolean>;
export type ModulePerms = Record<ModuleKey, LevelSet>;
export type DataScope = 'toan_trai' | 'duoc_giao' | 'cua_minh';

export interface PermissionSet {
  userId: string;
  templateRoles: Role[];
  modules: ModulePerms;
  moneyLimitLAK: number;
  dataScope: DataScope;
  canExport: boolean;
}

export interface PermissionChange {
  id: string;
  at: string;
  by: string;
  userId: string;
  text: string;
}

const NONE: LevelSet = { view: false, create: false, edit: false, confirm: false, approve: false };
const ls = (s: string): LevelSet => ({
  view: s.includes('V'),
  create: s.includes('C'),
  edit: s.includes('E'),
  confirm: s.includes('K'),
  approve: s.includes('A'),
});

/**
 * Role templates (bộ quyền mẫu). Letters: V=xem C=tạo E=sửa K=xác nhận A=duyệt.
 * Derived from the §3.2 matrix (X → VCEKA, E → VCE, C → VK, A → VA, R → V, – → none).
 */
const TEMPLATE: Record<Role, Partial<Record<ModuleKey, string>>> = {
  OWNER: Object.fromEntries(MODULES.map((m) => [m.key, 'VCEKA'])),
  // IT: toàn quyền như chủ trại (quản trị hệ thống, hỗ trợ mọi bộ phận).
  ADMIN: Object.fromEntries(MODULES.map((m) => [m.key, 'VCEKA'])),
  FARM_MGR: { farm: 'VCEKA', herd: 'VA', vet: 'V', feed: 'V', crop: 'V', warehouse: 'VA', accounting: 'V', cash: 'V', work: 'VCKA', reports: 'VC' },
  HERD: { farm: 'V', herd: 'VCE', vet: 'VK', feed: 'VCEK', warehouse: 'VK', work: 'VC', reports: 'V' },
  VET: { farm: 'V', herd: 'VK', vet: 'VCEKA', feed: 'V', warehouse: 'V', work: 'VC', reports: 'V' },
  CROP: { farm: 'V', crop: 'VCEK', feed: 'V', warehouse: 'V', work: 'VC', reports: 'V' },
  WAREHOUSE: { farm: 'V', herd: 'V', feed: 'V', crop: 'VK', warehouse: 'VCEK', work: 'VC', reports: 'V' },
  ACCOUNTANT: { farm: 'V', herd: 'V', vet: 'V', feed: 'V', crop: 'V', warehouse: 'V', accounting: 'VCEKA', cash: 'VCEKA', work: 'VC', reports: 'VC' },
  OPERATOR: { warehouse: 'V', work: 'VC' },
  WORKER: { herd: 'V', feed: 'VC', crop: 'C', accounting: 'V', work: 'VC' },
};

/** Per-entry thu/chi limit (₭) — chỉ Kế toán và Huna ghi thu/chi. */
const MONEY_LIMIT: Record<Role, number> = {
  OWNER: 1_000_000_000,
  FARM_MGR: 1_000_000_000,
  ADMIN: 1_000_000_000,
  VET: 1_000_000,
  CROP: 2_000_000,
  OPERATOR: 500_000,
  WORKER: 500_000,
  ACCOUNTANT: 20_000_000,
  WAREHOUSE: 5_000_000,
  HERD: 2_000_000,
};

const EXPORT_ROLES: Role[] = ['OWNER', 'ADMIN', 'FARM_MGR', 'ACCOUNTANT', 'WAREHOUSE'];

export function templateModules(roles: Role[]): ModulePerms {
  const out = {} as ModulePerms;
  for (const m of MODULES) out[m.key] = { ...NONE };
  for (const r of roles) {
    for (const [k, s] of Object.entries(TEMPLATE[r])) {
      const lv = ls(s!);
      const cur = out[k as ModuleKey];
      for (const l of LEVELS) cur[l] = cur[l] || lv[l];
    }
  }
  return out;
}

export function buildPermissionSet(userId: string, roles: Role[]): PermissionSet {
  const limit = Math.max(0, ...roles.map((r) => MONEY_LIMIT[r] ?? 0));
  return {
    userId,
    templateRoles: roles,
    modules: templateModules(roles),
    moneyLimitLAK: limit,
    dataScope: roles.some((r) => r === 'OWNER' || r === 'FARM_MGR' || r === 'ADMIN' || r === 'ACCOUNTANT') ? 'toan_trai' : 'duoc_giao',
    canExport: roles.some((r) => EXPORT_ROLES.includes(r)),
  };
}

/** Number of switches that differ from the template — "3 quyền đã chỉnh riêng". */
export function countOverrides(p: PermissionSet): number {
  const t = templateModules(p.templateRoles);
  let n = 0;
  for (const m of MODULES) for (const l of LEVELS) if (t[m.key][l] !== p.modules[m.key][l]) n++;
  return n;
}

export function canDo(p: PermissionSet | undefined, mod: ModuleKey, level: Level = 'view'): boolean {
  return !!p?.modules[mod]?.[level];
}

/** Any permission at all on a module (used for module grid & sidebar). */
export function hasModule(p: PermissionSet | undefined, mod: ModuleKey): boolean {
  if (!p) return false;
  const s = p.modules[mod];
  return !!s && LEVELS.some((l) => s[l]);
}

export const SCOPE_LABEL: Record<DataScope, string> = {
  toan_trai: 'Toàn trại',
  duoc_giao: 'Khu / lô / kho được giao',
  cua_minh: 'Chỉ dữ liệu của mình',
};
