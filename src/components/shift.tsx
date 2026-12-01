import { useState } from 'react';
import { LogIn, LogOut, UserCheck } from 'lucide-react';
import { useApp, useEffectiveUser } from '@/store/app';
import { TODAY, TODAY_ISO, fmtDate, weekday } from '@/lib/format';
import { cn } from '@/lib/utils';
import { Button, Card, ModuleIcon } from './ui';
import { PhotoPicker, photoUrls, type Photo } from './overlay';

/** Chấm công của chính mình: Vào ca → Ra ca (giờ máy chủ, selfie tùy chọn). */
export function ShiftCard({ className }: { className?: string }) {
  const s = useApp();
  const user = useEffectiveUser();
  const [selfie, setSelfie] = useState<Photo[]>([]);
  const row = s.attendance.find((a) => a.userId === user?.id);
  const shift = row?.shifts?.[TODAY_ISO];
  const state: 'before' | 'in' | 'done' = shift?.out ? 'done' : shift?.in ? 'in' : 'before';
  const mark = row?.days[TODAY_ISO];
  const act = (action: 'in' | 'out') =>
    void s.run('attendance.checkin', { action, photos: photoUrls(selfie) }, { toast: (r) => `${action === 'in' ? 'Đã vào ca' : 'Đã ra ca'} lúc ${String(r.time)} ✓` }).then((r) => r && setSelfie([]));
  return (
    <Card className={cn('space-y-3 p-4', state === 'in' && 'border-green-300 bg-green-50 dark:border-green-500/40 dark:bg-green-500/10', className)}>
      <div className="flex flex-wrap items-center gap-3">
        <ModuleIcon icon={UserCheck} color="#0F766E" size={48} />
        <div className="min-w-[150px] flex-1">
          <p className="text-h2 text-ink">{state === 'before' ? (mark === 'p' ? 'Hôm nay nghỉ phép' : 'Chưa vào ca') : state === 'in' ? 'Đang trong ca' : 'Đã xong ca'}</p>
          <p className="num text-[14px] text-muted">
            {state === 'before' ? `${weekday(TODAY)}, ${fmtDate(TODAY)}` : `Vào ${shift!.in}${shift!.out ? ` · Ra ${shift!.out}` : ''}`}
          </p>
        </div>
        {state === 'before' && <Button size="lg" icon={LogIn} onClick={() => act('in')}>Vào ca</Button>}
        {state === 'in' && <Button size="lg" variant="outline" icon={LogOut} onClick={() => act('out')}>Ra ca</Button>}
      </div>
      {state !== 'done' && <PhotoPicker photos={selfie} onChange={setSelfie} label="Ảnh selfie (tùy chọn)" max={1} />}
    </Card>
  );
}
