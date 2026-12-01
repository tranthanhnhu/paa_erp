import { useMemo, useState } from 'react';
import { useNavigate, useSearchParams, Link } from 'react-router-dom';
import { Wheat, Syringe, Fuel, Package, UserCheck, Wrench, Zap, Beef, Tag, type LucideIcon, Camera, Calendar, Paperclip, Search, Grid3x3, List, Lock, Check, FileDown, ChevronLeft, ChevronRight, CircleCheck, TriangleAlert, Plus, Banknote, CreditCard } from 'lucide-react';
import { useApp, usePerms, type CashEntry } from '@/store/app';
import { CASH_CATEGORIES, CAT, ZONES, ZONE_LABEL, ZONE_SHORT, RATES, CURRENCY_SYMBOL, type CashCategory, type Currency, type Zone } from '@/mock/finance';
import { userName } from '@/mock/users';
import { canDo } from '@/lib/permissions';
import { cashMonth } from '@/lib/derive';
import { TODAY_ISO, THIS_MONTH, fmtDate, num, lak, weekday } from '@/lib/format';
import { cn, groupBy, sum } from '@/lib/utils';
import { Page } from '@/components/shell';
import { Badge, Button, Callout, Card, Chip, ChipGroup, EmptyState, Field, Input, ListCard, Segmented, Textarea, Select, StatusBadge } from '@/components/ui';
import { PhotoPicker, PhotoTile, Sheet, photoUrls, type Photo, PhotoStrip } from '@/components/overlay';
import { DictateButton, appendText } from '@/components/dictate';

const CAT_ICON: Record<CashCategory, LucideIcon> = { thuc_an: Wheat, thu_y: Syringe, dau: Fuel, vat_tu: Package, cong: UserCheck, sua_chua: Wrench, dien_nuoc: Zap, ban_bo: Beef, khac: Tag };
const iconOf = (k: CashCategory) => CAT_ICON[k];

/** Suggest a category from free-text note (H07: "Hạng mục gợi ý từ ghi chú"). */
function suggestCategory(note: string): CashCategory | null {
  const t = note.toLowerCase();
  const rules: [RegExp, CashCategory][] = [
    [/bán bò|bán trâu|bán bê/, 'ban_bo'],
    [/muối|cám|rơm|cỏ khô|thức ăn|khoáng|ngô hạt/, 'thuc_an'],
    [/thuốc|vắc|vac|tiêm|thú y|kháng sinh/, 'thu_y'],
    [/dầu|xăng|nhớt|diesel/, 'dau'],
    [/công|thời vụ|lương|nhân công/, 'cong'],
    [/sửa|thay phớt|thợ|phụ tùng/, 'sua_chua'],
    [/điện|nước|đèn|bóng/, 'dien_nuoc'],
    [/dây|phân|giống|ống|vật tư|bao/, 'vat_tu'],
  ];
  for (const [re, k] of rules) if (re.test(t)) return k;
  return null;
}

// ===================== H07 — Thu / chi nhanh =====================
export function CashNew() {
  const s = useApp();
  const p = usePerms();
  const navigate = useNavigate();
  const me = s.viewAsId ?? s.userId ?? '';
  const last = s.cash.find((c) => c.createdBy === me);
  const [type, setType] = useState<'chi' | 'thu'>('chi');
  const [amount, setAmount] = useState(0);
  const [currency, setCurrency] = useState<Currency>('LAK');
  const [note, setNote] = useState('');
  const [cat, setCat] = useState<CashCategory | null>(null);
  const [zone, setZone] = useState<Zone>(last?.zone ?? 'trang_trai');
  const [photos, setPhotos] = useState<Photo[]>([]);
  const [method, setMethod] = useState<'tien_mat' | 'chuyen_khoan'>('tien_mat');
  const [date, setDate] = useState(TODAY_ISO);
  const [counterparty, setCounterparty] = useState('');
  const [link, setLink] = useState('');
  const [curOpen, setCurOpen] = useState(false);
  const [saved, setSaved] = useState<CashEntry | null>(null);
  const suggested = suggestCategory(note);
  const category = cat ?? suggested ?? (type === 'thu' ? 'ban_bo' : last?.category ?? 'khac');
  const amountLAK = Math.round(amount * RATES[currency]);
  const ok = amount > 0 && note.trim().length >= 3;
  const reset = () => { setAmount(0); setNote(''); setCat(null); setPhotos([]); setCounterparty(''); setLink(''); setSaved(null); };
  const save = () => {
    void s.run('cash.add', { type, amount, currency, note: note.trim(), category, zone, method, date, counterparty: counterparty || undefined, link: link || undefined, attachments: photoUrls(photos) }, { toast: `Đã lưu ${type === 'chi' ? 'phiếu chi' : 'phiếu thu'} ${lak(amountLAK)} ✓` }).then((r) => {
      const entry = r && useApp.getState().cash.find((c) => c.id === r.id);
      if (entry) setSaved(entry);
    });
  };
  const add = (v: number) => setAmount((a) => a + v);
  const cur = CURRENCY_SYMBOL[currency];

  if (saved) {
    return (
      <Page title="Thu / chi" back="/" id="H07">
        <Card className="flex flex-col items-center p-8 text-center">
          <span className={cn('grid size-20 place-items-center rounded-full', saved.status === 'cho_duyet' ? 'bg-amber-100 text-amber-600' : 'bg-green-100 text-success')}>{saved.status === 'cho_duyet' ? <TriangleAlert className="size-10" /> : <CircleCheck className="size-10" />}</span>
          <p className="mt-4 text-h1">{saved.status === 'cho_duyet' ? 'Chờ Huna duyệt' : 'Đã lưu ✓'}</p>
          <p className={cn('num mt-1 text-[32px] font-extrabold', saved.type === 'chi' ? 'text-danger' : 'text-success')}>{saved.type === 'chi' ? '−' : '+'}{lak(saved.amountLAK)}</p>
          <p className="text-muted">{saved.note}</p>
          {saved.attachments.length === 0 && saved.type === 'chi' && <Badge tone="yellow" className="mt-2">Thiếu hóa đơn — nhắc lại sau 24 giờ</Badge>}
          <div className="mt-6 grid w-full max-w-sm grid-cols-2 gap-2">
            <Button variant="outline" onClick={() => navigate(canDo(p, 'cash', 'view') ? '/cash/book' : '/')}>{canDo(p, 'cash', 'view') ? 'Xem sổ' : 'Về trang chủ'}</Button>
            <Button icon={Plus} onClick={reset}>Ghi tiếp</Button>
          </div>
        </Card>
      </Page>
    );
  }

  return (
    <Page title="Thu / chi" subtitle="Kế toán ghi sổ · lưu hoá đơn" back id="H07" bar={<Button block size="lg" disabled={!ok} onClick={save}>{!amount ? 'NHẬP SỐ TIỀN' : note.trim().length < 3 ? 'NHẬP GHI CHÚ' : 'LƯU PHIẾU'}</Button>}>
      <div className="grid grid-cols-2 gap-2">
        {(['chi', 'thu'] as const).map((k) => (
          <button key={k} type="button" aria-pressed={type === k} onClick={() => setType(k)} className={cn('h-14 rounded-[14px] border-2 text-[18px] font-extrabold tracking-wide transition', type === k ? (k === 'chi' ? 'border-danger bg-danger text-white' : 'border-success bg-success text-white') : 'border-line bg-surface text-muted')}>{k === 'chi' ? 'CHI' : 'THU'}</button>
        ))}
      </div>
      <Card className="p-4 text-center">
        <label htmlFor="amount" className="sr-only">Số tiền</label>
        <div className="flex items-baseline justify-center gap-2">
          <input id="amount" inputMode="numeric" autoFocus value={amount ? amount.toLocaleString('vi-VN') : ''} placeholder="0" onChange={(e) => setAmount(Number(e.target.value.replace(/\D/g, '')) || 0)} className={cn('num w-full min-w-0 bg-transparent text-center text-[40px] font-extrabold outline-none placeholder:text-line', type === 'chi' ? 'text-danger' : 'text-success')} />
          <button type="button" onClick={() => setCurOpen(true)} className="min-h-12 min-w-12 shrink-0 rounded-lg bg-surface-2 px-3 text-[24px] font-bold text-ink" aria-label={`Tiền tệ ${currency}, chạm để đổi`}>{cur}</button>
        </div>
        {currency !== 'LAK' && <p className="num text-[15px] text-muted">≈ {lak(amountLAK)} (tỉ giá {num(RATES[currency], currency === 'VND' ? 2 : 0)} ₭)</p>}
        <div className="mt-3 flex flex-wrap justify-center gap-2">
          {[10_000, 100_000, 1_000_000].map((v) => <Chip key={v} onClick={() => add(currency === 'LAK' ? v : Math.round(v / RATES[currency]))}>+{v >= 1e6 ? '1 tr' : num(v)}</Chip>)}
          {amount > 0 && <Chip onClick={() => setAmount(0)}>Xóa</Chip>}
        </div>
      </Card>
      <Field label="Ghi chú" required aside={<DictateButton onText={(t) => setNote((x) => appendText(x, t))} />}>
        <Textarea value={note} onChange={(e) => setNote(e.target.value)} placeholder="vd Mua 2 bao muối + dây buộc" className="min-h-[72px]" />
      </Field>
      <Field label={<span>Hạng mục {suggested && !cat && <Badge tone="brand" className="ml-1">gợi ý từ ghi chú</Badge>}</span>}>
        <div className="flex flex-wrap gap-2">
          {CASH_CATEGORIES.filter((c) => (type === 'thu' ? ['ban_bo', 'khac'].includes(c.key) : c.key !== 'ban_bo')).map((c) => {
            const I = iconOf(c.key);
            return <Chip key={c.key} active={category === c.key} icon={I} onClick={() => setCat(c.key)}>{c.label}</Chip>;
          })}
        </div>
      </Field>
      <Field label="Vùng"><ChipGroup value={zone} onChange={setZone} options={ZONES.map((z) => ({ value: z.key, label: ZONE_SHORT[z.key] }))} /></Field>
      <PhotoPicker photos={photos} onChange={setPhotos} label="Hóa đơn" hint="Chụp nhiều ảnh, chọn từ thư viện hoặc tải PDF. Ảnh được nén trước khi tải lên." />
      <div className="grid grid-cols-2 gap-3">
        <Field label={<span className="flex items-center gap-1"><Calendar className="size-4" />Ngày</span>}><Input type="date" value={date} onChange={(e) => setDate(e.target.value)} /></Field>
        <Field label="Hình thức"><Segmented value={method} onChange={setMethod} options={[{ value: 'tien_mat', label: <span className="flex items-center gap-1"><Banknote className="size-4" />Tiền mặt</span> }, { value: 'chuyen_khoan', label: <span className="flex items-center gap-1"><CreditCard className="size-4" />CK</span> }]} /></Field>
      </div>
      <details className="rounded-[14px] border border-line bg-surface p-4">
        <summary className="cursor-pointer text-[15px] font-semibold text-ink-2">Thêm (tùy chọn): người nhận/nộp, liên kết</summary>
        <div className="mt-3 space-y-3">
          <Field label={type === 'chi' ? 'Người nhận' : 'Người nộp'}><Input value={counterparty} onChange={(e) => setCounterparty(e.target.value)} /></Field>
          <Field label="Gắn với"><Select value={link} onChange={setLink} options={[{ value: '', label: 'Không' }, { value: 'PN-TA-1127-01', label: 'Phiếu nhập PN-TA-1127-01' }, { value: 'MC-01', label: 'Máy MC-01' }, { value: 'N-04', label: 'Lô N-04' }, { value: 'LN-2611', label: 'Lô bò LN-2611' }]} /></Field>
        </div>
      </details>
      <Sheet open={curOpen} onClose={() => setCurOpen(false)} title="Tiền tệ">
        <div className="grid grid-cols-2 gap-2 pt-2">
          {(Object.keys(RATES) as Currency[]).map((c) => <Button key={c} variant={c === currency ? 'primary' : 'outline'} size="lg" onClick={() => { setCurrency(c); setCurOpen(false); }}>{CURRENCY_SYMBOL[c]} {c}{c !== 'LAK' && <span className="text-caption font-normal"> · {num(RATES[c], c === 'VND' ? 2 : 0)} ₭</span>}</Button>)}
        </div>
        <p className="mt-3 text-caption text-muted">Tỉ giá nhập trong ngày (I02). Báo cáo luôn quy về ₭.</p>
      </Sheet>
    </Page>
  );
}

// ===================== H08 — Kho hóa đơn & sổ thu chi =====================
/** Các tháng có phiếu + tháng hiện tại, tăng dần. */
const monthsOf = (cash: CashEntry[]) => Array.from(new Set([...cash.map((c) => c.date.slice(0, 7)), THIS_MONTH])).sort();

export function CashBook() {
  const s = useApp();
  const p = usePerms();
  const [params] = useSearchParams();
  const isAcc = canDo(p, 'cash', 'confirm');
  const me = s.viewAsId ?? s.userId;
  const MONTHS = useMemo(() => monthsOf(s.cash), [s.cash]);
  const [mi, setMi] = useState(() => MONTHS.length - 1);
  const month = MONTHS[Math.min(mi, MONTHS.length - 1)];
  const [q, setQ] = useState('');
  const [type, setType] = useState<'all' | 'thu' | 'chi'>('all');
  const [cat, setCat] = useState<'all' | CashCategory>('all');
  const [inv, setInv] = useState<'all' | 'co' | 'khong'>(params.get('f') === 'missing' ? 'khong' : 'all');
  const [view, setView] = useState<'list' | 'grid'>('list');
  const [zoom, setZoom] = useState<CashEntry | null>(null);
  const locked = s.cashLockedMonths.includes(month);
  const scope = canDo(p, 'cash', 'view') ? s.cash : s.cash.filter((c) => c.createdBy === me);
  const m = cashMonth(scope, month);
  const rows = useMemo(() => m.entries.filter((c) => (type === 'all' || c.type === type) && (cat === 'all' || c.category === cat) && (inv === 'all' || (inv === 'co' ? c.attachments.length > 0 : c.attachments.length === 0 && c.type === 'chi')) && (!q || c.note.toLowerCase().includes(q.toLowerCase()) || String(c.amountLAK).includes(q.replace(/\D/g, '') || '§'))).sort((a, b) => (a.date + a.time < b.date + b.time ? 1 : -1)), [m.entries, type, cat, inv, q]);
  const byDay = groupBy(rows, (c) => c.date);
  const check = (id: string) => void s.run('cash.check', { id }, { toast: 'Đã cập nhật trạng thái kiểm' });
  return (
    <Page title="Sổ thu chi & hóa đơn" back id="H08" wide actions={<Link to="/reports/view/so_thu_chi"><Button size="sm" variant="secondary" icon={FileDown}>Xuất</Button></Link>} bar={isAcc ? <Button block size="lg" variant={locked ? 'outline' : 'primary'} icon={Lock} disabled={locked} onClick={() => void s.run('cash.lockMonth', { month }, { toast: `Đã khóa sổ tháng ${Number(month.slice(5))} — không ai sửa được` })}>{locked ? `ĐÃ KHÓA SỔ THÁNG ${Number(month.slice(5))}` : `KHÓA SỔ THÁNG ${Number(month.slice(5))}`}</Button> : undefined}>
      <div className="flex items-center justify-between">
        <Button variant="ghost" icon={ChevronLeft} disabled={mi === 0} onClick={() => setMi(mi - 1)} aria-label="Tháng trước" />
        <span className="text-h2">Tháng {Number(month.slice(5))}/{month.slice(0, 4)} {locked && <Lock className="inline size-4 text-muted" />}</span>
        <Button variant="ghost" icon={ChevronRight} disabled={mi === MONTHS.length - 1} onClick={() => setMi(mi + 1)} aria-label="Tháng sau" />
      </div>
      <div className="grid grid-cols-3 gap-2">
        {([['Thu', m.thu, 'text-success'], ['Chi', m.chi, 'text-danger'], ['Còn lại', m.con, 'text-ink']] as const).map(([l, v, c]) => (
          <Card key={l} className="p-3">
            <p className="text-caption text-muted">{l} (₭)</p>
            <p className={cn('num text-[20px] font-bold leading-7 sm:hidden', c)}>{num(v / 1e6, 1)} tr</p>
            <p className={cn('num hidden text-[24px] font-bold sm:block', c)}>{num(v)}</p>
          </Card>
        ))}
      </div>
      <div className="flex gap-2">
        <Input prefixIcon={Search} placeholder="Tìm ghi chú hoặc số tiền" value={q} onChange={(e) => setQ(e.target.value)} className="flex-1" />
        <Button variant="outline" className="w-12 px-0" onClick={() => setView(view === 'list' ? 'grid' : 'list')} aria-label={view === 'list' ? 'Lưới hóa đơn' : 'Danh sách'}>{view === 'list' ? <Grid3x3 className="size-5" /> : <List className="size-5" />}</Button>
      </div>
      <div className="-mx-4 flex gap-2 overflow-x-auto px-4 pb-1 scrollbar-none md:mx-0 md:flex-wrap md:px-0">
        <Segmented value={type} onChange={setType} options={[{ value: 'all', label: 'Tất cả' }, { value: 'thu', label: 'Thu' }, { value: 'chi', label: 'Chi' }]} className="shrink-0" />
        <Chip active={inv === 'khong'} onClick={() => setInv(inv === 'khong' ? 'all' : 'khong')} icon={TriangleAlert} count={m.missing}>Thiếu hóa đơn</Chip>
        <Chip active={inv === 'co'} onClick={() => setInv(inv === 'co' ? 'all' : 'co')} icon={Paperclip}>Có hóa đơn</Chip>
        {CASH_CATEGORIES.map((c) => <Chip key={c.key} active={cat === c.key} onClick={() => setCat(cat === c.key ? 'all' : c.key)}>{c.label}</Chip>)}
      </div>
      {!rows.length ? <EmptyState icon={Search} title="Không có phiếu" text="Thử đổi bộ lọc hoặc tháng." /> : view === 'grid' ? (
        <div className="grid grid-cols-3 gap-2 sm:grid-cols-5 lg:grid-cols-7">
          {rows.filter((c) => c.attachments.length > 0).map((c) => <div key={c.id} className="space-y-1"><PhotoTile size={120} photo={{ id: c.id, label: c.attachments[0], at: new Date(c.date) }} onClick={() => setZoom(c)} /><p className="num truncate text-caption font-semibold">{lak(c.amountLAK)}</p></div>)}
        </div>
      ) : (
        Object.entries(byDay).map(([d, xs]) => (
          <section key={d}>
            <h3 className="mb-1.5 flex justify-between text-[14px] font-bold text-muted"><span>{weekday(d)}, {fmtDate(d)}</span><span className="num">{num(sum(xs, (c) => (c.type === 'thu' ? c.amountLAK : -c.amountLAK)))} ₭</span></h3>
            <ListCard>
              {xs.map((c) => {
                const I = iconOf(c.category);
                return (
                  <div key={c.id} className="flex items-center gap-3 px-4 py-3">
                    <span className="grid size-10 shrink-0 place-items-center rounded-full" style={{ background: `${CAT[c.category].color}1F`, color: CAT[c.category].color }}><I className="size-5" /></span>
                    <button type="button" className="min-w-0 flex-1 text-left" onClick={() => setZoom(c)}>
                      <p className="truncate font-semibold">{c.note}</p>
                      <p className="text-caption text-muted">{c.time} · {userName(c.createdBy)} · {ZONE_SHORT[c.zone]}{c.currency !== 'LAK' ? ` · ${num(c.amount)} ${c.currency}` : ''}</p>
                      <div className="mt-1 flex flex-wrap gap-1">
                        {c.status === 'cho_duyet' && <StatusBadge status="cho_duyet" />}
                        {c.status === 'da_kiem' && <StatusBadge status="da_kiem" />}
                        {c.status === 'tu_choi' && <StatusBadge status="tu_choi" />}
                        {c.type === 'chi' && !c.attachments && <Badge tone="yellow">Thiếu hóa đơn</Badge>}
                      </div>
                    </button>
                    <div className="shrink-0 text-right">
                      <p className={cn('num font-bold', c.type === 'chi' ? 'text-danger' : 'text-success')}>{c.type === 'chi' ? '−' : '+'}{num(c.amountLAK)}</p>
                      {c.attachments.length > 0 && <span className="inline-flex items-center gap-0.5 text-caption text-muted"><Paperclip className="size-3" />{c.attachments.length}</span>}
                    </div>
                    {isAcc && !locked && c.status !== 'cho_duyet' && (
                      <button type="button" onClick={() => check(c.id)} aria-label={c.status === 'da_kiem' ? 'Bỏ đánh dấu đã kiểm' : 'Đánh dấu đã kiểm'} className={cn('grid size-11 shrink-0 place-items-center rounded-full border-2', c.status === 'da_kiem' ? 'border-success bg-success text-white' : 'border-line text-muted')}><Check className="size-5" /></button>
                    )}
                  </div>
                );
              })}
            </ListCard>
          </section>
        ))
      )}
      <Sheet open={!!zoom} onClose={() => setZoom(null)} title={zoom?.note} size="lg">
        {zoom && (
          <div className="space-y-3 pt-2">
            <p className={cn('num text-[28px] font-extrabold', zoom.type === 'chi' ? 'text-danger' : 'text-success')}>{zoom.type === 'chi' ? '−' : '+'}{lak(zoom.amountLAK)}</p>
            <p className="text-[15px] text-muted">{fmtDate(zoom.date)} {zoom.time} · {CAT[zoom.category].label} · {ZONE_LABEL[zoom.zone]} · {zoom.method === 'tien_mat' ? 'Tiền mặt' : 'Chuyển khoản'} · {userName(zoom.createdBy)}</p>
            {zoom.attachments.length ? <PhotoStrip urls={zoom.attachments} at={zoom.date} size={200} /> : <Callout tone="warn" icon={Camera}>Chưa có hóa đơn.</Callout>}
          </div>
        )}
      </Sheet>
    </Page>
  );
}
