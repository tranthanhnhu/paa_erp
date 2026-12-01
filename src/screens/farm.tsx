import { useMemo, useState } from 'react';
import { Link, Navigate, useNavigate, useParams } from 'react-router-dom';
import {
  Beef, Fuel, TriangleAlert, BadgeCheck, Wallet, Lock, Check, Skull, ShoppingCart, Camera, History, CircleCheck, Utensils, HeartPulse, Scissors,
  MessageSquareText, BadgeDollarSign, Save, Users,
} from 'lucide-react';
import { useApp, usePerms, type Approval } from '@/store/app';
import { STAGE, PEN } from '@/mock/herd';
import { APPROVAL_KIND_LABEL, type ApprovalKind } from '@/mock/approvals';
import { ZONES, type CashEntry } from '@/mock/finance';
import { reporterIds, teamOf } from '@/domain/org';
import { MemberCard } from '@/screens/team';
import { userName } from '@/mock/users';
import { liveAnimals, computeAlerts, alertsFor, isLocked, stageStats, stockOf, isLow, fuelStatus, cashMonth, feedStatusToday, type Alert, expensesFromCash, prevMonth } from '@/lib/derive';
import { canDo } from '@/lib/permissions';
import { TODAY, TODAY_ISO, THIS_MONTH, fmtLongDate, num, dec, lak, ago, fmtDateTime, fmtDate, lakShort } from '@/lib/format';
import { sum, cn } from '@/lib/utils';
import { isPhotoUrl } from '@/domain/model';
import { Page } from '@/components/shell';
import { ReportFeedCard } from '@/components/report-feed';
import { KpiCard, KpiGrid, AlertRow, DataTable } from '@/components/blocks';
import { Card, Section, SeeAll, ListCard, ListItem, Badge, StatusBadge, Chip, Button, Callout, Tabs, EmptyState, KV, Avatar, Input, Stat } from '@/components/ui';
import { ChartCard, Donut, Bars, Legend, useChartTheme } from '@/components/charts';
import { ConfirmSheet, PhotoTile, PhotoStrip } from '@/components/overlay';

/** Chi phí 6 tháng gần nhất theo vùng (triệu ₭), từ phiếu chi thật. */
export function costByZoneMonths(cash: CashEntry[]) {
  const exp = expensesFromCash(cash);
  const months: string[] = [THIS_MONTH];
  while (months.length < 6) months.unshift(prevMonth(months[0]));
  return months.map((m) => {
    const row: Record<string, string | number> = { month: `T${Number(m.slice(5))}` };
    for (const z of ZONES) row[z.key] = sum(exp.filter((e) => e.month === m && e.zone === z.key), (e) => e.amount) / 1e6;
    return row;
  });
}
export const ZONE_SERIES = [
  { key: 'trang_trai', label: 'Trang trại', slot: 0 },
  { key: 'ngo', label: 'Vùng ngô', slot: 1 },
  { key: 'co', label: 'Vùng cỏ', slot: 2 },
  { key: 'chung', label: 'Vùng chung', slot: 3 },
];
export function ZoneLegend() {
  const t = useChartTheme();
  return <Legend items={ZONE_SERIES.map((z) => ({ label: z.label, color: t.series[z.slot] }))} />;
}

function kindIcon(kind: ApprovalKind) {
  return { xuat_ban: BadgeDollarSign, bo_chet: Skull, mua_hang: ShoppingCart }[kind];
}
function kindColor(kind: ApprovalKind) {
  return { xuat_ban: '#92400E', bo_chet: '#6B7280', mua_hang: '#2563EB' }[kind];
}

// ===================== B01 — Dashboard toàn trại (Huna) =====================
export function FarmDashboard() {
  const s = useApp();
  const p = usePerms();
  const t = useChartTheme();
  const alerts = useMemo(() => alertsFor(computeAlerts(s), p), [s, p]);
  const pending = s.approvals.filter((a) => a.status === 'cho_duyet' && a.kind !== 'mua_hang');
  const purchases = s.approvals.filter((a) => a.kind === 'mua_hang' && (a.status === 'cho_duyet' || a.status === 'da_duyet'));
  const reporters = reporterIds(s.users);
  const heads = teamOf(s.users, s.viewAsId ?? s.userId ?? '');
  const live = liveAnimals(s.animals);
  const st = stageStats(s.animals);
  const donut = st.map((x, i) => ({ label: x.stage.short, value: x.count, slot: i }));
  const fs = fuelStatus(s);
  const cash = cashMonth(s.cash, THIS_MONTH);
  const feed = feedStatusToday(s);
  const rounds = s.rounds.filter((r) => r.date === TODAY_ISO).length;
  const cut = sum(s.harvests.filter((h) => h.date === TODAY_ISO && h.kind === 'cat'), (h) => h.kg);
  const sent = new Set(s.reports.filter((r) => r.date === TODAY_ISO && reporters.includes(r.userId)).map((r) => r.userId)).size;
  const deltaToday = sum(s.movements.filter((m) => m.date === TODAY_ISO), (m) => (m.type === 'nhap' ? m.animalIds.length : m.type === 'xuat_ban' || m.type === 'chet' ? -m.animalIds.length : 0));
  const costs = costByZoneMonths(s.cash);
  const lockedBX = live.filter((a) => a.stage === 'BX' && isLocked(a)).length;
  const photos = [
    ...s.feedChecks.filter((f) => f.date === TODAY_ISO).flatMap((f) => f.photos.map((ph) => ({ label: ph, at: f.at, to: '/feed/today' }))),
    ...s.rounds.filter((r) => r.date === TODAY_ISO).flatMap((r) => r.photos.map((ph) => ({ label: ph, at: r.at, to: '/vet/round' }))),
    ...s.inspections.filter((i) => i.date === TODAY_ISO).flatMap((i) => [...i.photos, ...i.workerPhotos].map((ph) => ({ label: ph, at: i.at, to: `/crop/plots/${i.plotId}` }))),
  ].sort((a, b) => (a.at < b.at ? 1 : -1));
  const today = [
    { icon: Utensils, color: '#D97706', label: 'Cho ăn sáng (có ảnh)', value: `${feed.filter((f) => f.sang).length}/3 khu`, ok: feed.every((f) => f.sang), to: '/feed/today' },
    { icon: Utensils, color: '#D97706', label: 'Cho ăn chiều', value: `${feed.filter((f) => f.chieu).length}/3 khu`, ok: feed.every((f) => f.chieu), to: '/feed/today' },
    { icon: HeartPulse, color: '#DC2626', label: 'Thú y đánh giá đàn', value: `${rounds}/3 khu`, ok: rounds === 3, to: '/vet/round' },
    { icon: Scissors, color: '#65A30D', label: 'Cắt cỏ hôm nay', value: `${dec(cut / 1000, 1)} tấn`, ok: cut > 0, to: '/crop/harvest' },
    { icon: MessageSquareText, color: '#7C3AED', label: 'Báo cáo đã gửi', value: `${sent}/${reporters.length}`, ok: sent >= reporters.length, to: '/work' },
  ];
  return (
    <Page title="Tổng quan trại" subtitle={fmtLongDate(TODAY)} root wide id="B01">
      <KpiGrid>
        <KpiCard icon={Beef} color="#92400E" label="Tổng đàn" value={num(live.length)} unit="con" delta={deltaToday ? { value: `${deltaToday > 0 ? '+' : ''}${deltaToday}`, dir: deltaToday > 0 ? 'up' : 'down', text: 'hôm nay' } : undefined} note={`Trâu ${live.filter((a) => a.stage === 'TR').length}`} to="/herd" />
        <KpiCard icon={BadgeDollarSign} color="#B45309" label="Bò xuất chờ bán" value={live.filter((a) => a.stage === 'BX').length} unit="con" note={`${lockedBX} đang ngừng thuốc`} noteTone={lockedBX ? 'warn' : undefined} to="/herd/sale" />
        <KpiCard icon={Fuel} color="#475569" label="Dầu DO (sổ)" value={num(fs.book)} unit="L" note={fs.last ? `đo ${num(fs.measured)} L` : undefined} noteTone={fs.diffPct > 0.015 ? 'bad' : fs.book < 500 ? 'warn' : 'ok'} to="/warehouse/fuel" />
        <KpiCard icon={Wallet} color="#BE123C" label={`Còn lại tháng ${Number(THIS_MONTH.slice(5))}`} value={lakShort(cash.con).replace(' ₭', '')} unit="₭" note={`${cash.missing} phiếu thiếu HĐ`} noteTone={cash.missing ? 'warn' : 'ok'} to="/cash/book" />
      </KpiGrid>

      <ReportFeedCard />

      <Section title="Hôm nay trên trại" icon={CircleCheck}>
        <div className="grid gap-2.5 sm:grid-cols-2 lg:grid-cols-5">
          {today.map((x) => (
            <Link key={x.label} to={x.to} className={cn('flex items-center gap-3 rounded-[14px] border-2 bg-surface p-3 shadow-card', x.ok ? 'border-green-300' : 'border-line')}>
              <x.icon className="size-6 shrink-0" style={{ color: x.color }} />
              <span className="min-w-0 flex-1"><span className="block text-[13px] text-muted">{x.label}</span><span className="num block text-[18px] font-bold">{x.value}</span></span>
              {x.ok && <Check className="size-5 text-success" />}
            </Link>
          ))}
        </div>
      </Section>

      {heads.length > 0 && (
        <Section title="Các bộ phận hôm nay" icon={Users} count={heads.length} action={<SeeAll to="/work/team" label="Đội & kiểm tra" />}>
          <div className="grid gap-2.5 sm:grid-cols-2 lg:grid-cols-3">{heads.map((u) => <MemberCard key={u.id} userId={u.id} />)}</div>
        </Section>
      )}

      {photos.length > 0 && (
        <Section title="Ảnh báo cáo hôm nay" icon={Camera} count={photos.length}>
          <div className="-mx-4 flex gap-2.5 overflow-x-auto px-4 pb-1 scrollbar-none md:mx-0 md:px-0">{photos.map((ph, i) => isPhotoUrl(ph.label) ? <PhotoTile key={i} size={104} photo={{ id: `p${i}`, label: ph.label, at: new Date(ph.at) }} gallery={photos.map((x, k) => ({ id: `p${k}`, label: x.label, at: new Date(x.at) }))} /> : <Link key={i} to={ph.to} aria-label={`Mở báo cáo: ${ph.label}`}><PhotoTile size={104} photo={{ id: `p${i}`, label: ph.label, at: new Date(ph.at) }} /></Link>)}</div>
        </Section>
      )}

      <div className="grid gap-5 lg:grid-cols-2">
        <Section title="Cảnh báo" icon={TriangleAlert} count={alerts.length} action={<SeeAll to="/farm/alerts" />}>
          <ListCard>{alerts.slice(0, 5).map((a) => <AlertRow key={a.id} level={a.level} title={a.title} desc={a.desc} to={a.link} />)}</ListCard>
        </Section>
        <Section title="Chờ duyệt" icon={BadgeCheck} count={pending.length} action={<SeeAll to="/farm/approvals" />}>
          {pending.length ? <ListCard>{pending.slice(0, 5).map((a) => <ApprovalRow key={a.id} a={a} />)}</ListCard> : <Card><EmptyState icon={CircleCheck} title="Không còn phiếu chờ duyệt" /></Card>}
          {purchases.length > 0 && <Link to="/purchase" className="flex items-center gap-2 rounded-[12px] border border-line bg-surface px-4 py-3 text-[15px] text-ink-2 hover:bg-surface-2"><ShoppingCart className="size-5 text-[#0F766E]" /><span className="flex-1">{purchases.length} đề xuất mua đang ở kế toán</span><span className="font-semibold text-brand-600">Xem ›</span></Link>}
        </Section>
      </div>

      <div className="grid gap-4 md:grid-cols-2">
        <ChartCard title="Cơ cấu đàn" subtitle="5 nhóm bò + trâu" rows={donut} columns={[{ key: 'label', label: 'Nhóm' }, { key: 'value', label: 'Số con', fmt: (v) => num(v as number) }]} legend={<Legend items={donut.map((d) => ({ label: `${d.label} ${d.value}`, color: t.series[d.slot] }))} />}>
          <Donut data={donut} unit="con" center={<div><div className="num text-display">{live.length}</div><div className="text-caption text-muted">con</div></div>} />
        </ChartCard>
        <ChartCard title="Chi phí tháng theo 4 vùng" subtitle="Triệu ₭ — Quang ghi sổ" rows={costs} columns={[{ key: 'month', label: 'Tháng' }, ...ZONE_SERIES.map((z) => ({ key: z.key, label: z.label, fmt: (v: unknown) => num(v as number, 1) }))]} legend={<ZoneLegend />}>
          <Bars data={costs} xKey="month" series={ZONE_SERIES} stacked unit="tr ₭" digits={1} />
        </ChartCard>
      </div>
    </Page>
  );
}

function ApprovalRow({ a }: { a: Approval }) {
  const animals = useApp((s) => s.animals);
  const blocked = a.kind === 'xuat_ban' && a.animalIds?.some((id) => { const x = animals.find((y) => y.id === id); return x && isLocked(x); });
  return (
    <ListItem to={a.kind === 'mua_hang' ? `/purchase/${a.id}` : `/farm/approvals/${a.id}`} icon={kindIcon(a.kind)} iconColor={kindColor(a.kind)} title={a.title} subtitle={`${userName(a.requestedBy)} · ${ago(a.at)}`}
      meta={blocked ? <Badge tone="red" icon={Lock}>Có con đang ngừng thuốc</Badge> : undefined} right={a.status !== 'cho_duyet' ? <StatusBadge status={a.status} /> : undefined} />
  );
}

// ===================== B02 — Ngưỡng tồn kho tối thiểu =====================
export function Norms() {
  const s = useApp();
  const p = usePerms();
  const edit = canDo(p, 'farm', 'edit');
  const [vals, setVals] = useState<Record<string, number>>(() => Object.fromEntries(s.items.map((i) => [i.id, i.minStock])));
  const dirty = s.items.some((i) => vals[i.id] !== i.minStock);
  const save = () => void s.run('items.setMinStock', { values: Object.fromEntries(s.items.filter((i) => vals[i.id] !== i.minStock).map((i) => [i.id, vals[i.id]])) }, { toast: 'Đã lưu ngưỡng tồn tối thiểu ✓' });
  const rows = s.items.filter((i) => i.kind !== 'tai_san');
  return (
    <Page title="Ngưỡng tồn kho tối thiểu" subtitle="Dưới ngưỡng → cảnh báo & gợi ý đề nghị mua" back id="B02" bar={edit ? <Button block size="lg" icon={Save} disabled={!dirty} onClick={save}>LƯU</Button> : undefined}>
      <DataTable rows={rows} rowKey={(i) => i.id} columns={[
        { key: 'n', label: 'Mặt hàng', render: (i) => <span><Badge className="mr-1.5">{i.wh}</Badge>{i.name}</span> },
        { key: 't', label: 'Tồn', render: (i) => <span className={isLow(i) ? 'font-bold text-danger' : ''}>{num(stockOf(i), 1)} {i.unit}</span>, align: 'right' },
        { key: 'm', label: 'Tối thiểu', render: (i) => <Input aria-label={`Tối thiểu ${i.name}`} className="h-10 w-28" inputMode="numeric" disabled={!edit} value={String(vals[i.id] ?? 0)} onChange={(e) => setVals({ ...vals, [i.id]: Number(e.target.value.replace(/\D/g, '')) || 0 })} suffix={i.unit} /> },
      ]} />
    </Page>
  );
}

// ===================== B03 — Hộp phê duyệt =====================
export function Approvals() {
  const approvals = useApp((s) => s.approvals).filter((a) => a.kind !== 'mua_hang');
  const [kind, setKind] = useState<ApprovalKind | 'all'>('all');
  const [tab, setTab] = useState<'pending' | 'done'>('pending');
  const list = approvals.filter((a) => (tab === 'pending' ? a.status === 'cho_duyet' : a.status !== 'cho_duyet') && (kind === 'all' || a.kind === kind));
  const kinds: ApprovalKind[] = ['xuat_ban', 'bo_chet'];
  return (
    <Page title="Hộp phê duyệt" back id="B03">
      <Tabs value={tab} onChange={setTab} tabs={[{ value: 'pending', label: 'Chờ duyệt', count: approvals.filter((a) => a.status === 'cho_duyet').length }, { value: 'done', label: 'Đã xử lý' }]} />
      <div className="flex flex-wrap gap-2">
        <Chip active={kind === 'all'} onClick={() => setKind('all')}>Tất cả</Chip>
        {kinds.map((k) => <Chip key={k} active={kind === k} onClick={() => setKind(k)} icon={kindIcon(k)}>{APPROVAL_KIND_LABEL[k]}</Chip>)}
      </div>
      {list.length ? <ListCard>{list.map((a) => <ApprovalRow key={a.id} a={a} />)}</ListCard> : <EmptyState icon={BadgeCheck} title="Không có phiếu" />}
      <Link to="/purchase" className="flex items-center gap-2 rounded-[12px] border border-dashed border-line px-4 py-3 text-[15px] text-ink-2 hover:bg-surface-2"><ShoppingCart className="size-5 text-[#0F766E]" /><span className="flex-1">Đề xuất mua hàng do kế toán xử lý</span><span className="font-semibold text-brand-600">Xem ›</span></Link>
    </Page>
  );
}

// ===================== B04 — Chi tiết phiếu =====================
export function ApprovalDetail() {
  const { id } = useParams();
  const s = useApp();
  const p = usePerms();
  const navigate = useNavigate();
  const a = s.approvals.find((x) => x.id === id);
  const [sheet, setSheet] = useState<'confirm' | 'reject' | null>(null);
  if (!a) return <Page title="Không tìm thấy phiếu" back><EmptyState icon={BadgeCheck} title="Phiếu không tồn tại" /></Page>;
  if (a.kind === 'mua_hang') return <Navigate to={`/purchase/${a.id}`} replace />;
  const canApprove = canDo(p, 'farm', 'approve') && a.status === 'cho_duyet';
  const animals = (a.animalIds ?? []).map((x) => s.animals.find((y) => y.id === x)!).filter(Boolean);
  const locked = animals.filter(isLocked);
  const blocked = a.kind === 'xuat_ban' && locked.length > 0;
  const totalW = sum(animals, (x) => x.currentWeight);
  const KI = kindIcon(a.kind);
  return (
    <Page title={APPROVAL_KIND_LABEL[a.kind]} subtitle={a.id} back id="B04" bar={canApprove ? (
      <>
        <Button variant="outline" size="lg" className="flex-1 border-danger text-danger" onClick={() => setSheet('reject')}>Từ chối</Button>
        <Button size="lg" className="flex-[2]" icon={Check} disabled={blocked} onClick={() => setSheet('confirm')}>Duyệt</Button>
      </>
    ) : undefined}>
      <Card className="p-4">
        <div className="flex items-start gap-3">
          <span className="grid size-12 place-items-center rounded-full" style={{ background: `${kindColor(a.kind)}1F`, color: kindColor(a.kind) }}><KI className="size-6" /></span>
          <div className="min-w-0 flex-1">
            <h2 className="text-h2">{a.title}</h2>
            <p className="text-[14px] text-muted">Lập bởi <b className="text-ink-2">{userName(a.requestedBy)}</b> · {fmtDateTime(a.at)}</p>
          </div>
          <StatusBadge status={a.status} />
        </div>
        {a.note && <p className="mt-3 text-[15px] text-ink-2">{a.note}</p>}
        {a.reason && <Callout tone="bad" className="mt-3" title="Lý do từ chối">{a.reason}</Callout>}
      </Card>
      {a.kind === 'xuat_ban' && (
        <>
          {blocked ? <Callout tone="bad" icon={Lock} title={`${locked.length} con đang ngừng thuốc — không thể duyệt`}>{locked.map((x) => `${x.earTag} (${x.withdrawalDrug}, mở khóa ${fmtDate(x.withdrawalUntil!)})`).join('; ')}. Yêu cầu Chiến bỏ các con này khỏi phiếu.</Callout> : <Callout tone="ok" icon={CircleCheck}>Kiểm tra tự động: <b>Không có con nào đang ngừng thuốc ✓</b></Callout>}
          <Card className="grid grid-cols-3 divide-x divide-line">
            <Stat className="p-3" label="Số con" value={animals.length} />
            <Stat className="p-3" label="Tổng cân" value={`${num(totalW)} kg`} />
            <Stat className="p-3" label="Ước tính" value={lakShort(totalW * (a.pricePerKg ?? 0))} sub={`${num(a.pricePerKg)} ₭/kg`} />
          </Card>
          <DataTable rows={animals} rowKey={(x) => x.id} rowHref={(x) => `/herd/animals/${x.id}`} columns={[
            { key: 't', label: 'Thẻ tai', render: (x) => <span className={cn('font-semibold', isLocked(x) && 'text-danger')}>{isLocked(x) && <Lock className="mr-1 inline size-4" />}{x.earTag}</span> },
            { key: 'g', label: 'Nhóm', render: (x) => STAGE[x.stage].short },
            { key: 'w', label: 'Cân nặng', render: (x) => `${x.currentWeight} kg`, align: 'right' },
            { key: 's', label: 'Trạng thái', render: (x) => (isLocked(x) ? <Badge tone="red" icon={Lock}>Ngừng thuốc</Badge> : <Badge tone="green">Khỏe</Badge>) },
          ]} />
          <KV k="Người mua" v={a.buyer} />
        </>
      )}
      {a.kind === 'bo_chet' && animals[0] && (
        <Card className="px-4"><dl className="divide-y divide-line">
          <KV k="Thẻ tai" v={<Link to={`/herd/animals/${animals[0].id}`} className="text-brand-600 underline">{animals[0].earTag}</Link>} />
          <KV k="Khu · nhóm" v={`${PEN[animals[0].penId].code} · ${STAGE[animals[0].stage].short}`} />
          <KV k="Nguyên nhân" v={a.cause} />
          <KV k="Giá vốn ghi giảm" v={lak(animals[0].purchaseCost)} />
        </dl></Card>
      )}
      {!!a.photos?.length && <Section title="Ảnh đính kèm" icon={Camera} count={a.photos.length}><PhotoStrip urls={a.photos} at={a.at} size={104} /></Section>}
      <Section title="Lịch sử" icon={History}>
        <Card className="p-4">
          <ol className="relative space-y-4 border-l-2 border-line pl-5">
            {a.history.map((h, i) => (
              <li key={i} className="relative">
                <span className="absolute -left-[27px] top-1 size-3.5 rounded-full bg-brand-600 ring-4 ring-surface" />
                <p className="flex items-center gap-2 text-[15px] font-semibold"><Avatar name={userName(h.by)} size={22} /> {userName(h.by)} <span className="font-normal text-muted">· {fmtDateTime(h.at)}</span></p>
                <p className="text-[15px] text-ink-2">{h.text}</p>
              </li>
            ))}
          </ol>
        </Card>
      </Section>
      <ConfirmSheet open={sheet !== null} mode={sheet ?? 'confirm'} title={sheet === 'reject' ? 'Từ chối phiếu' : `Duyệt “${a.title}”?`} confirmLabel="Duyệt" onClose={() => setSheet(null)} onConfirm={(reason) => { const ok = sheet === 'confirm'; void s.run('approvals.decide', { id: a.id, approve: ok, reason }, { toast: ok ? `Đã duyệt “${a.title}” ✓` : 'Đã từ chối phiếu', kind: ok ? 'success' : 'info' }).then((r) => r && navigate('/farm/approvals')); }}>
        {sheet === 'confirm' && <p className="text-ink-2">{a.kind === 'xuat_ban' ? `Đàn sẽ giảm ${animals.length} con. Quang ghi tiền bán vào sổ.` : 'Đàn sẽ giảm 1 con.'}</p>}
      </ConfirmSheet>
    </Page>
  );
}

// ===================== B05 — Trung tâm cảnh báo =====================
export function Alerts() {
  const s = useApp();
  const p = usePerms();
  const all = useMemo(() => alertsFor(computeAlerts(s), p), [s, p]);
  const [group, setGroup] = useState<Alert['group'] | 'all'>('all');
  const groups: Alert['group'][] = ['Đàn', 'Thú y', 'Thức ăn', 'Vùng trồng', 'Kho', 'Xăng dầu'];
  const list = all.filter((a) => group === 'all' || a.group === group);
  return (
    <Page title="Trung tâm cảnh báo" subtitle={`${all.length} cảnh báo`} back id="B05">
      <div className="-mx-4 flex gap-2 overflow-x-auto px-4 pb-1 scrollbar-none md:mx-0 md:flex-wrap md:px-0">
        <Chip active={group === 'all'} onClick={() => setGroup('all')}>Tất cả</Chip>
        {groups.map((g) => <Chip key={g} active={group === g} onClick={() => setGroup(g)} count={all.filter((a) => a.group === g).length}>{g}</Chip>)}
      </div>
      {list.length ? <ListCard>{list.map((a) => <AlertRow key={a.id} level={a.level} title={a.title} desc={`${a.group} · ${a.desc}`} to={a.link} action={a.action} />)}</ListCard> : <EmptyState icon={CircleCheck} title="Không có cảnh báo" />}
    </Page>
  );
}

