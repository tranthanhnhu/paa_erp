import { useMemo, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { UserPlus, ChevronDown, ChevronRight, Eye, Save, Copy, History, Lock, KeyRound, ShieldCheck, Search, Send, Unlock, Pencil, Trash2 } from 'lucide-react';
import { useApp, useSessionUser } from '@/store/app';
import { UserEditSheet } from '@/components/user-edit';
import {
  MODULES, LEVELS, LEVEL_LABEL, LEVEL_HINT, ROLE_LABEL, ROLE_SHORT, SCOPE_LABEL, templateModules, countOverrides, buildPermissionSet,
  type PermissionSet, type Role, type DataScope, type ModuleKey,
} from '@/lib/permissions';
import { MODULE_ICON } from '@/lib/nav';
import { ago, fmtDateTime } from '@/lib/format';
import { cn } from '@/lib/utils';
import { Page } from '@/components/shell';
import { Avatar, Badge, Button, Callout, Card, ChipGroup, EmptyState, Field, Input, ListCard, ListItem, ModuleIcon, MultiChips, Section, Select, ToggleRow } from '@/components/ui';
import { ConfirmSheet, Sheet } from '@/components/overlay';
import { toast } from '@/store/toast';

const ALL_ROLES: Role[] = ['OWNER', 'ADMIN', 'FARM_MGR', 'HERD', 'VET', 'CROP', 'WAREHOUSE', 'ACCOUNTANT', 'OPERATOR', 'WORKER'];

// ===================== I01 — Tài khoản & vai trò =====================
export function Users() {
  const s = useApp();
  const me = useSessionUser();
  const [q, setQ] = useState('');
  const live = s.users.filter((u) => !u.deleted);
  const list = live.filter((u) => !q || u.name.toLowerCase().includes(q.toLowerCase()) || u.username.includes(q.toLowerCase()));
  const isHome = me?.roles.includes('ADMIN') && s.activeRole === 'ADMIN';
  return (
    <Page title="Tài khoản & phân quyền" subtitle={`${live.length} tài khoản`} root={isHome} back={!isHome} id="I01" actions={<Link to="/admin/users/new"><Button size="sm" variant="secondary" icon={UserPlus}>Thêm</Button></Link>}>
      <Input prefixIcon={Search} placeholder="Tìm tên hoặc tên đăng nhập" value={q} onChange={(e) => setQ(e.target.value)} />
      <ListCard>
        {list.map((u) => {
          const p = s.perms[u.id];
          const n = p ? countOverrides(p) : 0;
          return (
            <ListItem key={u.id} to={`/admin/users/${u.id}/perms`} leading={<div className="relative"><Avatar name={u.name} color={u.color} photo={u.avatar} size={44} />{!u.active && <Lock className="absolute -bottom-1 -right-1 size-5 rounded-full bg-surface p-0.5 text-danger" />}</div>}
              title={<span className={cn(!u.active && 'text-muted line-through')}>{u.name} <span className="font-normal text-muted">@{u.username}</span></span>}
              subtitle={`${u.managerId ? `Dưới ${s.users.find((x) => x.id === u.managerId)?.name ?? '?'} · ` : ''}Đăng nhập ${ago(u.lastLogin)} · ${u.phone}`}
              meta={<>{u.roles.map((r) => <Badge key={r} tone="brand">{ROLE_SHORT[r]}</Badge>)}{n > 0 && <Badge tone="orange">{n} quyền chỉnh riêng</Badge>}{!u.active && <Badge tone="red">Đã khóa</Badge>}</>} />
          );
        })}
      </ListCard>
      <Link to="/admin/catalog"><Button variant="outline" block icon={Pencil}>Danh mục trang trại</Button></Link>
    </Page>
  );
}

export function UserNew() {
  const s = useApp();
  const navigate = useNavigate();
  const [step, setStep] = useState(1);
  const [name, setName] = useState('');
  const [phone, setPhone] = useState('020 ');
  const [username, setUsername] = useState('');
  const [role, setRole] = useState<Role>('WORKER');
  const owner = s.users.find((u) => u.roles.includes('OWNER') && !u.deleted);
  const [managerId, setManagerId] = useState(owner?.id ?? '');
  const [created, setCreated] = useState<{ id: string; password: string } | null>(null);
  const uname = username || name.normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/đ/gi, 'd').toLowerCase().replace(/[^a-z0-9]/g, '');
  const taken = s.users.some((u) => u.username === uname);
  const finish = () =>
    void s.run('admin.addUser', { username: uname, name: name.trim(), phone: phone.trim(), role, managerId: managerId || undefined }, { toast: `Đã tạo tài khoản ${name.trim()} ✓` })
      .then((r) => r && setCreated({ id: String(r.id), password: String(r.password) }));
  return (
    <Page title="Thêm tài khoản" subtitle={`Bước ${step}/3`} back id="I01" bar={
      <>
        {step > 1 && <Button variant="outline" size="lg" className="flex-1" onClick={() => setStep(step - 1)}>Quay lại</Button>}
        {step < 3 ? <Button size="lg" className="flex-[2]" disabled={step === 1 && (!name.trim() || phone.length < 8 || taken)} onClick={() => setStep(step + 1)}>Tiếp tục</Button> : <Button size="lg" className="flex-[2]" icon={Send} disabled={!!created} onClick={finish}>TẠO TÀI KHOẢN</Button>}
      </>
    }>
      <ol className="flex gap-1.5">{[1, 2, 3].map((i) => <li key={i} className={cn('h-1.5 flex-1 rounded-full', i <= step ? 'bg-brand-600' : 'bg-line')} />)}</ol>
      {step === 1 && (
        <Card className="space-y-4 p-4">
          <Field label="Tên hiển thị" required><Input value={name} onChange={(e) => setName(e.target.value)} placeholder="vd Hùng" autoFocus /></Field>
          <Field label="Số điện thoại" required><Input inputMode="tel" value={phone} onChange={(e) => setPhone(e.target.value)} /></Field>
          <Field label="Tên đăng nhập" hint={`Sẽ dùng: ${uname || '—'}`} error={taken ? 'Tên đăng nhập đã tồn tại' : undefined}><Input value={username} onChange={(e) => setUsername(e.target.value.toLowerCase())} placeholder={uname} /></Field>
          <Field label="Cấp trên" hint="Người giao việc & kiểm tra kết quả cho tài khoản này"><Select value={managerId} onChange={setManagerId} options={[{ value: '', label: '— Không có —' }, ...s.users.filter((u) => !u.deleted && u.active).map((u) => ({ value: u.id, label: `${u.name} · ${u.title}` }))]} /></Field>
        </Card>
      )}
      {step === 2 && (
        <Field label="Bộ quyền mẫu">
          <div className="grid gap-2 sm:grid-cols-2">
            {ALL_ROLES.map((r) => (
              <button key={r} type="button" aria-pressed={role === r} onClick={() => setRole(r)} className={cn('flex min-h-16 items-center gap-3 rounded-[14px] border-2 bg-surface px-4 text-left', role === r ? 'border-brand-600 bg-brand-50' : 'border-line')}>
                <ShieldCheck className={cn('size-6', role === r ? 'text-brand-600' : 'text-muted')} />
                <span><span className="block font-semibold">{ROLE_LABEL[r]}</span></span>
              </button>
            ))}
          </div>
        </Field>
      )}
      {step === 3 && (
        <Card className="space-y-3 p-5 text-center">
          <Avatar name={name || '?'} size={64} className="mx-auto" />
          <p className="text-h1">{name}</p>
          <p className="text-muted">@{uname} · {phone} · {ROLE_LABEL[role]}{managerId ? ` · dưới ${s.users.find((u) => u.id === managerId)?.name}` : ''}</p>
          <p className="text-[14px] text-muted">Hệ thống tạo mật khẩu tạm sau khi bấm Tạo. Người dùng phải đổi mật khẩu ở lần đăng nhập đầu.</p>
        </Card>
      )}
      <PasswordSheet open={!!created} name={name} username={uname} password={created?.password ?? ''} onClose={() => created && navigate(`/admin/users/${created.id}/perms`)} />
    </Page>
  );
}

/** Hiện mật khẩu tạm một lần để quản trị gửi riêng cho người dùng (Zalo / gọi điện). */
function PasswordSheet({ open, name, username, password, onClose }: { open: boolean; name: string; username: string; password: string; onClose: () => void }) {
  const copy = () => {
    void navigator.clipboard?.writeText(`PAA Farm — tài khoản ${username}, mật khẩu tạm: ${password}`).then(() => toast.success('Đã chép'), () => undefined);
  };
  return (
    <Sheet open={open} onClose={onClose} title={`Mật khẩu tạm của ${name}`} footer={<Button block size="lg" onClick={onClose}>XONG</Button>}>
      <div className="space-y-3 pt-2 text-center">
        <p className="text-muted">Tên đăng nhập <b className="text-ink">{username}</b></p>
        <div className="mx-auto rounded-[12px] bg-surface-2 px-5 py-3"><p className="text-caption text-muted">Mật khẩu tạm</p><p className="num select-all text-[30px] font-extrabold tracking-[0.15em]" data-testid="temp-password">{password}</p></div>
        <Button variant="outline" icon={Copy} onClick={copy}>Chép để gửi</Button>
        <Callout tone="warn">Chỉ hiện một lần. Gửi riêng cho {name}; lần đăng nhập đầu sẽ phải đổi mật khẩu.</Callout>
      </div>
    </Sheet>
  );
}

/** Quản trị đặt thẳng mật khẩu mới cho người dùng — họ đăng nhập bằng mật khẩu này luôn, muốn thì tự đổi ở "Tôi". */
function SetPasswordSheet({ userId, name, username, onClose }: { userId: string; name: string; username: string; onClose: () => void }) {
  const s = useApp();
  const [pw, setPw] = useState('');
  const ok = pw.length >= 6;
  const save = () => void s.run('admin.resetPassword', { userId, password: pw }, { toast: `Đã đổi mật khẩu cho ${name}` }).then((r) => r && onClose());
  const copy = () => void navigator.clipboard?.writeText(`PAA Farm — tài khoản ${username}, mật khẩu: ${pw}`).then(() => toast.success('Đã chép'), () => undefined);
  return (
    <Sheet open onClose={onClose} title={`Đổi mật khẩu · ${name}`} footer={<Button block size="lg" disabled={!ok} onClick={save}>LƯU MẬT KHẨU</Button>}>
      <div className="space-y-3 pt-2">
        <p className="text-muted">Tên đăng nhập <b className="text-ink">{username}</b></p>
        <Field label="Mật khẩu mới" hint="Ít nhất 6 ký tự">
          <div className="flex gap-2">
            <Input aria-label="Mật khẩu mới" type="text" autoComplete="new-password" value={pw} onChange={(e) => setPw(e.target.value)} placeholder="Nhập mật khẩu mới" autoFocus />
            <Button variant="outline" icon={Copy} disabled={!ok} onClick={copy} aria-label="Chép mật khẩu" />
          </div>
        </Field>
        <p className="text-[14px] text-muted">Mật khẩu cũ hết hiệu lực ngay, {name} bị đăng xuất khỏi mọi máy. {name} dùng mật khẩu mới này luôn, muốn thì tự đổi lại ở mục “Tôi”.</p>
      </div>
    </Sheet>
  );
}

// ===================== I03 — Phân quyền chi tiết =====================
export function PermissionEditor() {
  const { id } = useParams();
  const s = useApp();
  const me = useSessionUser();
  const navigate = useNavigate();
  const user = s.users.find((u) => u.id === id);
  const saved = id ? s.perms[id] : undefined;
  const [draft, setDraft] = useState<PermissionSet | undefined>(() => (saved ? structuredClone(saved) : undefined));
  const [open, setOpen] = useState<ModuleKey[]>(['herd', 'vet', 'cash']);
  const [copyOpen, setCopyOpen] = useState(false);
  const [confirm, setConfirm] = useState<null | 'lock' | 'delete'>(null);
  const [pwOpen, setPwOpen] = useState(false);
  const [editing, setEditing] = useState(false);
  const template = useMemo(() => (draft ? templateModules(draft.templateRoles) : undefined), [draft]);
  if (!user || !draft || !template || !saved) return <Page title="Không tìm thấy" back><EmptyState icon={ShieldCheck} title="Tài khoản không tồn tại" /></Page>;
  const overrides = countOverrides(draft);
  const dirty = JSON.stringify(draft) !== JSON.stringify(saved);
  const set = (mod: ModuleKey, level: (typeof LEVELS)[number], v: boolean) => setDraft({ ...draft, modules: { ...draft.modules, [mod]: { ...draft.modules[mod], [level]: v } } });
  const changes = (): string[] => {
    const out: string[] = [];
    if (JSON.stringify(draft.templateRoles) !== JSON.stringify(saved.templateRoles)) out.push(`Đổi bộ quyền mẫu → ${draft.templateRoles.map((r) => ROLE_SHORT[r]).join(' + ')}`);
    for (const m of MODULES) for (const l of LEVELS) if (draft.modules[m.key][l] !== saved.modules[m.key][l]) out.push(`${draft.modules[m.key][l] ? 'Bật' : 'Tắt'} “${m.name} · ${LEVEL_LABEL[l].split(' (')[0]}”`);
    if (draft.dataScope !== saved.dataScope) out.push(`Phạm vi dữ liệu → ${SCOPE_LABEL[draft.dataScope]}`);
    if (draft.canExport !== saved.canExport) out.push(`${draft.canExport ? 'Bật' : 'Tắt'} xuất file PDF/Excel`);
    return out;
  };
  const save = () => {
    const c = changes();
    const perms = { templateRoles: draft.templateRoles, modules: draft.modules, moneyLimitLAK: draft.moneyLimitLAK, dataScope: draft.dataScope, canExport: draft.canExport };
    void s.run('admin.savePerms', { userId: user.id, perms, changes: c }, { toast: `Đã lưu ${c.length} thay đổi quyền của ${user.name} — áp dụng ngay ✓` });
  };
  const setTemplate = (roles: Role[]) => {
    if (!roles.length) return;
    const fresh = buildPermissionSet(user.id, roles);
    setDraft({ ...draft, templateRoles: roles, modules: fresh.modules });
  };
  const log = s.permLog.filter((l) => l.userId === user.id);
  return (
    <Page title={`Phân quyền · ${user.name}`} back="/admin" id="I03" bar={
      <>
        <Button variant="outline" size="lg" className="flex-[3] px-3" icon={Eye} onClick={() => { if (dirty) save(); s.setViewAs(user.id); navigate('/'); }}><span className="sm:hidden">Xem thử</span><span className="hidden sm:inline">Xem như {user.name}</span></Button>
        <Button size="lg" className="flex-[2] px-3" icon={Save} disabled={!dirty} onClick={save}>LƯU</Button>
      </>
    }>
      <Card className="flex flex-wrap items-center gap-3 p-4">
        <Avatar name={user.name} color={user.color} photo={user.avatar} size={56} />
        <div className="min-w-0 flex-1">
          <p className="text-h2">{user.name} <span className="font-normal text-muted">@{user.username}</span></p>
          <p className="text-[14px] text-muted">{user.title || '—'} · {user.phone || 'chưa có số điện thoại'}</p>
          <p className="flex items-center gap-1.5 text-[14px]">{user.deleted ? <><span className="size-2.5 rounded-full bg-muted" />Đã xoá</> : user.active ? <><span className="size-2.5 rounded-full bg-success" />Đang hoạt động</> : <><span className="size-2.5 rounded-full bg-danger" />Đã khóa</>}</p>
        </div>
        {!user.deleted && <Button variant="outline" icon={Pencil} onClick={() => setEditing(true)}>Sửa thông tin</Button>}
      </Card>

      <Section title="Bộ quyền mẫu">
        <Card className="space-y-3 p-4">
          <MultiChips value={draft.templateRoles} onChange={(v) => setTemplate(v as Role[])} options={ALL_ROLES.map((r) => ({ value: r, label: ROLE_SHORT[r] }))} />
          <p className="flex items-center gap-2 text-[14px]">{overrides > 0 ? <><span className="size-2.5 rounded-full bg-accent" /><b>{overrides} quyền đã chỉnh riêng</b> so với bộ mẫu</> : <span className="text-muted">Đúng theo bộ quyền mẫu</span>}</p>
          <div className="flex flex-wrap gap-2">
            <Button size="sm" variant="ghost" icon={Copy} onClick={() => setCopyOpen(true)}>Sao chép quyền từ…</Button>
            {overrides > 0 && <Button size="sm" variant="ghost" onClick={() => setTemplate(draft.templateRoles)}>Về đúng bộ mẫu</Button>}
          </div>
        </Card>
      </Section>

      <Section title="Quyền theo module">
        <ListCard>
          {MODULES.map((m) => {
            const I = MODULE_ICON[m.key];
            const isOpen = open.includes(m.key);
            const on = LEVELS.filter((l) => draft.modules[m.key][l]).length;
            const changed = LEVELS.some((l) => draft.modules[m.key][l] !== template[m.key][l]);
            return (
              <div key={m.key}>
                <button type="button" aria-expanded={isOpen} onClick={() => setOpen(isOpen ? open.filter((x) => x !== m.key) : [...open, m.key])} className="flex min-h-16 w-full items-center gap-3 px-4 text-left hover:bg-surface-2">
                  <ModuleIcon icon={I} color={m.color} size={36} />
                  <span className="flex-1"><span className="flex items-center gap-1.5 font-semibold">{m.name}{changed && <span className="size-2 rounded-full bg-accent" title="Đã chỉnh riêng" />}</span><span className="text-caption text-muted">{on ? `${on}/5 quyền` : 'Ẩn'}</span></span>
                  {isOpen ? <ChevronDown className="size-5 text-muted" /> : <ChevronRight className="size-5 text-muted" />}
                </button>
                {isOpen && (
                  <div className="divide-y divide-line border-t border-line bg-surface-2/40 px-4">
                    {LEVELS.map((l) => <ToggleRow key={l} label={LEVEL_LABEL[l]} hint={LEVEL_HINT[m.key]?.[l]} checked={draft.modules[m.key][l]} changed={draft.modules[m.key][l] !== template[m.key][l]} onChange={(v) => set(m.key, l, v)} />)}
                  </div>
                )}
              </div>
            );
          })}
        </ListCard>
      </Section>

      <Section title="Phạm vi dữ liệu">
        <ChipGroup value={draft.dataScope} onChange={(v) => setDraft({ ...draft, dataScope: v as DataScope })} options={(Object.keys(SCOPE_LABEL) as DataScope[]).map((k) => ({ value: k, label: SCOPE_LABEL[k] }))} />
      </Section>
      <Card className="px-4"><ToggleRow label="Được xuất file PDF / Excel" hint="Tắt → chỉ xem báo cáo trên app" checked={draft.canExport} onChange={(v) => setDraft({ ...draft, canExport: v })} changed={draft.canExport !== saved.canExport} /></Card>

      <Section title="Tài khoản">
        <div className="grid gap-2 sm:grid-cols-3">
          <Button variant="outline" icon={user.active ? Lock : Unlock} onClick={() => setConfirm('lock')}>{user.active ? 'Khóa tài khoản' : 'Mở khóa'}</Button>
          <Button variant="outline" icon={KeyRound} onClick={() => setPwOpen(true)}>Đổi mật khẩu</Button>
          {!user.roles.includes('OWNER') && user.id !== me?.id && <Button variant="outline" icon={Trash2} className="text-danger" onClick={() => setConfirm('delete')}>Xoá tài khoản</Button>}
        </div>
      </Section>

      <Section title="Nhật ký thay đổi quyền" icon={History} count={log.length}>
        {log.length ? <ListCard>{log.map((l) => <ListItem key={l.id} icon={Pencil} iconColor="#334155" title={l.text} subtitle={`${s.users.find((u) => u.id === l.by)?.name} · ${fmtDateTime(l.at)}`} />)}</ListCard> : <p className="text-[15px] text-muted">Chưa có thay đổi.</p>}
      </Section>

      <Sheet open={copyOpen} onClose={() => setCopyOpen(false)} title="Sao chép quyền từ">
        <ListCard className="mt-2">
          {s.users.filter((u) => u.id !== user.id && !u.deleted).map((u) => (
            <ListItem key={u.id} leading={<Avatar name={u.name} color={u.color} photo={u.avatar} />} title={u.name} subtitle={u.roles.map((r) => ROLE_SHORT[r]).join(', ')} onClick={() => { setDraft({ ...structuredClone(s.perms[u.id]), userId: user.id }); setCopyOpen(false); toast.info(`Đã chép quyền của ${u.name} — bấm Lưu để áp dụng`); }} />
          ))}
        </ListCard>
      </Sheet>
      <ConfirmSheet open={!!confirm} mode="confirm" onClose={() => setConfirm(null)} title={confirm === 'lock' ? (user.active ? `Khóa tài khoản ${user.name}?` : `Mở khóa ${user.name}?`) : `Xoá tài khoản ${user.name}?`} confirmLabel={confirm === 'delete' ? 'Xoá' : 'Đồng ý'}
        onConfirm={() => {
          if (confirm === 'lock') void s.run('admin.setActive', { userId: user.id, active: !user.active }, { toast: user.active ? 'Đã khóa tài khoản' : 'Đã mở khóa' });
          if (confirm === 'delete') void s.run('admin.deleteUser', { userId: user.id }, { toast: `Đã xoá tài khoản ${user.name}` }).then((r) => r && navigate('/admin'));
        }}>
        <p className="text-ink-2">{confirm === 'lock' && user.active ? 'Người này sẽ không đăng nhập được và bị đăng xuất khỏi mọi thiết bị.' : confirm === 'delete' ? 'Người này không đăng nhập được nữa và biến mất khỏi danh sách. Báo cáo, phiếu cũ vẫn giữ tên để tra cứu.' : ''}</p>
      </ConfirmSheet>
      {pwOpen && <SetPasswordSheet userId={user.id} name={user.name} username={user.username} onClose={() => setPwOpen(false)} />}
      {editing && <UserEditSheet user={user} mode="admin" onClose={() => setEditing(false)} />}
    </Page>
  );
}

