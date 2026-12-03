import {
  LayoutDashboard, Beef, Stethoscope, Wheat, Sprout, Warehouse, Calculator, Wallet, MessageSquareText, Newspaper, HandCoins, FileDown, ShieldCheck,
  ArrowLeftRight, ScanLine, ClipboardPlus, Syringe, Lock, Camera, ArrowDownToLine, ArrowUpFromLine, ClipboardCheck, Fuel, Wrench,
  Receipt, UserCheck, BadgeCheck, Bell, UserPlus, Users, Utensils, BookOpen, HeartPulse, Scissors, Search, Leaf, Skull, BadgeDollarSign, Blend, ShoppingCart, Repeat,
  type LucideIcon,
} from 'lucide-react';
import type { ModuleKey, Level, Role, PermissionSet } from './permissions';
import { MODULE_BY_KEY } from './permissions';
import { DEPTS, type Dept, type DeptKey } from '@/domain/org';
import { canDo } from './permissions';

export const MODULE_ICON: Record<ModuleKey, LucideIcon> = {
  farm: LayoutDashboard,
  herd: Beef,
  vet: Stethoscope,
  feed: Wheat,
  crop: Sprout,
  warehouse: Warehouse,
  accounting: Calculator,
  cash: Wallet,
  work: MessageSquareText,
  reports: FileDown,
  trade: HandCoins,
  admin: ShieldCheck,
};

export const DEPT_ICON: Record<DeptKey, LucideIcon> = {
  dieu_hanh: LayoutDashboard,
  bo: Beef,
  thu_y: Stethoscope,
  trong_trot: Sprout,
  kho: Warehouse,
  tai_chinh: Calculator,
  cong_viec: MessageSquareText,
  quan_tri: ShieldCheck,
  mua_ban: HandCoins,
};

/** Đường dẫn đang mở thuộc bộ phận nào (để tô sáng menu). */
export function deptActive(d: Dept, path: string): boolean {
  if (path === d.home) return true;
  // Trang được đưa ra menu chính (vd Sổ mua bán bò) chỉ sáng mục của chính nó.
  if (d.page || DEPTS.some((x) => x.page && (path === x.home || path.startsWith(`${x.home}/`)))) return false;
  if (d.key === 'tai_chinh' && path.startsWith('/purchase')) return true;
  return d.modules.some((m) => {
    const base = MODULE_BY_KEY[m].path;
    return path === base || path.startsWith(`${base}/`);
  });
}

export interface QuickAction {
  label: string;
  icon: LucideIcon;
  to: string;
  color: string;
  need: [ModuleKey, Level];
}

const Q = (label: string, icon: LucideIcon, to: string, color: string, need: [ModuleKey, Level]): QuickAction => ({ label, icon, to, color, need });

/** "Ghi nhanh" theo vai trò */
export const QUICK_BY_ROLE: Record<Role, QuickAction[]> = {
  OWNER: [],
  HERD: [
    Q('Cho ăn – chụp ảnh', Utensils, '/feed/today', '#D97706', ['feed', 'create']),
    Q('Trộn mẻ thức ăn', Blend, '/feed/mix/new', '#D97706', ['feed', 'create']),
    Q('Chế độ ăn', BookOpen, '/feed', '#D97706', ['feed', 'view']),
    Q('Nhập bò', ArrowDownToLine, '/herd/intake', '#92400E', ['herd', 'create']),
    Q('Bán bò', BadgeDollarSign, '/herd/sale', '#92400E', ['herd', 'create']),
    Q('Báo bò chết', Skull, '/herd/death', '#6B7280', ['herd', 'create']),
    Q('Chuyển nhóm / khu', ArrowLeftRight, '/herd/movement', '#92400E', ['herd', 'create']),
    Q('Quét thẻ tai', ScanLine, '/scan', '#166534', ['herd', 'view']),
  ],
  VET: [
    Q('Đánh giá đàn sáng', HeartPulse, '/vet/round', '#DC2626', ['vet', 'create']),
    Q('Ghi bệnh', ClipboardPlus, '/vet/case/new', '#DC2626', ['vet', 'create']),
    Q('Khóa xuất bán', Lock, '/vet/withdrawal', '#DC2626', ['vet', 'view']),
    Q('Lịch tiêm', Syringe, '/vet/schedule', '#DC2626', ['vet', 'view']),
  ],
  CROP: [
    Q('Kiểm tra vùng', Search, '/crop/inspect', '#65A30D', ['crop', 'create']),
    Q('Thu hoạch & cân', Scissors, '/crop/harvest', '#65A30D', ['crop', 'create']),
    Q('Bón phân', Leaf, '/crop/fert', '#65A30D', ['crop', 'create']),
  ],
  WAREHOUSE: [
    Q('Phiếu nhập', ArrowDownToLine, '/warehouse/txn/new?type=nhap', '#2563EB', ['warehouse', 'create']),
    Q('Phiếu xuất', ArrowUpFromLine, '/warehouse/txn/new?type=xuat', '#2563EB', ['warehouse', 'create']),
    Q('Kiểm kê', ClipboardCheck, '/warehouse/count', '#2563EB', ['warehouse', 'create']),
    Q('Xăng dầu', Fuel, '/warehouse/fuel', '#475569', ['warehouse', 'create']),
    Q('Mượn / trả', Wrench, '/warehouse/loans', '#2563EB', ['warehouse', 'create']),
  ],
  ACCOUNTANT: [
    Q('Ghi thu / chi', Wallet, '/cash/new', '#BE123C', ['cash', 'create']),
    Q('Sổ & hoá đơn', Receipt, '/cash/book', '#BE123C', ['cash', 'view']),
    Q('Chấm công', UserCheck, '/accounting/attendance', '#0F766E', ['accounting', 'view']),
  ],
  FARM_MGR: [
    Q('Duyệt phiếu', BadgeCheck, '/farm/approvals', '#166534', ['farm', 'approve']),
    Q('Xem cảnh báo', Bell, '/farm/alerts', '#F59E0B', ['farm', 'view']),
    Q('Giao việc', Users, '/work/tasks/new', '#7C3AED', ['work', 'approve']),
    Q('Việc định kỳ', Repeat, '/work/routines', '#7C3AED', ['work', 'approve']),
  ],
  ADMIN: [
    Q('Mua / bán bò', HandCoins, '/admin/trades', '#B45309', ['trade', 'create']),
    Q('Thêm tài khoản', UserPlus, '/admin/users/new', '#334155', ['admin', 'edit']),
    Q('Phân quyền', ShieldCheck, '/admin', '#334155', ['admin', 'edit']),
  ],
  WORKER: [
    Q('Cho ăn – chụp ảnh', Utensils, '/feed/today', '#D97706', ['feed', 'create']),
    Q('Chế độ ăn', BookOpen, '/feed', '#D97706', ['feed', 'view']),
    Q('Chấm công', UserCheck, '/accounting/attendance?self=1', '#0F766E', ['work', 'create']),
  ],
  OPERATOR: [],
};
QUICK_BY_ROLE.OWNER = [...QUICK_BY_ROLE.FARM_MGR, ...QUICK_BY_ROLE.ACCOUNTANT.slice(0, 1), ...QUICK_BY_ROLE.ADMIN];

export const QUICK_COMMON: QuickAction[] = [
  Q('Báo cáo công việc', MessageSquareText, '/work/new', '#7C3AED', ['work', 'create']),
  Q('Gửi ảnh / vấn đề', Camera, '/work/new?issue=1', '#7C3AED', ['work', 'create']),
  Q('Đề xuất mua', ShoppingCart, '/purchase/new', '#0F766E', ['work', 'create']),
];

/** Sếp / quản lý xem bảng tin thường xuyên → luôn là nút đầu tiên trong nhóm của vai trò. */
const FEED_QUICK = Q('Bảng tin báo cáo', Newspaper, '/work', '#7C3AED', ['work', 'approve']);

export function quickActionsFor(role: Role | null, p: PermissionSet | undefined) {
  const own = [FEED_QUICK, ...(role ? QUICK_BY_ROLE[role] : [])].filter((q) => canDo(p, q.need[0], q.need[1]));
  const common = QUICK_COMMON.filter((q) => canDo(p, q.need[0], q.need[1]));
  return { own, common };
}

/** Màn con theo module (hub module & sidebar). */
export const MODULE_LINKS: Record<ModuleKey, { label: string; to: string; need?: Level; id: string }[]> = {
  farm: [
    { id: 'B01', label: 'Dashboard toàn trại', to: '/farm' },
    { id: 'B03', label: 'Hộp phê duyệt', to: '/farm/approvals', need: 'approve' },
    { id: 'B05', label: 'Trung tâm cảnh báo', to: '/farm/alerts' },
    { id: 'B02', label: 'Ngưỡng tồn kho tối thiểu', to: '/farm/norms' },
  ],
  herd: [
    { id: 'C01', label: 'Tổng quan đàn (5 nhóm + trâu)', to: '/herd' },
    { id: 'C02', label: 'Sơ đồ 3 khu', to: '/herd/pens' },
    { id: 'C04', label: 'Danh sách cá thể', to: '/herd/animals' },
    { id: 'C07', label: 'Biến động: chuyển nhóm / khu', to: '/herd/movement' },
    { id: 'C06', label: 'Nhập bò', to: '/herd/intake', need: 'create' },
    { id: 'C09', label: 'Xuất / bán bò', to: '/herd/sale', need: 'create' },
    { id: 'C08', label: 'Rủi ro – báo bò chết', to: '/herd/death', need: 'create' },
    { id: 'A07', label: 'Quét thẻ tai / QR', to: '/scan' },
    { id: 'C10', label: 'In tem QR (khu chuồng, thẻ tai)', to: '/herd/qr' },
  ],
  vet: [
    { id: 'D01', label: 'Tổng quan thú y', to: '/vet' },
    { id: 'D10', label: 'Đánh giá đàn buổi sáng', to: '/vet/round', need: 'create' },
    { id: 'D04', label: 'Ca bệnh', to: '/vet/cases' },
    { id: 'D05', label: 'Khóa xuất bán (ngừng thuốc)', to: '/vet/withdrawal' },
    { id: 'D02', label: 'Lịch tiêm phòng', to: '/vet/schedule' },
  ],
  feed: [
    { id: 'E01', label: 'Chế độ ăn theo nhóm', to: '/feed' },
    { id: 'E04', label: 'Cho ăn hôm nay (chụp ảnh)', to: '/feed/today' },
    { id: 'E05', label: 'Phối trộn: các mẻ đã trộn', to: '/feed/mix' },
    { id: 'E06', label: 'Trộn mẻ mới', to: '/feed/mix/new', need: 'create' },
    { id: 'E07', label: 'Công thức phối trộn', to: '/feed/mix/recipes' },
  ],
  crop: [
    { id: 'F01', label: 'Bản đồ & các lô', to: '/crop' },
    { id: 'F08', label: 'Kế hoạch thu hoạch (nhu cầu đàn ↔ lô đến lứa)', to: '/crop/plan' },
    { id: 'F05', label: 'Thu hoạch & phiếu thành phẩm', to: '/crop/harvest' },
    { id: 'F07', label: 'Theo dõi phát triển (kiểm tra lô)', to: '/crop/inspect' },
    { id: 'F04', label: 'Lịch bón phân', to: '/crop/fert' },
    { id: 'F09', label: 'Mùa vụ, năng suất & chi phí', to: '/crop/yield' },
  ],
  warehouse: [
    { id: 'G01', label: 'Tổng quan 4 kho', to: '/warehouse' },
    { id: 'G10', label: 'Xăng dầu (nhập, xuất, đo mức)', to: '/warehouse/fuel' },
    { id: 'G04', label: 'Phiếu nhập / xuất', to: '/warehouse/txns' },
    { id: 'G06', label: 'Kiểm kê kho', to: '/warehouse/count', need: 'create' },
    { id: 'G07', label: 'Báo cáo kho', to: '/warehouse/report' },
    { id: 'G09', label: 'Mượn / trả dụng cụ', to: '/warehouse/loans' },
    { id: 'G08', label: 'Thuốc & hạn dùng', to: '/warehouse/lots' },
    { id: 'G11', label: 'Đề xuất mua hàng', to: '/purchase' },
    { id: 'G12', label: 'In tem QR mặt hàng / kệ kho', to: '/warehouse/qr' },
  ],
  accounting: [
    { id: 'M02', label: 'Xử lý đề xuất mua', to: '/purchase', need: 'approve' },
    { id: 'H01', label: 'Chi phí 4 vùng', to: '/accounting' },
    { id: 'H03', label: 'Chấm công', to: '/accounting/attendance' },
    { id: 'H04', label: 'Tài sản cố định', to: '/accounting/assets' },
    { id: 'H05', label: 'Chi phí chung & phân bổ', to: '/accounting/shared' },
    { id: 'H06', label: 'Báo cáo giá thành', to: '/accounting/costing' },
  ],
  cash: [
    { id: 'H07', label: 'Ghi thu / chi', to: '/cash/new', need: 'create' },
    { id: 'H08', label: 'Sổ thu chi & hoá đơn', to: '/cash/book', need: 'view' },
  ],
  work: [
    { id: 'K06', label: 'Việc định kỳ (ngày / tuần / tháng)', to: '/work/routines' },
    { id: 'K04', label: 'Việc giao', to: '/work/tasks' },
    { id: 'K07', label: 'Đội của tôi · kiểm tra kết quả', to: '/work/team' },
    { id: 'K08', label: 'Giao lại mảng việc (làm thay)', to: '/work/delegation' },
    { id: 'K01', label: 'Gửi báo cáo', to: '/work/new', need: 'create' },
    { id: 'K02', label: 'Bảng tin báo cáo', to: '/work' },
    { id: 'K05', label: 'Danh sách vấn đề', to: '/work/issues' },
    { id: 'M01', label: 'Đề xuất mua', to: '/purchase', need: 'create' },
  ],
  reports: [
    { id: 'L01', label: 'Dashboard điều hành', to: '/reports' },
    { id: 'L02', label: 'Thư viện báo cáo', to: '/reports/library' },
    { id: 'L04', label: 'Báo cáo tự gửi', to: '/reports/schedules' },
  ],
  admin: [
    { id: 'I01', label: 'Tài khoản & phân quyền', to: '/admin' },
    { id: 'I02', label: 'Danh mục', to: '/admin/catalog' },
  ],
  trade: [
    { id: 'I04', label: 'Sổ mua bán bò (lãi lỗ)', to: '/admin/trades' },
  ],
};

// ===================== Nút quay lại = về trang CHA (không lùi lịch sử) =====================
/** Các route có trang thật (khớp App.tsx) — dùng để tìm trang cha gần nhất khi cắt bớt đường dẫn. */
const ROUTES = [
  '/purchase', '/purchase/new', '/farm', '/farm/norms', '/farm/approvals', '/farm/alerts',
  '/herd', '/herd/pens', '/herd/animals', '/herd/intake', '/herd/movement', '/herd/death', '/herd/sale', '/herd/qr',
  '/vet', '/vet/round', '/vet/schedule', '/vet/cases', '/vet/withdrawal',
  '/feed', '/feed/today', '/feed/mix', '/feed/mix/new', '/feed/mix/recipes',
  '/crop', '/crop/inspect', '/crop/harvest', '/crop/fert', '/crop/plan', '/crop/yield',
  '/warehouse', '/warehouse/txns', '/warehouse/count', '/warehouse/report', '/warehouse/lots', '/warehouse/loans', '/warehouse/fuel', '/warehouse/tanks', '/warehouse/items', '/warehouse/qr',
  '/accounting', '/accounting/attendance', '/accounting/assets', '/accounting/shared', '/accounting/costing',
  '/cash', '/cash/book', '/work', '/work/tasks', '/work/routines', '/work/team', '/work/delegation', '/work/issues',
  '/reports', '/reports/library', '/reports/schedules', '/admin', '/admin/catalog', '/admin/trades',
];
const ROUTE_SET = new Set(ROUTES);

/** Trang cha không suy ra được bằng cách cắt đường dẫn. */
const PARENT_RULES: [RegExp, string][] = [
  [/^\/(modules|todo|notifications|me|scan|role)$/, '/'],
  [/^\/d\/[^/]+$/, '/modules'],
  [/^\/crop\/slip\//, '/crop/harvest'],
  [/^\/vet\/case\//, '/vet/cases'],
  [/^\/warehouse\/txn\//, '/warehouse/txns'],
  
  [/^\/reports\/view\//, '/reports/library'],
  [/^\/feed\/rations\//, '/feed'],
  [/^\/cash\/new$/, '/cash/book'],
  [/^\/admin\/trades$/, '/'],
];

/** Trang gốc của module (/herd, /purchase…) → trang bộ phận chứa nó. */
const MODULE_OF_SEGMENT: Record<string, ModuleKey> = { purchase: 'accounting' };

/** Mọi màn được liệt kê trong trang bộ phận (MODULE_LINKS). */
const MENU_PATHS = new Set(Object.values(MODULE_LINKS).flatMap((ls) => ls.map((l) => l.to.split('?')[0])));

export function parentPath(pathname: string, deptHome: (m: ModuleKey) => string): string {
  const path = pathname.replace(/\/+$/, '') || '/';
  if (path === '/') return '/';
  for (const [re, to] of PARENT_RULES) if (re.test(path)) return to;
  const segs = path.split('/').filter(Boolean);
  // Màn có trong menu bộ phận → về trang bộ phận đó (menu cha). Form "…/new" mở từ danh sách → về danh sách.
  if (MENU_PATHS.has(path) && !path.endsWith('/new')) {
    const m = MODULE_OF_SEGMENT[segs[0]] ?? (segs[0] as ModuleKey);
    if (MODULE_BY_KEY[m]) return deptHome(m);
  }
  if (segs.length === 1) {
    const m = MODULE_OF_SEGMENT[segs[0]] ?? (segs[0] as ModuleKey);
    return MODULE_BY_KEY[m] ? deptHome(m) : '/';
  }
  for (let n = segs.length - 1; n >= 1; n--) {
    const p = `/${segs.slice(0, n).join('/')}`;
    if (ROUTE_SET.has(p)) return p;
  }
  return '/';
}
