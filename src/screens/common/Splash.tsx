import { useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { useApp } from '@/store/app';
import { Logo } from '@/components/blocks';

/** A01 — Splash. `auto`: tự chuyển trang (route /splash); không có thì chỉ là màn chờ tải dữ liệu. */
export default function Splash({ auto }: { auto?: boolean }) {
  const navigate = useNavigate();
  const status = useApp((s) => s.status);
  useEffect(() => {
    if (!auto || status === 'boot' || status === 'loading') return;
    const t = setTimeout(() => navigate(status === 'ready' ? '/' : '/login', { replace: true }), 900);
    return () => clearTimeout(t);
  }, [auto, navigate, status]);
  return (
    <div className="flex min-h-dvh flex-col items-center justify-center bg-brand-700 text-white">
      <Logo variant="white" full className="h-24 w-auto animate-fade-in" />
      <p className="mt-6 text-[20px] font-bold">PAA Farm</p>
      <p className="text-[15px] text-white/75">Hệ thống quản lý trang trại</p>
      <span className="mt-10 size-7 animate-spin rounded-full border-[3px] border-white/25 border-t-white" aria-label="Đang tải" />
    </div>
  );
}
