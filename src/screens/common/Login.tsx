import { useState, type FormEvent } from 'react';
import { Navigate, useLocation, useNavigate } from 'react-router-dom';
import { Eye, EyeOff, Lock, UserRound, Sprout, Beef, Warehouse, Tractor } from 'lucide-react';
import { useApp } from '@/store/app';
import { ROLE_SHORT } from '@/lib/permissions';
import { Logo } from '@/components/blocks';
import { Avatar, Button, Input, Callout } from '@/components/ui';

export default function Login() {
  const status = useApp((s) => s.status);
  const demoMode = useApp((s) => s.demoMode);
  const users = useApp((s) => s.demoUsers);
  const login = useApp((s) => s.login);
  const loginAs = useApp((s) => s.loginAs);
  const [busy, setBusy] = useState(false);
  const navigate = useNavigate();
  const loc = useLocation() as { state?: { from?: string } };
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [show, setShow] = useState(false);
  const [error, setError] = useState('');

  const after = (roles: number) => navigate(roles > 1 ? '/role' : loc.state?.from ?? '/', { replace: true });

  const go = async (fn: () => Promise<{ roles: unknown[] }>) => {
    setBusy(true);
    setError('');
    try {
      const u = await fn();
      after(u.roles.length);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Không đăng nhập được');
    } finally {
      setBusy(false);
    }
  };
  const submit = (e: FormEvent) => {
    e.preventDefault();
    void go(() => login(username, password));
  };

  if (status === 'ready' && !busy) return <Navigate to={loc.state?.from ?? '/'} replace />;
  return (
    <div className="grid min-h-dvh bg-bg lg:h-dvh lg:grid-cols-[1.1fr_1fr] lg:overflow-hidden">
      {/* Desktop brand panel — vừa khít một màn hình, không cuộn */}
      <aside className="relative hidden min-h-0 overflow-hidden bg-brand-700 px-12 py-10 text-white lg:flex lg:flex-col">
        <Logo variant="white" full className="h-14 w-auto self-start" />
        <div className="flex min-h-0 flex-1 flex-col items-center justify-center py-6">
          <div className="relative">
            <span aria-hidden className="absolute -inset-4 rounded-[36px] bg-white/10 blur-xl" />
            <video src="/cute_icon.mp4" autoPlay loop muted playsInline className="relative aspect-[4/5] h-[min(40vh,320px)] rounded-[28px] object-cover shadow-2xl ring-4 ring-white/15" />
          </div>
          <p className="kiem-tien mt-5 text-[22px] font-extrabold tracking-wide">Kiếm tiền thôi!</p>
        </div>
        <div className="max-w-md">
          <h2 className="text-[28px] font-bold leading-tight">Quản lý trang trại 30 ha trên một ứng dụng.</h2>
          <p className="mt-2 text-[16px] text-white/80">Đàn bò & trâu, chuồng trại, thú y, thức ăn, vùng trồng, kho, thu chi,...</p>
          <div className="mt-5 grid grid-cols-4 gap-3">
            {[Beef, Sprout, Warehouse, Tractor].map((I, i) => (
              <span key={i} className="grid h-12 place-items-center rounded-2xl bg-white/10"><I className="size-6" /></span>
            ))}
          </div>
        </div>
        <svg className="pointer-events-none absolute -right-24 -top-24 size-[420px] text-white/5" viewBox="0 0 100 100" aria-hidden><circle cx="50" cy="50" r="50" fill="currentColor" /></svg>
      </aside>

      <main className="flex min-h-0 flex-col items-center overflow-y-auto px-5 py-10">
        <div className="my-auto w-full max-w-[400px]">
          <div className="flex flex-col items-center text-center">
            <div className="flex items-center gap-3 lg:hidden">
              <video src="/cute_icon.mp4" autoPlay loop muted playsInline className="h-20 w-16 rounded-[16px] object-cover shadow-md" />
              <p className="kiem-tien kiem-tien--green text-[17px] font-extrabold tracking-wide">Kiếm tiền thôi!</p>
            </div>
            <Logo full className="mt-4 h-16 w-auto lg:mt-0" />
            <h1 className="mt-4 text-h1 text-ink">PAA Farm</h1>
            <p className="text-[15px] text-muted">Hệ thống quản lý trang trại</p>
          </div>

          <form onSubmit={submit} className="mt-8 space-y-4" noValidate>
            <div className="space-y-1.5">
              <label htmlFor="u" className="flex items-center gap-1.5 text-[15px] font-semibold text-ink-2"><UserRound className="size-4" /> Tên đăng nhập</label>
              <Input id="u" autoComplete="username" autoCapitalize="none" value={username} onChange={(e) => { setUsername(e.target.value); setError(''); }} placeholder="vd: huna" />
            </div>
            <div className="space-y-1.5">
              <label htmlFor="p" className="flex items-center gap-1.5 text-[15px] font-semibold text-ink-2"><Lock className="size-4" /> Mật khẩu</label>
              <div className="relative">
                <Input id="p" type={show ? 'text' : 'password'} autoComplete="current-password" value={password} onChange={(e) => { setPassword(e.target.value); setError(''); }} placeholder="••••" className="pr-12" />
                <button type="button" onClick={() => setShow(!show)} aria-label={show ? 'Ẩn mật khẩu' : 'Hiện mật khẩu'} className="absolute right-1 top-0 grid size-12 place-items-center text-muted">
                  {show ? <EyeOff className="size-5" /> : <Eye className="size-5" />}
                </button>
              </div>
            </div>
                        {error && <Callout tone="bad">{error}</Callout>}
            <Button type="submit" size="lg" block disabled={!username || !password || busy}>{busy ? 'ĐANG ĐĂNG NHẬP…' : 'ĐĂNG NHẬP'}</Button>
            <p className="text-center text-[15px] text-muted">Quên mật khẩu? <span className="font-semibold text-ink-2">Nhờ Như (IT) hoặc Huna đặt lại</span></p>
          </form>

          {demoMode && users.length > 0 && (
            <div className="mt-8">
              <div className="flex items-center gap-3 text-caption font-semibold uppercase tracking-wide text-muted">
                <span className="h-px flex-1 bg-line" /> Đăng nhập nhanh (demo) <span className="h-px flex-1 bg-line" />
              </div>
              <ul className="mt-4 grid grid-cols-4 gap-1">
                {users.map((u) => (
                  <li key={u.id}>
                    <button type="button" disabled={busy} onClick={() => void go(() => loginAs(u.id))} className="flex w-full flex-col items-center gap-1 rounded-xl py-2 hover:bg-surface-2 active:scale-95" aria-label={`Đăng nhập nhanh: ${u.name} — ${u.roles.map((r) => ROLE_SHORT[r]).join(', ')}`}>
                      <Avatar name={u.name} color={u.color} size={48} />
                      <span className="text-[14px] font-semibold text-ink">{u.name}</span>
                      <span className="line-clamp-1 text-[11px] leading-3 text-muted">{ROLE_SHORT[u.roles[0]]}</span>
                    </button>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </div>
      </main>
    </div>
  );
}
