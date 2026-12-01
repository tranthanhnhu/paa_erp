import { useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { Plus, Trash2, Wallet, Receipt, UserCheck, Building2, Share2, FileDown, TrendingUp, TrendingDown, ListChecks, ShoppingCart } from 'lucide-react';
import { userName } from '@/mock/users';
import { useApp, useEffectiveUser, usePerms } from '@/store/app';
import { ZONES, ZONE_LABEL, ZONE_SHORT, ASSETS, CAT, SHARED_SPLIT, SHARED_SPLIT_DEFAULT, monthDeprec, deprecInMonth, type Zone, type FixedAsset, type ProdZone } from '@/mock/finance';
import { STAGE } from '@/mock/herd';
import { NumInput } from '@/screens/catalog';
import { ConfirmSheet, Sheet } from '@/components/overlay';
import { canDo } from '@/lib/permissions';
import { cashMonth, liveAnimals, expensesFromCash, prevMonth, zoneCosts, PROD_ZONES } from '@/lib/derive';
import { TODAY, TODAY_ISO, THIS_MONTH, fmtLongDate, fmtDate, num, dec, lak, lakShort, daysBetween, monthLabel } from '@/lib/format';
import { cn, sum, groupBy } from '@/lib/utils';
import { ShiftCard } from '@/components/shift';
import { Page } from '@/components/shell';
import { KpiCard, DataTable, AlertRow } from '@/components/blocks';
import { Badge, Button, Callout, Card, ChipGroup, EmptyState, Field, Input, ListCard, ListItem, Progress, Section, SeeAll, Stat } from '@/components/ui';
import { ChartCard, Bars, Donut, useChartTheme } from '@/components/charts';
import { PhotoTile } from '@/components/overlay';
import { costByZoneMonths, ZONE_SERIES, ZoneLegend } from '@/screens/farm';
import { useTodos } from '@/screens/common';

const ACC = '#0F766E';

// ===================== Accountant home (Quang) =====================
export function AccountantHome() {
  const s = useApp();
  const user = useEffectiveUser();
  const c = cashMonth(s.cash, THIS_MONTH);
  const unchecked = c.entries.filter((e) => e.status === 'da_ghi').length;
  const todos = useTodos().filter((t) => !t.done);
  const dep = sum(ASSETS, (a) => deprecInMonth(a, THIS_MONTH));
  const buy = s.approvals.filter((a) => a.kind === 'mua_hang' && (a.status === 'cho_duyet' || a.status === 'da_duyet'));
  return (
    <Page title={`Chào ${user?.name} 👋`} subtitle={fmtLongDate(TODAY)} root wide>
      {buy.length > 0 && (
        <Section title="Đề xuất mua chờ xử lý" icon={ShoppingCart} count={buy.length} action={<SeeAll to="/purchase" />}>
          <ListCard>{buy.slice(0, 5).map((a) => <ListItem key={a.id} to={`/purchase/${a.id}`} icon={ShoppingCart} iconColor={a.urgent ? '#DC2626' : ACC} title={a.title} subtitle={`${userName(a.requestedBy)} · ${a.status === 'cho_duyet' ? 'chờ duyệt' : 'đã duyệt, chờ mua'}${a.urgent ? ' · GẤP' : ''}`} />)}</ListCard>
        </Section>
      )}
      <div className="grid grid-cols-3 gap-3">
        <KpiCard icon={TrendingUp} color="#16A34A" label={`Thu ${monthLabel(THIS_MONTH)}`} value={lakShort(c.thu).replace(' ₭', '')} unit="₭" to="/cash/book" />
        <KpiCard icon={TrendingDown} color="#DC2626" label={`Chi ${monthLabel(THIS_MONTH)}`} value={lakShort(c.chi).replace(' ₭', '')} unit="₭" to="/cash/book" />
        <KpiCard icon={Wallet} color={ACC} label="Còn lại" value={lakShort(c.con).replace(' ₭', '')} unit="₭" to="/cash/book" />
      </div>
      <ListCard>
        <AlertRow level="tb" title={`${c.missing} phiếu chi thiếu hóa đơn`} desc="Nhắc người ghi bổ sung" to="/cash/book?f=missing" action="Xem" />
        <AlertRow level="thap" title={`${unchecked} phiếu chưa đánh dấu đã kiểm`} to="/cash/book" action="Kiểm" />
      </ListCard>
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        {[
          { to: '/cash/new', label: 'Thu / chi nhanh', icon: Wallet, color: '#BE123C' },
          { to: '/cash/book', label: 'Sổ thu chi', icon: Receipt, color: ACC },
          { to: '/accounting/attendance', label: 'Chấm công', icon: UserCheck, color: ACC },
          { to: '/reports/library', label: 'Xuất báo cáo', icon: FileDown, color: '#0369A1' },
        ].map((q) => (
          <Link key={q.to} to={q.to} className="flex min-h-[92px] flex-col items-center justify-center gap-1.5 rounded-[16px] border border-line bg-surface shadow-card">
            <q.icon className="size-6" style={{ color: q.color }} /><span className="text-center text-[15px] font-semibold">{q.label}</span>
          </Link>
        ))}
      </div>
      <div className="grid gap-5 lg:grid-cols-2">
        <Section title="Việc hôm nay" icon={ListChecks} count={todos.length}><ListCard>{todos.map((t) => <ListItem key={t.id} icon={t.icon} iconColor={t.color} title={t.title} subtitle={t.sub} to={t.to} />)}</ListCard></Section>
        <Section title="Khấu hao tháng" icon={Building2} action={<SeeAll to="/accounting/assets" />}>
          <Card className="p-4"><p className="num text-display">{lak(dep)}</p><p className="text-caption text-muted">{ASSETS.length} tài sản cố định · đường thẳng</p></Card>
        </Section>
      </div>
    </Page>
  );
}

// ===================== H01 — Dashboard chi phí 4 vùng =====================
export function CostDashboard() {
  const t = useChartTheme();
  const s = useApp();
  const [zone, setZone] = useState<Zone>('trang_trai');
  const costs = costByZoneMonths(s.cash);
  const exp = expensesFromCash(s.cash);
  const nov = exp.filter((e) => e.month === THIS_MONTH);
  const oct = exp.filter((e) => e.month === prevMonth(THIS_MONTH));
  const cats = Object.entries(groupBy(nov.filter((e) => e.zone === zone), (e) => e.category)).map(([k, v], i) => ({ label: k, value: sum(v, (x) => x.amount), slot: i % 8 })).sort((a, b) => b.value - a.value);
  return (
    <Page title="Chi phí 4 vùng" subtitle={`Tháng ${Number(THIS_MONTH.slice(5))}/${THIS_MONTH.slice(0, 4)} · từ sổ chi`} back id="H01" wide actions={<Link to="/reports/view/chi_theo_vung"><Button size="sm" variant="secondary" icon={FileDown}>Xuất</Button></Link>}>
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        {ZONES.map((z) => {
          const a = sum(nov.filter((e) => e.zone === z.key), (e) => e.amount);
          const b = sum(oct.filter((e) => e.zone === z.key), (e) => e.amount);
          const slot = ZONE_SERIES.find((x) => x.key === z.key)!.slot;
          return (
            <button key={z.key} type="button" onClick={() => setZone(z.key)} className={cn('rounded-[16px] border-2 bg-surface p-4 text-left shadow-card', zone === z.key ? 'border-brand-600' : 'border-line')}>
              <span className="flex items-center gap-2 text-[14px] font-semibold text-muted"><span className="size-2.5 rounded-full" style={{ background: t.series[slot] }} />{z.label}</span>
              <span className="num mt-1 block text-[24px] font-bold">{lakShort(a)}</span>
              <span className={cn('num text-caption font-semibold', a > b ? 'text-danger' : 'text-success')}>{a > b ? '▲' : '▼'} {num(Math.abs(a / b - 1) * 100)}% so {monthLabel(prevMonth(THIS_MONTH))}</span>
            </button>
          );
        })}
      </div>
      <ChartCard title="Chi phí theo tháng" subtitle="Triệu ₭, xếp chồng 4 vùng" rows={costs} columns={[{ key: 'month', label: 'Tháng' }, ...ZONE_SERIES.map((z) => ({ key: z.key, label: z.label, fmt: (v: unknown) => num(v as number, 1) }))]} legend={<ZoneLegend />}>
        <Bars data={costs} xKey="month" stacked series={ZONE_SERIES} unit="tr ₭" digits={1} height={260} />
      </ChartCard>
      <Section title={`Chi tiết hạng mục · ${ZONE_LABEL[zone]}`}>
        <div className="grid gap-4 md:grid-cols-[260px_1fr]">
          <Card className="p-3"><Donut data={cats} height={220} center={<div><div className="num text-h2">{lakShort(sum(cats, (c) => c.value))}</div><div className="text-caption text-muted">{monthLabel(THIS_MONTH)}</div></div>} /></Card>
          <DataTable rows={cats} rowKey={(c) => c.label} columns={[
            { key: 'c', label: 'Hạng mục', render: (c) => <span className="flex items-center gap-2"><span className="size-2.5 rounded-full" style={{ background: t.series[c.slot] }} />{c.label}</span> },
            { key: 'v', label: 'Số tiền', render: (c) => lak(c.value), align: 'right' },
            { key: 'p', label: '%', render: (c) => `${num((c.value / sum(cats, (x) => x.value)) * 100)}%`, align: 'right' },
          ]} />
        </div>
      </Section>
    </Page>
  );
}

// Kế toán: ai đã vào / ra ca hôm nay (giờ ghi từ điện thoại từng người).
function TodayShifts() {
  const s = useApp();
  const rows = s.attendance.filter((a) => a.userId);
  const inCount = rows.filter((a) => a.shifts?.[TODAY_ISO]?.in).length;
  return (
    <Section title="Hôm nay" icon={UserCheck} count={inCount} action={<span className="text-caption text-muted">{inCount}/{rows.length} người có tài khoản đã vào ca</span>}>
      <Card className="divide-y divide-line p-0">
        {rows.map((a) => {
          const sh = a.shifts?.[TODAY_ISO];
          return (
            <div key={a.id} className="flex items-center gap-3 px-4 py-2.5">
              <span className="min-w-0 flex-1 truncate font-semibold">{a.person}</span>
              {sh?.photo && <PhotoTile size={40} photo={{ id: sh.photo, label: `Selfie ${a.person}`, url: sh.photo }} />}
              <span className={cn('num text-[14px]', sh?.in ? 'text-ink-2' : 'text-muted')}>{sh?.in ? `Vào ${sh.in}${sh.out ? ` · Ra ${sh.out}` : ''}` : a.days[TODAY_ISO] === 'p' ? 'Nghỉ phép' : 'Chưa vào ca'}</span>
            </div>
          );
        })}
      </Card>
    </Section>
  );
}

// ===================== H03 — Chấm công =====================
export function AttendanceScreen() {
  const s = useApp();
  const p = usePerms();
  const user = useEffectiveUser();
  const [params] = useSearchParams();
  const isAcc = canDo(p, 'accounting', 'edit');
  const days = Array.from({ length: Number(TODAY_ISO.slice(8)) }, (_, i) => `${THIS_MONTH}-${String(i + 1).padStart(2, '0')}`);
  const all = s.attendance;
  const rows = isAcc && !params.get('self') ? all : all.filter((a) => a.userId === user?.id);
  const count = (a: (typeof all)[number]) => sum(days, (d) => (a.days[d] === 'x' ? 1 : a.days[d] === 'h' ? 0.5 : 0));
  const NEXT = { x: 'h', h: 'p', p: '', '': 'x' } as const;
  const editCell = isAcc && !params.get('self');
  const cell = { x: 'bg-green-500 text-white', h: 'bg-amber-400 text-black', p: 'bg-blue-400 text-white', '': 'bg-surface-2 text-muted' } as const;
  return (
    <Page title="Chấm công" subtitle={`Tháng ${Number(THIS_MONTH.slice(5))}/${THIS_MONTH.slice(0, 4)}${editCell ? ' · bấm ô để sửa công' : ''}`} back id="H03" wide>
      {(!isAcc || params.get('self')) && <ShiftCard />}
      {isAcc && !params.get('self') && <TodayShifts />}
      <div className="flex flex-wrap gap-3 text-caption"><span className="flex items-center gap-1"><span className="size-3 rounded bg-green-500" />Đủ công</span><span className="flex items-center gap-1"><span className="size-3 rounded bg-amber-400" />Nửa công</span><span className="flex items-center gap-1"><span className="size-3 rounded bg-blue-400" />Phép</span></div>
      <Card className="overflow-x-auto p-0">
        <table className="w-full min-w-[720px] text-[13px]">
          <thead><tr className="border-b border-line"><th className="sticky left-0 z-10 bg-surface px-3 py-2 text-left">Người</th>{days.map((d) => <th key={d} className={cn('w-6 px-0 py-2 text-center font-semibold', new Date(d).getDay() === 0 && 'text-danger')}>{Number(d.slice(8))}</th>)}<th className="px-3 text-right">Công</th><th className="px-3 text-left">Vùng</th></tr></thead>
          <tbody>
            {rows.map((a) => (
              <tr key={a.id} className="border-b border-line/60">
                <td className="sticky left-0 z-10 bg-surface px-3 py-1.5 font-semibold">{a.person}</td>
                {days.map((d) => {
                  const v = a.days[d] ?? '';
                  const mark = <span className={cn('mx-auto grid size-6 place-items-center rounded text-[10px] font-bold', cell[v])}>{v === 'h' ? '½' : v === 'p' ? 'P' : ''}</span>;
                  return <td key={d} className="px-[1px] py-1">{editCell ? <button type="button" className="block w-full" aria-label={`${a.person} ngày ${Number(d.slice(8))}`} onClick={() => void s.run('attendance.set', { id: a.id, date: d, value: NEXT[v] })}>{mark}</button> : mark}</td>;
                })}
                <td className="num px-3 text-right font-bold">{dec(count(a), 1)}</td>
                <td className="px-3 text-muted">{ZONE_LABEL[a.zone]}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </Card>
      {isAcc && <Callout tone="info" icon={UserCheck}>Công được gán vào vùng/việc để tính chi phí nhân công. Tổng: <b>{dec(sum(rows, count), 1)} công</b>.</Callout>}
    </Page>
  );
}

// ===================== H04 — Tài sản cố định & khấu hao =====================
const ZONE_KEYS: Zone[] = ['trang_trai', 'ngo', 'co', 'chung'];

export function Assets() {
  const s = useApp();
  const p = usePerms();
  const canEdit = canDo(p, 'accounting', 'edit') || canDo(p, 'admin', 'edit');
  const [edit, setEdit] = useState<FixedAsset | 'new' | null>(null);
  void s.version; // ASSETS cập nhật theo cấu hình trại
  const rows = ASSETS.map((a) => {
    const months = Math.min(a.lifeMonths, Math.max(0, daysBetween(a.startDate, TODAY) / 30.44));
    const dep = monthDeprec(a);
    return { a, dep: deprecInMonth(a, THIS_MONTH), remain: Math.max(0, a.cost + a.renovation - dep * months) };
  });
  return (
    <Page title="Tài sản cố định & khấu hao" subtitle={`${ASSETS.length} tài sản · ${lak(sum(rows, (r) => r.dep))}/tháng`} back id="H04" wide actions={
      <div className="flex gap-2">
        {canEdit && <Button size="sm" icon={Plus} onClick={() => setEdit('new')}>Thêm</Button>}
        <Link to="/reports/view/khau_hao"><Button size="sm" variant="secondary" icon={FileDown}>Xuất</Button></Link>
      </div>
    }>
      {rows.length ? (
        <DataTable rows={rows} rowKey={(r) => r.a.id} onRow={canEdit ? (r) => setEdit(r.a) : undefined} card={(r) => (
          <div className="p-3.5">
            <div className="flex justify-between gap-2"><p className="font-semibold">{r.a.name}</p><Badge>{r.a.category}</Badge></div>
            <div className="mt-2 grid grid-cols-3 gap-2"><Stat label="Nguyên giá" value={lakShort(r.a.cost + r.a.renovation)} /><Stat label="KH / tháng" value={lakShort(r.dep)} /><Stat label="Còn lại" value={lakShort(r.remain)} /></div>
            <Progress value={r.remain / Math.max(1, r.a.cost + r.a.renovation)} height={6} className="mt-2" />
            <p className="mt-1 text-caption text-muted">Từ {fmtDate(r.a.startDate)} · {r.a.lifeMonths} tháng · {r.a.allocation.map((x) => `${ZONE_LABEL[x.zone]} ${x.pct}%`).join(', ')}</p>
          </div>
        )} columns={[
          { key: 'n', label: 'Tài sản', render: (r) => <b>{r.a.name}</b> },
          { key: 'c', label: 'Nguyên giá', render: (r) => lakShort(r.a.cost + r.a.renovation), align: 'right' },
          { key: 's', label: 'Đưa vào dùng', render: (r) => fmtDate(r.a.startDate) },
          { key: 'l', label: 'Thời gian KH', render: (r) => `${r.a.lifeMonths} th`, align: 'right' },
          { key: 'd', label: 'KH tháng này', render: (r) => lak(r.dep), align: 'right' },
          { key: 'r', label: 'Còn lại', render: (r) => lakShort(r.remain), align: 'right' },
          { key: 'z', label: 'Vùng phân bổ', render: (r) => <span className="text-[13px]">{r.a.allocation.map((x) => `${ZONE_LABEL[x.zone]} ${x.pct}%`).join(', ')}</span> },
        ]} />
      ) : <Card><EmptyState icon={Building2} title="Chưa có tài sản cố định" text="Thêm chuồng trại, máy móc, công trình… để tính khấu hao hằng tháng vào giá thành." action={canEdit ? <Button icon={Plus} onClick={() => setEdit('new')}>Thêm tài sản</Button> : undefined} /></Card>}
      <Callout tone="info" icon={Building2}>Khấu hao đường thẳng: (nguyên giá + cải tạo) ÷ số tháng, tính từ tháng đưa vào dùng. Phần “Vùng chung” được chia tiếp theo tỉ lệ ở Chi phí chung.</Callout>
      {edit && <AssetSheet key={edit === 'new' ? 'new' : edit.id} asset={edit === 'new' ? null : edit} onClose={() => setEdit(null)} />}
    </Page>
  );
}

function AssetSheet({ asset, onClose }: { asset: FixedAsset | null; onClose: () => void }) {
  const s = useApp();
  const [f, setF] = useState<FixedAsset>(() => asset ? structuredClone(asset) : { id: '', name: '', category: 'Máy móc', cost: 0, renovation: 0, startDate: TODAY_ISO, lifeMonths: 60, allocation: [{ zone: 'trang_trai', pct: 100 }] });
  const [del, setDel] = useState(false);
  const pct = (z: Zone) => f.allocation.find((x) => x.zone === z)?.pct ?? 0;
  const setPct = (z: Zone, v: number) => setF({ ...f, allocation: ZONE_KEYS.map((k) => ({ zone: k, pct: k === z ? v : pct(k) })).filter((x) => x.pct > 0) });
  const total = sum(ZONE_KEYS, pct);
  const ok = f.name.trim() && f.lifeMonths >= 1 && Math.abs(total - 100) < 0.01;
  const persist = (list: FixedAsset[], msg: string) => void s.run('settings.save', { key: 'assets', value: list }, { toast: msg }).then((r) => r && onClose());
  const save = () => {
    const id = asset?.id ?? (() => { let n = ASSETS.length + 1; while (ASSETS.some((a) => a.id === `TS-${String(n).padStart(2, '0')}`)) n++; return `TS-${String(n).padStart(2, '0')}`; })();
    const next = { ...f, id, name: f.name.trim() };
    persist(asset ? ASSETS.map((a) => (a.id === asset.id ? next : a)) : [...ASSETS, next], asset ? 'Đã lưu tài sản ✓' : `Đã thêm ${next.name} ✓`);
  };
  return (
    <Sheet open onClose={onClose} title={asset ? `Sửa: ${asset.name}` : 'Thêm tài sản cố định'} footer={<div className="flex gap-2">{asset && <Button variant="outline" icon={Trash2} className="text-danger" onClick={() => setDel(true)}>Xoá</Button>}<Button block size="lg" disabled={!ok} onClick={save}>LƯU</Button></div>}>
      <div className="space-y-3 pt-2">
        <Field label="Tên tài sản" required><Input value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} placeholder="vd Máy cày MC-02" /></Field>
        <div className="grid grid-cols-2 gap-3">
          <Field label="Nhóm"><Input value={f.category} onChange={(e) => setF({ ...f, category: e.target.value })} /></Field>
          <Field label="Đưa vào dùng"><Input type="date" value={f.startDate} onChange={(e) => setF({ ...f, startDate: e.target.value })} /></Field>
          <Field label="Nguyên giá"><NumInput value={f.cost} onChange={(v) => setF({ ...f, cost: v })} suffix="₭" label="Nguyên giá" /></Field>
          <Field label="Cải tạo / nâng cấp"><NumInput value={f.renovation} onChange={(v) => setF({ ...f, renovation: v })} suffix="₭" label="Cải tạo" /></Field>
          <Field label="Thời gian khấu hao"><NumInput value={f.lifeMonths} onChange={(v) => setF({ ...f, lifeMonths: Math.round(v) })} suffix="tháng" label="Thời gian khấu hao" /></Field>
          <Field label="Khấu hao / tháng"><p className="num flex h-12 items-center font-bold">{lak(monthDeprec(f))}</p></Field>
        </div>
        <Field label="Phân bổ cho vùng (%)" error={Math.abs(total - 100) < 0.01 ? undefined : `Đang cộng ${num(total, 1)}% — cần đủ 100%`}>
          <div className="grid grid-cols-2 gap-2">{ZONE_KEYS.map((z) => <NumInput key={z} value={pct(z)} onChange={(v) => setPct(z, Math.min(100, v))} suffix={`% ${ZONE_LABEL[z]}`} label={`Phân bổ ${ZONE_LABEL[z]}`} />)}</div>
        </Field>
      </div>
      <ConfirmSheet open={del} onClose={() => setDel(false)} mode="confirm" title={`Xoá ${asset?.name}?`} confirmLabel="Xoá" onConfirm={() => asset && persist(ASSETS.filter((a) => a.id !== asset.id), 'Đã xoá tài sản')}>
        <p className="text-ink-2">Tài sản đã thanh lý hoặc nhập nhầm. Khấu hao các tháng sau không tính nữa.</p>
      </ConfirmSheet>
    </Sheet>
  );
}

const PROD = PROD_ZONES;

// ===================== H05 — Chi phí dùng chung & phân bổ =====================
export function SharedCosts() {
  const s = useApp();
  const p = usePerms();
  const canEdit = canDo(p, 'accounting', 'edit') || canDo(p, 'admin', 'edit');
  const [month, setMonth] = useState(() => s.cash.filter((c) => c.type === 'chi' && c.zone === 'chung').map((c) => c.date.slice(0, 7)).sort().pop() ?? THIS_MONTH);
  const [draft, setDraft] = useState<Record<string, Record<ProdZone, number>>>(() => structuredClone(SHARED_SPLIT));
  const savedStr = JSON.stringify(SHARED_SPLIT);
  useEffect(() => setDraft(JSON.parse(savedStr) as Record<string, Record<ProdZone, number>>), [savedStr, s.version]);
  const entries = s.cash.filter((c) => c.type === 'chi' && c.zone === 'chung' && c.date.slice(0, 7) === month && c.status !== 'tu_choi' && c.status !== 'cho_duyet');
  const byCat = Object.entries(groupBy(entries, (c) => c.category)).map(([cat, list]) => ({ cat, amount: sum(list, (c) => c.amountLAK), n: list.length })).sort((a, b) => b.amount - a.amount);
  const sp = (cat: string) => draft[cat] ?? SHARED_SPLIT_DEFAULT;
  const total = (z: ProdZone) => sum(byCat, (c) => (c.amount * sp(c.cat)[z]) / 100);
  const bad = byCat.filter((c) => Math.abs(PROD.reduce((a, z) => a + sp(c.cat)[z], 0) - 100) > 0.01);
  const dirty = JSON.stringify(draft) !== savedStr;
  const months = [...new Set(s.cash.map((c) => c.date.slice(0, 7)))].sort().reverse();
  return (
    <Page title="Chi phí chung & phân bổ" subtitle="Chi “vùng chung” trong sổ thu chi → chia cho 3 vùng sản xuất" back id="H05" wide>
      <ChipGroup scroll value={month} onChange={setMonth} options={(months.length ? months : [THIS_MONTH]).slice(0, 12).map((m) => ({ value: m, label: `T${Number(m.slice(5))}/${m.slice(2, 4)}` }))} />
      {byCat.length ? (
        <Card className="divide-y divide-line p-0">
          {byCat.map((c) => (
            <div key={c.cat} className="grid gap-2 p-3.5 sm:grid-cols-[1fr_auto] sm:items-center">
              <div><p className="font-semibold">{CAT[c.cat as keyof typeof CAT]?.label ?? c.cat}</p><p className="num text-[14px] text-muted">{lak(c.amount)} · {c.n} phiếu</p></div>
              <div className="grid grid-cols-3 gap-2 sm:w-[420px]">
                {PROD.map((z) => canEdit
                  ? <NumInput key={z} value={sp(c.cat)[z]} onChange={(v) => setDraft({ ...draft, [c.cat]: { ...sp(c.cat), [z]: Math.min(100, v) } })} suffix={`% ${ZONE_SHORT[z]}`} label={`${CAT[c.cat as keyof typeof CAT]?.label} ${ZONE_SHORT[z]}`} />
                  : <span key={z} className="num rounded-lg bg-surface-2 px-2 py-2 text-center text-[14px]">{sp(c.cat)[z]}% {ZONE_SHORT[z]}</span>)}
              </div>
            </div>
          ))}
        </Card>
      ) : <Card><EmptyState icon={Share2} title="Tháng này chưa có chi vùng chung" text="Phiếu chi ghi vùng “Chung” (điện, internet, bảo vệ, bếp ăn…) sẽ hiện ở đây để chia cho các vùng." /></Card>}
      {bad.length > 0 && <Callout tone="bad">Tỉ lệ của {bad.map((c) => CAT[c.cat as keyof typeof CAT]?.label).join(', ')} chưa cộng đủ 100%.</Callout>}
      {canEdit && byCat.length > 0 && <div className="flex justify-end gap-2">{dirty && <Button variant="outline" onClick={() => setDraft(JSON.parse(savedStr))}>Huỷ</Button>}<Button disabled={!dirty || bad.length > 0} onClick={() => void s.run('settings.save', { key: 'sharedSplit', value: draft }, { toast: 'Đã lưu tỉ lệ phân bổ ✓' })}>Lưu tỉ lệ</Button></div>}
      <div className="grid grid-cols-3 gap-2 sm:gap-3">{PROD.map((z) => <Card key={z} className="p-3 sm:p-4"><p className="text-caption text-muted">{ZONE_LABEL[z]} nhận</p><p className="num text-[17px] font-bold sm:text-h2">{lakShort(total(z))}</p></Card>)}</div>
      <Callout tone="info" icon={Share2}>Tỉ lệ lưu theo hạng mục, dùng cho mọi tháng. Hạng mục chưa đặt dùng mặc định {SHARED_SPLIT_DEFAULT.trang_trai}/{SHARED_SPLIT_DEFAULT.ngo}/{SHARED_SPLIT_DEFAULT.co} (trại / ngô / cỏ).</Callout>
    </Page>
  );
}

// ===================== H06 — Báo cáo giá thành =====================
export function Costing() {
  const s = useApp();
  const [month, setMonth] = useState(THIS_MONTH);
  const monthDays = new Date(Number(month.slice(0, 4)), Number(month.slice(5)), 0).getDate();
  const days = month === THIS_MONTH ? Number(TODAY_ISO.slice(8)) : monthDays;
  // Tháng đang chạy: khấu hao tính theo số ngày đã qua để so được với chi phí phát sinh.
  const costs = zoneCosts(s.cash, month, days / monthDays);
  const tot = (z: ProdZone) => costs[z].direct + costs[z].shared + costs[z].dep;
  const live = liveAnimals(s.animals);
  const heads = live.length;
  const gainKg = sum(live, (a) => STAGE[a.stage]?.targetADG ?? 0) * days;
  const cut = (product: 'co_tuoi' | 'ngo_cay') => sum(s.harvests.filter((h) => h.kind === 'cat' && h.product === product && h.date.slice(0, 7) === month), (h) => h.kg) / 1000;
  const co = cut('co_tuoi');
  const ngo = cut('ngo_cay');
  const months = [...new Set(s.cash.map((c) => c.date.slice(0, 7)))].sort().reverse();
  const card = (k: string, v: number | null, note: string, unit = '') => (
    <Card key={k} className="p-4"><p className="text-[15px] font-semibold text-muted">{k}</p><p className="num text-display">{v == null || !Number.isFinite(v) ? '—' : `${lak(Math.round(v))}${unit}`}</p><p className="text-caption text-muted">{note}</p></Card>
  );
  return (
    <Page title="Báo cáo giá thành" subtitle="Tính từ sổ chi, khấu hao, đàn và sản lượng thật" back id="H06" wide actions={<Link to="/reports/view/gia_thanh"><Button size="sm" variant="secondary" icon={FileDown}>Xuất</Button></Link>}>
      <ChipGroup scroll value={month} onChange={setMonth} options={(months.length ? months : [THIS_MONTH]).slice(0, 12).map((m) => ({ value: m, label: `T${Number(m.slice(5))}/${m.slice(2, 4)}` }))} />
      <div className="grid gap-3 sm:grid-cols-2">
        {card('Chi phí nuôi / con / ngày', heads ? tot('trang_trai') / heads / days : null, `Chi phí trại ${lakShort(tot('trang_trai'))} ÷ ${heads} con ÷ ${days} ngày`)}
        {card('Giá thành / kg tăng trọng (ước tính)', gainKg ? tot('trang_trai') / gainKg : null, `Theo tăng trọng mục tiêu từng nhóm · ≈ ${num(gainKg)} kg trong tháng`)}
        {card('Giá thành / tấn cỏ tươi', co ? tot('co') / co : null, co ? `Chi phí vùng cỏ ${lakShort(tot('co'))} ÷ ${dec(co, 1)} tấn đã cắt` : 'Tháng này chưa ghi cắt cỏ')}
        {card('Giá thành / tấn ngô cây', ngo ? tot('ngo') / ngo : null, ngo ? `Chi phí vùng ngô ${lakShort(tot('ngo'))} ÷ ${dec(ngo, 1)} tấn đã cắt` : 'Tháng này chưa ghi cắt ngô')}
      </div>
      <DataTable rows={PROD} rowKey={(z) => z} columns={[
        { key: 'z', label: 'Vùng', render: (z) => <b>{ZONE_LABEL[z]}</b> },
        { key: 'd', label: 'Chi trực tiếp', render: (z) => lak(Math.round(costs[z].direct)), align: 'right' },
        { key: 's', label: 'Chi chung phân bổ', render: (z) => lak(Math.round(costs[z].shared)), align: 'right' },
        { key: 'k', label: 'Khấu hao', render: (z) => lak(Math.round(costs[z].dep)), align: 'right' },
        { key: 't', label: 'Tổng', render: (z) => <b>{lak(Math.round(tot(z)))}</b>, align: 'right' },
      ]} />
      <p className="text-caption text-muted">Chi phí lấy từ phiếu chi đã ghi (không tính phiếu bị từ chối); chi vùng chung chia theo tỉ lệ ở <Link className="text-brand-600 underline" to="/accounting/shared">Chi phí chung</Link>; khấu hao từ <Link className="text-brand-600 underline" to="/accounting/assets">Tài sản cố định</Link>.</p>
    </Page>
  );
}
