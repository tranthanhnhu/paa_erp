import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { Link, NavLink, useLocation, useNavigate } from 'react-router-dom';
import { create } from 'zustand';
import {
  ArrowLeft, Bell, House, ListChecks, Plus, LayoutGrid, UserRound, Search, WifiOff, Eye, X, ChevronRight, Beef, Package, FileText, PanelLeftClose, PanelLeftOpen,
} from 'lucide-react';
import { useApp, useEffectiveUser, usePerms, useActiveRole, useSessionUser } from '@/store/app';
import { hasModule, canDo, ROLE_SHORT } from '@/lib/permissions';
import { DEPTS, deptOfModule, type Dept } from '@/domain/org';
import { DEPT_ICON, deptActive, parentPath, quickActionsFor } from '@/lib/nav';
import { cn } from '@/lib/utils';
import { Logo } from './blocks';
import { Avatar, Button, ModuleIcon } from './ui';
import { Sheet } from './overlay';

// ---------- UI state (not persisted) ----------
interface UIState {
  bars: number;
  quickOpen: boolean;
  searchOpen: boolean;
  sidebarCollapsed: boolean;
  set: (p: Partial<Omit<UIState, 'set'>>) => void;
}
export const useUI = create<UIState>((set) => ({ bars: 0, quickOpen: false, searchOpen: false, sidebarCollapsed: false, set: (p) => set(p) }));

export function useUnreadCount() {
  const user = useEffectiveUser();
  const notifs = useApp((s) => s.notifications);
  const read = useApp((s) => s.readNotifs);
  return useMemo(() => notifs.filter((n) => (n.to.includes('*') || (user && n.to.includes(user.id))) && !read.includes(n.id)).length, [notifs, read, user]);
}

// ===================== Page =====================
export function Page({ title, subtitle, back, actions, root, bar, children, wide, className, id }: {
  title: ReactNode;
  subtitle?: ReactNode;
  back?: boolean | string;
  actions?: ReactNode;
  root?: boolean;
  bar?: ReactNode;
  children: ReactNode;
  wide?: boolean;
  className?: string;
  /** Screen ID from spec §5, shown subtly for reviewers */
  id?: string;
}) {
  const navigate = useNavigate();
  const setUI = useUI((s) => s.set);
  const unread = useUnreadCount();
  const user = useEffectiveUser();
  const hasBar = !!bar;
  useEffect(() => {
    if (!hasBar) return;
    setUI({ bars: useUI.getState().bars + 1 });
    return () => setUI({ bars: Math.max(0, useUI.getState().bars - 1) });
  }, [hasBar, setUI]);

  useEffect(() => {
    if (typeof title === 'string') document.title = `${title} · PAA Farm`;
  }, [title]);

  const { pathname } = useLocation();
  // Về trang cha theo cấu trúc menu (vd phiếu → danh sách phiếu → bộ phận), không lùi lịch sử — tránh đi vòng lặp.
  const goBack = () => navigate(typeof back === 'string' ? back : parentPath(pathname, (m) => deptOfModule(m).home));

  return (
    <div className={cn('min-h-full', hasBar ? 'pb-[calc(96px+env(safe-area-inset-bottom))] md:pb-28' : 'pb-[calc(var(--nav-h)+24px+env(safe-area-inset-bottom))] md:pb-10')}>
      {/* Mobile header */}
      <header className="sticky top-0 z-30 bg-brand-700 text-white shadow-sm md:hidden pt-safe">
        <div className="flex h-[var(--header-h)] items-center gap-1 px-1.5">
          {root ? (
            <Link to="/" className="flex h-11 items-center px-2" aria-label="Trang chủ PAA Farm">
              <Logo variant="white" className="h-[22px] w-auto" />
            </Link>
          ) : (
            <button type="button" onClick={goBack} aria-label="Quay lại" className="grid size-12 shrink-0 place-items-center rounded-full active:bg-white/10">
              <ArrowLeft className="size-6" />
            </button>
          )}
          <div className={cn('min-w-0 flex-1', root && 'border-l border-white/25 pl-2.5')}>
            <h1 className="truncate text-[18px] font-bold leading-6">{title}</h1>
            {subtitle && <p className="truncate text-[13px] leading-4 text-white/75">{subtitle}</p>}
          </div>
          {actions && <div className="flex shrink-0 items-center [&_button]:border-white/30 [&_button]:bg-white/15 [&_button]:text-white [&_button]:shadow-none">{actions}</div>}
          {root && (
            <>
              <button type="button" aria-label="Tìm kiếm" onClick={() => setUI({ searchOpen: true })} className="grid size-11 place-items-center rounded-full active:bg-white/10">
                <Search className="size-[22px]" />
              </button>
              <Link to="/notifications" aria-label={`Thông báo${unread ? `, ${unread} chưa đọc` : ''}`} className="relative grid size-11 place-items-center rounded-full active:bg-white/10">
                <Bell className="size-[22px]" />
                {!!unread && <span className="num absolute right-1 top-1.5 grid h-5 min-w-5 place-items-center rounded-full bg-danger px-1 text-[11px] font-bold ring-2 ring-[var(--brand-700)]">{unread}</span>}
              </Link>
              <Link to="/me" aria-label="Tài khoản" className="grid size-11 place-items-center">
                {user && <Avatar name={user.name} color={user.color} photo={user.avatar} size={32} ring />}
              </Link>
            </>
          )}
        </div>
      </header>

      {/* Desktop/tablet title row */}
      <div className={cn('mx-auto hidden px-6 pt-6 md:block', wide ? 'max-w-[1400px]' : 'max-w-[1100px]')}>
        <div className="flex items-start gap-3">
          {!root && (
            <button type="button" onClick={goBack} aria-label="Quay lại" className="mt-0.5 grid size-10 shrink-0 place-items-center rounded-full border border-line bg-surface hover:bg-surface-2">
              <ArrowLeft className="size-5" />
            </button>
          )}
          <div className="min-w-0 flex-1">
            <h1 className="text-h1 text-ink">{title}</h1>
            {subtitle && <p className="mt-0.5 text-[15px] text-muted">{subtitle}</p>}
          </div>
          {actions && <div className="flex shrink-0 items-center gap-1 text-ink">{actions}</div>}
          {id && <span className="mt-1 rounded-md bg-surface-2 px-2 py-0.5 text-caption font-semibold text-muted" title="Mã màn hình theo đặc tả">{id}</span>}
        </div>
      </div>

      <main className={cn('mx-auto space-y-5 px-4 pt-4 md:px-6 md:pt-5', wide ? 'max-w-[1400px]' : 'max-w-[1100px]', className)}>{children}</main>

      {bar && (
        <div className="fixed inset-x-0 bottom-0 z-40 border-t border-line bg-surface/95 px-4 pt-3 shadow-[0_-4px_16px_rgba(0,0,0,0.06)] backdrop-blur pb-[calc(12px+env(safe-area-inset-bottom))] md:left-[var(--sidebar-w)]">
          <div className={cn('mx-auto flex items-center gap-2', wide ? 'max-w-[1400px]' : 'max-w-[1100px]', 'md:px-2')}>{bar}</div>
        </div>
      )}
    </div>
  );
}

// ===================== Bottom nav — spec §4.1 =====================
function BottomNav() {
  const bars = useUI((s) => s.bars);
  const setUI = useUI((s) => s.set);
  const perms = usePerms();
  const user = useEffectiveUser();
  const tasks = useApp((s) => s.tasks);
  const todoCount = useMemo(() => tasks.filter((t) => user && t.assignees.includes(user.id) && t.status !== 'xong').length, [tasks, user]);
  const approvals = useApp((s) => s.approvals);
  const pending = canDo(perms, 'farm', 'approve') ? approvals.filter((a) => a.status === 'cho_duyet').length : 0;
  if (bars > 0) return null;
  const item = (to: string, label: string, Icon: typeof House, badge?: number, end?: boolean) => (
    <NavLink to={to} end={end} className={({ isActive }) => cn('relative flex flex-1 flex-col items-center justify-center gap-0.5 pt-1 text-[12px] font-semibold', isActive ? 'text-brand-600' : 'text-muted')}>
      {({ isActive }) => (
        <>
          <span className={cn('grid h-8 w-14 place-items-center rounded-full transition', isActive && 'bg-brand-100')}>
            <Icon className="size-[22px]" strokeWidth={isActive ? 2.4 : 2} />
          </span>
          {label}
          {!!badge && <span className="num absolute left-1/2 top-0.5 ml-2 grid h-[18px] min-w-[18px] place-items-center rounded-full bg-danger px-1 text-[10px] font-bold text-white">{badge}</span>}
        </>
      )}
    </NavLink>
  );
  return (
    <nav aria-label="Điều hướng chính" className="fixed inset-x-0 bottom-0 z-40 border-t border-line bg-surface/95 backdrop-blur md:hidden pb-safe">
      <div className="mx-auto flex h-[var(--nav-h)] max-w-lg items-stretch">
        {item('/', 'Trang chủ', House, undefined, true)}
        {item('/todo', 'Việc cần làm', ListChecks, todoCount + pending)}
        <div className="flex flex-1 items-start justify-center">
          <button type="button" onClick={() => setUI({ quickOpen: true })} aria-label="Ghi nhanh" className="-mt-5 grid size-[60px] place-items-center rounded-full bg-brand-600 text-white shadow-lg ring-4 ring-bg active:scale-95 dark:text-black">
            <Plus className="size-8" strokeWidth={2.6} />
          </button>
        </div>
        {item('/modules', 'Bộ phận', LayoutGrid)}
        {item('/me', 'Tôi', UserRound)}
      </div>
    </nav>
  );
}

// ===================== Quick sheet "Ghi nhanh" =====================
function QuickSheet() {
  const open = useUI((s) => s.quickOpen);
  const setUI = useUI((s) => s.set);
  const role = useActiveRole();
  const perms = usePerms();
  const navigate = useNavigate();
  const { own, common } = quickActionsFor(role, perms);
  const go = (to: string) => {
    setUI({ quickOpen: false });
    navigate(to);
  };
  const Tile = ({ q }: { q: (typeof own)[number] }) => (
    <button type="button" onClick={() => go(q.to)} className="flex min-h-[96px] flex-col items-center justify-center gap-2 rounded-[16px] border border-line bg-surface p-2 text-center transition hover:bg-surface-2 active:scale-[0.98]">
      <ModuleIcon icon={q.icon} color={q.color} size={44} />
      <span className="text-[14px] font-semibold leading-tight text-ink">{q.label}</span>
    </button>
  );
  return (
    <Sheet open={open} onClose={() => setUI({ quickOpen: false })} title="Ghi nhanh">
      <div className="space-y-4 pt-1">
        {role && <p className="text-caption text-muted">Theo vai trò: <b className="text-ink-2">{ROLE_SHORT[role]}</b></p>}
        {own.length > 0 && <div className="grid grid-cols-3 gap-2.5">{own.map((q) => <Tile key={q.label} q={q} />)}</div>}
        {common.length > 0 && (
          <>
            <p className="text-caption font-semibold uppercase tracking-wide text-muted">Mọi người</p>
            <div className="grid grid-cols-3 gap-2.5">{common.map((q) => <Tile key={q.label} q={q} />)}</div>
          </>
        )}
      </div>
    </Sheet>
  );
}

// ===================== Global search (thẻ tai, mã phiếu, mặt hàng) =====================
function SearchSheet() {
  const open = useUI((s) => s.searchOpen);
  const setUI = useUI((s) => s.set);
  return (
    <Sheet open={open} onClose={() => setUI({ searchOpen: false })} title="Tìm kiếm">
      <SearchBox autoFocus onPick={() => setUI({ searchOpen: false })} />
    </Sheet>
  );
}

export function SearchBox({ autoFocus, onPick, compact }: { autoFocus?: boolean; onPick?: () => void; compact?: boolean }) {
  const [q, setQ] = useState('');
  const [focus, setFocus] = useState(false);
  const animals = useApp((s) => s.animals);
  const items = useApp((s) => s.items);
  const approvals = useApp((s) => s.approvals);
  const txns = useApp((s) => s.txns);
  const perms = usePerms();
  const navigate = useNavigate();
  const ref = useRef<HTMLDivElement>(null);
  const results = useMemo(() => {
    const t = q.trim().toLowerCase();
    if (t.length < 2) return [];
    const out: { icon: typeof Beef; label: string; sub: string; to: string }[] = [];
    const digits = t.replace(/\D/g, '');
    if (canDo(perms, 'herd') || canDo(perms, 'vet'))
      for (const a of animals) {
        if (a.earTag.toLowerCase().includes(t) || (digits.length >= 2 && a.earTag.endsWith(digits.padStart(4, '0').slice(-Math.max(digits.length, 2))))) out.push({ icon: Beef, label: a.earTag, sub: `Ô ${a.penId} · ${a.stage} · ${a.currentWeight} kg`, to: `/herd/animals/${a.id}` });
        if (out.length > 6) break;
      }
    if (canDo(perms, 'warehouse')) for (const i of items.filter((x) => x.name.toLowerCase().includes(t) || x.id.toLowerCase().includes(t)).slice(0, 5)) out.push({ icon: Package, label: i.name, sub: `Kho ${i.wh} · ${i.id}`, to: `/warehouse/item/${i.id}` });
    for (const a of approvals.filter((x) => x.id.toLowerCase().includes(t) || x.title.toLowerCase().includes(t)).slice(0, 4)) out.push({ icon: FileText, label: a.title, sub: a.id, to: `/farm/approvals/${a.id}` });
    for (const x of txns.filter((x) => x.id.toLowerCase().includes(t)).slice(0, 4)) out.push({ icon: FileText, label: x.id, sub: `Phiếu ${x.type} kho ${x.wh}`, to: `/warehouse/txn/${x.id}` });
    return out.slice(0, 12);
  }, [q, animals, items, approvals, txns, perms]);

  useEffect(() => {
    const h = (e: MouseEvent) => ref.current && !ref.current.contains(e.target as Node) && setFocus(false);
    document.addEventListener('mousedown', h);
    return () => document.removeEventListener('mousedown', h);
  }, []);

  const list = (
    <ul className={cn('divide-y divide-line', compact && 'max-h-96 overflow-auto')}>
      {results.map((r) => (
        <li key={r.to + r.label}>
          <button type="button" className="flex min-h-14 w-full items-center gap-3 px-3 py-2 text-left hover:bg-surface-2" onClick={() => { navigate(r.to); setQ(''); setFocus(false); onPick?.(); }}>
            <r.icon className="size-5 text-muted" />
            <span className="min-w-0 flex-1">
              <span className="block truncate font-semibold text-ink">{r.label}</span>
              <span className="block truncate text-caption text-muted">{r.sub}</span>
            </span>
            <ChevronRight className="size-4 text-muted" />
          </button>
        </li>
      ))}
    </ul>
  );

  return (
    <div ref={ref} className="relative">
      <div className={cn('flex items-center gap-2 rounded-[12px] border border-line bg-surface px-3 focus-within:border-brand-600', compact ? 'h-11' : 'h-12')}>
        <Search className="size-5 text-muted" aria-hidden />
        <input autoFocus={autoFocus} value={q} onFocus={() => setFocus(true)} onChange={(e) => setQ(e.target.value)} placeholder="Thẻ tai, mã phiếu, mặt hàng…" aria-label="Tìm kiếm toàn cục" className="h-full min-w-0 flex-1 bg-transparent text-body outline-none" />
        {q && <button type="button" aria-label="Xóa" onClick={() => setQ('')}><X className="size-5 text-muted" /></button>}
      </div>
      {compact ? (
        focus && q.trim().length >= 2 && (
          <div className="absolute inset-x-0 top-12 z-50 overflow-hidden rounded-[14px] border border-line bg-surface shadow-xl">
            {results.length ? list : <p className="p-4 text-[15px] text-muted">Không tìm thấy “{q}”.</p>}
          </div>
        )
      ) : (
        <div className="mt-2">{q.trim().length >= 2 ? (results.length ? list : <p className="p-4 text-muted">Không tìm thấy “{q}”.</p>) : <p className="p-2 text-caption text-muted">Gõ ít nhất 2 ký tự. VD: “0231”, “cám”, “DX-1129”.</p>}</div>
      )}
    </div>
  );
}

// ===================== Sidebar (tablet/desktop) — spec §4.2 =====================
function Sidebar() {
  const perms = usePerms();
  const collapsed = useUI((s) => s.sidebarCollapsed);
  const setUI = useUI((s) => s.set);
  const loc = useLocation();
  const depts = DEPTS.filter((d) => d.modules.some((m) => hasModule(perms, m)));
  const link = (to: string, label: string, Icon: typeof House, color?: string, active?: boolean) => (
    <NavLink
      key={to}
      to={to}
      end={to === '/'}
      title={label}
      className={({ isActive }) => cn('flex h-11 items-center gap-3 rounded-[12px] px-3 text-[15px] font-medium transition', (active ?? isActive) ? 'bg-brand-100 font-semibold text-brand-700 dark:text-brand-600' : 'text-ink-2 hover:bg-surface-2', 'md:max-lg:justify-center md:max-lg:px-0', collapsed && 'lg:justify-center lg:px-0')}
    >
      <Icon className="size-5 shrink-0" style={color ? { color } : undefined} aria-hidden />
      <span className={cn('truncate md:max-lg:hidden', collapsed && 'lg:hidden')}>{label}</span>
    </NavLink>
  );
  return (
    <aside className="fixed inset-y-0 left-0 z-40 hidden w-[var(--sidebar-w)] flex-col border-r border-line bg-surface md:flex">
      <div className={cn('flex h-16 items-center gap-2.5 border-b border-line px-4', 'md:max-lg:justify-center md:max-lg:px-0', collapsed && 'lg:justify-center lg:px-0')}>
        <Logo className="h-7 w-auto" />
        <div className={cn('min-w-0 md:max-lg:hidden', collapsed && 'lg:hidden')}>
          <div className="text-[15px] font-bold leading-4 text-ink">PAA Farm</div>
          <div className="truncate text-[11px] text-muted">Hệ thống quản lý trang trại</div>
        </div>
      </div>
      <nav aria-label="Module" className="flex-1 space-y-1 overflow-y-auto p-3">
        {link('/', 'Trang chủ', House)}
        {link('/todo', 'Việc cần làm', ListChecks)}
        <div className={cn('px-3 pb-1 pt-4 text-[11px] font-bold uppercase tracking-wider text-muted md:max-lg:hidden', collapsed && 'lg:hidden')}>Bộ phận</div>
        {depts.map((d: Dept) => link(d.home, d.name, DEPT_ICON[d.key], d.color, deptActive(d, loc.pathname)))}
      </nav>
      <button type="button" onClick={() => setUI({ sidebarCollapsed: !collapsed })} className="hidden h-12 items-center gap-2 border-t border-line px-5 text-[14px] text-muted hover:bg-surface-2 lg:flex" aria-label={collapsed ? 'Mở rộng menu' : 'Thu gọn menu'}>
        {collapsed ? <PanelLeftOpen className="size-5" /> : <><PanelLeftClose className="size-5" /> Thu gọn</>}
      </button>
    </aside>
  );
}

function DesktopTopbar() {
  const setUI = useUI((s) => s.set);
  const user = useEffectiveUser();
  const unread = useUnreadCount();
  return (
    <div className="sticky top-0 z-30 hidden h-16 items-center gap-3 border-b border-line bg-surface/90 px-6 backdrop-blur md:flex">
      <div className="w-full max-w-md">
        <SearchBox compact />
      </div>
      <div className="flex-1" />
      <Button size="sm" icon={Plus} onClick={() => setUI({ quickOpen: true })}>Ghi nhanh</Button>
      <Link to="/notifications" aria-label="Thông báo" className="relative grid size-11 place-items-center rounded-full hover:bg-surface-2">
        <Bell className="size-[22px] text-ink-2" />
        {!!unread && <span className="num absolute right-1 top-1 grid h-5 min-w-5 place-items-center rounded-full bg-danger px-1 text-[11px] font-bold text-white">{unread}</span>}
      </Link>
      <Link to="/me" className="flex items-center gap-2 rounded-full py-1 pl-1 pr-3 hover:bg-surface-2">
        {user && <Avatar name={user.name} color={user.color} photo={user.avatar} size={34} />}
        <span className="hidden text-[15px] font-semibold text-ink lg:inline">{user?.name}</span>
      </Link>
    </div>
  );
}

function Banners() {
  const online = useApp((s) => s.online);
  const viewAs = useApp((s) => s.viewAsId);
  const setViewAs = useApp((s) => s.setViewAs);
  const viewUser = useEffectiveUser();
  const me = useSessionUser();
  const navigate = useNavigate();
  return (
    <>
      {viewAs && viewUser && (
        <div className="sticky top-0 z-50 flex items-center gap-2 bg-quarantine px-4 py-2 text-[14px] font-medium text-white">
          <Eye className="size-4 shrink-0" />
          <span className="min-w-0 flex-1 truncate">Đang xem thử như <b>{viewUser.name}</b> ({me?.name} vẫn đăng nhập)</span>
          <button type="button" className="h-9 rounded-lg bg-white/20 px-3 font-semibold" onClick={() => { setViewAs(null); navigate(`/admin/users/${viewAs}/perms`); }}>Thoát</button>
        </div>
      )}
      {!online && (
        <div className="flex items-center gap-2 bg-[#111827] px-4 py-2 text-[14px] font-medium text-white" role="status">
          <WifiOff className="size-4 shrink-0 text-amber-300" />
          <span className="flex-1">Mất mạng — chưa gửi được phiếu. Giữ nguyên màn hình, có sóng thì bấm lưu lại.</span>
        </div>
      )}
    </>
  );
}

export function AppShell({ children }: { children: ReactNode }) {
  const theme = useApp((s) => s.theme);
  const collapsed = useUI((s) => s.sidebarCollapsed);
  const loc = useLocation();
  useEffect(() => {
    document.documentElement.dataset.theme = theme;
  }, [theme]);
  useEffect(() => {
    window.scrollTo(0, 0);
  }, [loc.pathname]);
  return (
    <div className={cn('min-h-dvh [--sidebar-w:0px] md:[--sidebar-w:76px]', collapsed ? 'lg:[--sidebar-w:76px]' : 'lg:[--sidebar-w:264px]')}>
      <Sidebar />
      <div className="md:pl-[var(--sidebar-w)]">
        <Banners />
        <DesktopTopbar />
        {children}
      </div>
      <BottomNav />
      <QuickSheet />
      <SearchSheet />
    </div>
  );
}
