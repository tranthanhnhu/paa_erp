import { useRef, useState } from 'react';
import { Camera, Save, Trash2 } from 'lucide-react';
import { useApp } from '@/store/app';
import type { User } from '@/mock/users';
import { uploadPhoto } from '@/lib/api';
import { cn } from '@/lib/utils';
import { toast } from '@/store/toast';
import { Avatar, Button, Field, Input, Select } from './ui';
import { Sheet } from './overlay';

export const AVATAR_COLORS = ['#166534', '#2563EB', '#16A34A', '#9333EA', '#EA580C', '#0891B2', '#DB2777', '#CA8A04', '#B91C1C', '#334155'];

/** Ảnh đại diện: bấm để chụp / chọn ảnh, có nút gỡ ảnh. */
export function AvatarPicker({ name, color, value, onChange, size = 88 }: { name: string; color: string; value: string; onChange: (url: string) => void; size?: number }) {
  const input = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  const pick = async (f: File | undefined) => {
    if (!f) return;
    setBusy(true);
    try {
      onChange(await uploadPhoto(f));
    } catch (e) {
      toast.error(e instanceof Error ? e.message : 'Tải ảnh thất bại');
    } finally {
      setBusy(false);
    }
  };
  return (
    <div className="flex items-center gap-4">
      <button type="button" onClick={() => input.current?.click()} className="relative shrink-0 rounded-full" aria-label="Đổi ảnh đại diện">
        <Avatar name={name || '?'} color={color} photo={value || undefined} size={size} />
        <span className="absolute -bottom-1 -right-1 grid size-9 place-items-center rounded-full bg-[#111827] text-white ring-2 ring-surface">
          {busy ? <span className="size-4 animate-spin rounded-full border-2 border-white/40 border-t-white" /> : <Camera className="size-4" />}
        </span>
      </button>
      <div className="flex flex-col items-start gap-1">
        <Button size="sm" variant="outline" icon={Camera} disabled={busy} onClick={() => input.current?.click()}>{value ? 'Đổi ảnh' : 'Thêm ảnh'}</Button>
        {value && <Button size="sm" variant="ghost" icon={Trash2} onClick={() => onChange('')}>Gỡ ảnh</Button>}
      </div>
      <input ref={input} type="file" accept="image/*" hidden data-photo-input="avatar" onChange={(e) => { void pick(e.target.files?.[0]); e.target.value = ''; }} />
    </div>
  );
}

/** Sửa thông tin người dùng: quản trị sửa người khác (admin.updateUser), hoặc tự sửa hồ sơ (profile.update). */
export function UserEditSheet({ user, mode, onClose }: { user: User; mode: 'admin' | 'self'; onClose: () => void }) {
  const s = useApp();
  const [f, setF] = useState({ name: user.name, username: user.username, phone: user.phone, title: user.title, color: user.color, avatar: user.avatar ?? '', managerId: user.managerId ?? '' });
  const managers = s.users.filter((u) => !u.deleted && u.active && u.id !== user.id);
  const ok = f.name.trim().length >= 2 && (mode === 'self' || /^[a-z0-9._-]{3,30}$/.test(f.username));
  const save = () => {
    const done = (r: unknown) => r && onClose();
    if (mode === 'admin') void s.run('admin.updateUser', { userId: user.id, name: f.name.trim(), username: f.username, phone: f.phone.trim(), title: f.title.trim(), color: f.color, avatar: f.avatar, managerId: f.managerId }, { toast: 'Đã lưu thông tin tài khoản ✓' }).then(done);
    else void s.run('profile.update', { name: f.name.trim(), phone: f.phone.trim(), color: f.color, avatar: f.avatar }, { toast: 'Đã lưu hồ sơ ✓' }).then(done);
  };
  return (
    <Sheet open onClose={onClose} title={mode === 'self' ? 'Sửa hồ sơ' : `Sửa tài khoản · ${user.name}`} footer={<Button block size="lg" icon={Save} disabled={!ok} onClick={save}>LƯU</Button>}>
      <div className="space-y-4 pt-2">
        <AvatarPicker name={f.name} color={f.color} value={f.avatar} onChange={(avatar) => setF({ ...f, avatar })} />
        <Field label="Tên hiển thị" required><Input value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} /></Field>
        {mode === 'admin' && (
          <Field label="Tên đăng nhập" hint="Đổi tên đăng nhập thì báo cho người dùng biết" error={/^[a-z0-9._-]{3,30}$/.test(f.username) ? undefined : '3–30 ký tự a-z, 0-9, dấu . _ -'}>
            <Input value={f.username} autoCapitalize="none" onChange={(e) => setF({ ...f, username: e.target.value.toLowerCase().trim() })} />
          </Field>
        )}
        <Field label="Số điện thoại"><Input inputMode="tel" value={f.phone} onChange={(e) => setF({ ...f, phone: e.target.value })} /></Field>
        {mode === 'admin' && <Field label="Chức danh"><Input value={f.title} onChange={(e) => setF({ ...f, title: e.target.value })} placeholder="vd Quản lý kho" /></Field>}
        {mode === 'admin' && !user.roles.includes('OWNER') && (
          <Field label="Cấp trên" hint="Sếp → quản lý bộ phận → người bên dưới. Cấp trên giao việc và kiểm tra kết quả.">
            <Select value={f.managerId} onChange={(v) => setF({ ...f, managerId: v })} options={[{ value: '', label: '— Không có —' }, ...managers.map((u) => ({ value: u.id, label: `${u.name} · ${u.title}` }))]} />
          </Field>
        )}
        <Field label="Màu (khi chưa có ảnh)">
          <div className="flex flex-wrap gap-2">
            {AVATAR_COLORS.map((c) => (
              <button key={c} type="button" aria-label={`Màu ${c}`} aria-pressed={f.color === c} onClick={() => setF({ ...f, color: c })} className={cn('size-10 rounded-full ring-offset-2 ring-offset-surface', f.color === c && 'ring-2 ring-ink')} style={{ background: c }} />
            ))}
          </div>
        </Field>
      </div>
    </Sheet>
  );
}
