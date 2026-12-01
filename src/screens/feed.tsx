import { useMemo, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { Pencil, Utensils, Camera, Sun, Sunset, Printer, Share2, Check, Info, Users, Package, ClipboardList, BookOpen } from 'lucide-react';
import { useApp, usePerms } from '@/store/app';
import { PENS, STAGE, STAGES } from '@/mock/herd';
import { RATION, ING, FEED_WORKERS } from '@/mock/feed';
import { userName } from '@/mock/users';
import { feedNeed, feedStatusToday, liveAnimals, rationKg, stockOf } from '@/lib/derive';
import { canDo } from '@/lib/permissions';
import { TODAY, fmtLongDate, fmtTime, num, dec } from '@/lib/format';
import { cn, sum } from '@/lib/utils';
import { Page } from '@/components/shell';
import { Logo } from '@/components/blocks';
import { Badge, Button, Callout, Card, ChipGroup, EmptyState, Field, ListCard, Segmented, Section, Textarea } from '@/components/ui';
import { PhotoPicker, Sheet, photoUrls, type Photo, PhotoStrip } from '@/components/overlay';
import { toast } from '@/store/toast';
import { PeoplePicker } from '@/components/people';
import { StageTag } from '@/screens/herd';
import { MixHint } from '@/screens/mix';

const fmtQty = (ingId: string, qty: number) => (ING[ingId].unit === 'g' ? (qty >= 1000 ? `${dec(qty / 1000, 1)} kg` : `${num(qty)} g`) : `${dec(qty, qty < 10 ? 1 : 0).replace(/,0$/, '')} kg`);

// ===================== E01 — Chế độ ăn theo nhóm =====================
export function FeedOverview() {
  const s = useApp();
  const p = usePerms();
  const [params] = useSearchParams();
  const [stage, setStage] = useState(params.get('stage') ?? 'VB');
  const [handout, setHandout] = useState(false);
  const r = RATION[stage];
  const heads = liveAnimals(s.animals).filter((a) => a.stage === stage).length;
  const khu = PENS.find((p) => p.stages.includes(stage))!;
  const dayAll = feedNeed(s.animals, () => true);
  const text = `CHẾ ĐỘ ĂN — ${STAGE[stage].name} (${heads} con, ${khu.code})\n` + r.lines.map((l) => `• ${ING[l.ing].name}: ${fmtQty(l.ing, l.qty)}/con/ngày — sáng ${fmtQty(l.ing, l.qty * l.sang * heads)}, chiều ${fmtQty(l.ing, l.qty * (1 - l.sang) * heads)} cả nhóm`).join('\n') + '\nCách làm:\n' + r.steps.map((x, i) => `${i + 1}. ${x}`).join('\n');
  const share = async () => {
    try {
      if (navigator.share) { await navigator.share({ title: 'Chế độ ăn', text }); return; }
      await navigator.clipboard.writeText(text);
      toast.success('Đã chép nội dung — dán vào Zalo/WhatsApp gửi người làm');
    } catch { /* cancelled */ }
  };
  return (
    <Page title="Chế độ ăn" subtitle="Chiến xem, giao người làm và sửa khi cần" back id="E01" wide actions={canDo(p, 'feed', 'edit') || canDo(p, 'admin', 'edit') ? <Link to={`/feed/rations/edit?stage=${stage}`}><Button size="sm" variant="secondary" icon={Pencil}>Sửa</Button></Link> : undefined} bar={<><Button variant="outline" size="lg" className="flex-1" icon={Share2} onClick={() => setHandout(true)}>Giao việc</Button><Link to="/feed/today" className="flex-1"><Button block size="lg" icon={Camera}>Cho ăn – ảnh</Button></Link></>}>
      <ChipGroup scroll value={stage} onChange={setStage} options={STAGES.map((x) => ({ value: x.code, label: x.short, count: liveAnimals(s.animals).filter((a) => a.stage === x.code).length }))} />
      <Card className="overflow-hidden">
        <div className="h-1.5" style={{ background: STAGE[stage].color }} />
        <div className="flex items-start gap-3 p-4">
          <div className="min-w-0 flex-1">
            <div className="flex items-center gap-2"><StageTag code={stage} /><span className="text-caption text-muted">{khu.code} · {heads} con</span></div>
            <p className="mt-1 text-h2">{r.title}</p>
          </div>
          <div className="text-right"><p className="num text-[22px] font-extrabold">{dec(rationKg(r), 1)} kg</p><p className="text-caption text-muted">/con/ngày</p></div>
        </div>
        <ul className="divide-y divide-line border-y border-line">
          {r.lines.map((l) => (
            <li key={l.ing} className="flex items-start gap-3 px-4 py-3">
              <div className="min-w-0 flex-1">
                <p className="font-bold">{ING[l.ing].name}</p>
                <p className="text-caption text-muted">{ING[l.ing].source}</p>
                <p className="num mt-1 flex flex-wrap gap-x-3 text-[14px] text-ink-2">
                  <span className="inline-flex items-center gap-1"><Sun className="size-4 text-amber-500" />Sáng {fmtQty(l.ing, l.qty * l.sang * heads)}</span>
                  <span className="inline-flex items-center gap-1"><Sunset className="size-4 text-orange-500" />Chiều {fmtQty(l.ing, l.qty * (1 - l.sang) * heads)}</span>
                  <span className="text-muted">(cả nhóm)</span>
                </p>
              </div>
              <div className="shrink-0 text-right"><p className="num text-[20px] font-extrabold">{fmtQty(l.ing, l.qty)}</p><p className="text-caption text-muted">/con/ngày</p></div>
            </li>
          ))}
        </ul>
        <div className="space-y-2 p-4">
          <p className="flex items-center gap-1.5 font-semibold"><ClipboardList className="size-5" /> Cách làm</p>
          <ol className="list-decimal space-y-1 pl-6 text-[15px] text-ink-2">{r.steps.map((x) => <li key={x}>{x}</li>)}</ol>
          {r.note && <Callout tone="info" icon={Info}>{r.note}</Callout>}
          <p className="text-caption text-muted">Nước sạch cho uống tự do. Sau 2–4 tuần theo dõi sẽ điều chỉnh lượng theo thực tế.</p>
        </div>
      </Card>

      <MixHint stage={stage} />

      <Section title="Cần lấy từ kho cho cả trại / ngày" icon={Package}>
        <ListCard>
          {Object.entries(dayAll).map(([ing, qty]) => {
            const item = s.items.find((i) => i.id === ING[ing].itemId);
            const stock = item ? stockOf(item) * (item.unit === 'tấn' ? 1000 : 1) : 0;
            const kgNeed = ING[ing].unit === 'g' ? qty / 1000 : qty;
            const days = kgNeed ? stock / kgNeed : 0;
            return (
              <div key={ing} className="flex items-center gap-3 px-4 py-3">
                <span className="flex-1 font-semibold">{ING[ing].name}</span>
                <span className="num font-bold">{fmtQty(ing, qty)}</span>
                {item && item.unit !== 'cuộn' && <Badge tone={days < 3 ? 'red' : days < 7 ? 'yellow' : 'green'}>{ing === 'co_tuoi' ? 'cắt trong ngày' : `kho đủ ${num(days)} ngày`}</Badge>}
              </div>
            );
          })}
        </ListCard>
      </Section>

      <Sheet open={handout} onClose={() => setHandout(false)} title="Giao cho người làm" size="lg" footer={<div className="flex gap-2"><Button variant="outline" className="flex-1" icon={Printer} onClick={() => setTimeout(() => window.print(), 100)}>In</Button><Button className="flex-[2]" icon={Share2} onClick={share}>Gửi Zalo / WhatsApp</Button></div>}>
        <article id="print-area" className="mt-2 rounded-[14px] border-2 border-[#14532d] bg-white p-5 text-[#111827]">
          <div className="flex items-center gap-3 border-b border-[#d1d5db] pb-3"><Logo className="h-7 w-auto" /><div><p className="text-[18px] font-extrabold">CHẾ ĐỘ ĂN — {STAGE[stage].name.toUpperCase()}</p><p className="text-[14px] text-[#6b7280]">{khu.code} · {heads} con · {fmtLongDate(TODAY)}</p></div></div>
          {(['sang', 'chieu'] as const).map((sh) => (
            <div key={sh} className="mt-3">
              <p className="text-[17px] font-bold">{sh === 'sang' ? '☀ BỮA SÁNG' : '🌇 BỮA CHIỀU'}</p>
              <ul className="mt-1 space-y-1 text-[18px]">
                {r.lines.map((l) => <li key={l.ing} className="flex justify-between border-b border-dashed border-[#e5e7eb] py-1"><span>{ING[l.ing].name}</span><b className="num">{fmtQty(l.ing, l.qty * (sh === 'sang' ? l.sang : 1 - l.sang) * heads)}</b></li>)}
              </ul>
            </div>
          ))}
          <ol className="mt-3 list-decimal space-y-0.5 pl-5 text-[15px]">{r.steps.map((x) => <li key={x}>{x}</li>)}</ol>
          <p className="mt-3 text-[14px] font-semibold">📷 Cho ăn xong: chụp ảnh máng gửi anh Chiến.</p>
        </article>
      </Sheet>
    </Page>
  );
}

// ===================== E04 — Cho ăn hôm nay =====================
export function Feeding() {
  const s = useApp();
  const p = usePerms();
  const status = feedStatusToday(s);
  const allSang = status.every((x) => x.sang);
  const [shift, setShift] = useState<'sang' | 'chieu'>(allSang ? 'chieu' : 'sang');
  const [open, setOpen] = useState<string | null>(null);
  const [workers, setWorkers] = useState<string[]>(['A Pư']);
  const [photos, setPhotos] = useState<Photo[]>([]);
  const [note, setNote] = useState('');
  const canWrite = canDo(p, 'feed', 'create');
  const khu = PENS.find((x) => x.id === open);
  const need = useMemo(() => (open ? feedNeed(s.animals, (a) => a.penId === open, shift) : {}), [s.animals, open, shift]);
  const save = () => {
    if (!khu) return;
    void s.run('feed.check', { khuId: khu.id, shift, workers, photos: photoUrls(photos), note: note || undefined }, { toast: `Đã ghi cho ăn ${shift === 'sang' ? 'sáng' : 'chiều'} ${khu.code}${photos.length ? ` · ${photos.length} ảnh` : ''} ✓` }).then((r) => {
      if (!r) return;
      setOpen(null);
      setPhotos([]);
      setNote('');
    });
  };
  const done = status.filter((x) => x[shift]).length;
  return (
    <Page title="Cho ăn hôm nay" subtitle={`${fmtLongDate(TODAY)} · ${done}/3 khu bữa ${shift === 'sang' ? 'sáng' : 'chiều'}`} back id="E04" actions={<Link to="/feed"><Button size="sm" variant="secondary" icon={BookOpen}>Chế độ ăn</Button></Link>}>
      <Segmented size="lg" value={shift} onChange={setShift} options={[{ value: 'sang', label: <span className="flex items-center gap-1.5"><Sun className="size-5" />Sáng {status.every((x) => x.sang) && '✓'}</span> }, { value: 'chieu', label: <span className="flex items-center gap-1.5"><Sunset className="size-5" />Chiều {status.every((x) => x.chieu) && '✓'}</span> }]} />
      <Callout tone="info" icon={Camera}>Mỗi khu, mỗi bữa: cho ăn theo chế độ → chụp ảnh máng (nên có) → bấm lưu. Ảnh tự vào báo cáo công việc.</Callout>
      {status.map(({ pen, ...st }) => {
        const rec = st[shift];
        const heads = liveAnimals(s.animals).filter((a) => a.penId === pen.id).length;
        return (
          <Card key={pen.id} className={cn('p-4', rec && 'border-green-300')}>
            <div className="flex items-center gap-3">
              <div className="min-w-0 flex-1">
                <p className="text-h2">{pen.code} <span className="text-[15px] font-normal text-muted">· {heads} con</span></p>
                <div className="mt-1 flex flex-wrap gap-1">{pen.stages.map((c) => <StageTag key={c} code={c} />)}</div>
              </div>
              {rec ? <Badge tone="green" icon={Check}>{fmtTime(rec.at)}</Badge> : <Badge tone="yellow">Chưa</Badge>}
            </div>
            {rec ? (
              <div className="mt-3 space-y-2">
                <PhotoStrip urls={rec.photos} at={rec.at} />
                <p className="text-[14px] text-muted">Người làm: {rec.workers.join(', ')} · ghi bởi {userName(rec.by)}{rec.note ? ` · ${rec.note}` : ''}</p>
                {canWrite && <Button size="sm" variant="ghost" icon={Camera} onClick={() => { setOpen(pen.id); setWorkers(rec.workers); setNote(rec.note ?? ''); }}>Sửa / chụp lại</Button>}
              </div>
            ) : canWrite ? (
              <Button block className="mt-3" size="lg" icon={Check} onClick={() => setOpen(pen.id)}>Ghi đã cho ăn</Button>
            ) : null}
          </Card>
        );
      })}
      {!canWrite && <EmptyState icon={Utensils} title="Bạn chỉ có quyền xem" />}
      <Sheet open={!!open} onClose={() => setOpen(null)} title={khu ? `${khu.code} · bữa ${shift === 'sang' ? 'sáng' : 'chiều'}` : ''} footer={<Button block size="lg" disabled={!workers.length} onClick={save}>{workers.length ? 'LƯU ĐÃ CHO ĂN' : 'CHỌN HOẶC NHẬP NGƯỜI LÀM'}</Button>}>
        <div className="space-y-4 pt-2">
          <Card className="p-3">
            <p className="mb-1 text-[14px] font-semibold text-muted">Lượng cần cho cả khu bữa này</p>
            <ul className="grid grid-cols-2 gap-x-4 gap-y-1 text-[15px]">{Object.entries(need).map(([ing, q]) => <li key={ing} className="flex justify-between"><span>{ING[ing].name}</span><b className="num">{fmtQty(ing, q)}</b></li>)}</ul>
            <p className="mt-1 text-caption text-muted">Tổng ≈ {num(sum(Object.entries(need), ([ing, q]) => (ING[ing].unit === 'g' ? q / 1000 : q)))} kg</p>
          </Card>
          <Field label={<span className="flex items-center gap-1"><Users className="size-4" />Người làm</span>}><PeoplePicker value={workers} onChange={setWorkers} options={FEED_WORKERS} /></Field>
          <PhotoPicker photos={photos} onChange={setPhotos} label="Ảnh lúc cho ăn" />
          <Field label="Ghi chú (nếu có)"><Textarea value={note} onChange={(e) => setNote(e.target.value)} placeholder="vd Bò ăn hết, 1 con bỏ ăn…" className="min-h-[64px]" /></Field>
        </div>
      </Sheet>
    </Page>
  );
}
