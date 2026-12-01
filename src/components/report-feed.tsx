// Lối tắt "Bảng tin báo cáo" cho sếp / quản lý: số báo cáo chưa xem + vài báo cáo mới nhất.
// Đặt ở trang chủ điều hành và trang Bộ phận để mở bảng tin thường xuyên hơn.
import { Link } from 'react-router-dom';
import { ChevronRight, MessageSquareText, TriangleAlert } from 'lucide-react';
import { useApp, usePerms } from '@/store/app';
import { canDo } from '@/lib/permissions';
import { reporterIds } from '@/domain/org';
import { TODAY_ISO } from '@/lib/format';
import { Avatar, ModuleIcon } from '@/components/ui';

/** Báo cáo hôm nay người khác gửi mà tôi chưa bấm "Đã xem" — khớp với bảng tin (mặc định lọc "Hôm nay"). */
function useUnseenToday() {
  const s = useApp();
  const me = s.viewAsId ?? s.userId ?? '';
  return s.reports.filter((r) => r.date === TODAY_ISO && r.userId !== me && !r.seenBy.includes(me));
}

export function ReportFeedCard({ className }: { className?: string }) {
  const s = useApp();
  const p = usePerms();
  const unseen = useUnseenToday();
  if (!canDo(p, 'work', 'approve')) return null;
  const reporters = reporterIds(s.users);
  const sent = new Set(s.reports.filter((r) => r.date === TODAY_ISO && reporters.includes(r.userId)).map((r) => r.userId)).size;
  const latest = [...unseen].sort((a, b) => (a.at < b.at ? 1 : -1)).slice(0, 2);
  const issues = unseen.filter((r) => r.issue).length;
  return (
    <Link to="/work" data-testid="report-feed-card" className={`block rounded-[16px] border-2 border-violet-200 bg-surface p-4 shadow-card transition hover:shadow-md active:scale-[0.99] dark:border-violet-500/30 ${className ?? ''}`}>
      <div className="flex items-center gap-3">
        <ModuleIcon icon={MessageSquareText} color="#7C3AED" size={44} />
        <div className="min-w-0 flex-1">
          <p className="text-[16px] font-bold leading-5 text-ink">Bảng tin báo cáo</p>
          <p className="text-[13px] text-muted">Hôm nay đã gửi {sent}/{reporters.length}{issues > 0 ? ` · ${issues} có vấn đề` : ''}</p>
        </div>
        {unseen.length > 0 ? (
          <span className="num grid h-7 min-w-7 place-items-center rounded-full bg-danger px-2 text-[13px] font-bold text-white" aria-label={`${unseen.length} báo cáo chưa xem`}>{unseen.length}</span>
        ) : (
          <span className="text-[13px] font-semibold text-success">Đã xem hết</span>
        )}
        <ChevronRight className="size-5 shrink-0 text-muted" />
      </div>
      {latest.length > 0 && (
        <ul className="mt-3 space-y-2 border-t border-line pt-3">
          {latest.map((r) => {
            const u = s.users.find((x) => x.id === r.userId);
            return (
              <li key={r.id} className="flex items-start gap-2.5">
                <Avatar name={u?.name ?? '?'} color={u?.color} photo={u?.avatar} size={28} />
                <p className="min-w-0 flex-1 line-clamp-2 text-[14px] leading-5 text-ink-2">
                  <b className="text-ink">{u?.name ?? r.userId}</b>{r.issue && <TriangleAlert className="mx-1 inline size-4 text-warning" />} {r.text}
                </p>
              </li>
            );
          })}
        </ul>
      )}
    </Link>
  );
}
