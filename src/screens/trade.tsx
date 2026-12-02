// Sổ mua bán bò — giao diện bảng tính cực đơn giản (mục riêng trên menu chính).
// Mua: chỉ chọn giống, cân, tiền — mã con tự tăng (ẩn). Bán: bấm chọn con đang nuôi → app hiện lãi ngay.
import { useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { ArrowDownToLine, ArrowUpFromLine, Camera, ChevronDown, FileSpreadsheet, Search, Trash2 } from 'lucide-react';
import { useApp, useEffectiveUser, usePerms } from '@/store/app';
import { canDo } from '@/lib/permissions';
import { TODAY, TODAY_ISO, THIS_MONTH, addDays, fmtDM, fmtTime, isoDate, lak, lakShort, num, nowIso } from '@/lib/format';
import { cn } from '@/lib/utils';
import { buildExcelXml, download } from '@/lib/exporters';
import { BREEDS, LOT_STATUS_LABEL, nextTag, openTags, tagKey, tradeLots, type Trade, type TradeKind, type TradeLot } from '@/domain/trade';
import { NumInput } from '@/screens/catalog';
import { Page } from '@/components/shell';
import { Button, Card, ChipGroup, EmptyState, Field, Input, Segmented } from '@/components/ui';
import { ConfirmSheet, PhotoPicker, Sheet, photoUrls, type Photo } from '@/components/overlay';
import { PeoplePicker } from '@/components/people';

const KIND: Record<TradeKind, { label: string; cls: string }> = {
  mua: { label: 'Mua', cls: 'bg-blue-50 text-blue-700 dark:bg-blue-500/10 dark:text-blue-300' },
  ban: { label: 'Bán', cls: 'bg-amber-50 text-amber-700 dark:bg-amber-500/10 dark:text-amber-300' },
};
const when = (at: string) => `${fmtDM(at.slice(0, 10))} ${fmtTime(at)}`;
const profitCls = (v?: number) => (v == null ? 'text-muted' : v >= 0 ? 'text-success' : 'text-danger');
const signed = (v: number) => `${v > 0 ? '+' : ''}${lak(v)}`;

// ===================== Lọc theo ngày =====================
type Period = 'all' | 'today' | '7d' | 'month' | 'custom';
const PERIODS: { value: Period; label: string }[] = [
  { value: 'all', label: 'Tất cả' },
  { value: 'today', label: 'Hôm nay' },
  { value: '7d', label: '7 ngày' },
  { value: 'month', label: 'Tháng này' },
  { value: 'custom', label: 'Chọn ngày' },
];
function rangeOf(p: Period, from: string, to: string): [string, string] {
  if (p === 'today') return [TODAY_ISO, TODAY_ISO];
  if (p === '7d') return [isoDate(addDays(TODAY, -6)), TODAY_ISO];
  if (p === 'month') return [`${THIS_MONTH}-01`, TODAY_ISO];
  if (p === 'custom') return [from || '0000-00-00', to || '9999-12-31'];
  return ['0000-00-00', '9999-12-31'];
}

export function TradeBook() {
  const s = useApp();
  const p = usePerms();
  const me = useEffectiveUser();
  const [sp, setSp] = useSearchParams();
  const canEdit = canDo(p, 'admin', 'edit');
  const [view, setView] = useState<'so' | 'con'>('so');
  const [period, setPeriod] = useState<Period>('all');
  const [from, setFrom] = useState(isoDate(addDays(TODAY, -30)));
  const [to, setTo] = useState(TODAY_ISO);
  const [q, setQ] = useState('');
  const [edit, setEdit] = useState<Trade | TradeKind | null>(() => (sp.get('new') === 'mua' || sp.get('new') === 'ban' ? (sp.get('new') as TradeKind) : null));
  const closeEdit = () => { setEdit(null); if (sp.has('new')) setSp({}, { replace: true }); };

  const lots = useMemo(() => tradeLots(s.trades), [s.trades]);
  const [d0, d1] = rangeOf(period, from, to);
  const inRange = (at?: string) => !!at && at.slice(0, 10) >= d0 && at.slice(0, 10) <= d1;
  const needle = q.trim().toLowerCase();
  const match = (...xs: (string | undefined)[]) => !needle || xs.some((x) => x?.toLowerCase().includes(needle));

  // STT = thứ tự dòng trong sổ (cũ → mới) như bảng tính.
  const rows = [...s.trades].sort((a, b) => (a.at < b.at ? -1 : a.at > b.at ? 1 : a.id < b.id ? -1 : 1)).map((t, i) => ({ t, stt: i + 1 }));
  const shownRows = rows.filter(({ t }) => inRange(t.at) && match(t.tag, t.breed, t.party, t.phone, t.address, t.note));
  const shownLots = lots.filter((l) => (inRange(l.buy?.at) || inRange(l.sell?.at)) && match(l.tag, l.breed, l.buy?.party, l.sell?.party));

  // Tổng trong khoảng ngày đang chọn; "đang nuôi" luôn tính tới hiện tại.
  const tIn = s.trades.filter((t) => inRange(t.at));
  const buys = tIn.filter((t) => t.kind === 'mua');
  const sells = tIn.filter((t) => t.kind === 'ban');
  const closed = lots.filter((l) => l.profit != null && inRange(l.sell?.at));
  const holding = openTags(lots);
  const total = (xs: Trade[]) => xs.reduce((a, t) => a + t.amountLAK, 0);
  const profit = closed.reduce((a, l) => a + (l.profit ?? 0), 0);

  const exportExcel = () => {
    const meta = { by: me?.name ?? '', at: nowIso().replace('T', ' ') };
    const label = PERIODS.find((x) => x.value === period)!.label + (period === 'custom' ? ` ${from} → ${to}` : '');
    const xml = view === 'so'
      ? buildExcelXml('Sổ mua bán bò', label, {
        columns: [{ key: 'stt', label: 'STT', numeric: true }, { key: 'at', label: 'Ngày giờ' }, { key: 'kind', label: 'Loại' }, { key: 'tag', label: 'Mã con' }, { key: 'breed', label: 'Giống' }, { key: 'kg', label: 'Cân (kg)', numeric: true }, { key: 'lak', label: 'Số tiền (₭)', numeric: true }, { key: 'staff', label: 'Người đi mua/bán' }, { key: 'party', label: 'Chủ bò / khách' }, { key: 'phone', label: 'SĐT' }, { key: 'address', label: 'Địa chỉ' }, { key: 'note', label: 'Ghi chú' }],
        rows: shownRows.map(({ t, stt }) => ({ stt, at: t.at.replace('T', ' '), kind: KIND[t.kind].label, tag: t.tag, breed: t.breed, kg: t.weightKg, lak: t.amountLAK, staff: t.staff ?? '', party: t.party ?? '', phone: t.phone ?? '', address: t.address ?? '', note: t.note ?? '' })),
        summary: [['Mua (con)', buys.length], ['Tiền mua', total(buys)], ['Bán (con)', sells.length], ['Tiền bán', total(sells)], ['Lãi các con bán trong kỳ', profit]],
      }, meta)
      : buildExcelXml('Lãi lỗ theo con', label, {
        columns: [{ key: 'tag', label: 'Mã con' }, { key: 'breed', label: 'Giống' }, { key: 'buyAt', label: 'Ngày mua' }, { key: 'buyKg', label: 'Cân mua', numeric: true }, { key: 'buy', label: 'Giá mua', numeric: true }, { key: 'sellAt', label: 'Ngày bán' }, { key: 'sellKg', label: 'Cân bán', numeric: true }, { key: 'sell', label: 'Giá bán', numeric: true }, { key: 'days', label: 'Số ngày nuôi', numeric: true }, { key: 'gain', label: 'Tăng (kg)', numeric: true }, { key: 'profit', label: 'Lãi (₭)', numeric: true }, { key: 'status', label: 'Trạng thái' }],
        rows: shownLots.map((l) => ({ tag: l.tag, breed: l.breed, buyAt: l.buy?.at.replace('T', ' ') ?? '', buyKg: l.buy?.weightKg ?? '', buy: l.buy?.amountLAK ?? '', sellAt: l.sell?.at.replace('T', ' ') ?? '', sellKg: l.sell?.weightKg ?? '', sell: l.sell?.amountLAK ?? '', days: l.days ?? '', gain: l.gainKg ?? '', profit: l.profit ?? '', status: LOT_STATUS_LABEL[l.status] })),
        summary: [['Lãi các con bán trong kỳ', profit], ['Đang nuôi (con)', holding.length]],
      }, meta);
    download(`so-mua-ban-bo-${TODAY_ISO}.xls`, xml, 'application/vnd.ms-excel');
  };

  return (
    <Page title="Sổ mua bán bò" subtitle="Ghi mua vào, bán ra — tự tính lãi từng con" back wide
      actions={s.trades.length ? <Button size="sm" variant="secondary" icon={FileSpreadsheet} onClick={exportExcel}>Excel</Button> : undefined}>
      {canEdit && (
        <div className="grid grid-cols-2 gap-2.5">
          <Button size="lg" icon={ArrowDownToLine} onClick={() => setEdit('mua')}>Mua vào</Button>
          <Button size="lg" icon={ArrowUpFromLine} className="bg-amber-500! text-white! hover:bg-amber-600!" onClick={() => setEdit('ban')}>Bán ra</Button>
        </div>
      )}

      {/* Lọc theo ngày — áp cho tổng và cả 2 bảng */}
      <div className="space-y-2">
        <ChipGroup scroll value={period} onChange={setPeriod} options={PERIODS} />
        {period === 'custom' && (
          <div className="grid grid-cols-2 gap-2 sm:max-w-md">
            <Input type="date" aria-label="Từ ngày" value={from} max={to} onChange={(e) => setFrom(e.target.value)} />
            <Input type="date" aria-label="Đến ngày" value={to} min={from} onChange={(e) => setTo(e.target.value)} />
          </div>
        )}
      </div>

      <div className="grid grid-cols-2 gap-2.5 lg:grid-cols-4" data-testid="trade-summary">
        <Stat label="Mua vào" value={`${buys.length} con`} sub={lakShort(total(buys))} />
        <Stat label="Bán ra" value={`${sells.length} con`} sub={lakShort(total(sells))} />
        <Stat label="Lãi" value={signed(profit).replace(' ₭', '')} unit="₭" sub={`${closed.length} con đã bán`} tone={profit >= 0 ? 'good' : 'bad'} />
        <Stat label="Đang nuôi (hiện tại)" value={`${holding.length} con`} sub={`vốn ${lakShort(holding.reduce((a, l) => a + (l.buy?.amountLAK ?? 0), 0))}`} />
      </div>

      <div className="flex flex-wrap items-center gap-2">
        <Segmented className="flex-1" value={view} onChange={setView} options={[{ value: 'so', label: 'Sổ ghi', count: shownRows.length }, { value: 'con', label: 'Lãi lỗ theo con', count: shownLots.length }]} />
        <Input className="w-full sm:w-64" prefixIcon={Search} value={q} onChange={(e) => setQ(e.target.value)} placeholder="Tìm giống, người, SĐT…" aria-label="Tìm" />
      </div>

      {!s.trades.length ? (
        <Card><EmptyState icon={FileSpreadsheet} title="Chưa có dòng nào" text="Bấm “Mua vào” khi nhập bò, “Bán ra” khi bán — app tự tính lãi từng con." /></Card>
      ) : view === 'so' ? (
        shownRows.length ? (
          <Grid min={900}>
            <thead><tr>{['STT', 'Ngày giờ', 'Loại', 'Giống', 'Cân (kg)', 'Số tiền (₭)', 'Người đi', 'Chủ / khách', 'SĐT', 'Địa chỉ', 'Ghi chú', 'Ảnh'].map((h, i) => <Th key={h} num={i === 0 || i === 4 || i === 5} sticky={i === 0}>{h}</Th>)}</tr></thead>
            <tbody>
              {shownRows.map(({ t, stt }) => (
                <tr key={t.id} onClick={canEdit ? () => setEdit(t) : undefined} className={cn('border-t border-line', canEdit && 'cursor-pointer hover:bg-surface-2')} data-testid="trade-row">
                  <Td num sticky className="text-muted">{stt}</Td>
                  <Td>{when(t.at)}</Td>
                  <Td><span className={cn('rounded-md px-1.5 py-0.5 text-[13px] font-bold', KIND[t.kind].cls)}>{KIND[t.kind].label}</span></Td>
                  <Td>{t.breed}</Td>
                  <Td num>{t.weightKg ? num(t.weightKg, 1) : ''}</Td>
                  <Td num className="font-semibold">{num(t.amountLAK)}</Td>
                  <Td>{t.staff ?? ''}</Td>
                  <Td>{t.party ?? ''}</Td>
                  <Td>{t.phone ?? ''}</Td>
                  <Td className="max-w-56 truncate">{t.address ?? ''}</Td>
                  <Td className="max-w-56 truncate">{t.note ?? ''}</Td>
                  <Td>{t.photos?.length ? <span className="inline-flex items-center gap-1 text-muted"><Camera className="size-4" />{t.photos.length}</span> : ''}</Td>
                </tr>
              ))}
            </tbody>
          </Grid>
        ) : <Card><EmptyState icon={Search} title="Không có dòng nào trong khoảng ngày này" /></Card>
      ) : shownLots.length ? (
        <Grid min={720}>
          <thead><tr>{['Con', 'Giống', 'Ngày mua', 'Giá mua', 'Ngày bán', 'Giá bán', 'Nuôi', 'Tăng', 'Lãi', ''].map((h, i) => <Th key={h || i} num={[3, 5, 6, 7, 8].includes(i)} sticky={i === 0}>{h}</Th>)}</tr></thead>
          <tbody>{shownLots.map((l) => <LotRow key={l.key} l={l} onOpen={canEdit ? setEdit : undefined} />)}</tbody>
        </Grid>
      ) : <Card><EmptyState icon={Search} title="Không có con nào trong khoảng ngày này" /></Card>}
      <p className="text-caption text-muted">Bấm một dòng để sửa. Lãi = giá bán − giá mua của cùng con (chưa trừ thức ăn, thuốc, công).</p>

      {edit && <TradeSheet key={typeof edit === 'string' ? edit : edit.id} init={edit} lots={lots} onClose={closeEdit} />}
    </Page>
  );
}

function Stat({ label, value, unit, sub, tone }: { label: string; value: string; unit?: string; sub?: string; tone?: 'good' | 'bad' }) {
  return (
    <Card className="p-3.5">
      <p className="text-[13px] text-muted">{label}</p>
      <p className={cn('num mt-0.5 text-[22px] font-bold leading-7', tone === 'good' && 'text-success', tone === 'bad' && 'text-danger')}>{value}{unit && <span className="ml-1 text-[14px] font-semibold">{unit}</span>}</p>
      {sub && <p className="num truncate text-[13px] text-muted">{sub}</p>}
    </Card>
  );
}

/** Khung bảng kiểu bảng tính: cuộn ngang trên điện thoại, cột đầu dính. */
function Grid({ children, min }: { children: React.ReactNode; min: number }) {
  return (
    <div className="overflow-x-auto rounded-[14px] border border-line bg-surface shadow-card">
      <table className="w-full border-collapse text-[14px]" style={{ minWidth: min }}>{children}</table>
    </div>
  );
}
function Th({ children, num: n, sticky }: { children: React.ReactNode; num?: boolean; sticky?: boolean }) {
  return <th className={cn('whitespace-nowrap bg-surface-2 px-3 py-2.5 text-left text-[13px] font-semibold text-ink-2', n && 'text-right', sticky && 'sticky left-0 z-10')}>{children}</th>;
}
function Td({ children, num: n, sticky, className }: { children: React.ReactNode; num?: boolean; sticky?: boolean; className?: string }) {
  return <td className={cn('whitespace-nowrap px-3 py-2.5 text-ink', n && 'num text-right', sticky && 'sticky left-0 z-10 bg-surface', className)}>{children}</td>;
}

function LotRow({ l, onOpen }: { l: TradeLot; onOpen?: (t: Trade) => void }) {
  const open = onOpen ? () => onOpen((l.sell ?? l.buy)!) : undefined;
  return (
    <tr onClick={open} className={cn('border-t border-line', open && 'cursor-pointer hover:bg-surface-2')} data-testid="lot-row">
      <Td sticky className="font-semibold text-muted">#{l.tag}</Td>
      <Td>{l.breed}</Td>
      <Td>{l.buy ? fmtDM(l.buy.at.slice(0, 10)) : <span className="text-danger">thiếu</span>}</Td>
      <Td num>{l.buy ? num(l.buy.amountLAK) : ''}</Td>
      <Td>{l.sell ? fmtDM(l.sell.at.slice(0, 10)) : ''}</Td>
      <Td num>{l.sell ? num(l.sell.amountLAK) : ''}</Td>
      <Td num>{l.days != null ? `${l.days} ngày` : ''}</Td>
      <Td num>{l.gainKg != null ? `${l.gainKg > 0 ? '+' : ''}${num(l.gainKg, 1)} kg` : ''}</Td>
      <Td num className={cn('font-bold', profitCls(l.profit))}>{l.profit != null ? signed(l.profit).replace(' ₭', '') : ''}</Td>
      <Td className="text-[13px] text-muted">{LOT_STATUS_LABEL[l.status]}</Td>
    </tr>
  );
}

// ===================== Form mua / bán =====================
function TradeSheet({ init, lots, onClose }: { init: Trade | TradeKind; lots: TradeLot[]; onClose: () => void }) {
  const s = useApp();
  const me = useEffectiveUser();
  const old = typeof init === 'string' ? undefined : init;
  const [kind, setKind] = useState<TradeKind>(old?.kind ?? (init as TradeKind));
  const [at, setAt] = useState(old?.at ?? nowIso());
  const [tag, setTag] = useState(old?.tag ?? '');
  const [breed, setBreed] = useState(old?.breed ?? '');
  const [other, setOther] = useState(!!old && !BREEDS.includes(old.breed));
  const [kg, setKg] = useState(old?.weightKg ?? 0);
  const [amount, setAmount] = useState(old?.amountLAK ?? 0);
  const [party, setParty] = useState(old?.party ?? '');
  const [phone, setPhone] = useState(old?.phone ?? '');
  const [address, setAddress] = useState(old?.address ?? '');
  const [note, setNote] = useState(old?.note ?? '');
  const [staff, setStaff] = useState<string[]>(old ? (old.staff ? [old.staff] : []) : me?.name ? [me.name] : []);
  const [pics, setPics] = useState<Photo[]>(() => (old?.photos ?? []).map((u, i) => ({ id: `${i}${u}`, url: u, label: 'Ảnh bò', at: new Date(old!.at) })));
  const [owner, setOwner] = useState(!!(old?.party || old?.phone || old?.address));
  const [del, setDel] = useState(false);
  const [saved, setSaved] = useState(0);
  const staffOpts = s.users.filter((u) => u.active && !u.deleted).map((u) => u.name);

  const open = openTags(lots);
  const buyOf = (k: string) => lots.find((l) => l.key === tagKey(k))?.buy;
  const bought = kind === 'ban' && tag ? buyOf(tag) : undefined;
  // Mua mới: mã con tự tăng, không hiện ô nhập. Bán mới: bấm chọn con đang nuôi.
  const effTag = old ? tag : kind === 'mua' ? nextTag(s.trades) : tag;
  const ok = !!effTag && breed.trim() && amount > 0 && /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(at);
  const submit = async (again: boolean) => {
    const r = await s.run('trade.save', { id: old?.id, kind, at, tag: effTag, breed: breed.trim(), weightKg: kg, amountLAK: amount, party: party.trim(), phone: phone.trim(), address: address.trim(), note: note.trim(), staff: staff[0] ?? '', photos: photoUrls(pics) }, { toast: old ? 'Đã sửa ✓' : `Đã ghi ${kind === 'mua' ? 'mua' : 'bán'} con #${effTag} ✓` });
    if (!r) return;
    if (!again) return onClose();
    // Mua tiếp con khác cùng chuyến: giữ giống, người bán, SĐT, địa chỉ; xoá cân & tiền.
    setKg(0); setAmount(0); setNote(''); setPics([]); setAt(nowIso()); setSaved((n) => n + 1);
  };
  const pick = (l: TradeLot) => { setTag(l.tag); setBreed(l.breed); setOther(!BREEDS.includes(l.breed)); };
  const breedOpts = [...BREEDS.map((b) => ({ value: b, label: b })), { value: '__other', label: 'Khác…' }];

  return (
    <>
      <Sheet open onClose={onClose} size="xl" title={old ? `Sửa dòng ${old.kind === 'mua' ? 'mua' : 'bán'} · con #${old.tag}` : kind === 'mua' ? `Mua vào · con #${effTag}` : 'Bán ra'}
        footer={(
          <div className="flex flex-wrap gap-2">
            {old && <Button variant="outline" icon={Trash2} className="text-danger" onClick={() => setDel(true)}>Xoá</Button>}
            {!old && kind === 'mua' && <Button variant="outline" size="lg" className="flex-1" disabled={!ok} onClick={() => void submit(true)}>Lưu, mua tiếp</Button>}
            <Button size="lg" className="flex-1" disabled={!ok} onClick={() => void submit(false)}>LƯU</Button>
          </div>
        )}>
        <div className="space-y-4 pt-2">
          {!old && <Segmented size="lg" value={kind} onChange={(k) => { setKind(k); setTag(''); }} options={[{ value: 'mua', label: 'Mua vào' }, { value: 'ban', label: 'Bán ra' }]} />}
          {saved > 0 && <p className="rounded-lg bg-green-50 p-2.5 text-[14px] font-semibold text-green-800 dark:bg-green-500/10 dark:text-green-300">Đã ghi {saved} con trong chuyến này — nhập tiếp con #{effTag}</p>}

          {kind === 'ban' && !old && (
            <Field label="Chọn con bán" required>
              {open.length ? (
                <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
                  {open.map((l) => (
                    <button key={l.key} type="button" onClick={() => pick(l)} data-testid="pick-lot"
                      className={cn('rounded-[12px] border-2 p-2.5 text-left', tagKey(tag) === l.key ? 'border-brand-600 bg-brand-50 dark:bg-brand-600/15' : 'border-line bg-surface')}>
                      <p className="text-[15px] font-bold">#{l.tag} · {l.breed}</p>
                      <p className="num text-[13px] text-muted">mua {fmtDM(l.buy!.at.slice(0, 10))} · {l.buy!.weightKg ? `${num(l.buy!.weightKg)} kg · ` : ''}{lakShort(l.buy!.amountLAK)}</p>
                    </button>
                  ))}
                </div>
              ) : <p className="text-[14px] text-muted">Không còn con nào đang nuôi trong sổ.</p>}
            </Field>
          )}

          {(kind === 'mua' || old) && (
            <Field label="Giống" required>
              <ChipGroup value={other ? '__other' : breed || null} onChange={(v) => { if (v === '__other') { setOther(true); setBreed(''); } else { setOther(false); setBreed(v); } }} options={breedOpts} />
              {other && <Input className="mt-2" value={breed} onChange={(e) => setBreed(e.target.value)} placeholder="Nhập giống khác" autoFocus />}
            </Field>
          )}

          {/* PC: 3 cột ngang; điện thoại: 2 cột */}
          <div className="grid grid-cols-2 gap-3 md:grid-cols-3">
            <Field label="Cân"><NumInput value={kg} onChange={setKg} suffix="kg" label="Cân" /></Field>
            <Field label="Số tiền" required><NumInput value={amount} onChange={setAmount} suffix="₭" label="Số tiền" /></Field>
            <Field label="Ngày giờ" className="col-span-2 md:col-span-1"><Input type="datetime-local" value={at} onChange={(e) => setAt(e.target.value)} /></Field>
          </div>
          {amount > 0 && <p className="num -mt-2 text-[14px] font-semibold text-ink-2">{lak(amount)}{kg > 0 ? ` · ${num(amount / kg)} ₭/kg` : ''}</p>}
          {bought && amount > 0 && (
            <p className={cn('rounded-lg p-2.5 text-[15px] font-semibold', amount - bought.amountLAK >= 0 ? 'bg-green-50 text-green-800 dark:bg-green-500/10 dark:text-green-300' : 'bg-red-50 text-red-800 dark:bg-red-500/10 dark:text-red-300')}>
              Mua {fmtDM(bought.at.slice(0, 10))} giá {lak(bought.amountLAK)} → lãi {signed(amount - bought.amountLAK)}
            </p>
          )}

          <div className="grid gap-3 md:grid-cols-2">
            <Field label={kind === 'mua' ? 'Người đi mua' : 'Người đi bán'} hint="Nhân viên của trại — chọn hoặc gõ tên">
              <PeoplePicker single value={staff} onChange={setStaff} options={staffOpts} />
            </Field>
            <Field label="Ghi chú"><Input value={note} onChange={(e) => setNote(e.target.value)} placeholder="vd bò hơi gầy, có vết thương chân" /></Field>
          </div>

          <PhotoPicker photos={pics} onChange={setPics} max={8} label="Ảnh con bò" />

          {owner ? (
            <div className="space-y-2 rounded-[14px] border border-line p-3">
              <p className="text-[14px] font-semibold text-ink-2">{kind === 'mua' ? 'Chủ bò (người bán cho trại)' : 'Khách mua'} — tuỳ chọn</p>
              <div className="grid grid-cols-2 gap-3 md:grid-cols-3">
                <Field label="Tên" className="col-span-2 md:col-span-1"><Input value={party} onChange={(e) => setParty(e.target.value)} /></Field>
                <Field label="SĐT"><Input type="tel" inputMode="tel" value={phone} onChange={(e) => setPhone(e.target.value)} /></Field>
                <Field label="Địa chỉ"><Input value={address} onChange={(e) => setAddress(e.target.value)} /></Field>
              </div>
            </div>
          ) : (
            <button type="button" onClick={() => setOwner(true)} className="flex items-center gap-1 text-[15px] font-semibold text-brand-700 dark:text-brand-600">
              <ChevronDown className="size-4" />Thêm thông tin {kind === 'mua' ? 'chủ bò' : 'khách mua'} (tên, SĐT, địa chỉ)
            </button>
          )}
        </div>
      </Sheet>
      {old && (
        <ConfirmSheet open={del} onClose={() => setDel(false)} mode="confirm" title={`Xoá dòng ${KIND[old.kind].label.toLowerCase()} con #${old.tag}?`} confirmLabel="Xoá" onConfirm={() => void s.run('trade.delete', { id: old.id }, { toast: 'Đã xoá' }).then((r) => { setDel(false); if (r) onClose(); })}>
          <p className="text-[15px] text-muted">Không khôi phục được.</p>
        </ConfirmSheet>
      )}
    </>
  );
}
