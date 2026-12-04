// Sổ mua bán bò & trâu — giao diện bảng tính cực đơn giản (mục riêng trên menu chính).
// Mua theo ĐƠN HÀNG: một chuyến đi mua ở một nhà nhiều con → chung mã đơn, người bán, chi phí; mỗi con chụp ảnh (bắt buộc),
// mua cân (cân × giá/kg) hoặc mua cash. Bán: bấm chọn con chưa bán → app hiện lãi ngay.
// Con mua về nặng ≥ mức cài đặt → ưu tiên đi luôn; nhẹ hơn → sang tab Nuôi (cân lại, theo dõi tăng kg).
import { Fragment, useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { useSearchParams } from 'react-router-dom';
import { ArrowDownToLine, ArrowUpFromLine, Camera, ChartColumn, FileSpreadsheet, MapPin, Pencil, Plus, Scale, Search, Trash2 } from 'lucide-react';
import { useApp, useEffectiveUser, usePerms } from '@/store/app';
import { canDo } from '@/lib/permissions';
import { TODAY, TODAY_ISO, THIS_MONTH, addDays, fmtDM, fmtTime, isoDate, lak, lakShort, num, nowIso } from '@/lib/format';
import { cn } from '@/lib/utils';
import { buildExcelXml, download } from '@/lib/exporters';
import { BREEDS_BY, PRICE_MODE_LABEL, ROUTE_LABEL, SEX_LABEL, SPECIES_LABEL, costOf, feedingOf, LOT_STATUS_LABEL, nextOrderNo, openTags, routeOf, tagKey, tradeLots, tradeOrders, type TradeOrder, type PriceMode, type Species, type Trade, type TradeKind, type TradeLot } from '@/domain/trade';
import { tradeGoKg } from '@/domain/settings';
import { NumInput } from '@/screens/catalog';
import { Page } from '@/components/shell';
import { ChartCard, Legend, LineTrend, useChartTheme } from '@/components/charts';
import { Button, Card, EmptyState, Field, Input, Segmented, Select } from '@/components/ui';
import { ConfirmSheet, PhotoPicker, Sheet, photoUrls, useLightbox, type Photo } from '@/components/overlay';

const KIND: Record<TradeKind, { label: string; cls: string }> = {
  mua: { label: 'Mua', cls: 'bg-blue-50 text-blue-700 dark:bg-blue-500/10 dark:text-blue-300' },
  ban: { label: 'Bán', cls: 'bg-amber-50 text-amber-700 dark:bg-amber-500/10 dark:text-amber-300' },
};
const when = (at: string) => `${fmtDM(at.slice(0, 10))} ${fmtTime(at)}`;
const profitCls = (v?: number) => (v == null ? 'text-muted' : v >= 0 ? 'text-success' : 'text-danger');
const signed = (v: number) => `${v > 0 ? '+' : ''}${lak(v)}`;
const spOf = (t?: Pick<Trade, 'species'>) => t?.species ?? 'bo';
/** Màu nền xen kẽ cho các dòng cùng mã đơn (nền đặc để cột dính không bị lộ chữ phía sau). */
const GROUP_TINTS = ['bg-sky-50 dark:bg-sky-950', 'bg-amber-50 dark:bg-amber-950', 'bg-violet-50 dark:bg-violet-950', 'bg-emerald-50 dark:bg-emerald-950'];
const ROUTE_CLS = { di_luon: 'bg-amber-50 text-amber-800 dark:bg-amber-500/10 dark:text-amber-300', nuoi: 'bg-green-50 text-green-800 dark:bg-green-500/10 dark:text-green-300' };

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
  const [view, setView] = useState<'so' | 'don' | 'con' | 'nuoi'>('so');
  const [species, setSpecies] = useState<'all' | Species>('all');
  const goKg = tradeGoKg();
  const [period, setPeriod] = useState<Period>('all');
  const [from, setFrom] = useState(isoDate(addDays(TODAY, -30)));
  const [to, setTo] = useState(TODAY_ISO);
  const [q, setQ] = useState('');
  const [chart, setChartState] = useState(() => { try { return localStorage.getItem('trade.chart') !== '0'; } catch { return true; } });
  const setChart = (v: boolean) => { setChartState(v); try { localStorage.setItem('trade.chart', v ? '1' : '0'); } catch { /* bỏ qua */ } };
  const [edit, setEdit] = useState<Trade | 'ban' | null>(() => (sp.get('new') === 'ban' ? 'ban' : null));
  const [order, setOrder] = useState(() => sp.get('new') === 'mua');
  const [weigh, setWeigh] = useState<TradeLot | null>(null);
  const [goEdit, setGoEdit] = useState(false);
  const [openOrder, setOpenOrder] = useState<string | null>(null);
  const [del, setDel] = useState<Trade | null>(null);
  const noOf = (tag: string) => lots.find((l) => l.key === tagKey(tag))?.no;
  const closeEdit = () => { setEdit(null); setOrder(false); if (sp.has('new')) setSp({}, { replace: true }); };

  const lots = useMemo(() => tradeLots(s.trades), [s.trades]);
  const [d0, d1] = rangeOf(period, from, to);
  const spOk = (t?: Pick<Trade, 'species'>) => species === 'all' || spOf(t) === species;
  const inRange = (at?: string) => !!at && at.slice(0, 10) >= d0 && at.slice(0, 10) <= d1;
  const needle = q.trim().toLowerCase();
  const match = (...xs: (string | undefined)[]) => !needle || xs.some((x) => x?.toLowerCase().includes(needle));

  // STT = thứ tự dòng trong sổ (cũ → mới) như bảng tính.
  const rows = [...s.trades].sort((a, b) => (a.at < b.at ? -1 : a.at > b.at ? 1 : a.id < b.id ? -1 : 1)).map((t, i) => ({ t, stt: i + 1 }));
  const shownRows = rows.filter(({ t }) => spOk(t) && inRange(t.at) && match(t.tag, t.breed, t.party, t.phone, t.address, t.note, t.orderNo));
  const shownLots = lots.filter((l) => spOk(l) && (inRange(l.buy?.at) || inRange(l.sell?.at)) && match(l.tag, l.breed, l.buy?.party, l.sell?.party, l.buy?.orderNo));
  const orders = useMemo(() => tradeOrders(s.trades), [s.trades]);
  const shownOrders = orders.filter((o) => spOk(o.rows[0]) && inRange(o.at) && match(o.no, o.party, o.staff, ...o.rows.map((r) => r.breed)));

  // Tổng trong khoảng ngày đang chọn; "đang nuôi" luôn tính tới hiện tại.
  const tIn = s.trades.filter((t) => spOk(t) && inRange(t.at));
  const buys = tIn.filter((t) => t.kind === 'mua');
  const sells = tIn.filter((t) => t.kind === 'ban');
  const closed = lots.filter((l) => spOk(l) && l.profit != null && inRange(l.sell?.at));
  const holding = openTags(lots).filter(spOk);
  const nuoi = holding.filter((l) => routeOf(l, goKg) === 'nuoi');
  const total = (xs: Trade[]) => xs.reduce((a, t) => a + t.amountLAK, 0);
  const profit = closed.reduce((a, l) => a + (l.profit ?? 0), 0);

  // Tô màu các dòng cùng mã đơn (chỉ đơn có từ 2 dòng đang hiện).
  const tintOf = useMemo(() => {
    const cnt = new Map<string, number>();
    for (const { t } of shownRows) if (t.orderNo) cnt.set(t.orderNo, (cnt.get(t.orderNo) ?? 0) + 1);
    const idx = new Map<string, number>();
    for (const [k, n] of cnt) if (n > 1) idx.set(k, idx.size);
    return (t: Trade) => (t.orderNo && idx.has(t.orderNo) ? GROUP_TINTS[idx.get(t.orderNo)! % GROUP_TINTS.length] : undefined);
  }, [shownRows]);

  const exportExcel = () => {
    const meta = { by: me?.name ?? '', at: nowIso().replace('T', ' ') };
    const label = PERIODS.find((x) => x.value === period)!.label + (period === 'custom' ? ` ${from} → ${to}` : '');
    const xml = view === 'so'
      ? buildExcelXml('Sổ mua bán bò & trâu', label, {
        columns: [{ key: 'stt', label: 'STT', numeric: true }, { key: 'at', label: 'Ngày giờ' }, { key: 'kind', label: 'Loại' }, { key: 'no', label: 'Con số', numeric: true }, { key: 'order', label: 'Mã đơn' }, { key: 'sp', label: 'Loài' }, { key: 'breed', label: 'Loại' }, { key: 'sex', label: 'Giới tính' }, { key: 'mode', label: 'Hình thức' }, { key: 'kg', label: 'Cân (kg)', numeric: true }, { key: 'perKg', label: 'Giá/kg (₭)', numeric: true }, { key: 'lak', label: 'Số tiền (₭)', numeric: true }, { key: 'cost', label: 'Chi phí (₭)', numeric: true }, { key: 'costNote', label: 'Nội dung chi phí' }, { key: 'staff', label: 'Người đi mua/bán' }, { key: 'party', label: 'Chủ bò / khách' }, { key: 'phone', label: 'SĐT' }, { key: 'address', label: 'Địa chỉ' }, { key: 'note', label: 'Ghi chú' }],
        rows: shownRows.map(({ t, stt }) => ({ stt, at: t.at.replace('T', ' '), kind: KIND[t.kind].label, no: noOf(t.tag) ?? '', order: t.orderNo ?? '', sp: SPECIES_LABEL[spOf(t)], breed: t.breed, sex: t.sex ? SEX_LABEL[t.sex] : '', mode: PRICE_MODE_LABEL[t.priceMode ?? 'cash'], kg: t.weightKg, perKg: t.pricePerKg ?? '', lak: t.amountLAK, cost: costOf(t), costNote: (t.costs ?? []).map((c) => `${c.desc}: ${c.amountLAK}`).join('; '), staff: t.staff ?? '', party: t.party ?? '', phone: t.phone ?? '', address: t.address ?? '', note: t.note ?? '' })),
        summary: [['Mua (con)', buys.length], ['Tiền mua', total(buys)], ['Bán (con)', sells.length], ['Tiền bán', total(sells)], ['Lãi các con bán trong kỳ', profit]],
      }, meta)
      : buildExcelXml('Lãi lỗ theo con', label, {
        columns: [{ key: 'no', label: 'Con số', numeric: true }, { key: 'sp', label: 'Loài' }, { key: 'breed', label: 'Loại' }, { key: 'sex', label: 'Giới tính' }, { key: 'buyAt', label: 'Ngày mua' }, { key: 'buyKg', label: 'Cân mua', numeric: true }, { key: 'buy', label: 'Giá mua', numeric: true }, { key: 'sellAt', label: 'Ngày bán' }, { key: 'sellKg', label: 'Cân bán', numeric: true }, { key: 'sell', label: 'Giá bán', numeric: true }, { key: 'cost', label: 'Chi phí', numeric: true }, { key: 'profit', label: 'Lãi (₭)', numeric: true }, { key: 'status', label: 'Trạng thái' }],
        rows: shownLots.map((l) => ({ no: l.no, sp: SPECIES_LABEL[l.species], breed: l.breed, sex: l.sex ? SEX_LABEL[l.sex] : '', buyAt: l.buy?.at.replace('T', ' ') ?? '', buyKg: l.buy?.weightKg ?? '', buy: l.buy?.amountLAK ?? '', sellAt: l.sell?.at.replace('T', ' ') ?? '', sellKg: l.sell?.weightKg ?? '', sell: l.sell?.amountLAK ?? '', cost: l.cost, profit: l.profit ?? '', status: LOT_STATUS_LABEL[l.status] })),
        summary: [['Lãi các con bán trong kỳ', profit], ['Chưa bán (con)', holding.length]],
      }, meta);
    download(`so-mua-ban-${TODAY_ISO}.xls`, xml, 'application/vnd.ms-excel');
  };

  return (
    <Page title="Sổ mua bán bò & trâu" subtitle="Mua theo đơn hàng, bán ra — tự tính lãi từng con" back wide
      actions={s.trades.length ? <Button size="sm" variant="secondary" icon={FileSpreadsheet} onClick={exportExcel}>Excel</Button> : undefined}>
      {canEdit && (
        <div className="grid grid-cols-2 gap-2.5">
          <Button size="lg" icon={ArrowDownToLine} className="rounded-[25px]!" onClick={() => setOrder(true)}>Mua vào</Button>
          <Button size="lg" icon={ArrowUpFromLine} className="rounded-[25px]! bg-[#a8793f]! text-white! hover:bg-[#8f6533]!" onClick={() => setEdit('ban')}>Bán ra</Button>
        </div>
      )}

      {/* Lọc theo ngày — áp cho tổng và cả 2 bảng */}
      <div className="space-y-2">
        <div className="flex items-center gap-2">
          {/* Ít khi đổi → ô chọn nhỏ gọn cả điện thoại lẫn PC */}
          <Select label="Khoảng ngày" className="h-10! w-auto! pr-8 text-[15px]" value={period} onChange={(v) => setPeriod(v as Period)} options={PERIODS} />
          <Select label="Loài" className="h-10! w-auto! pr-8 text-[15px]" value={species} onChange={(v) => setSpecies(v as 'all' | Species)} options={[{ value: 'all', label: 'Bò + trâu' }, { value: 'bo', label: 'Bò' }, { value: 'trau', label: 'Trâu' }]} />
          <span className="flex-1" />
          {tIn.length > 0 && (
            <button type="button" aria-pressed={chart} onClick={() => setChart(!chart)} data-testid="toggle-chart"
              className={cn('inline-flex h-10 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-[12px] border px-3 text-[14px] font-semibold', chart ? 'border-brand-600 bg-brand-50 text-brand-700 dark:bg-brand-600/15 dark:text-brand-600' : 'border-line bg-surface text-ink-2')}>
              <ChartColumn className="size-4" /><span className="sr-only sm:not-sr-only">{chart ? 'Ẩn biểu đồ' : 'Biểu đồ'}</span>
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
        <Stat label="Chưa bán" value={`${holding.length}`} sub={`${holding.length - nuoi.length} đi luôn · ${nuoi.length} nuôi`} />
      </div>

      {tIn.length > 0 && chart && <TradeChart trades={tIn} lots={closed} />}

      <div className="flex flex-wrap items-center gap-2">
        <Segmented className="flex-1" value={view} onChange={setView} options={[{ value: 'so', label: 'Sổ ghi' }, { value: 'don', label: 'Đơn hàng' }, { value: 'con', label: 'Lãi lỗ' }, { value: 'nuoi', label: `Nuôi (${nuoi.length})` }]} />
        <Input className="w-full sm:w-64" prefixIcon={Search} value={q} onChange={(e) => setQ(e.target.value)} placeholder="Tìm giống, người, SĐT…" aria-label="Tìm" />
      </div>

      {!s.trades.length ? (
        <Card><EmptyState icon={FileSpreadsheet} title="Chưa có dòng nào" text="Bấm “Mua vào” khi nhập bò, “Bán ra” khi bán — app tự tính lãi từng con." /></Card>
      ) : view === 'so' ? (
        shownRows.length ? (
          <Grid min={880}>
            <thead><tr>{['STT', 'Ngày giờ', 'Mua/bán', 'Mã đơn', 'Loại', 'Giới tính', 'Cân (kg)', 'Số tiền (₭)', 'Chi phí (₭)', 'Chủ / khách', ''].map((h, i) => <Th key={h || i} num={i === 6 || i === 7 || i === 8} sticky={i === 0}>{h}</Th>)}</tr></thead>
            <tbody>
              {shownRows.map(({ t, stt }) => { const tint = tintOf(t); return (
                <tr key={t.id} onClick={canEdit ? () => setEdit(t) : undefined} className={cn('border-t border-line', tint, canEdit && 'cursor-pointer hover:brightness-[0.97]')} data-testid="trade-row">
                  <Td sticky className={cn('py-1.5 text-muted', tint)}><span className="flex items-center gap-2"><PhotoCell urls={t.photos ?? []} at={t.at} /><span className="num">{stt}</span></span></Td>
                  <Td>{when(t.at)}</Td>
                  <Td><span className={cn('rounded-md px-1.5 py-0.5 text-[13px] font-bold', KIND[t.kind].cls)}>{KIND[t.kind].label}</span></Td>
                  <Td className="text-[13px] text-muted">{t.orderNo ?? ''}</Td>
                  <Td>{t.breed}</Td>
                  <Td>{t.sex ? SEX_LABEL[t.sex] : ''}</Td>
                  <Td num>{t.weightKg ? num(t.weightKg, 1) : ''}</Td>
                  <Td num className="font-semibold" title={t.priceMode === 'can' && t.pricePerKg ? `Mua cân: ${num(t.weightKg, 1)} kg × ${num(t.pricePerKg)} ₭/kg` : undefined}>{num(t.amountLAK)}{t.priceMode === 'can' && <span className="ml-1 text-[11px] font-normal text-muted">cân</span>}</Td>
                  <Td num className="text-danger" title={(t.costs ?? []).map((c) => `${c.desc}: ${num(c.amountLAK)}`).join('\n')}>{costOf(t) ? num(costOf(t)) : ''}</Td>
                  <Td className="max-w-48 truncate">{t.party ?? ''}</Td>
                  <Td>{canEdit && <button type="button" aria-label={`Xoá dòng ${stt}`} onClick={(e) => { e.stopPropagation(); setDel(t); }} className="grid size-9 place-items-center rounded-[10px] text-muted hover:bg-red-50 hover:text-danger"><Trash2 className="size-4" /></button>}</Td>
                </tr>
              ); })}
            </tbody>
          </Grid>
        ) : <Card><EmptyState icon={Search} title="Không có dòng nào trong khoảng ngày này" /></Card>
      ) : view === 'don' ? (
        shownOrders.length ? <OrderList orders={shownOrders} onOpen={setOpenOrder} /> : <Card><EmptyState icon={Search} title="Không có đơn hàng nào trong khoảng ngày này" /></Card>
      ) : view === 'nuoi' ? (
        <FeedBoard lots={nuoi} goKg={goKg} canEdit={canEdit} canSet={canDo(p, 'trade', 'edit')} onWeigh={setWeigh} onSetGo={() => setGoEdit(true)} />
      ) : shownLots.length ? (
        <Grid min={860}>
          <thead><tr>{['Con', 'Loại', 'Giới tính', 'Ngày mua', 'Giá mua', 'Ngày bán', 'Giá bán', 'Chi phí', 'Lãi', 'Trạng thái'].map((h, i) => <Th key={h || i} num={[4, 6, 7, 8].includes(i)} sticky={i === 0}>{h}</Th>)}</tr></thead>
          <tbody>{shownLots.map((l) => <LotRow key={l.key} l={l} goKg={goKg} onOpen={canEdit ? setEdit : undefined} />)}</tbody>
        </Grid>
      ) : <Card><EmptyState icon={Search} title="Không có con nào trong khoảng ngày này" /></Card>}

      {edit && <TradeSheet key={typeof edit === 'string' ? edit : edit.id} init={edit} lots={lots} onClose={closeEdit} />}
      {order && <OrderSheet onClose={closeEdit} />}
      {openOrder && (() => { const o = orders.find((x) => (x.no || x.rows[0].id) === openOrder); return o ? <OrderDetail o={o} lots={lots} canEdit={canEdit} onEdit={(t) => { setOpenOrder(null); setEdit(t); }} onClose={() => setOpenOrder(null)} /> : null; })()}
      {weigh && <WeighSheet lot={weigh} onClose={() => setWeigh(null)} />}
      {goEdit && <GoKgSheet value={goKg} onClose={() => setGoEdit(false)} />}
      {del && (
        <ConfirmSheet open onClose={() => setDel(null)} mode="confirm" title={`Xoá dòng ${KIND[del.kind].label.toLowerCase()} con #${noOf(del.tag) ?? ''}?`} confirmLabel="Xoá" onConfirm={() => void s.run('trade.delete', { id: del.id }, { toast: 'Đã xoá' }).then(() => setDel(null))}>
          <p className="text-[15px] text-muted">{when(del.at)} · {del.breed} · {lak(del.amountLAK)}. Xoá rồi không khôi phục được.</p>
        </ConfirmSheet>
      )}
    </Page>
  );
}

/** Biểu đồ đường: số con mua / bán (hoặc tiền, lãi) theo ngày — hoặc theo tháng nếu khoảng dài. Cũ → mới từ trái sang phải; tự cuộn tới ngày mới nhất. */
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
  const data = [...map.values()].sort((a, b) => (a.k < b.k ? -1 : 1)).map((r) => ({ ...r, x: label(r.k) }));
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => { if (box.current) box.current.scrollLeft = box.current.scrollWidth; }, [data.length, mode]);
  const series = [{ key: 'mua', label: 'Mua', slot: 0 }, { key: 'ban', label: 'Bán', slot: 1 }, ...(mode === 'tien' ? [{ key: 'lai', label: 'Lãi', slot: 2 }] : [])];
  return (
    <ChartCard title={byMonth ? 'Theo tháng' : 'Theo ngày'} subtitle={mode === 'con' ? 'Số con mua / bán' : 'Tiền mua / bán / lãi (triệu ₭)'}
      action={<Segmented value={mode} onChange={setMode} options={[{ value: 'con', label: 'Số con' }, { value: 'tien', label: 'Tiền' }]} />}
      legend={<Legend items={series.map((x) => ({ label: x.label, color: t.series[x.slot] }))} />}
      rows={data} columns={[{ key: 'x', label: byMonth ? 'Tháng' : 'Ngày' }, ...series.map((x) => ({ key: x.key as 'mua', label: x.label, fmt: (v: unknown) => num(v as number, mode === 'con' ? 0 : 1) }))]}>
      {/* Nhiều ngày thì vuốt ngang sang trái để xem ngày cũ hơn */}
      <div ref={box} data-testid="trade-chart" className="-mx-1 overflow-x-auto px-1 pb-1">
        <div style={{ minWidth: data.length * 56 + 56 }}>
          <LineTrend curve="linear" yDomain={[0, 'auto']} data={data} xKey="x" series={series} height={220} unit={mode === 'con' ? 'con' : 'tr ₭'} digits={mode === 'con' ? 0 : 1} />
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
  return <td title={title || undefined} className={cn('whitespace-nowrap px-3 py-2.5 text-ink', n && 'num text-right', sticky && 'sticky left-0 z-10', sticky && !/\bbg-/.test(className ?? '') && 'bg-surface', className)}>{children}</td>;
}

function LotRow({ l, goKg, onOpen }: { l: TradeLot; goKg: number; onOpen?: (t: Trade) => void }) {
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
      <Td num className={cn('font-bold', profitCls(l.profit))}>{l.profit != null ? signed(l.profit).replace(' ₭', '') : ''}</Td>
      <Td className="text-[13px] text-muted">{l.status === 'dang_nuoi' ? <span className={cn('rounded-md px-1.5 py-0.5 font-bold', ROUTE_CLS[routeOf(l, goKg)])}>Chưa bán · {ROUTE_LABEL[routeOf(l, goKg)]}</span> : LOT_STATUS_LABEL[l.status]}</Td>
    </tr>
  );
}

// ===================== Form sửa một dòng / bán ra =====================
function TradeSheet({ init, lots, onClose }: { init: Trade | 'ban'; lots: TradeLot[]; onClose: () => void }) {
  const s = useApp();
  const old = typeof init === 'string' ? undefined : init;
  const kind: TradeKind = old?.kind ?? 'ban';
  const [at, setAt] = useState(old?.at ?? nowIso());
  const [tag, setTag] = useState(old?.tag ?? '');
  const [species, setSpecies] = useState<Species>(spOf(old));
  const [breed, setBreed] = useState(old?.breed ?? '');
  const [sex, setSex] = useState<'duc' | 'cai' | ''>(old?.sex ?? '');
  // Dòng thuộc lô (giá chia từ tiền cả lô) → sửa như cash, vẫn giữ nhãn cả lô.
  const [mode, setMode] = useState<PriceMode>(old?.priceMode === 'lo' ? 'cash' : old?.priceMode ?? 'cash');
  const [perKg, setPerKg] = useState(old?.pricePerKg ?? 0);
  const [kg, setKg] = useState(old?.weightKg ?? 0);
  const [cash, setCash] = useState(old?.amountLAK ?? 0);
  const amount = mode === 'can' ? Math.round(kg * perKg) : cash;
  const [party, setParty] = useState(old?.party ?? '');
  const [phone, setPhone] = useState(old?.phone ?? '');
  const [address, setAddress] = useState(old?.address ?? '');
  const [note, setNote] = useState(old?.note ?? '');
  const [staff, setStaff] = useState(old?.staff ?? '');
  const [pics, setPics] = useState<Photo[]>(() => (old?.photos ?? []).map((u, i) => ({ id: `${i}${u}`, url: u, label: 'Ảnh con', at: new Date(old!.at) })));
  const [cccd, setCccd] = useState(old?.cccd ?? '');
  const [location, setLocation] = useState(old?.location ?? '');
  const [partyPics, setPartyPics] = useState<Photo[]>(() => (old?.partyPhotos ?? []).map((u, i) => ({ id: `p${i}${u}`, url: u, label: 'Ảnh người bán', at: new Date(old!.at) })));
  const orderSize = old?.orderNo ? s.trades.filter((t) => t.kind === 'mua' && t.orderNo === old.orderNo).length : 1;
  const [del, setDel] = useState(false);
  const [costs, setCosts] = useState<{ desc: string; amount: number }[]>(() => (old?.costs ?? []).map((c) => ({ desc: c.desc, amount: c.amountLAK })));
  const costRows = costs.filter((c) => c.desc.trim() && c.amount > 0);
  const myCost = costRows.reduce((a, c) => a + c.amount, 0);
  const staffOpts = s.users.filter((u) => u.active && !u.deleted).map((u) => u.name);

  const open = openTags(lots);
  const buyOf = (k: string) => lots.find((l) => l.key === tagKey(k))?.buy;
  const bought = kind === 'ban' && tag ? buyOf(tag) : undefined;
  const shownNo = lots.find((l) => l.key === tagKey(tag))?.no;
  const needPhoto = kind === 'mua' && !pics.length;
  const ok = !!tag && breed.trim() && amount > 0 && !needPhoto && (kind !== 'mua' || !!sex) && /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(at);
  const submit = async () => {
    const r = await s.run('trade.save', {
      id: old?.id, kind, at, tag, breed: breed.trim(), sex: sex || undefined, species, priceMode: mode === 'cash' && old?.priceMode === 'lo' ? 'lo' : mode, pricePerKg: mode === 'can' ? perKg : undefined, orderNo: old?.orderNo,
      weightKg: kg, amountLAK: amount, party: party.trim(), phone: phone.trim(), address: address.trim(), cccd: cccd.trim(), location: location.trim(), partyPhotos: photoUrls(partyPics), note: note.trim(), staff: staff.trim(), photos: photoUrls(pics),
      costs: costRows.map((c) => ({ desc: c.desc.trim(), amountLAK: c.amount })),
    }, { toast: old ? 'Đã sửa ✓' : `Đã ghi bán con #${shownNo ?? ''} ✓` });
    if (r) onClose();
  };
  const pick = (l: TradeLot) => { setTag(l.tag); setBreed(l.breed); setSex(l.sex ?? ''); setSpecies(l.species); };
  const who = SPECIES_LABEL[species].toLowerCase();

  return (
    <>
      <Sheet open onClose={onClose} size="xl" title={old ? `Sửa dòng ${old.kind === 'mua' ? 'mua' : 'bán'} · con #${shownNo ?? ''}${old.orderNo ? ` · ${old.orderNo}` : ''}` : 'Bán ra'}
        footer={(
          <div className="flex items-center gap-2">
            {old && <Button variant="outline" icon={Trash2} className="text-danger" onClick={() => setDel(true)}>Xoá</Button>}
            <div className="num min-w-0 flex-1 px-1 leading-tight">
              <p className="truncate text-[19px] font-extrabold text-ink">{amount > 0 ? lak(amount) : '0 ₭'}</p>
              {myCost > 0 && <p className="truncate text-[13px] font-bold text-danger">+ chi phí {lak(myCost)}</p>}
            </div>
            <Button size="lg" className="shrink-0 px-8" disabled={!ok} onClick={() => void submit()}>LƯU</Button>
          </div>
        )}>
        <div className="space-y-3 pt-1" data-compact>
          {kind === 'ban' && !old && (
            <Field label="Chọn con bán" required>
              {open.length > 6 ? (
                // Nhiều con → ô chọn (có số, loại, ngày mua, cân, giá để nhận ra)
                <Select label="Chọn con bán" value={lots.find((l) => l.key === tagKey(tag))?.key ?? ''} onChange={(k) => { const l = open.find((x) => x.key === k); if (l) pick(l); }}
                  options={[{ value: '', label: `— Chọn trong ${open.length} con chưa bán —` }, ...open.map((l) => ({ value: l.key, label: `#${l.no} · ${l.breed} · mua ${fmtDM(l.buy!.at.slice(0, 10))}${l.buy!.weightKg ? ` · ${num(l.buy!.weightKg)} kg` : ''} · ${lakShort(l.buy!.amountLAK)}` }))]} />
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
              ) : <p className="text-[14px] text-muted">Không còn con nào chưa bán trong sổ.</p>}
            </Field>
          )}

          {/* Khung người bán (dòng mua) / khách mua (dòng bán) */}
          <section className="space-y-2.5 rounded-[16px] border-2 border-brand-600/30 bg-brand-50/40 p-3 dark:bg-brand-600/5" data-testid="seller-box">
            <div className="flex items-center justify-between gap-2">
              <p className="text-[15px] font-bold text-brand-700 dark:text-brand-600">{kind === 'mua' ? 'Người bán' : 'Khách mua'}</p>
              {kind === 'mua' && orderSize > 1 && <span className="text-[12px] text-muted">Sửa ở đây áp dụng cho cả {orderSize} con trong đơn</span>}
            </div>
            <div className="grid grid-cols-2 gap-2.5 md:grid-cols-4">
              <Field label="Tên" className="col-span-2 md:col-span-1"><Input aria-label={kind === 'mua' ? 'Tên chủ bò' : 'Tên khách mua'} value={party} onChange={(e) => setParty(e.target.value)} /></Field>
              <Field label="SĐT"><Input aria-label="SĐT" type="tel" inputMode="tel" value={phone} onChange={(e) => setPhone(e.target.value)} /></Field>
              <Field label="CCCD"><Input aria-label="CCCD" inputMode="numeric" value={cccd} onChange={(e) => setCccd(e.target.value.slice(0, 20))} /></Field>
              <Field label="Ngày giờ" className="col-span-2 md:col-span-1"><Input type="datetime-local" aria-label="Ngày giờ" value={at} onChange={(e) => setAt(e.target.value)} /></Field>
              <Field label="Địa chỉ" className="col-span-2"><Input aria-label="Địa chỉ" value={address} onChange={(e) => setAddress(e.target.value)} /></Field>
              <LocationField value={location} onChange={setLocation} className="col-span-2" />
              <Field label={kind === 'mua' ? 'Người đi mua' : 'Người đi bán'}><StaffSelect value={staff} onChange={setStaff} options={staffOpts} /></Field>
              <Field label="Ghi chú" className="md:col-span-3"><Input aria-label="Ghi chú" value={note} onChange={(e) => setNote(e.target.value)} placeholder="Vd: hơi gầy, sừng gãy" /></Field>
            </div>
            <PhotoPicker photos={partyPics} onChange={setPartyPics} max={6} label={kind === 'mua' ? 'Ảnh người bán / giấy tờ' : 'Ảnh khách mua / giấy tờ'} />
          </section>

          <div className="flex flex-wrap gap-2">
            {old && <Segmented value={species} onChange={(v) => { setSpecies(v); setBreed(''); }} options={[{ value: 'bo' as const, label: 'Bò' }, { value: 'trau' as const, label: 'Trâu' }]} />}
            <Segmented value={mode} onChange={setMode} options={[{ value: 'can' as const, label: kind === 'mua' ? 'Mua cân' : 'Bán cân' }, { value: 'cash' as const, label: kind === 'mua' ? 'Mua cap' : 'Bán cap' }]} />
          </div>

          <div className="space-y-2 rounded-[14px] border border-line bg-surface-2/50 p-2.5">
            <p className="text-[16px] font-extrabold">Con #{shownNo ?? ''}{amount > 0 && <span className="num ml-2 text-[15px] font-extrabold text-brand-700 dark:text-brand-600" data-testid="amount-line">{lak(amount)}</span>}</p>
            <div className={cn('grid grid-cols-2 gap-2.5', old ? 'md:grid-cols-[1.3fr_auto_1fr_1fr]' : 'md:grid-cols-2')}>
              {old && <Field label="Loại" required><BreedSelect species={species} value={breed} onChange={setBreed} label="Giống" /></Field>}
              {old && <Field label="Giới tính" required><Segmented value={sex} onChange={(v) => setSex(v)} options={[{ value: 'duc' as const, label: 'Đực' }, { value: 'cai' as const, label: 'Cái' }]} /></Field>}
              <Field label="Cân" required={mode === 'can'}><NumInput value={kg} onChange={setKg} suffix="kg" label="Cân" /></Field>
              {mode === 'can'
                ? <Field label="Giá mỗi kg" required><MoneyInput value={perKg} onChange={setPerKg} label="Giá mỗi kg" /></Field>
                : <Field label="Số tiền" required><MoneyInput value={cash} onChange={setCash} label="Số tiền" /></Field>}
            </div>
            <PhotoPicker photos={pics} onChange={setPics} max={8} label={`Ảnh con ${who}`} required={kind === 'mua'} />
            {needPhoto && <p className="text-[13px] font-semibold text-danger">Bắt buộc chụp ảnh con {who}</p>}
          </div>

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

          <CostsEditor kind={kind} costs={costs} onChange={setCosts} />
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

/** Ô chọn loại theo loài, có "Khác…" để gõ. */
function BreedSelect({ species, value, onChange, label }: { species: Species; value: string; onChange: (v: string) => void; label: string }) {
  const opts = BREEDS_BY[species];
  const [other, setOther] = useState(!!value && !opts.includes(value));
  return (
    <>
      <Select label={label} value={other ? '__other' : value} onChange={(v) => { if (v === '__other') { setOther(true); onChange(''); } else { setOther(false); onChange(v); } }}
        options={[...(value || other ? [] : [{ value: '', label: '— Chọn loại —' }]), ...opts.map((b) => ({ value: b, label: b })), { value: '__other', label: 'Khác…' }]} />
      {other && <Input className="mt-2" aria-label={`${label} khác`} value={value} onChange={(e) => onChange(e.target.value)} placeholder="Nhập loại khác" autoFocus />}
    </>
  );
}

// ===================== Đơn hàng mua: một chuyến, một nhà, nhiều con =====================
interface Animal { key: number; breed: string; sex: 'duc' | 'cai' | ''; kg: number; perKg: number; cash: number; pics: Photo[] }
let animalSeq = 0;
const newAnimal = (breed = '', perKg = 0): Animal => ({ key: ++animalSeq, breed, sex: '', kg: 0, perKg, cash: 0, pics: [] });
const MODE_OPTS = [{ value: 'can' as const, label: 'Mua cân' }, { value: 'cash' as const, label: 'Mua cap' }];

function OrderSheet({ onClose }: { onClose: () => void }) {
  const s = useApp();
  const [at, setAt] = useState(nowIso());
  const [species, setSpecies] = useState<Species>('bo');
  const [mode, setMode] = useState<'can' | 'cash'>('can');
  const [staff, setStaff] = useState('');
  const [party, setParty] = useState('');
  const [phone, setPhone] = useState('');
  const [cccd, setCccd] = useState('');
  const [address, setAddress] = useState('');
  const [location, setLocation] = useState('');
  const [partyPics, setPartyPics] = useState<Photo[]>([]);
  const [note, setNote] = useState('');
  const [costs, setCosts] = useState<{ desc: string; amount: number }[]>([]);
  const [list, setList] = useState<Animal[]>(() => [newAnimal()]);
  // 1 con = mua lẻ (ML-…), từ 2 con = đơn hàng (DH-…)
  const orderNo = nextOrderNo(s.trades, at.slice(0, 10), list.length > 1 ? 'DH' : 'ML');
  const staffOpts = s.users.filter((u) => u.active && !u.deleted).map((u) => u.name);
  // Đi mua: trả giá từng con, tổng đơn = cộng các con.
  const amountOf = (a: Animal) => (mode === 'can' ? Math.round(a.kg * a.perKg) : a.cash);
  const set = (k: number, patch: Partial<Animal>) => setList((xs) => xs.map((a) => (a.key === k ? { ...a, ...patch } : a)));
  const costRows = costs.filter((c) => c.desc.trim() && c.amount > 0);
  const cost = costRows.reduce((a, c) => a + c.amount, 0);
  const total = list.reduce((a, x) => a + amountOf(x), 0);
  const duc = list.filter((a) => a.sex === 'duc').length;
  const cai = list.filter((a) => a.sex === 'cai').length;
  const kg = list.reduce((a, x) => a + x.kg, 0);
  const bad = list.map((a) => [
    !a.breed.trim() && 'loại', !a.sex && 'giới tính',
    mode === 'can' && !(a.kg > 0) && 'cân', mode === 'can' && !(a.perKg > 0) && 'giá/kg', mode === 'cash' && !(a.cash > 0) && 'số tiền',
    !a.pics.length && 'ảnh',
  ].filter(Boolean).join(', '));
  const ok = bad.every((b) => !b) && /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(at);
  const submit = async () => {
    const r = await s.run('trade.order', {
      orderNo, at, species, priceMode: mode, party: party.trim(), phone: phone.trim(), cccd: cccd.trim(), address: address.trim(), location: location.trim(),
      partyPhotos: photoUrls(partyPics), staff: staff.trim(), note: note.trim(),
      costs: costRows.map((c) => ({ desc: c.desc.trim(), amountLAK: c.amount })),
      animals: list.map((a) => ({ breed: a.breed.trim(), sex: a.sex as 'duc' | 'cai', weightKg: a.kg, pricePerKg: mode === 'can' ? a.perKg : undefined, amountLAK: amountOf(a), photos: photoUrls(a.pics) })),
    }, { toast: `Đã ghi ${orderNo}: ${list.length} con ✓` });
    if (r) onClose();
  };
  const who = SPECIES_LABEL[species].toLowerCase();

  return (
    <Sheet open onClose={onClose} size="xl" title={`Mua vào · ${orderNo}`}
      footer={(
        <div className="flex items-center gap-3">
          <div className="num min-w-0 flex-1 leading-tight" data-testid="order-total">
            <p className="truncate text-[19px] font-extrabold text-ink">{lak(total)}</p>
            <p className="truncate text-[13px] font-bold text-ink">{list.length} con · {duc} đực · {cai} cái{kg ? ` · ${num(kg, 1)} kg` : ''}{cost ? ` · chi phí ${lakShort(cost)}` : ''}</p>
          </div>
          <Button size="lg" className="shrink-0" disabled={!ok} onClick={() => void submit()}>LƯU ({list.length} con)</Button>
        </div>
      )}>
      <div className="space-y-3 pt-1" data-compact>
        {/* Khung người bán — nhập một lần cho cả đơn */}
        <section className="space-y-2.5 rounded-[16px] border-2 border-brand-600/30 bg-brand-50/40 p-3 dark:bg-brand-600/5" data-testid="seller-box">
          <div className="flex items-center justify-between gap-2">
            <p className="text-[15px] font-bold text-brand-700 dark:text-brand-600">Người bán</p>
            <span className="num rounded-full bg-brand-600 px-3 py-0.5 text-[18px] font-extrabold text-white" data-testid="seller-count">Mua {list.length} con</span>
          </div>
          <div className="grid grid-cols-2 gap-2.5 md:grid-cols-4">
            <Field label="Tên" className="col-span-2 md:col-span-1"><Input aria-label="Tên chủ bò" value={party} onChange={(e) => setParty(e.target.value)} placeholder="Tên người bán" /></Field>
            <Field label="SĐT"><Input aria-label="SĐT" type="tel" inputMode="tel" value={phone} onChange={(e) => setPhone(e.target.value)} /></Field>
            <Field label="CCCD"><Input aria-label="CCCD" inputMode="numeric" value={cccd} onChange={(e) => setCccd(e.target.value.slice(0, 20))} /></Field>
            <Field label="Ngày giờ" className="col-span-2 md:col-span-1"><Input type="datetime-local" aria-label="Ngày giờ" value={at} onChange={(e) => setAt(e.target.value)} /></Field>
            <Field label="Địa chỉ" className="col-span-2"><Input aria-label="Địa chỉ" value={address} onChange={(e) => setAddress(e.target.value)} /></Field>
            <LocationField value={location} onChange={setLocation} className="col-span-2" />
            <Field label="Người đi mua"><StaffSelect value={staff} onChange={setStaff} options={staffOpts} /></Field>
            <Field label="Ghi chú" className="md:col-span-3"><Input aria-label="Ghi chú" value={note} onChange={(e) => setNote(e.target.value)} /></Field>
          </div>
          <PhotoPicker photos={partyPics} onChange={setPartyPics} max={6} label="Ảnh người bán / giấy tờ" />
        </section>

        <div className="flex flex-wrap gap-2">
          <Segmented value={species} onChange={(v) => { setSpecies(v); setList((xs) => xs.map((a) => ({ ...a, breed: '' }))); }} options={[{ value: 'bo' as const, label: 'Bò' }, { value: 'trau' as const, label: 'Trâu' }]} />
          <Segmented value={mode} onChange={setMode} options={MODE_OPTS} />
        </div>

        <div className="space-y-3" data-testid="order-animals">
          {list.map((a, i) => (
            <div key={a.key} className="space-y-2 rounded-[14px] border border-line bg-surface-2/50 p-2.5" data-testid="order-animal">
              <div className="flex items-center justify-between gap-2">
                <p className="text-[16px] font-extrabold">Con {i + 1}{amountOf(a) > 0 && <span className="num ml-2 text-[15px] font-extrabold text-brand-700 dark:text-brand-600">{lak(amountOf(a))}</span>}</p>
                {list.length > 1 && <button type="button" aria-label={`Bỏ con ${i + 1}`} onClick={() => setList((xs) => xs.filter((x) => x.key !== a.key))} className="grid size-9 place-items-center rounded-[10px] text-muted hover:bg-red-50 hover:text-danger"><Trash2 className="size-4" /></button>}
              </div>
              <div className="grid grid-cols-2 gap-2.5 md:grid-cols-[1.3fr_auto_1fr_1fr]">
                <Field label="Loại" required><BreedSelect key={species} species={species} value={a.breed} onChange={(v) => set(a.key, { breed: v })} label={`Loại con ${i + 1}`} /></Field>
                <Field label="Giới tính" required><Segmented value={a.sex} onChange={(v) => set(a.key, { sex: v })} options={[{ value: 'duc' as const, label: 'Đực' }, { value: 'cai' as const, label: 'Cái' }]} /></Field>
                <Field label="Cân" required={mode === 'can'}><NumInput value={a.kg} onChange={(v) => set(a.key, { kg: v })} suffix="kg" label={`Cân con ${i + 1}`} /></Field>
                {mode === 'can'
                  ? <Field label="Giá mỗi kg" required><MoneyInput value={a.perKg} onChange={(v) => set(a.key, { perKg: v })} label={`Giá mỗi kg con ${i + 1}`} /></Field>
                  : <Field label="Số tiền" required><MoneyInput value={a.cash} onChange={(v) => set(a.key, { cash: v })} label={`Số tiền con ${i + 1}`} /></Field>}
              </div>
              <PhotoPicker photos={a.pics} onChange={(p) => set(a.key, { pics: p })} max={4} label={`Ảnh con ${i + 1}`} required />
              {bad[i] && <p className="text-[13px] font-semibold text-danger">Còn thiếu: {bad[i]}</p>}
            </div>
          ))}
          <Button icon={Plus} className="h-11! w-full font-bold" onClick={() => setList((xs) => [...xs, newAnimal(xs[xs.length - 1]?.breed, xs[xs.length - 1]?.perKg)])}>Thêm con {who}</Button>
        </div>

        <CostsEditor kind="mua" costs={costs} onChange={setCosts} hint={list.length > 1 ? `Chi phí cả chuyến — chia đều ${list.length} con` : undefined} />
      </div>
    </Sheet>
  );
}

/** Định vị người bán: tự lấy vị trí hiện tại, hoặc dán link Google Maps. */
function LocationField({ value, onChange, className }: { value: string; onChange: (v: string) => void; className?: string }) {
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const locate = () => {
    if (!navigator.geolocation) { setErr('Máy không hỗ trợ định vị'); return; }
    setBusy(true); setErr('');
    const ok = (p: GeolocationPosition) => { setBusy(false); onChange(`${p.coords.latitude.toFixed(6)},${p.coords.longitude.toFixed(6)}`); };
    const fail = (e: GeolocationPositionError) => {
      setBusy(false);
      setErr(e.code === 1 ? 'Chưa cho phép vị trí — bật quyền Vị trí cho trình duyệt rồi thử lại'
        : e.code === 3 ? 'Hết thời gian chờ — ra chỗ thoáng hoặc dán link Google Maps'
          : 'Máy chưa bật Định vị (GPS / Dịch vụ vị trí) — bật lên rồi thử lại, hoặc dán link Google Maps');
    };
    // Thử GPS chính xác trước; không được thì lấy vị trí thường (Wi-Fi / mạng), chấp nhận vị trí gần đây.
    navigator.geolocation.getCurrentPosition(ok, (e) => {
      if (e.code === 1) return fail(e);
      navigator.geolocation.getCurrentPosition(ok, fail, { enableHighAccuracy: false, timeout: 20000, maximumAge: 600000 });
    }, { enableHighAccuracy: true, timeout: 10000, maximumAge: 60000 });
  };
  const href = mapHref(value);
  return (
    <Field label="Định vị" className={className}>
      <div className="flex gap-2">
        <Input aria-label="Định vị" value={value} onChange={(e) => onChange(e.target.value)} placeholder="Dán link Google Maps hoặc bấm Lấy vị trí" />
        <Button variant="outline" icon={MapPin} className="shrink-0" disabled={busy} onClick={locate}>{busy ? 'Đang lấy…' : 'Lấy vị trí'}</Button>
      </div>
      <div className="flex flex-wrap gap-x-3 text-[12px]">
        {href && <a href={href} target="_blank" rel="noreferrer" className="font-semibold text-brand-700 underline dark:text-brand-600">Xem trên Google Maps</a>}
        <a href="https://www.google.com/maps" target="_blank" rel="noreferrer" className="text-muted underline">Mở Google Maps để chọn</a>
        {err && <span className="w-full text-danger">{err}</span>}
      </div>
    </Field>
  );
}
/** "lat,lng" → link Google Maps; link sẵn thì giữ nguyên. */
const mapHref = (v?: string) => {
  const x = v?.trim();
  if (!x) return undefined;
  if (/^-?\d+(\.\d+)?\s*,\s*-?\d+(\.\d+)?$/.test(x)) return `https://www.google.com/maps?q=${x.replace(/\s+/g, '')}`;
  return /^https:\/\/(www\.)?(google\.[a-z.]+\/maps|maps\.google\.[a-z.]+|maps\.app\.goo\.gl|goo\.gl\/maps)/i.test(x) ? x : undefined;
};

/** Đơn hàng: thẻ gọn (mã, ngày, người bán, số con, tổng tiền) — bấm để xem chi tiết. */
function OrderList({ orders, onOpen }: { orders: TradeOrder[]; onOpen: (key: string) => void }) {
  return (
    <div className="overflow-hidden rounded-[14px] border border-line bg-surface shadow-card">
      {orders.map((o, i) => (
        <button key={o.no || o.rows[0].id} type="button" onClick={() => onOpen(o.no || o.rows[0].id)} data-testid="order-card"
          className={cn('flex w-full items-center gap-3 px-3 py-2.5 text-left hover:bg-surface-2', i > 0 && 'border-t border-line')}>
          <PhotoCell urls={o.rows.flatMap((r) => r.photos?.slice(0, 1) ?? [])} at={o.at} plain />
          <div className="min-w-0 flex-1">
            <p className="truncate text-[15px] font-bold">{o.no || 'Mua lẻ'} <span className="font-normal text-muted">· {fmtDM(o.at.slice(0, 10))}{o.party ? ` · ${o.party}` : ''}</span></p>
            <p className="num truncate text-[13px] text-ink-2">{o.rows.length} con · {o.duc} đực · {o.cai} cái{o.kg ? ` · ${num(o.kg)} kg` : ''}</p>
          </div>
          <p className="num shrink-0 whitespace-nowrap text-[15px] font-bold">{lakShort(o.total)}</p>
        </button>
      ))}
    </div>
  );
}

function OrderDetail({ o, lots, canEdit, onEdit, onClose }: { o: TradeOrder; lots: TradeLot[]; canEdit: boolean; onEdit: (t: Trade) => void; onClose: () => void }) {
  const first = o.rows[0];
  const costs = new Map<string, number>();
  for (const r of o.rows) for (const c of r.costs ?? []) { const k = c.desc.replace(/ \(chia \d+ con\)$/, ''); costs.set(k, (costs.get(k) ?? 0) + c.amountLAK); }
  const lotOf = (t: Trade) => lots.find((l) => l.key === tagKey(t.tag));
  const info: [string, string | undefined][] = [
    ['Ngày giờ', when(o.at)], ['Loài', SPECIES_LABEL[spOf(first)]], ['Hình thức', PRICE_MODE_LABEL[first.priceMode ?? 'cash']],
    ['Người bán', o.party], ['SĐT', first.phone], ['CCCD', first.cccd], ['Địa chỉ', first.address], ['Người đi mua', o.staff], ['Ghi chú', first.note],
  ];
  return (
    <Sheet open onClose={onClose} size="lg" title={o.no || 'Mua lẻ'}>
      <div className="space-y-4 pt-1" data-testid="order-detail">
        <div className="grid grid-cols-3 divide-x divide-line rounded-[12px] border border-line text-center">
          <div className="p-2"><p className="text-[12px] text-muted">Tiền mua</p><p className="num text-[16px] font-bold">{lakShort(o.total)}</p></div>
          <div className="p-2"><p className="text-[12px] text-muted">Số con</p><p className="num text-[16px] font-bold">{o.rows.length}</p><p className="text-[11px] text-muted">{o.duc} đực · {o.cai} cái</p></div>
          <div className="p-2"><p className="text-[12px] text-muted">Chi phí</p><p className="num text-[16px] font-bold text-danger">{o.cost ? lakShort(o.cost) : '0'}</p></div>
        </div>
        <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-1 text-[14px]">
          {info.filter(([, v]) => v).map(([k, v]) => <Fragment key={k}><dt className="text-muted">{k}</dt><dd className="font-medium">{v}</dd></Fragment>)}
          {first.location && <><dt className="text-muted">Định vị</dt><dd>{mapHref(first.location) ? <a href={mapHref(first.location)} target="_blank" rel="noreferrer" className="font-semibold text-brand-700 underline dark:text-brand-600">Xem bản đồ</a> : first.location}</dd></>}
          {!!first.partyPhotos?.length && <><dt className="text-muted">Ảnh người bán</dt><dd><PhotoCell urls={first.partyPhotos} at={o.at} small /></dd></>}
          {[...costs].map(([k, v]) => <Fragment key={`c${k}`}><dt className="text-muted">{k}</dt><dd className="num font-medium text-danger">{lak(v)}</dd></Fragment>)}
        </dl>
        <div className="overflow-hidden rounded-[12px] border border-line">
          {o.rows.map((r, i) => {
            const l = lotOf(r);
            return (
              <button key={r.id} type="button" disabled={!canEdit} onClick={() => onEdit(r)} className={cn('flex w-full items-center gap-3 px-3 py-2 text-left enabled:hover:bg-surface-2', i > 0 && 'border-t border-line')}>
                <PhotoCell urls={r.photos ?? []} at={r.at} plain />
                <div className="min-w-0 flex-1">
                  <p className="truncate text-[15px] font-semibold">#{l?.no ?? ''} {r.breed}{r.sex ? ` · ${SEX_LABEL[r.sex]}` : ''}</p>
                  <p className="num truncate text-[13px] text-muted">{r.weightKg ? `${num(r.weightKg, 1)} kg` : 'chưa cân'}{r.priceMode === 'can' && r.pricePerKg ? ` × ${num(r.pricePerKg)}` : ''}{l ? ` · ${l.status === 'da_ban' ? `đã bán ${l.profit != null ? `(lãi ${lakShort(l.profit)})` : ''}` : 'chưa bán'}` : ''}</p>
                </div>
                <p className="num shrink-0 text-[15px] font-bold">{num(r.amountLAK)}</p>
              </button>
            );
          })}
        </div>
      </div>
    </Sheet>
  );
}

// ===================== Nuôi: con nhẹ hơn mức cân → nuôi, theo dõi ngày & tăng kg =====================
function FeedBoard({ lots, goKg, canEdit, canSet, onWeigh, onSetGo }: { lots: TradeLot[]; goKg: number; canEdit: boolean; canSet: boolean; onWeigh: (l: TradeLot) => void; onSetGo: () => void }) {
  const rows = lots.map((l) => ({ l, f: feedingOf(l, TODAY_ISO) })).sort((a, b) => b.f.days - a.f.days);
  const withGain = rows.filter((r) => r.f.perDay != null);
  const avg = withGain.length ? withGain.reduce((a, r) => a + r.f.perDay!, 0) / withGain.length : undefined;
  return (
    <div className="space-y-3" data-testid="feed-board">
      <div className="flex flex-wrap items-center gap-2 rounded-[12px] border border-line bg-surface p-3 text-[14px]">
        <Scale className="size-4 text-brand-700" />
        <span>Mua về <b>≥ {num(goKg)} kg</b> → ưu tiên <b>đi luôn</b>; nhẹ hơn → <b>nuôi</b>.</span>
        {canSet && <button type="button" onClick={onSetGo} className="inline-flex items-center gap-1 font-semibold text-brand-700 dark:text-brand-600"><Pencil className="size-3.5" />Đổi mức</button>}
        <span className="flex-1" />
        <span className="num text-muted">{rows.length} con đang nuôi{avg != null ? ` · TB ${num(avg, 2)} kg/ngày` : ''}</span>
      </div>
      {rows.length ? (
        <Grid min={760}>
          <thead><tr>{['Con', 'Loại', 'Ngày mua', 'Cân mua', 'Cân gần nhất', 'Số ngày', 'Tăng', 'kg/ngày'].map((h, i) => <Th key={h} num={i >= 3} sticky={i === 0}>{h}</Th>)}</tr></thead>
          <tbody>
            {rows.map(({ l, f }) => (
              <tr key={l.key} onClick={canEdit ? () => onWeigh(l) : undefined} className={cn('border-t border-line', canEdit && 'cursor-pointer hover:bg-surface-2')} data-testid="feed-row">
                <Td sticky className="py-1.5 font-semibold text-muted">
                  <span className="flex items-center gap-2">
                    <PhotoCell urls={l.buy?.photos ?? []} at={l.buy!.at} /><span>#{l.no}</span>
                    {canEdit && <button type="button" aria-label="Cân lại" title="Cân lại" onClick={(e) => { e.stopPropagation(); onWeigh(l); }} className="grid size-9 place-items-center rounded-[10px] border border-line text-brand-700 hover:bg-brand-50 dark:text-brand-600"><Scale className="size-4" /></button>}
                  </span>
                </Td>
                <Td>{l.breed}{l.sex ? ` · ${SEX_LABEL[l.sex]}` : ''}</Td>
                <Td>{fmtDM(l.buy!.at.slice(0, 10))}</Td>
                <Td num>{l.buy!.weightKg ? `${num(l.buy!.weightKg, 1)} kg` : ''}</Td>
                <Td num>{f.last ? <>{num(f.last.kg, 1)} kg <span className="text-[12px] text-muted">{fmtDM(f.last.at.slice(0, 10))}</span></> : <span className="text-muted">chưa cân lại</span>}</Td>
                <Td num>{f.days} ngày</Td>
                <Td num className={cn('font-bold', f.gain == null ? 'text-muted' : f.gain >= 0 ? 'text-success' : 'text-danger')}>{f.gain != null ? `${f.gain > 0 ? '+' : ''}${num(f.gain, 1)} kg` : ''}</Td>
                <Td num>{f.perDay != null ? num(f.perDay, 2) : ''}</Td>
              </tr>
            ))}
          </tbody>
        </Grid>
      ) : <Card><EmptyState icon={Scale} title="Không có con nào đang nuôi" text={`Con mua về nhẹ hơn ${num(goKg)} kg sẽ hiện ở đây để theo dõi tăng cân.`} /></Card>}
    </div>
  );
}

function WeighSheet({ lot, onClose }: { lot: TradeLot; onClose: () => void }) {
  const s = useApp();
  const [at, setAt] = useState(nowIso());
  const [kg, setKg] = useState(0);
  const f = feedingOf(lot, TODAY_ISO);
  const base = f.last?.kg ?? lot.buy!.weightKg;
  return (
    <Sheet open onClose={onClose} title={`Cân lại con #${lot.no} · ${lot.breed}`}
      footer={<Button size="lg" className="w-full" disabled={!(kg > 0)} onClick={() => void s.run('trade.weigh', { id: lot.buy!.id, at, kg }, { toast: 'Đã ghi cân ✓' }).then((r) => { if (r) onClose(); })}>LƯU</Button>}>
      <div className="space-y-3 pt-2">
        <p className="num text-[14px] text-muted">Mua {fmtDM(lot.buy!.at.slice(0, 10))}: {num(lot.buy!.weightKg, 1)} kg{f.last ? ` · lần cân gần nhất ${num(f.last.kg, 1)} kg (${fmtDM(f.last.at.slice(0, 10))})` : ''}</p>
        <div className="grid grid-cols-2 gap-3">
          <Field label="Cân" required><NumInput value={kg} onChange={setKg} suffix="kg" label="Cân hiện tại" /></Field>
          <Field label="Ngày giờ"><Input type="datetime-local" value={at} onChange={(e) => setAt(e.target.value)} /></Field>
        </div>
        {kg > 0 && base > 0 && <p className={cn('num text-[15px] font-bold', kg >= base ? 'text-success' : 'text-danger')}>{kg >= base ? '+' : ''}{num(kg - base, 1)} kg so với lần trước</p>}
      </div>
    </Sheet>
  );
}

function GoKgSheet({ value, onClose }: { value: number; onClose: () => void }) {
  const s = useApp();
  const [kg, setKg] = useState(value);
  return (
    <Sheet open onClose={onClose} title="Mức cân đi luôn"
      footer={<Button size="lg" className="w-full" disabled={!(kg > 0)} onClick={() => void s.run('settings.save', { key: 'trade', value: { goKg: kg } }, { toast: 'Đã lưu ✓' }).then((r) => { if (r) onClose(); })}>LƯU</Button>}>
      <div className="space-y-3 pt-2">
        <p className="text-[14px] text-muted">Con mua về nặng từ mức này trở lên → ưu tiên bán đi luôn. Nhẹ hơn → đưa vào nuôi.</p>
        <Field label="Mức cân"><NumInput value={kg} onChange={setKg} suffix="kg" label="Mức cân đi luôn" /></Field>
      </div>
    </Sheet>
  );
}

// ===================== Chi phí phát sinh (phí đi mua, xăng dầu, xe chở…) =====================
const COST_PRESETS = ['Phí đi mua', 'Xăng dầu', 'Xe chở', 'Phí cân', 'Ăn uống'];

function CostsEditor({ kind, costs, onChange, hint }: { kind: TradeKind; costs: { desc: string; amount: number }[]; onChange: (c: { desc: string; amount: number }[]) => void; hint?: string }) {
  const set = (i: number, patch: Partial<{ desc: string; amount: number }>) => onChange(costs.map((c, j) => (j === i ? { ...c, ...patch } : c)));
  const total = costs.reduce((a, c) => a + (c.amount > 0 ? c.amount : 0), 0);
  return (
    <div className="space-y-2 rounded-[14px] border border-line p-3" data-testid="costs">
      <div className="flex items-center justify-between gap-2">
        <p className="text-[14px] font-semibold text-ink-2">{hint ?? `Chi phí phát sinh lúc ${kind === 'mua' ? 'mua' : 'bán'}`}</p>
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
function PhotoCell({ urls, at, small, plain }: { urls: string[]; at: string; small?: boolean; plain?: boolean }) {
  // plain: chỉ hiện ảnh (dùng bên trong một nút khác — không lồng nút trong nút)
  if (plain && urls.length) return <span aria-hidden className="relative size-11 shrink-0 overflow-hidden rounded-[10px] bg-surface-2 ring-1 ring-line"><img src={urls[0]} alt="" loading="lazy" className="size-full object-cover" />{urls.length > 1 && <span className="absolute right-0 bottom-0 rounded-tl-md bg-black/60 px-1 text-[10px] font-bold text-white">+{urls.length - 1}</span>}</span>;
  if (!urls.length) return <span aria-hidden className={cn('grid shrink-0 place-items-center rounded-[10px] bg-surface-2 text-muted/50', small ? 'size-8' : 'size-11')}><Camera className="size-4" /></span>;
  return <PhotoThumb urls={urls} at={at} small={small} />;
}
function PhotoThumb({ urls, at, small }: { urls: string[]; at: string; small?: boolean }) {
  const [pos, setPos] = useState<{ x: number; y: number } | null>(null);
  const view = (i: number) => useLightbox.getState().open(urls.map((u) => ({ src: u, label: 'Ảnh bò', at: new Date(at) })), i);
  // Ảnh xem trước vẽ ở lớp nổi (fixed) để không bị khung bảng cuộn ngang che mất.
  const show = (e: React.MouseEvent) => { const r = e.currentTarget.getBoundingClientRect(); setPos({ x: r.right, y: r.top }); };
  return (
    <>
      <button type="button" aria-label={`Xem ${urls.length} ảnh`} onClick={(e) => { e.stopPropagation(); view(0); }} onMouseEnter={show} onMouseLeave={() => setPos(null)}
        className={cn('relative shrink-0 overflow-hidden rounded-[10px] bg-surface-2 ring-1 ring-line hover:ring-brand-600', small ? 'size-8' : 'size-11')}>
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
