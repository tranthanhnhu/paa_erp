import { lazy, useMemo, useState, type ComponentType, type FormEvent } from 'react';
import { Link, Navigate, useNavigate, useParams } from 'react-router-dom';
import {
  Bell, BadgeCheck, CheckCheck, ChevronRight, ClipboardCheck, Clock, LogOut, Moon, RefreshCw,
  ShieldAlert, Sun, TriangleAlert, Users, ListChecks, MapPinOff, Repeat, Beef, Inbox,
  Check, PackageCheck, Utensils,
  KeyRound, Pencil,
} from 'lucide-react';
import { useApp, useActiveRole, useEffectiveUser, usePerms, useSessionUser } from '@/store/app';
import { MODULES, MODULE_BY_KEY, ROLE_LABEL, ROLE_SHORT, canDo, hasModule, type ModuleKey, type Role } from '@/lib/permissions';
import { AREAS, DEPT, DEPTS, deptOfModule, isActiveDelegation, mayReview, routineDoers, routineDueOn, routineLogId, routineRule, type DeptKey } from '@/domain/org';
import { DEPT_ICON, MODULE_ICON, MODULE_LINKS, quickActionsFor } from '@/lib/nav';
import { computeAlerts, alertsFor, feedStatusToday, plotStock } from '@/lib/derive';
import { PENS } from '@/mock/herd';
import { TODAY_ISO, ago, fmtDM, fmtLongDate, daysBetween, TODAY, num } from '@/lib/format';
import { cn } from '@/lib/utils';
import { ShiftCard } from '@/components/shift';
import { UserEditSheet } from '@/components/user-edit';
import { Page, useUI } from '@/components/shell';
import { ReportFeedCard } from '@/components/report-feed';
import { Avatar, Badge, Button, Card, EmptyState, Field, Input, ListCard, ListItem, ModuleIcon, Section, Segmented, SeeAll, Tabs, ToggleRow, Callout } from '@/components/ui';
import { api } from '@/lib/api';
import { Sheet } from '@/components/overlay';
import { NoAccess } from './NoAccess';
import { toast } from '@/store/toast';

const FarmDashboard = lazy(() => import('@/screens/farm').then((m) => ({ default: m.FarmDashboard })));
const HerdHome = lazy(() => import('@/screens/herd').then((m) => ({ default: m.HerdHome })));
const VetDashboard = lazy(() => import('@/screens/vet').then((m) => ({ default: m.VetDashboard })));
const CropHome = lazy(() => import('@/screens/crop').then((m) => ({ default: m.CropHome })));
const WarehouseOverview = lazy(() => import('@/screens/warehouse').then((m) => ({ default: m.WarehouseOverview })));
const AccountantHome = lazy(() => import('@/screens/accounting').then((m) => ({ default: m.AccountantHome })));
const AdminHome = lazy(() => import('@/screens/admin').then((m) => ({ default: m.Users })));

const HOME: Record<Role, ComponentType> = {
  OWNER: FarmDashboard,
  FARM_MGR: FarmDashboard,
  ADMIN: AdminHome,
  HERD: HerdHome,
  VET: VetDashboard,
  CROP: CropHome,
  WAREHOUSE: WarehouseOverview,
  ACCOUNTANT: AccountantHome,
  OPERATOR: WorkerHome,
  WORKER: WorkerHome,
};

/** Home — dashboard depends on the active role (spec §4.1 "Trang chủ"). */
export function Home() {
  const role = useActiveRole();
  const C = role ? HOME[role] : WorkerHome;
  return <C />;
}

// ===================== A03 — Chọn vai trò =====================
export function RoleSelect() {
  const user = useSessionUser();
  const setRole = useApp((s) => s.setActiveRole);
  const active = useApp((s) => s.activeRole);
  const navigate = useNavigate();
  if (!user) return null;
  return (
    <Page title="Chọn vai trò" subtitle={`Xin chào, ${user.name}`} id="A03">
      <p className="text-[15px] text-muted">Bạn có nhiều vai trò. Chọn vai trò để mở trang chủ và “Ghi nhanh” phù hợp. Có thể đổi lại ở mục <b>Tôi</b>.</p>
      <div className="grid gap-3 sm:grid-cols-2">
        {user.roles.map((r) => (
          <button key={r} type="button" onClick={() => { setRole(r); navigate('/', { replace: true }); }} className={cn('flex min-h-[88px] items-center gap-4 rounded-[16px] border-2 bg-surface p-4 text-left transition hover:bg-surface-2', active === r ? 'border-brand-600' : 'border-line')}>
            <ModuleIcon icon={r === 'ADMIN' ? ShieldAlert : MODULE_ICON[r === 'FARM_MGR' ? 'farm' : 'herd']} color={r === 'ADMIN' ? '#334155' : '#166534'} size={48} />
            <span className="min-w-0 flex-1">
              <span className="block text-h2 text-ink">{ROLE_LABEL[r]}</span>
              <span className="block text-[14px] text-muted">{r === 'FARM_MGR' ? 'Dashboard toàn trại, phê duyệt, cảnh báo, báo cáo công việc' : r === 'ADMIN' ? 'Tài khoản, phân quyền, danh mục' : ''}</span>
            </span>
            <ChevronRight className="size-5 text-muted" />
          </button>
        ))}
      </div>
    </Page>
  );
}

// ===================== A04 — Thông báo =====================
export function Notifications() {
  const user = useEffectiveUser();
  const perms = usePerms();
  const state = useApp();
  const [tab, setTab] = useState<'all' | 'canh_bao' | 'cho_duyet' | 'he_thong'>('all');
  const navigate = useNavigate();
  const alerts = useMemo(() => alertsFor(computeAlerts(state), perms), [state, perms]);
  const mine = useMemo(() => state.notifications.filter((n) => n.to.includes('*') || (user && n.to.includes(user.id))), [state.notifications, user]);
  type Row = { id: string; kind: 'canh_bao' | 'cho_duyet' | 'he_thong'; level: 'cao' | 'tb' | 'thap'; title: string; body: string; at?: string; link?: string; linkLabel?: string; unread: boolean };
  const rows: Row[] = [
    ...mine.map((n) => ({ ...n, unread: !state.readNotifs.includes(n.id) })),
    ...alerts.slice(0, 12).map((a) => ({ id: a.id, kind: 'canh_bao' as const, level: a.level, title: a.title, body: a.desc, link: a.link, linkLabel: a.action, unread: false })),
  ];
  const shown = rows.filter((r) => tab === 'all' || r.kind === tab);
  const count = (k: Row['kind']) => rows.filter((r) => r.kind === k).length;
  const color = (r: Row) => (r.kind === 'he_thong' ? '#6B7280' : r.level === 'cao' ? '#DC2626' : r.level === 'tb' ? '#D97706' : '#2563EB');
  const Icon = (r: Row) => (r.kind === 'cho_duyet' ? BadgeCheck : r.kind === 'he_thong' ? Bell : TriangleAlert);
  return (
    <Page
      title="Thông báo"
      back
      id="A04"
      actions={<button type="button" className="inline-flex h-11 items-center gap-1 rounded-lg px-2 text-[14px] font-semibold" onClick={() => { state.markNotifRead(mine.map((n) => n.id)); toast.success('Đã đánh dấu đã đọc'); }}><CheckCheck className="size-5" /> <span className="hidden sm:inline">Đã đọc hết</span></button>}
    >
      <Tabs value={tab} onChange={setTab} tabs={[{ value: 'all', label: 'Tất cả', count: rows.length }, { value: 'canh_bao', label: 'Cảnh báo', count: count('canh_bao') }, { value: 'cho_duyet', label: 'Chờ duyệt', count: count('cho_duyet') }, { value: 'he_thong', label: 'Hệ thống', count: count('he_thong') }]} />
      {shown.length === 0 ? (
        <EmptyState icon={Bell} title="Không có thông báo" text="Bạn đã xem hết mọi thông báo." />
      ) : (
        <ListCard>
          {shown.map((r) => {
            const I = Icon(r);
            return (
              <div key={r.id} className={cn('flex gap-3 px-4 py-3.5', r.unread && 'bg-brand-50/60')}>
                <ModuleIcon icon={I} color={color(r)} />
                <div className="min-w-0 flex-1">
                  <div className="flex items-start gap-2">
                    <p className="min-w-0 flex-1 font-semibold text-ink">{r.title}</p>
                    {r.unread && <span className="mt-2 size-2.5 shrink-0 rounded-full bg-brand-600" aria-label="chưa đọc" />}
                  </div>
                  <p className="text-[14px] text-muted">{r.body}</p>
                  <div className="mt-1.5 flex items-center justify-between gap-2">
                    <span className="text-caption text-muted">{r.at ? ago(r.at) : 'Đang diễn ra'}</span>
                    {r.link && (
                      <Button size="sm" variant="secondary" onClick={() => { state.markNotifRead([r.id]); navigate(r.link!); }}>{r.linkLabel ?? 'Xem'}</Button>
                    )}
                  </div>
                </div>
              </div>
            );
          })}
        </ListCard>
      )}
    </Page>
  );
}

// ===================== A05 — Việc cần làm =====================
interface TodoItem {
  id: string;
  title: string;
  sub: string;
  due: string;
  to?: string;
  icon: typeof ListChecks;
  color: string;
  taskId?: string;
  done?: boolean;
  recurring?: string;
}

export function useTodos(): TodoItem[] {
  const user = useEffectiveUser();
  const p = usePerms();
  const s = useApp();
  return useMemo(() => {
    if (!user) return [];
    const out: TodoItem[] = [];
    for (const t of s.tasks.filter((t) => t.assignees.includes(user.id)))
      out.push({ id: t.id, taskId: t.id, title: t.title, sub: t.checklist.length ? `${t.checklist.filter((c) => c.done).length}/${t.checklist.length} bước · ${t.priority === 'cao' ? 'Ưu tiên cao' : 'Giao bởi ' + s.users.find((u) => u.id === t.createdBy)?.name}` : t.recurrence ?? `Giao bởi ${s.users.find((u) => u.id === t.createdBy)?.name}`, due: t.due, to: t.link ?? `/work/tasks?id=${t.id}`, icon: t.recurrence ? Repeat : ListChecks, color: t.priority === 'cao' ? '#DC2626' : '#7C3AED', done: t.status === 'xong', recurring: t.recurrence });
    // Việc định kỳ hôm nay (kể cả mảng đang làm thay).
    for (const r of s.routines.filter((r) => routineDueOn(r, TODAY_ISO) && routineDoers(r, s.delegations, TODAY_ISO).includes(user.id)))
      out.push({ id: `dk-${r.id}`, title: r.title, sub: `${routineRule(r)}${r.assignees.includes(user.id) ? '' : ' · làm thay'}`, due: TODAY_ISO, to: '/work/routines', icon: Repeat, color: '#7C3AED', done: s.routineLogs.some((l) => l.id === routineLogId(r.id, TODAY_ISO)), recurring: routineRule(r) });
    // Kết quả của cấp dưới chờ mình kiểm tra.
    const reviews = s.tasks.filter((t) => t.status === 'xong' && !t.review && mayReview(p, s.users, user.id, t.createdBy, t.doneBy)).length
      + s.routineLogs.filter((l) => !l.review && l.date === TODAY_ISO && mayReview(p, s.users, user.id, s.routines.find((r) => r.id === l.routineId)?.createdBy ?? '', l.by)).length;
    if (reviews) out.push({ id: 'review', title: `Kiểm tra ${reviews} kết quả của đội`, sub: 'Đạt / chưa đạt', due: TODAY_ISO, to: '/work/team', icon: ClipboardCheck, color: '#7C3AED' });
    if (canDo(p, 'accounting', 'approve'))
      for (const a of s.approvals.filter((a) => a.kind === 'mua_hang' && (a.status === 'cho_duyet' || a.status === 'da_duyet')))
        out.push({ id: a.id, title: `${a.status === 'cho_duyet' ? 'Duyệt' : 'Mua'}: ${a.title}`, sub: `${s.users.find((u) => u.id === a.requestedBy)?.name} · ${ago(a.at)}${a.urgent ? ' · GẤP' : ''}`, due: a.urgent ? TODAY_ISO : a.at.slice(0, 10) < TODAY_ISO ? TODAY_ISO : a.at.slice(0, 10), to: `/purchase/${a.id}`, icon: BadgeCheck, color: '#0F766E' });
    if (canDo(p, 'farm', 'approve'))
      for (const a of s.approvals.filter((a) => a.status === 'cho_duyet' && a.kind !== 'mua_hang')) {
        const by = s.users.find((u) => u.id === a.requestedBy)?.name;
        out.push({ id: a.id, title: `Duyệt: ${a.title}`, sub: `${by} · ${ago(a.at)}`, due: TODAY_ISO, to: `/farm/approvals/${a.id}`, icon: BadgeCheck, color: '#166534' });
      }
    for (const t of s.txns.filter((t) => t.status === 'cho_xac_nhan' && (t.receiverId === user.id || (t.type === 'nhap' && canDo(p, 'warehouse', 'confirm') && canDo(p, 'warehouse', 'create'))))) {
      const it = s.items.find((i) => i.id === t.lines[0].itemId);
      out.push({ id: t.id, title: `Xác nhận ${t.type === 'nhap' ? 'nhập kho' : 'đã nhận'} ${num(t.lines[0].qty)} ${it?.unit} ${it?.name.toLowerCase()}`, sub: `${t.partner}${t.target ? ` · ${t.target}` : ''}`, due: t.date, to: `/warehouse/txn/${t.id}`, icon: PackageCheck, color: '#2563EB' });
    }
    if (canDo(p, 'feed', 'create')) {
      const missing = feedStatusToday(s).filter((f) => !f.chieu);
      if (missing.length) out.push({ id: 'feed-chieu', title: `Cho ăn chiều — chụp ảnh ${missing.map((f) => f.pen.code).join(', ')}`, sub: 'Theo chế độ ăn từng nhóm', due: TODAY_ISO, to: '/feed/today', icon: Utensils, color: '#D97706' });
    }
    if (canDo(p, 'vet', 'create')) {
      const done = new Set(s.rounds.filter((r) => r.date === TODAY_ISO).map((r) => r.khuId));
      const left = PENS.filter((x) => !done.has(x.id));
      if (left.length) out.push({ id: 'round', title: `Đánh giá đàn sáng: ${left.map((x) => x.code).join(', ')}`, sub: 'Chấm sức khỏe từng nhóm + ảnh', due: TODAY_ISO, to: '/vet/round', icon: Beef, color: '#DC2626' });
      for (const v of s.vetSchedules.filter((v) => v.status !== 'hoan_thanh' && daysBetween(TODAY, v.date) <= 3))
        out.push({ id: v.id, title: `Tiêm ${v.disease}`, sub: `${v.heads} con`, due: v.date, to: '/vet/schedule', icon: Beef, color: '#DC2626' });
    }
    if (canDo(p, 'crop', 'create')) {
      for (const pid of Array.from(new Set(s.harvests.map((h) => h.plotId)))) {
        const kg = plotStock(s.harvests, pid);
        if (kg > 0) out.push({ id: `ka-${pid}`, title: `Lô ${pid} còn ${num(kg)} kg trong kho ảo`, sub: 'Chuyển: nhập kho / đi ủ / cho ăn luôn', due: TODAY_ISO, to: `/crop/harvest?plot=${pid}`, icon: PackageCheck, color: '#65A30D' });
      }
      for (const f of s.fert.filter((x) => x.status === 'ke_hoach' && x.date <= TODAY_ISO))
        out.push({ id: f.id, title: `Bón ${f.fertilizer} lô ${f.plotId}`, sub: `${num(f.kg)} kg`, due: f.date, to: '/crop/fert', icon: ClipboardCheck, color: '#65A30D' });
    }
    return out;
  }, [user, p, s]);
}

export function Todo() {
  const todos = useTodos();
  const run = useApp((s) => s.run);
  const tasks = useApp((s) => s.tasks);
  const navigate = useNavigate();
  const [showDone, setShowDone] = useState(false);
  const open = todos.filter((t) => !t.done);
  const groups = [
    { key: 'qua_han', label: 'Quá hạn', items: open.filter((t) => t.due < TODAY_ISO), tone: 'text-danger' },
    { key: 'hom_nay', label: 'Hôm nay', items: open.filter((t) => t.due === TODAY_ISO), tone: 'text-ink' },
    { key: 'sap_toi', label: 'Sắp tới', items: open.filter((t) => t.due > TODAY_ISO), tone: 'text-ink' },
  ];
  const done = todos.filter((t) => t.done);
  return (
    <Page title="Việc cần làm" subtitle={fmtLongDate(TODAY)} root id="A05">
      {open.length === 0 && <EmptyState icon={CheckCheck} title="Hết việc rồi!" text="Không còn việc nào được giao hay phiếu chờ bạn." />}
      {groups.filter((g) => g.items.length).map((g) => (
        <Section key={g.key} title={<span className={g.tone}>{g.label}</span>} count={g.items.length}>
          <ListCard>
            {g.items.map((t) => (
              <div key={t.id} className="flex items-center">
                {t.taskId ? (
                  <button type="button" aria-label={`Đánh dấu xong: ${t.title}`} onClick={() => (tasks.find((x) => x.id === t.taskId)?.requirePhoto ? navigate(`/work/tasks?id=${t.taskId}`) : void run('tasks.status', { id: t.taskId!, status: 'xong' }, { toast: 'Đã đánh dấu xong ✓' }))} className="ml-3 grid size-12 shrink-0 place-items-center">
                    <span className="grid size-7 place-items-center rounded-full border-2 border-line text-transparent hover:border-brand-600 hover:text-brand-600"><Check className="size-4" /></span>
                  </button>
                ) : null}
                <ListItem className={cn('flex-1', t.taskId && 'pl-1')} icon={t.taskId ? undefined : t.icon} iconColor={t.color} title={t.title} subtitle={t.sub} to={t.to} right={g.key === 'qua_han' ? <Badge tone="red">{fmtDM(t.due)}</Badge> : g.key === 'sap_toi' ? <Badge>{fmtDM(t.due)}</Badge> : t.recurring ? <Repeat className="size-4 text-muted" /> : undefined} />
              </div>
            ))}
          </ListCard>
        </Section>
      ))}
      {done.length > 0 && (
        <button type="button" className="h-11 text-[15px] font-semibold text-muted" onClick={() => setShowDone(!showDone)}>{showDone ? 'Ẩn' : 'Xem'} {done.length} việc đã xong</button>
      )}
      {showDone && (
        <ListCard>
          {done.map((t) => <ListItem key={t.id} icon={CheckCheck} iconColor="#16A34A" title={<span className="text-muted line-through">{t.title}</span>} subtitle="Đã xong" chevron={false} />)}
        </ListCard>
      )}
    </Page>
  );
}

// ===================== A06 — Hồ sơ & cài đặt =====================
export function Profile() {
  const me = useSessionUser();
  const viewAs = useEffectiveUser();
  const s = useApp();
  const navigate = useNavigate();
  const [confirmReset, setConfirmReset] = useState(false);
  const [pwOpen, setPwOpen] = useState(false);
  const [editOpen, setEditOpen] = useState(false);
  if (!me || !viewAs) return null;
  const p = s.perms[viewAs.id];
  return (
    <Page title="Tôi" root id="A06">
      <Card className="flex flex-wrap items-center gap-4 p-4">
        <Avatar name={viewAs.name} color={viewAs.color} photo={viewAs.avatar} size={64} />
        <div className="min-w-0 flex-1">
          <p className="text-h1 text-ink">{viewAs.name}</p>
          <p className="text-[15px] text-muted">{viewAs.title} · {viewAs.phone}</p>
          <div className="mt-1.5 flex flex-wrap gap-1.5">{viewAs.roles.map((r) => <Badge key={r} tone={r === s.activeRole ? 'brand' : 'gray'}>{ROLE_SHORT[r]}</Badge>)}</div>
        </div>
        {!s.viewAsId && <Button variant="outline" icon={Pencil} onClick={() => setEditOpen(true)}>Sửa hồ sơ</Button>}
      </Card>
      {editOpen && <UserEditSheet user={me} mode="self" onClose={() => setEditOpen(false)} />}

      {me.roles.length > 1 && !s.viewAsId && (
        <Section title="Chuyển vai trò" icon={Repeat}>
          <Segmented value={s.activeRole ?? me.roles[0]} onChange={(r) => { s.setActiveRole(r); toast.success(`Đã chuyển sang “${ROLE_SHORT[r]}”`); navigate('/'); }} options={me.roles.map((r) => ({ value: r, label: ROLE_SHORT[r] }))} size="lg" />
        </Section>
      )}

      <Section title="Quyền của tôi" icon={ShieldAlert}>
        <Card className="p-4">
          <div className="flex flex-wrap gap-2">
            {MODULES.filter((m) => hasModule(p, m.key)).map((m) => {
              const I = MODULE_ICON[m.key];
              return <span key={m.key} className="inline-flex h-9 items-center gap-1.5 rounded-full bg-surface-2 px-3 text-[14px] font-medium text-ink-2"><I className="size-4" style={{ color: m.color }} />{m.name}</span>;
            })}
          </div>
          <p className="mt-3 text-caption text-muted">Xuất file PDF/Excel: <b className="text-ink-2">{p.canExport ? 'Có' : 'Chỉ xem'}</b></p>
        </Card>
      </Section>

      <Section title="Cài đặt">
        <Card className="divide-y divide-line px-4">
          <ToggleRow label={<span className="flex items-center gap-2">{s.theme === 'dark' ? <Moon className="size-5" /> : <Sun className="size-5" />} Giao diện tối</span>} hint="Dễ nhìn ban đêm, tiết kiệm pin" checked={s.theme === 'dark'} onChange={(v) => s.setTheme(v ? 'dark' : 'light')} />
          <button type="button" onClick={() => setPwOpen(true)} className="flex min-h-14 w-full items-center gap-2 text-left text-body text-ink"><KeyRound className="size-5" /> <span className="flex-1">Đổi mật khẩu</span><ChevronRight className="size-5 text-muted" /></button>
          <Link to="/role" className={cn('flex min-h-14 items-center gap-2 text-body text-ink', me.roles.length < 2 && 'hidden')}><Users className="size-5" /> <span className="flex-1">Chọn vai trò</span><ChevronRight className="size-5 text-muted" /></Link>
        </Card>
      </Section>

      <div className="grid gap-2 sm:grid-cols-2">
        {s.demoMode && me.roles.includes('OWNER') && <Button variant="outline" icon={RefreshCw} className="sm:col-span-2" onClick={() => setConfirmReset(true)}>Đặt lại dữ liệu demo</Button>}
        <Button variant="danger" icon={LogOut} className="sm:col-span-2" onClick={() => void s.logout().then(() => navigate('/login'))}>Đăng xuất</Button>
      </div>
      <p className="pb-2 text-center text-caption text-muted">PAA Farm · v1{s.demoMode ? ' · chế độ demo' : ''}</p>
      <ChangePasswordSheet open={pwOpen} onClose={() => setPwOpen(false)} />

      <Sheet open={confirmReset} onClose={() => setConfirmReset(false)} title="Đặt lại dữ liệu demo?" footer={<div className="flex gap-2"><Button variant="outline" className="flex-1" onClick={() => setConfirmReset(false)}>Hủy</Button><Button variant="danger" className="flex-[2]" onClick={() => void s.resetDemo().then(() => { setConfirmReset(false); toast.success('Đã đặt lại dữ liệu mẫu'); }, (e: Error) => toast.error(e.message))}>Đặt lại</Button></div>}>
        <p className="pt-2 text-ink-2">Mọi phiếu, phê duyệt, phân quyền đã thay đổi sẽ trở về số liệu mẫu ban đầu — áp dụng cho tất cả người dùng.</p>
      </Sheet>
    </Page>
  );
}

/** Đổi mật khẩu — dùng ở "Tôi" và bắt buộc khi đăng nhập bằng mật khẩu tạm. */
export function ChangePasswordForm({ onDone, forced }: { onDone: () => void; forced?: boolean }) {
  const [cur, setCur] = useState('');
  const [next, setNext] = useState('');
  const [again, setAgain] = useState('');
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const passwordChanged = useApp((s) => s.passwordChanged);
  const mismatch = again.length > 0 && next !== again;
  const ok = cur && next.length >= 6 && next === again && !busy;
  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (!ok) return;
    setBusy(true);
    setErr('');
    try {
      await api.changePassword(cur, next);
      passwordChanged();
      toast.success('Đã đổi mật khẩu ✓');
      onDone();
    } catch (e2) {
      setErr(e2 instanceof Error ? e2.message : 'Không đổi được mật khẩu');
    } finally {
      setBusy(false);
    }
  };
  return (
    <form onSubmit={submit} className="space-y-4" noValidate>
      {forced && <Callout tone="info" icon={KeyRound}>Bạn đang dùng mật khẩu tạm. Đặt mật khẩu mới (ít nhất 6 ký tự) để tiếp tục.</Callout>}
      <Field label={forced ? 'Mật khẩu tạm' : 'Mật khẩu hiện tại'}><Input type="password" autoComplete="current-password" value={cur} onChange={(e) => setCur(e.target.value)} /></Field>
      <Field label="Mật khẩu mới" hint="Ít nhất 6 ký tự"><Input type="password" autoComplete="new-password" value={next} onChange={(e) => setNext(e.target.value)} /></Field>
      <Field label="Nhập lại mật khẩu mới" error={mismatch ? 'Chưa khớp' : undefined}><Input type="password" autoComplete="new-password" value={again} onChange={(e) => setAgain(e.target.value)} /></Field>
      {err && <Callout tone="bad">{err}</Callout>}
      <Button type="submit" block size="lg" disabled={!ok}>{busy ? 'Đang lưu…' : 'ĐỔI MẬT KHẨU'}</Button>
    </form>
  );
}

function ChangePasswordSheet({ open, onClose }: { open: boolean; onClose: () => void }) {
  return (
    <Sheet open={open} onClose={onClose} title="Đổi mật khẩu">
      <div className="pt-2">{open && <ChangePasswordForm onDone={onClose} />}</div>
    </Sheet>
  );
}

// ===================== Bộ phận (menu chính) =====================
/** Số việc đang chờ ở từng bộ phận — hiện trên ô bộ phận. */
function useDeptBadges(): Partial<Record<DeptKey, number>> {
  const s = useApp();
  const p = usePerms();
  const me = s.viewAsId ?? s.userId ?? '';
  return useMemo(() => {
    const out: Partial<Record<DeptKey, number>> = {};
    if (canDo(p, 'farm', 'approve')) out.dieu_hanh = s.approvals.filter((a) => a.status === 'cho_duyet' && a.kind !== 'mua_hang').length;
    if (canDo(p, 'accounting', 'approve')) out.tai_chinh = s.approvals.filter((a) => a.kind === 'mua_hang' && (a.status === 'cho_duyet' || a.status === 'da_duyet')).length;
    out.kho = s.txns.filter((t) => t.status === 'cho_xac_nhan' && t.receiverId === me).length;
    out.cong_viec = s.tasks.filter((t) => t.assignees.includes(me) && t.status !== 'xong').length;
    return out;
  }, [s.approvals, s.txns, s.tasks, p, me]);
}

export function ModuleGrid() {
  const p = usePerms();
  const depts = DEPTS.filter((d) => d.modules.some((m) => hasModule(p, m)));
  const badges = useDeptBadges();
  return (
    <Page title="Bộ phận" root subtitle="Chọn bộ phận để xem chi tiết">
      <ReportFeedCard />
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
        {depts.map((d) => {
          const I = DEPT_ICON[d.key];
          const n = badges[d.key] ?? 0;
          return (
            <Link key={d.key} to={d.home} className="relative flex min-h-[132px] flex-col rounded-[16px] border border-line bg-surface p-4 shadow-card transition hover:shadow-md active:scale-[0.98]">
              <ModuleIcon icon={I} color={d.color} size={44} />
              {n > 0 && <span className="num absolute right-3 top-3 grid h-6 min-w-6 place-items-center rounded-full bg-danger px-1.5 text-[12px] font-bold text-white">{n}</span>}
              <span className="mt-3 text-[16px] font-bold leading-5 text-ink">{d.name}</span>
              <span className="mt-1 line-clamp-2 text-[13px] leading-4 text-muted">{d.desc}</span>
            </Link>
          );
        })}
      </div>
    </Page>
  );
}

/** Đường dẫn cũ /hub/:module → bộ phận chứa module đó. */
export function ModuleHub() {
  const { mod } = useParams<{ mod: ModuleKey }>();
  const m = mod ? MODULE_BY_KEY[mod] : undefined;
  if (!m) return <NotFound />;
  return <Navigate to={deptOfModule(m.key).home} replace />;
}

/** Trang bộ phận: mảng việc (ai đang làm thay) + các chức năng chia theo nhóm. */
export function DeptHub() {
  const { dept } = useParams<{ dept: DeptKey }>();
  const d = dept ? DEPT[dept] : undefined;
  const p = usePerms();
  const s = useApp();
  if (!d) return <NotFound />;
  const mods = d.modules.filter((m) => hasModule(p, m));
  if (!mods.length) return <NoAccess mod={d.modules[0]} />;
  const I = DEPT_ICON[d.key];
  const areas = AREAS.filter((a) => a.dept === d.key && canDo(p, a.module, 'view'));
  const active = s.delegations.filter((x) => isActiveDelegation(x, TODAY_ISO));
  const name = (id: string) => s.users.find((u) => u.id === id)?.name ?? id;
  return (
    <Page title={d.name} subtitle={d.desc} back="/modules" wide>
      {areas.length > 0 && (
        <Section title="Mảng việc" icon={Repeat} action={<SeeAll to={`/work/delegation`} label="Giao lại" />}>
          <div className="grid gap-2.5 sm:grid-cols-2 lg:grid-cols-3">
            {areas.map((a) => {
              const dl = active.filter((x) => x.area === a.key);
              return (
                <Link key={a.key} to={a.to} className="flex items-center gap-3 rounded-[14px] border border-line bg-surface p-3.5 shadow-card transition hover:bg-surface-2">
                  <ModuleIcon icon={I} color={d.color} />
                  <span className="min-w-0 flex-1">
                    <span className="block font-semibold text-ink">{a.label}</span>
                    <span className="block text-caption text-muted">{dl.length ? dl.map((x) => `${name(x.to)} làm thay ${name(x.from)}${x.until ? ` đến ${fmtDM(x.until)}` : ''}`).join(' · ') : 'Người phụ trách tự làm'}</span>
                  </span>
                  <ChevronRight className="size-5 shrink-0 text-muted" />
                </Link>
              );
            })}
          </div>
        </Section>
      )}
      {mods.map((m) => {
        const links = MODULE_LINKS[m].filter((l) => canDo(p, m, l.need ?? 'view') || (l.need === undefined && hasModule(p, m) && m !== 'farm'));
        if (!links.length) return null;
        return (
          <Section key={m} title={MODULE_BY_KEY[m].name}>
            <ModuleLinks mod={m} links={links} />
          </Section>
        );
      })}
    </Page>
  );
}

export function ModuleLinks({ mod, links, icon: I }: { mod: ModuleKey; links: (typeof MODULE_LINKS)[ModuleKey]; icon?: typeof Bell }) {
  const m = MODULE_BY_KEY[mod];
  const Icon = I ?? MODULE_ICON[mod];
  return (
    <ListCard>
      {links.map((l) => (
        <ListItem key={l.to} to={l.to} icon={Icon} iconColor={m.color} title={l.label} right={<span className="rounded-md bg-surface-2 px-1.5 py-0.5 text-caption font-semibold text-muted">{l.id}</span>} />
      ))}
    </ListCard>
  );
}

export function NotFound() {
  return (
    <Page title="Không tìm thấy" back>
      <EmptyState icon={MapPinOff} title="Không tìm thấy trang" text="Đường dẫn không tồn tại hoặc dữ liệu đã bị xóa." action={<Link to="/"><Button>Về trang chủ</Button></Link>} />
    </Page>
  );
}

// ===================== Worker home (WORKER) =====================
export function WorkerHome() {
  const user = useEffectiveUser();
  const todos = useTodos().filter((t) => !t.done);
  const role = useActiveRole();
  const p = usePerms();
  const setUI = useUI((s) => s.set);
  const { own } = quickActionsFor(role, p);
  return (
    <Page title={`Chào ${user?.name ?? ''} 👋`} subtitle={fmtLongDate(TODAY)} root>
      <ShiftCard />
      <div className="grid grid-cols-2 gap-3">
        {own.slice(0, 2).map((q) => (
          <Link key={q.label} to={q.to} className="flex min-h-[96px] flex-col items-center justify-center gap-2 rounded-[16px] border border-line bg-surface shadow-card">
            <ModuleIcon icon={q.icon} color={q.color} size={44} />
            <span className="font-semibold text-ink">{q.label}</span>
          </Link>
        ))}
      </div>
      <Section title="Việc của tôi hôm nay" icon={ListChecks} count={todos.length} action={<Link to="/todo" className="text-[15px] font-semibold text-brand-600">Tất cả</Link>}>
        {todos.length ? (
          <ListCard>{todos.slice(0, 5).map((t) => <ListItem key={t.id} icon={t.icon} iconColor={t.color} title={t.title} subtitle={t.sub} to={t.to} />)}</ListCard>
        ) : (
          <EmptyState icon={Inbox} title="Chưa có việc" />
        )}
      </Section>
      <Callout tone="info" icon={Clock} title="17:00 nhớ gửi báo cáo ngày" action={<Button size="sm" variant="secondary" onClick={() => setUI({ quickOpen: true })}>Ghi nhanh</Button>}>Chỉ cần ghi “Hôm nay đã làm”, ảnh là tùy chọn.</Callout>
    </Page>
  );
}
