// Sổ mua bán bò — giao diện bảng tính cực đơn giản (mục riêng trên menu chính).
// Mua: chỉ chọn giống, cân, tiền — mã con tự tăng (ẩn). Bán: bấm chọn con đang nuôi → app hiện lãi ngay.
import { useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import { useSearchParams } from 'react-router-dom';
import { ArrowDownToLine, ArrowUpFromLine, Camera, ChartColumn, ChevronDown, FileSpreadsheet, Search, Trash2 } from 'lucide-react';
import { useApp, useEffectiveUser, usePerms } from '@/store/app';
import { canDo } from '@/lib/permissions';
import { TODAY, TODAY_ISO, THIS_MONTH, addDays, fmtDM, fmtTime, isoDate, lak, lakShort, num, nowIso } from '@/lib/format';
import { cn } from '@/lib/utils';
import { buildExcelXml, download } from '@/lib/exporters';
import { BREEDS, SEX_LABEL, costOf, LOT_STATUS_LABEL, nextTag, openTags, tagKey, tradeLots, type Trade, type TradeKind, type TradeLot } from '@/domain/trade';
import { NumInput } from '@/screens/catalog';
import { Page } from '@/components/shell';
import { Bars, ChartCard, Legend, useChartTheme } from '@/components/charts';
import { Button, Card, ChipGroup, EmptyState, Field, Input, Segmented, Select } from '@/components/ui';
import { ConfirmSheet, PhotoPicker, Sheet, photoUrls, useLightbox, type Photo } from '@/components/overlay';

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
  const canEdit = canDo(p, 'trade', 'create');
  const [view, setView] = useState<'so' | 'con'>('so');
  const [period, setPeriod] = useState<Period>('all');
  const [from, setFrom] = useState(isoDate(addDays(TODAY, -30)));
  const [to, setTo] = useState(TODAY_ISO);
  const [q, setQ] = useState('');
  const [chart, setChartState] = useState(() => { try { return localStorage.getItem('trade.chart') !== '0'; } catch { return true; } });
  const setChart = (v: boolean) => { setChartState(v); try { localStorage.setItem('trade.chart', v ? '1' : '0'); } catch { /* bỏ qua */ } };
  const [edit, setEdit] = useState<Trade | TradeKind | null>(() => (sp.get('new') === 'mua' || sp.get('new') === 'ban' ? (sp.get('new') as TradeKind) : null));
  const [del, setDel] = useState<Trade | null>(null);
  const noOf = (tag: string) => lots.find((l) => l.key === tagKey(tag))?.no;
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
        columns: [{ key: 'stt', label: 'STT', numeric: true }, { key: 'at', label: 'Ngày giờ' }, { key: 'kind', label: 'Loại' }, { key: 'no', label: 'Con số', numeric: true }, { key: 'breed', label: 'Giống' }, { key: 'sex', label: 'Giới tính' }, { key: 'kg', label: 'Cân (kg)', numeric: true }, { key: 'lak', label: 'Số tiền (₭)', numeric: true }, { key: 'cost', label: 'Chi phí (₭)', numeric: true }, { key: 'costNote', label: 'Nội dung chi phí' }, { key: 'staff', label: 'Người đi mua/bán' }, { key: 'party', label: 'Chủ bò / khách' }, { key: 'phone', label: 'SĐT' }, { key: 'address', label: 'Địa chỉ' }, { key: 'note', label: 'Ghi chú' }],
        rows: shownRows.map(({ t, stt }) => ({ stt, at: t.at.replace('T', ' '), kind: KIND[t.kind].label, no: noOf(t.tag) ?? '', breed: t.breed, sex: t.sex ? SEX_LABEL[t.sex] : '', kg: t.weightKg, lak: t.amountLAK, cost: costOf(t), costNote: (t.costs ?? []).map((c) => `${c.desc}: ${c.amountLAK}`).join('; '), staff: t.staff ?? '', party: t.party ?? '', phone: t.phone ?? '', address: t.address ?? '', note: t.note ?? '' })),
        summary: [['Mua (con)', buys.length], ['Tiền mua', total(buys)], ['Bán (con)', sells.length], ['Tiền bán', total(sells)], ['Lãi các con bán trong kỳ', profit]],
      }, meta)
      : buildExcelXml('Lãi lỗ theo con', label, {
        columns: [{ key: 'no', label: 'Con số', numeric: true }, { key: 'breed', label: 'Giống' }, { key: 'sex', label: 'Giới tính' }, { key: 'buyAt', label: 'Ngày mua' }, { key: 'buyKg', label: 'Cân mua', numeric: true }, { key: 'buy', label: 'Giá mua', numeric: true }, { key: 'sellAt', label: 'Ngày bán' }, { key: 'sellKg', label: 'Cân bán', numeric: true }, { key: 'sell', label: 'Giá bán', numeric: true }, { key: 'cost', label: 'Chi phí', numeric: true }, { key: 'days', label: 'Số ngày nuôi', numeric: true }, { key: 'gain', label: 'Tăng (kg)', numeric: true }, { key: 'profit', label: 'Lãi (₭)', numeric: true }, { key: 'status', label: 'Trạng thái' }],
        rows: shownLots.map((l) => ({ no: l.no, breed: l.breed, sex: l.sex ? SEX_LABEL[l.sex] : '', buyAt: l.buy?.at.replace('T', ' ') ?? '', buyKg: l.buy?.weightKg ?? '', buy: l.buy?.amountLAK ?? '', sellAt: l.sell?.at.replace('T', ' ') ?? '', sellKg: l.sell?.weightKg ?? '', sell: l.sell?.amountLAK ?? '', cost: l.cost, days: l.days ?? '', gain: l.gainKg ?? '', profit: l.profit ?? '', status: LOT_STATUS_LABEL[l.status] })),
        summary: [['Lãi các con bán trong kỳ', profit], ['Đang nuôi (con)', holding.length]],
      }, meta);
    download(`so-mua-ban-bo-${TODAY_ISO}.xls`, xml, 'application/vnd.ms-excel');
  };

  return (
    <Page title="Sổ mua bán bò" subtitle="Ghi mua vào, bán ra — tự tính lãi từng con" back wide
      actions={s.trades.length ? <Button size="sm" variant="secondary" icon={FileSpreadsheet} onClick={exportExcel}>Excel</Button> : undefined}>
      {canEdit && (
        <div className="grid grid-cols-2 gap-2.5">
          <Button size="lg" icon={ArrowDownToLine} className="rounded-[25px]!" onClick={() => setEdit('mua')}>Mua vào</Button>
          <Button size="lg" icon={ArrowUpFromLine} className="rounded-[25px]! bg-[#a8793f]! text-white! hover:bg-[#8f6533]!" onClick={() => setEdit('ban')}>Bán ra</Button>
        </div>
      )}

      {/* Lọc theo ngày — áp cho tổng và cả 2 bảng */}
      <div className="space-y-2">
        <div className="flex items-center gap-2">
          {/* Điện thoại: ô chọn nhỏ gọn (ít khi đổi); PC: hàng nút */}
          <Select label="Khoảng ngày" className="h-10! w-auto! pr-8 text-[15px] md:hidden" value={period} onChange={(v) => setPeriod(v as Period)} options={PERIODS} />
          <ChipGroup className="hidden flex-1 md:flex" value={period} onChange={setPeriod} options={PERIODS} />
          <span className="flex-1 md:hidden" />
          {tIn.length > 0 && (
            <button type="button" aria-pressed={chart} onClick={() => setChart(!chart)} data-testid="toggle-chart"
              className={cn('inline-flex h-10 items-center gap-1.5 rounded-[12px] border px-3 text-[14px] font-semibold', chart ? 'border-brand-600 bg-brand-50 text-brand-700 dark:bg-brand-600/15 dark:text-brand-600' : 'border-line bg-surface text-ink-2')}>
              <ChartColumn className="size-4" />{chart ? 'Ẩn biểu đồ' : 'Biểu đồ'}
            </button>
          )}
        </div>
        {period === 'custom' && (
          <div className="grid grid-cols-2 gap-2 sm:max-w-md">
            <Input type="date" aria-label="Từ ngày" value={from} max={to} onChange={(e) => setFrom(e.target.value)} />
            <Input type="date" aria-label="Đến ngày" value={to} min={from} onChange={(e) => setTo(e.target.value)} />
          </div>
        )}
      </div>

      {/* 4 số tổng — dải nhỏ gọn */}
      <div className="grid grid-cols-4 divide-x divide-line rounded-[12px] border border-line bg-surface shadow-card" data-testid="trade-summary">
        <Stat label="Mua" value={`${buys.length}`} sub={lakShort(total(buys))} />
        <Stat label="Bán" value={`${sells.length}`} sub={lakShort(total(sells))} />
        <Stat label="Lãi" value={lakShort(profit)} sub={`${closed.length} con`} tone={profit >= 0 ? 'good' : 'bad'} />
        <Stat label="Đang nuôi" value={`${holding.length}`} sub={`vốn ${lakShort(holding.reduce((a, l) => a + (l.buy?.amountLAK ?? 0) + l.cost, 0))}`} />
      </div>

      {tIn.length > 0 && chart && <TradeChart trades={tIn} lots={closed} />}

      <div className="flex flex-wrap items-center gap-2">
        <Segmented className="flex-1" value={view} onChange={setView} options={[{ value: 'so', label: 'Sổ ghi', count: shownRows.length }, { value: 'con', label: 'Lãi lỗ theo con', count: shownLots.length }]} />
        <Input className="w-full sm:w-64" prefixIcon={Search} value={q} onChange={(e) => setQ(e.target.value)} placeholder="Tìm giống, người, SĐT…" aria-label="Tìm" />
      </div>

      {!s.trades.length ? (
        <Card><EmptyState icon={FileSpreadsheet} title="Chưa có dòng nào" text="Bấm “Mua vào” khi nhập bò, “Bán ra” khi bán — app tự tính lãi từng con." /></Card>
      ) : view === 'so' ? (
        shownRows.length ? (
          <Grid min={1000}>
            <thead><tr>{['STT', 'Ngày giờ', 'Loại', 'Giống', 'Giới tính', 'Cân (kg)', 'Số tiền (₭)', 'Chi phí (₭)', 'Người đi', 'Chủ / khách', 'SĐT', 'Địa chỉ', 'Ghi chú', ''].map((h, i) => <Th key={h || i} num={i === 5 || i === 6 || i === 7} sticky={i === 0}>{h}</Th>)}</tr></thead>
            <tbody>
              {shownRows.map(({ t, stt }) => (
                <tr key={t.id} onClick={canEdit ? () => setEdit(t) : undefined} className={cn('border-t border-line', canEdit && 'cursor-pointer hover:bg-surface-2')} data-testid="trade-row">
                  <Td sticky className="py-1.5 text-muted"><span className="flex items-center gap-2"><PhotoCell urls={t.photos ?? []} at={t.at} /><span className="num">{stt}</span></span></Td>
                  <Td>{when(t.at)}</Td>
                  <Td><span className={cn('rounded-md px-1.5 py-0.5 text-[13px] font-bold', KIND[t.kind].cls)}>{KIND[t.kind].label}</span></Td>
                  <Td>{t.breed}</Td>
                  <Td>{t.sex ? SEX_LABEL[t.sex] : ''}</Td>
                  <Td num>{t.weightKg ? num(t.weightKg, 1) : ''}</Td>
                  <Td num className="font-semibold">{num(t.amountLAK)}</Td>
                  <Td num className="text-danger" title={(t.costs ?? []).map((c) => `${c.desc}: ${num(c.amountLAK)}`).join('\n')}>{costOf(t) ? num(costOf(t)) : ''}</Td>
                  <Td>{t.staff ?? ''}</Td>
                  <Td>{t.party ?? ''}</Td>
                  <Td>{t.phone ?? ''}</Td>
                  <Td className="max-w-56 truncate">{t.address ?? ''}</Td>
                  <Td className="max-w-56 truncate">{t.note ?? ''}</Td>
                  <Td>{canEdit && <button type="button" aria-label={`Xoá dòng ${stt}`} onClick={(e) => { e.stopPropagation(); setDel(t); }} className="grid size-9 place-items-center rounded-[10px] text-muted hover:bg-red-50 hover:text-danger"><Trash2 className="size-4" /></button>}</Td>
                </tr>
              ))}
            </tbody>
          </Grid>
        ) : <Card><EmptyState icon={Search} title="Không có dòng nào trong khoảng ngày này" /></Card>
      ) : shownLots.length ? (
        <Grid min={800}>
          <thead><tr>{['Con', 'Giống', 'Ngày mua', 'Giá mua', 'Ngày bán', 'Giá bán', 'Chi phí', 'Nuôi', 'Tăng', 'Lãi', ''].map((h, i) => <Th key={h || i} num={[3, 5, 6, 7, 8, 9].includes(i)} sticky={i === 0}>{h}</Th>)}</tr></thead>
          <tbody>{shownLots.map((l) => <LotRow key={l.key} l={l} onOpen={canEdit ? setEdit : undefined} />)}</tbody>
        </Grid>
      ) : <Card><EmptyState icon={Search} title="Không có con nào trong khoảng ngày này" /></Card>}

      {edit && <TradeSheet key={typeof edit === 'string' ? edit : edit.id} init={edit} lots={lots} onClose={closeEdit} />}
      {del && (
        <ConfirmSheet open onClose={() => setDel(null)} mode="confirm" title={`Xoá dòng ${KIND[del.kind].label.toLowerCase()} con #${noOf(del.tag) ?? ''}?`} confirmLabel="Xoá" onConfirm={() => void s.run('trade.delete', { id: del.id }, { toast: 'Đã xoá' }).then(() => setDel(null))}>
          <p className="text-[15px] text-muted">{when(del.at)} · {del.breed} · {lak(del.amountLAK)}. Xoá rồi không khôi phục được.</p>
        </ConfirmSheet>
      )}
    </Page>
  );
}

/** Biểu đồ cột cơ bản: số con mua / bán (hoặc tiền) theo ngày — hoặc theo tháng nếu khoảng dài. */
function TradeChart({ trades, lots }: { trades: readonly Trade[]; lots: readonly TradeLot[] }) {
  const t = useChartTheme();
  const [mode, setMode] = useState<'con' | 'tien'>('con');
  const days = trades.map((x) => x.at.slice(0, 10)).sort();
  const span = (Date.parse(days[days.length - 1]) - Date.parse(days[0])) / 86400000;
  const byMonth = span > 45;
  const keyOf = (at: string) => (byMonth ? at.slice(0, 7) : at.slice(0, 10));
  const label = (k: string) => (byMonth ? `T${Number(k.slice(5, 7))}/${k.slice(2, 4)}` : fmtDM(k));
  const map = new Map<string, { k: string; mua: number; ban: number; lai: number }>();
  const row = (k: string) => map.get(k) ?? map.set(k, { k, mua: 0, ban: 0, lai: 0 }).get(k)!;
  for (const x of trades) row(keyOf(x.at))[x.kind] += mode === 'con' ? 1 : x.amountLAK / 1e6;
  if (mode === 'tien') for (const l of lots) row(keyOf(l.sell!.at)).lai += (l.profit ?? 0) / 1e6;
  const data = [...map.values()].sort((a, b) => (a.k < b.k ? 1 : -1)).map((r) => ({ ...r, x: label(r.k) }));
  const series = [{ key: 'mua', label: 'Mua', slot: 0 }, { key: 'ban', label: 'Bán', slot: 1 }, ...(mode === 'tien' ? [{ key: 'lai', label: 'Lãi', slot: 2 }] : [])];
  return (
    <ChartCard title={byMonth ? 'Theo tháng' : 'Theo ngày'} subtitle={mode === 'con' ? 'Số con mua / bán' : 'Tiền mua / bán / lãi (triệu ₭)'}
      action={<Segmented value={mode} onChange={setMode} options={[{ value: 'con', label: 'Số con' }, { value: 'tien', label: 'Tiền' }]} />}
      legend={<Legend items={series.map((x) => ({ label: x.label, color: t.series[x.slot] }))} />}
      rows={data} columns={[{ key: 'x', label: byMonth ? 'Tháng' : 'Ngày' }, ...series.map((x) => ({ key: x.key as 'mua', label: x.label, fmt: (v: unknown) => num(v as number, mode === 'con' ? 0 : 1) }))]}>
      {/* Mới nhất bên trái; nhiều ngày thì vuốt ngang để xem ngày cũ hơn */}
      <div data-testid="trade-chart" className="-mx-1 overflow-x-auto px-1 pb-1">
        <div style={{ minWidth: data.length * (series.length * 18 + 26) + 56 }}>
          <Bars data={data} xKey="x" series={series} height={200} unit={mode === 'con' ? 'con' : 'tr ₭'} digits={mode === 'con' ? 0 : 1} />
        </div>
      </div>
    </ChartCard>
  );
}

function Stat({ label, value, sub, tone }: { label: string; value: string; sub?: string; tone?: 'good' | 'bad' }) {
  return (
    <div className="min-w-0 px-2 py-1.5 text-center sm:px-3">
      <p className="text-[12px] text-muted">{label}</p>
      <p className={cn('num truncate text-[15px] font-bold leading-5', tone === 'good' && 'text-success', tone === 'bad' && 'text-danger')}>{value}</p>
      {sub && <p className="num truncate text-[11px] text-muted">{sub}</p>}
    </div>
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
function Td({ children, num: n, sticky, className, title }: { children: React.ReactNode; num?: boolean; sticky?: boolean; className?: string; title?: string }) {
  return <td title={title || undefined} className={cn('whitespace-nowrap px-3 py-2.5 text-ink', n && 'num text-right', sticky && 'sticky left-0 z-10 bg-surface', className)}>{children}</td>;
}

function LotRow({ l, onOpen }: { l: TradeLot; onOpen?: (t: Trade) => void }) {
  const open = onOpen ? () => onOpen((l.sell ?? l.buy)!) : undefined;
  return (
    <tr onClick={open} className={cn('border-t border-line', open && 'cursor-pointer hover:bg-surface-2')} data-testid="lot-row">
      <Td sticky className="py-1.5 font-semibold text-muted"><span className="flex items-center gap-2"><PhotoCell urls={l.buy?.photos?.length ? l.buy.photos : (l.sell?.photos ?? [])} at={(l.buy ?? l.sell)!.at} /><span>#{l.no}</span></span></Td>
      <Td>{l.breed}</Td>
      <Td>{l.sex ? SEX_LABEL[l.sex] : ''}</Td>
      <Td>{l.buy ? fmtDM(l.buy.at.slice(0, 10)) : <span className="text-danger">thiếu</span>}</Td>
      <Td num>{l.buy ? num(l.buy.amountLAK) : ''}</Td>
      <Td>{l.sell ? fmtDM(l.sell.at.slice(0, 10)) : ''}</Td>
      <Td num>{l.sell ? num(l.sell.amountLAK) : ''}</Td>
      <Td num className="text-danger">{l.cost ? num(l.cost) : ''}</Td>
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
  const old = typeof init === 'string' ? undefined : init;
  const [kind, setKind] = useState<TradeKind>(old?.kind ?? (init as TradeKind));
  const [at, setAt] = useState(old?.at ?? nowIso());
  const [tag, setTag] = useState(old?.tag ?? '');
  const [breed, setBreed] = useState(old?.breed ?? '');
  const [sex, setSex] = useState<'duc' | 'cai' | ''>(old?.sex ?? '');
  const [other, setOther] = useState(!!old && !BREEDS.includes(old.breed));
  const [kg, setKg] = useState(old?.weightKg ?? 0);
  const [amount, setAmount] = useState(old?.amountLAK ?? 0);
  const [party, setParty] = useState(old?.party ?? '');
  const [phone, setPhone] = useState(old?.phone ?? '');
  const [address, setAddress] = useState(old?.address ?? '');
  const [note, setNote] = useState(old?.note ?? '');
  const [staff, setStaff] = useState(old?.staff ?? '');
  const [pics, setPics] = useState<Photo[]>(() => (old?.photos ?? []).map((u, i) => ({ id: `${i}${u}`, url: u, label: 'Ảnh bò', at: new Date(old!.at) })));
  const [owner, setOwner] = useState(!!(old?.party || old?.phone || old?.address));
  const [del, setDel] = useState(false);
  const [saved, setSaved] = useState(0);
  const [costs, setCosts] = useState<{ desc: string; amount: number }[]>(() => (old?.costs ?? []).map((c) => ({ desc: c.desc, amount: c.amountLAK })));
  const costRows = costs.filter((c) => c.desc.trim() && c.amount > 0);
  const myCost = costRows.reduce((a, c) => a + c.amount, 0);
  const staffOpts = s.users.filter((u) => u.active && !u.deleted).map((u) => u.name);

  const open = openTags(lots);
  const buyOf = (k: string) => lots.find((l) => l.key === tagKey(k))?.buy;
  const bought = kind === 'ban' && tag ? buyOf(tag) : undefined;
  // Mua mới: mã con tự tăng, không hiện ô nhập. Bán mới: bấm chọn con đang nuôi.
  const effTag = old ? tag : kind === 'mua' ? nextTag(s.trades) : tag;
  // Số con hiển thị: con đã có → số của nó; mua mới → số tiếp theo (dồn lại khi đã xoá dòng nhầm).
  const shownNo = (old || kind === 'ban') ? lots.find((l) => l.key === tagKey(effTag))?.no : lots.length + 1;
  const ok = !!effTag && breed.trim() && amount > 0 && /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(at);
  const submit = async (again: boolean) => {
    const r = await s.run('trade.save', { id: old?.id, kind, at, tag: effTag, breed: breed.trim(), sex: sex || undefined, weightKg: kg, amountLAK: amount, party: party.trim(), phone: phone.trim(), address: address.trim(), note: note.trim(), staff: staff.trim(), photos: photoUrls(pics), costs: costRows.map((c) => ({ desc: c.desc.trim(), amountLAK: c.amount })) }, { toast: old ? 'Đã sửa ✓' : `Đã ghi ${kind === 'mua' ? 'mua' : 'bán'} con #${shownNo ?? ''} ✓` });
    if (!r) return;
    if (!again) return onClose();
    // Mua tiếp con khác cùng chuyến: giữ giống, người bán, SĐT, địa chỉ; xoá cân & tiền.
    setKg(0); setAmount(0); setNote(''); setPics([]); setCosts([]); setAt(nowIso()); setSaved((n) => n + 1);
  };
  const pick = (l: TradeLot) => { setTag(l.tag); setBreed(l.breed); setSex(l.sex ?? ''); setOther(!BREEDS.includes(l.breed)); };
  const breedOpts = [...BREEDS.map((b) => ({ value: b, label: b })), { value: '__other', label: 'Khác…' }];

  return (
    <>
      <Sheet open onClose={onClose} size="xl" title={old ? `Sửa dòng ${old.kind === 'mua' ? 'mua' : 'bán'} · con #${shownNo ?? ''}` : kind === 'mua' ? `Mua vào · con #${shownNo}` : 'Bán ra'}
        footer={(
          <div className="flex flex-wrap gap-2">
            {old && <Button variant="outline" icon={Trash2} className="text-danger" onClick={() => setDel(true)}>Xoá</Button>}
            {!old && kind === 'mua' && <Button variant="outline" size="lg" className="flex-1" disabled={!ok} onClick={() => void submit(true)}>Lưu, mua tiếp</Button>}
            <Button size="lg" className="flex-1" disabled={!ok} onClick={() => void submit(false)}>LƯU</Button>
          </div>
        )}>
        <div className="space-y-4 pt-2">
          {!old && <Segmented size="lg" value={kind} onChange={(k) => { setKind(k); setTag(''); }} options={[{ value: 'mua', label: 'Mua vào' }, { value: 'ban', label: 'Bán ra' }]} />}
          {saved > 0 && <p className="rounded-lg bg-green-50 p-2.5 text-[14px] font-semibold text-green-800 dark:bg-green-500/10 dark:text-green-300">Đã ghi {saved} con trong chuyến này — nhập tiếp con #{shownNo}</p>}

          {kind === 'ban' && !old && (
            <Field label="Chọn con bán" required>
              {open.length > 6 ? (
                // Nhiều con → ô chọn (có số, giống, ngày mua, cân, giá để nhận ra)
                <Select label="Chọn con bán" value={lots.find((l) => l.key === tagKey(tag))?.key ?? ''} onChange={(k) => { const l = open.find((x) => x.key === k); if (l) pick(l); }}
                  options={[{ value: '', label: `— Chọn trong ${open.length} con đang nuôi —` }, ...open.map((l) => ({ value: l.key, label: `#${l.no} · ${l.breed} · mua ${fmtDM(l.buy!.at.slice(0, 10))}${l.buy!.weightKg ? ` · ${num(l.buy!.weightKg)} kg` : ''} · ${lakShort(l.buy!.amountLAK)}` }))]} />
              ) : open.length ? (
                <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
                  {open.map((l) => (
                    <button key={l.key} type="button" onClick={() => pick(l)} data-testid="pick-lot"
                      className={cn('rounded-[12px] border-2 p-2.5 text-left', tagKey(tag) === l.key ? 'border-brand-600 bg-brand-50 dark:bg-brand-600/15' : 'border-line bg-surface')}>
                      <p className="text-[15px] font-bold">#{l.no} · {l.breed}</p>
                      <p className="num text-[13px] text-muted">mua {fmtDM(l.buy!.at.slice(0, 10))} · {l.buy!.weightKg ? `${num(l.buy!.weightKg)} kg · ` : ''}{lakShort(l.buy!.amountLAK)}</p>
                    </button>
                  ))}
                </div>
              ) : <p className="text-[14px] text-muted">Không còn con nào đang nuôi trong sổ.</p>}
            </Field>
          )}

          {(kind === 'mua' || old) && (
            <div className="grid grid-cols-2 gap-3">
              <Field label="Giống" required>
                <Select label="Giống" value={other ? '__other' : breed} onChange={(v) => { if (v === '__other') { setOther(true); setBreed(''); } else { setOther(false); setBreed(v); } }}
                  options={[...(breed || other ? [] : [{ value: '', label: '— Chọn giống —' }]), ...breedOpts]} />
                {other && <Input className="mt-2" aria-label="Giống khác" value={breed} onChange={(e) => setBreed(e.target.value)} placeholder="Nhập giống khác" autoFocus />}
              </Field>
              <Field label="Giới tính">
                <Segmented size="lg" value={sex} onChange={(v) => setSex(v === sex ? '' : v)} options={[{ value: 'duc' as const, label: 'Đực' }, { value: 'cai' as const, label: 'Cái' }]} />
              </Field>
            </div>
          )}

          {/* PC: 3 cột ngang; điện thoại: 2 cột */}
          <div className="grid grid-cols-2 gap-3 md:grid-cols-3">
            <Field label="Cân"><NumInput value={kg} onChange={setKg} suffix="kg" label="Cân" /></Field>
            <Field label="Số tiền" required><MoneyInput value={amount} onChange={setAmount} label="Số tiền" /></Field>
            <Field label="Ngày giờ" className="col-span-2 md:col-span-1"><Input type="datetime-local" value={at} onChange={(e) => setAt(e.target.value)} /></Field>
          </div>
          {amount > 0 && <p className="num -mt-2 text-[14px] font-semibold text-ink-2">{lak(amount)}{kg > 0 ? ` · ${num(amount / kg)} ₭/kg` : ''}</p>}

          <CostsEditor kind={kind} costs={costs} onChange={setCosts} />

          {bought && amount > 0 && (() => {
            const buyCost = costOf(bought);
            const net = amount - bought.amountLAK - buyCost - myCost;
            return (
              <div className={cn('rounded-lg p-2.5 text-[14px]', net >= 0 ? 'bg-green-50 text-green-900 dark:bg-green-500/10 dark:text-green-200' : 'bg-red-50 text-red-900 dark:bg-red-500/10 dark:text-red-200')} data-testid="profit-preview">
                <p>Bán {lak(amount)} − mua {lak(bought.amountLAK)} ({fmtDM(bought.at.slice(0, 10))}){buyCost ? ` − chi phí lúc mua ${lak(buyCost)}` : ''}{myCost ? ` − chi phí lúc bán ${lak(myCost)}` : ''}</p>
                <p className="mt-0.5 text-[16px] font-bold">= lãi {signed(net)}</p>
              </div>
            );
          })()}

          <div className="grid gap-3 md:grid-cols-2">
            <Field label={kind === 'mua' ? 'Người đi mua (không bắt buộc)' : 'Người đi bán (không bắt buộc)'}>
              <StaffSelect value={staff} onChange={setStaff} options={staffOpts} />
            </Field>
            <Field label="Ghi chú"><Input aria-label="Ghi chú" value={note} onChange={(e) => setNote(e.target.value)} placeholder="Vd: bò mua ở Viêng, lô 5 con, hơi gầy" /></Field>
          </div>

          <PhotoPicker photos={pics} onChange={setPics} max={8} label="Ảnh con bò" />

          {owner ? (
            <div className="space-y-2 rounded-[14px] border border-line p-3">
              <p className="text-[14px] font-semibold text-ink-2">{kind === 'mua' ? 'Chủ bò (người bán cho trại)' : 'Khách mua'} — tuỳ chọn</p>
              <div className="grid grid-cols-2 gap-3 md:grid-cols-3">
                <Field label="Tên" className="col-span-2 md:col-span-1"><Input aria-label={kind === 'mua' ? 'Tên chủ bò' : 'Tên khách mua'} value={party} onChange={(e) => setParty(e.target.value)} /></Field>
                <Field label="SĐT"><Input aria-label="SĐT" type="tel" inputMode="tel" value={phone} onChange={(e) => setPhone(e.target.value)} /></Field>
                <Field label="Địa chỉ"><Input aria-label="Địa chỉ" value={address} onChange={(e) => setAddress(e.target.value)} /></Field>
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
        <ConfirmSheet open={del} onClose={() => setDel(false)} mode="confirm" title={`Xoá dòng ${KIND[old.kind].label.toLowerCase()} con #${shownNo ?? ''}?`} confirmLabel="Xoá" onConfirm={() => void s.run('trade.delete', { id: old.id }, { toast: 'Đã xoá' }).then((r) => { setDel(false); if (r) onClose(); })}>
          <p className="text-[15px] text-muted">Không khôi phục được.</p>
        </ConfirmSheet>
      )}
    </>
  );
}

// ===================== Chi phí phát sinh (phí đi mua, xăng dầu, xe chở…) =====================
const COST_PRESETS = ['Phí đi mua', 'Xăng dầu', 'Xe chở', 'Phí cân', 'Ăn uống'];

function CostsEditor({ kind, costs, onChange }: { kind: TradeKind; costs: { desc: string; amount: number }[]; onChange: (c: { desc: string; amount: number }[]) => void }) {
  const set = (i: number, patch: Partial<{ desc: string; amount: number }>) => onChange(costs.map((c, j) => (j === i ? { ...c, ...patch } : c)));
  const total = costs.reduce((a, c) => a + (c.amount > 0 ? c.amount : 0), 0);
  return (
    <div className="space-y-2 rounded-[14px] border border-line p-3" data-testid="costs">
      <div className="flex items-center justify-between gap-2">
        <p className="text-[14px] font-semibold text-ink-2">Chi phí phát sinh lúc {kind === 'mua' ? 'mua' : 'bán'}</p>
        {total > 0 && <p className="num text-[14px] font-bold text-danger">{lak(total)}</p>}
      </div>
      {costs.map((c, i) => (
        <div key={i} className="grid grid-cols-[1fr_8.5rem_auto] items-center gap-2 md:grid-cols-[1fr_12rem_auto]">
          {COST_PRESETS.includes(c.desc) ? (
            <Select label={`Loại chi phí ${i + 1}`} value={c.desc} onChange={(v) => set(i, { desc: v === '__other' ? '' : v })}
              options={[...COST_PRESETS.map((p) => ({ value: p, label: p })), { value: '__other', label: 'Khác (gõ nội dung)…' }]} />
          ) : (
            <Input aria-label={`Nội dung chi phí ${i + 1}`} value={c.desc} onChange={(e) => set(i, { desc: e.target.value })} placeholder="Nội dung chi phí" autoFocus={!c.desc} />
          )}
          <MoneyInput label={`Tiền chi phí ${i + 1}`} value={c.amount} onChange={(v) => set(i, { amount: v })} />
          <button type="button" aria-label="Bỏ chi phí này" onClick={() => onChange(costs.filter((_, j) => j !== i))} className="grid size-11 place-items-center rounded-[10px] text-muted hover:bg-red-50 hover:text-danger"><Trash2 className="size-4" /></button>
        </div>
      ))}
      <button type="button" onClick={() => onChange([...costs, { desc: COST_PRESETS[0], amount: 0 }])} className="text-[15px] font-semibold text-brand-700 dark:text-brand-600">+ Thêm chi phí</button>
    </div>
  );
}

/** Ô tiền: tự chèn dấu chấm mỗi 3 số khi gõ (10.500.000). */
function MoneyInput({ value, onChange, label }: { value: number; onChange: (v: number) => void; label: string }) {
  return (
    <Input aria-label={label} inputMode="numeric" value={value ? num(value) : ''} placeholder="0" suffix="₭"
      onChange={(e) => { const d = e.target.value.replace(/\D/g, '').slice(0, 13); onChange(d ? Number(d) : 0); }} />
  );
}

/** Người đi mua / bán: ô chọn, không bắt buộc; có "Người khác…" để gõ tên. */
function StaffSelect({ value, onChange, options }: { value: string; onChange: (v: string) => void; options: string[] }) {
  const [typing, setTyping] = useState(!!value && !options.includes(value));
  return typing ? (
    <div className="flex gap-2">
      <Input aria-label="Tên người đi" value={value} onChange={(e) => onChange(e.target.value)} placeholder="Gõ tên" autoFocus />
      <Button variant="outline" onClick={() => { setTyping(false); onChange(''); }}>Chọn</Button>
    </div>
  ) : (
    <Select label="Người đi" value={value} onChange={(v) => (v === '__other' ? (setTyping(true), onChange('')) : onChange(v))}
      options={[{ value: '', label: '— Không chọn —' }, ...options.map((n) => ({ value: n, label: n })), { value: '__other', label: 'Người khác (gõ tên)…' }]} />
  );
}

/** Ô ảnh trong bảng: rê chuột (PC) hiện ảnh nhỏ; bấm (cả điện thoại) mở xem to. */
function PhotoCell({ urls, at }: { urls: string[]; at: string }) {
  if (!urls.length) return <span aria-hidden className="grid size-11 shrink-0 place-items-center rounded-[10px] bg-surface-2 text-muted/50"><Camera className="size-4" /></span>;
  return <PhotoThumb urls={urls} at={at} />;
}
function PhotoThumb({ urls, at }: { urls: string[]; at: string }) {
  const [pos, setPos] = useState<{ x: number; y: number } | null>(null);
  const view = (i: number) => useLightbox.getState().open(urls.map((u) => ({ src: u, label: 'Ảnh bò', at: new Date(at) })), i);
  // Ảnh xem trước vẽ ở lớp nổi (fixed) để không bị khung bảng cuộn ngang che mất.
  const show = (e: React.MouseEvent) => { const r = e.currentTarget.getBoundingClientRect(); setPos({ x: r.right, y: r.top }); };
  return (
    <>
      <button type="button" aria-label={`Xem ${urls.length} ảnh`} onClick={(e) => { e.stopPropagation(); view(0); }} onMouseEnter={show} onMouseLeave={() => setPos(null)}
        className="relative size-11 shrink-0 overflow-hidden rounded-[10px] bg-surface-2 ring-1 ring-line hover:ring-brand-600">
        <img src={urls[0]} alt="" loading="lazy" className="size-full object-cover" />
        {urls.length > 1 && <span aria-hidden className="absolute right-0 bottom-0 rounded-tl-md bg-black/60 px-1 text-[10px] font-bold text-white">+{urls.length - 1}</span>}
      </button>
      {pos && createPortal(
        <span className="pointer-events-none fixed z-[70] hidden gap-1 rounded-[10px] border border-line bg-surface p-1 shadow-xl md:flex"
          style={{ right: Math.max(8, window.innerWidth - pos.x), bottom: Math.max(8, window.innerHeight - pos.y + 6) }}>
          {urls.slice(0, 4).map((u) => <img key={u} src={u} alt="" className="size-32 rounded-md object-cover" />)}
        </span>,
        document.body,
      )}
    </>
  );
}
