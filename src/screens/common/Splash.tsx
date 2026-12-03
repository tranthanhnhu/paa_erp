import { useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { useApp } from '@/store/app';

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
    <div className="flex min-h-dvh flex-col items-center justify-center bg-white text-brand-700" role="status" aria-label="Đang tải">
      <video src="/cute_icon.mp4" autoPlay loop muted playsInline className="h-56 w-44 rounded-[24px] object-cover shadow-lg" />
      <p className="mt-4 text-[22px] font-extrabold">Kiếm tiền thôi!</p>
    </div>
  );
}
