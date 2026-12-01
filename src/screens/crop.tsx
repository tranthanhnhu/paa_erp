// Trồng trọt — Tùng quản lý chi tiết từng lô: mùa vụ, theo dõi phát triển, chi phí, thu hoạch (phiếu thành phẩm), năng suất.
import { useMemo, useState } from 'react';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import {
  Map as MapIcon, Search, Scissors, Leaf, Check, Plus, Users, Package, Warehouse, Beef, Archive, ListChecks, ArrowRight, TriangleAlert, Sprout,
  Wallet, CalendarRange, Printer, Trash2, Scale, BarChart3, Ruler, Flag, FileText, Target,
} from 'lucide-react';
import { useApp, useEffectiveUser, usePerms, type HarvestLog } from '@/store/app';
import {
  CROP_STAGE_COLOR, CROP_STAGE_LABEL, FERTILIZERS, WORK_KINDS, DEST_LABEL, PRODUCT_LABEL, MAP_IMAGE, MAP_SIZE, MAP_BUILDINGS, MAP_SUMMARY, GROWTH_LABEL, CROP_ISSUES,
  COST_KIND_LABEL, COST_KIND_COLOR, type Plot, type HarvestDest, type Growth, type CostKind, type Season, type Inspection,
} from '@/mock/crop';
import { PENS } from '@/mock/herd';
import { userName } from '@/mock/users';
import { currentSeason, feedNeed, latestInspection, plotNeedsCare, plotReadiness, plotStock, seasonStats, stockOf } from '@/lib/derive';
import { canDo } from '@/lib/permissions';
import { TODAY, TODAY_ISO, fmtLongDate, fmtDate, fmtDM, fmtTime, num, dec, isoDate, addDays, daysBetween, lak, lakShort } from '@/lib/format';
import { cn, sum } from '@/lib/utils';
import { farmName } from '@/domain/settings';
import { NumInput } from '@/screens/catalog';
import { Page } from '@/components/shell';
import { DataTable, KpiCard, Logo } from '@/components/blocks';
import { Badge, Button, Callout, Card, ChipGroup, EmptyState, Field, Input, KV, ListCard, ListItem, MultiChips, Section, SeeAll, Stepper, Tabs, Textarea, Stat, TileChoice, Select } from '@/components/ui';
import { ConfirmSheet, PhotoPicker, Sheet, photoUrls, type Photo, PhotoStrip } from '@/components/overlay';
import { useTodos } from '@/screens/common';

const CROP = '#65A30D';
const MAP_SRC = `${import.meta.env.BASE_URL}${MAP_IMAGE}`;
const GROWTH_TONE: Record<Growth, 'green' | 'gray' | 'red'> = { tot: 'green', binh_thuong: 'gray', cham: 'red' };
const tons = (kg: number) => `${dec(kg / 1000, kg >= 100_000 ? 0 : 1)} t`;
const useCostsVisible = () => {
  const p = usePerms();
  return canDo(p, 'crop', 'edit') || canDo(p, 'crop', 'confirm') || canDo(p, 'accounting', 'edit') || canDo(p, 'cash', 'view') || canDo(p, 'farm', 'approve');
};

/** Sơ đồ khu vực (ảnh đo đạc) + các lô bấm được + chuồng trại; ⚠ = lô có vấn đề ở lần kiểm tra gần nhất. */
function FarmMap({ filter, onPick, selected, compact }: { filter: 'all' | 'ngo' | 'co'; onPick: (p: Plot) => void; selected?: string; compact?: boolean }) {
  const harvests = useApp((s) => s.harvests);
  const plots = useApp((s) => s.plots);
  const inspections = useApp((s) => s.inspections);
  const navigate = useNavigate();
  return (
    <svg viewBox={`0 0 ${MAP_SIZE.w} ${MAP_SIZE.h}`} className={cn('mx-auto h-auto w-full rounded-[14px] bg-[#f4f1e6]', compact ? 'max-w-[560px]' : 'max-w-[900px]')} role="img" aria-label="Sơ đồ vùng trồng trang trại">
      <image href={MAP_SRC} x="0" y="0" width={MAP_SIZE.w} height={MAP_SIZE.h} preserveAspectRatio="xMidYMid meet" />
      {plots.map((p) => {
        const dim = filter !== 'all' && p.crop !== filter;
        const cx = sum(p.polygon, (x) => x[0]) / p.polygon.length;
        const cy = sum(p.polygon, (x) => x[1]) / p.polygon.length;
        const stock = plotStock(harvests, p.id);
        const sel = selected === p.id;
        const warn = plotNeedsCare(latestInspection(inspections, p.id));
        return (
          <g key={p.id} role="button" tabIndex={0} aria-label={`Lô ${p.code}, ${p.cropName}, ${dec(p.areaHa, 1)} ha${p.irrigated ? ', có tưới' : ''}${warn ? ', cần chú ý' : ''}`} onClick={() => onPick(p)} onKeyDown={(e) => e.key === 'Enter' && onPick(p)} className="cursor-pointer outline-none" opacity={dim ? 0.25 : 1}>
            <polygon points={p.polygon.map((x) => x.join(',')).join(' ')} fill={CROP_STAGE_COLOR[p.stageKey]} fillOpacity={sel ? 0.75 : 0.5} stroke={sel ? '#111827' : p.irrigated ? '#1D4ED8' : '#ffffff'} strokeWidth={sel ? 7 : 4} strokeDasharray={p.irrigated ? undefined : '12 8'} strokeLinejoin="round" />
            <g pointerEvents="none">
              <rect x={cx - 46} y={cy - 34} width="92" height={stock > 0 ? 82 : 58} rx="12" fill="#ffffff" fillOpacity="0.88" />
              <text x={cx} y={cy - 4} textAnchor="middle" fontSize="30" fontWeight="800" fill="#1a2e05">{p.code}</text>
              <text x={cx} y={cy + 18} textAnchor="middle" fontSize="19" fontWeight="600" fill="#365314">{dec(p.areaHa, 1)} ha</text>
              {stock > 0 && <text x={cx} y={cy + 42} textAnchor="middle" fontSize="19" fontWeight="800" fill="#92400E">📦 {dec(stock / 1000, 1)} t</text>}
              {warn && (
                <g>
                  <circle cx={cx + 46} cy={cy - 34} r="17" fill="#DC2626" stroke="#fff" strokeWidth="4" />
                  <text x={cx + 46} y={cy - 27} textAnchor="middle" fontSize="22" fontWeight="900" fill="#fff">!</text>
                </g>
              )}
            </g>
          </g>
        );
      })}
      {MAP_BUILDINGS.filter((b) => b.penId).map((b) => (
        <g key={b.no} role="link" tabIndex={0} aria-label={`${b.name} — ${PENS.find((x) => x.id === b.penId)?.code}`} className="cursor-pointer outline-none" onClick={() => navigate(`/herd/pens/${b.penId}`)} onKeyDown={(e) => e.key === 'Enter' && navigate(`/herd/pens/${b.penId}`)}>
          <circle cx={b.at[0]} cy={b.at[1]} r="26" fill="#B45309" stroke="#fff" strokeWidth="5" />
          <text x={b.at[0]} y={b.at[1] + 9} textAnchor="middle" fontSize="24" fontWeight="800" fill="#fff" pointerEvents="none">{b.penId}</text>
        </g>
      ))}
    </svg>
  );
}

function useCropStats() {
  const s = useApp();
  const stock = sum(s.plots, (p) => plotStock(s.harvests, p.id));
  const cutToday = sum(s.harvests.filter((h) => h.date === TODAY_ISO && h.kind === 'cat'), (h) => h.kg);
  const fertDue = s.fert.filter((f) => f.status === 'ke_hoach' && f.date <= TODAY_ISO);
  const care = s.plots.filter((p) => plotNeedsCare(latestInspection(s.inspections, p.id)));
  const ready = s.plots.filter((p) => plotReadiness(p, currentSeason(s.seasons, p.id), s.harvests).ready);
  return { stock, cutToday, fertDue, care, ready };
}

function HealthBadges({ i }: { i?: Inspection }) {
  if (!i) return <span className="text-caption text-muted">Chưa kiểm tra</span>;
  return (
    <span className="flex flex-wrap items-center gap-1">
      {i.growth && <Badge tone={GROWTH_TONE[i.growth]}>{GROWTH_LABEL[i.growth]}</Badge>}
      {(i.issues ?? []).map((x) => <Badge key={x} tone="red" icon={TriangleAlert}>{x}</Badge>)}
      {i.heightCm ? <Badge icon={Ruler}>{num(i.heightCm)} cm</Badge> : null}
    </span>
  );
}

// ===================== Trang chủ Tùng =====================
export function CropHome() {
  const user = useEffectiveUser();
  const navigate = useNavigate();
  const s = useApp();
  const todos = useTodos().filter((t) => !t.done);
  const st = useCropStats();
  return (
    <Page title={`Chào ${user?.name} 👋`} subtitle={fmtLongDate(TODAY)} root wide>
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        <KpiCard icon={Target} color={CROP} label="Lô đến lứa thu" value={st.ready.length} unit="lô" to="/crop/plan" />
        <KpiCard icon={TriangleAlert} color="#DC2626" label="Lô cần chú ý" value={st.care.length} unit="lô" to="/crop" />
        <KpiCard icon={Package} color="#92400E" label="Kho ảo các lô" value={dec(st.stock / 1000, 1)} unit="tấn" to="/crop/harvest" />
        <KpiCard icon={Leaf} color="#CA8A04" label="Cần bón" value={st.fertDue.length} unit="lô" to="/crop/fert" />
      </div>
      <div className="grid grid-cols-3 gap-2">
        <Link to="/crop/inspect"><Button block size="lg" icon={Search} className="h-auto! min-h-14 flex-col gap-0.5! px-1! py-2 text-[15px]! sm:flex-row sm:gap-2! sm:px-5! sm:text-[17px]!">Kiểm tra</Button></Link>
        <Link to="/crop/harvest"><Button block size="lg" variant="secondary" icon={Scissors} className="h-auto! min-h-14 flex-col gap-0.5! px-1! py-2 text-[15px]! sm:flex-row sm:gap-2! sm:px-5! sm:text-[17px]!">Thu hoạch</Button></Link>
        <Link to="/crop/plan"><Button block size="lg" variant="outline" icon={Target} className="h-auto! min-h-14 flex-col gap-0.5! px-1! py-2 text-[15px]! sm:flex-row sm:gap-2! sm:px-5! sm:text-[17px]!">Kế hoạch</Button></Link>
      </div>
      {st.care.length > 0 && (
        <Section title="Lô cần chú ý" icon={TriangleAlert} count={st.care.length}>
          <ListCard>{st.care.map((p) => { const i = latestInspection(s.inspections, p.id)!; return <ListItem key={p.id} to={`/crop/plots/${p.id}`} icon={TriangleAlert} iconColor="#DC2626" title={`Lô ${p.code} · ${p.cropName}`} subtitle={`${fmtDM(i.date)}: ${i.note}`} meta={<HealthBadges i={i} />} />; })}</ListCard>
        </Section>
      )}
      <Section title="Bản đồ vùng trồng" icon={MapIcon} action={<SeeAll to="/crop" label="Mở" />}>
        <Card className="p-2"><FarmMap compact filter="all" onPick={(p) => navigate(`/crop/plots/${p.id}`)} /></Card>
      </Section>
      <Section title="Việc hôm nay" icon={ListChecks} count={todos.length} action={<SeeAll to="/todo" />}>
        <ListCard>{todos.slice(0, 5).map((t) => <ListItem key={t.id} icon={t.icon} iconColor={t.color} title={t.title} subtitle={t.sub} to={t.to} />)}</ListCard>
      </Section>
    </Page>
  );
}

// ===================== F01 — Bản đồ & các lô =====================
export function PlotMap() {
  const s = useApp();
  const [filter, setFilter] = useState<'all' | 'ngo' | 'co'>('all');
  const [pick, setPick] = useState<Plot | null>(null);
  const navigate = useNavigate();
  const area = (c: 'ngo' | 'co') => sum(s.plots.filter((p) => p.crop === c), (p) => p.areaHa);
  return (
    <Page title="Vùng trồng" subtitle={`${farmName()} · tổng ${dec(MAP_SUMMARY.totalHa, 1)} ha`} back id="F01" wide actions={<Link to="/crop/yield"><Button size="sm" variant="secondary" icon={BarChart3}>Năng suất</Button></Link>}>
      <ChipGroup value={filter} onChange={setFilter} options={[{ value: 'all', label: 'Tất cả' }, { value: 'co', label: '🌱 Cỏ' }, { value: 'ngo', label: '🌽 Ngô' }]} />
      <Card className="p-2"><FarmMap filter={filter} onPick={setPick} selected={pick?.id} /></Card>
      <div className="flex flex-wrap gap-x-4 gap-y-1.5 text-caption text-ink-2">
        {(Object.keys(CROP_STAGE_LABEL) as Plot['stageKey'][]).map((k) => <span key={k} className="flex items-center gap-1.5"><span className="size-3 rounded-sm" style={{ background: CROP_STAGE_COLOR[k] }} />{CROP_STAGE_LABEL[k]}</span>)}
        <span className="flex items-center gap-1.5"><span className="h-0 w-5 border-t-[3px] border-[#1D4ED8]" />Có tưới</span>
        <span className="flex items-center gap-1.5"><span className="h-0 w-5 border-t-[3px] border-dashed border-muted" />Không tưới</span>
        <span><b className="text-danger">!</b> = cần chú ý · 📦 = tồn kho ảo · <b className="text-[#B45309]">K1–K3</b> = chuồng</span>
      </div>
      <Card className="grid grid-cols-2 divide-line sm:grid-cols-4 sm:divide-x">
        <Stat className="p-3" label="Cỏ / ngô" value={`${dec(area('co'), 1)} / ${dec(area('ngo'), 1)} ha`} />
        <Stat className="p-3" label="Có tưới" value={`${dec(sum(s.plots.filter((p) => p.irrigated), (p) => p.areaHa), 1)} ha`} />
        <Stat className="p-3" label="Không tưới" value={`${dec(sum(s.plots.filter((p) => !p.irrigated), (p) => p.areaHa), 1)} ha`} />
        <Stat className="p-3" label="Rừng · hồ" value={`${dec(MAP_SUMMARY.forestHa, 1)} · ${dec(MAP_SUMMARY.pondHa, 1)} ha`} />
      </Card>
      <DataTable rows={s.plots.filter((p) => filter === 'all' || p.crop === filter)} rowKey={(p) => p.id} rowHref={(p) => `/crop/plots/${p.id}`} columns={[
        { key: 'c', label: 'Lô', render: (p) => <span className="flex items-center gap-2 font-bold"><span className="size-3 rounded-sm" style={{ background: CROP_STAGE_COLOR[p.stageKey] }} />{p.code}</span> },
        { key: 't', label: 'Cây trồng', render: (p) => `${p.cropName} · ${dec(p.areaHa, 1)} ha` },
        { key: 'h', label: 'Tình trạng', render: (p) => <HealthBadges i={latestInspection(s.inspections, p.id)} /> },
        { key: 'r', label: 'Thu hoạch', render: (p) => { const r = plotReadiness(p, currentSeason(s.seasons, p.id), s.harvests); return <span className={cn(r.ready && 'font-semibold text-brand-600')}>{r.label}</span>; } },
      ]} />
      <Sheet open={!!pick} onClose={() => setPick(null)} title={pick ? `Lô ${pick.code}` : ''} footer={<Button block size="lg" onClick={() => pick && navigate(`/crop/plots/${pick.id}`)}>Mở chi tiết lô</Button>}>
        {pick && <dl className="divide-y divide-line pt-1"><KV k="Cây trồng" v={`${pick.cropName} · ${pick.variety}`} /><KV k="Người quản lý" v={pick.manager} /><KV k="Diện tích" v={`${dec(pick.areaHa, 1)} ha`} /><KV k="Tình trạng" v={<HealthBadges i={latestInspection(s.inspections, pick.id)} />} /><KV k="Thu hoạch" v={plotReadiness(pick, currentSeason(s.seasons, pick.id), s.harvests).label} /><KV k="Kho ảo" v={`${num(plotStock(s.harvests, pick.id))} kg`} /></dl>}
      </Sheet>
    </Page>
  );
}

// ===================== F02 — Chi tiết lô =====================
export function PlotDetail() {
  const { id } = useParams();
  const s = useApp();
  const perms = usePerms();
  const showCost = useCostsVisible();
  const [tab, setTab] = useState<'thu' | 'kt' | 'cp' | 'bon' | 'vu'>('thu');
  const [editing, setEditing] = useState(false);
  const [costOpen, setCostOpen] = useState(false);
  const p = s.plots.find((x) => x.id === id);
  if (!p) return <Page title="Không tìm thấy lô" back><EmptyState icon={MapIcon} title="Lô không tồn tại" /></Page>;
  const season = currentSeason(s.seasons, p.id);
  const st = season ? seasonStats(season, p, s.harvests, s.plotCosts) : undefined;
  const ready = plotReadiness(p, season, s.harvests);
  const stock = plotStock(s.harvests, p.id);
  const logs = s.harvests.filter((h) => h.plotId === p.id).sort((a, b) => (a.date + a.time < b.date + b.time ? 1 : -1));
  const ferts = s.fert.filter((f) => f.plotId === p.id).sort((a, b) => (a.date < b.date ? 1 : -1));
  const insp = s.inspections.filter((i) => i.plotId === p.id).sort((a, b) => b.at.localeCompare(a.at));
  const costs = s.plotCosts.filter((c) => c.plotId === p.id).sort((a, b) => b.date.localeCompare(a.date));
  const seasons = s.seasons.filter((x) => x.plotId === p.id).sort((a, b) => b.startDate.localeCompare(a.startDate));
  const last = insp[0];
  return (
    <Page title={`Lô ${p.code}`} subtitle={`${p.cropName} · ${dec(p.areaHa, 1)} ha${p.irrigated ? ' · có tưới' : ''}`} back id="F02" wide actions={canDo(perms, 'crop', 'edit') ? <Button size="sm" variant="secondary" onClick={() => setEditing(true)}>Sửa lô</Button> : undefined} bar={canDo(perms, 'crop', 'create') ? (
      <>
        <Link to={`/crop/inspect?plot=${p.id}`} className="flex-1"><Button block variant="outline" icon={Search}>Kiểm tra</Button></Link>
        <Link to={`/crop/harvest?plot=${p.id}&new=1`} className="flex-1"><Button block icon={Scissors}>Thu hoạch</Button></Link>
      </>
    ) : undefined}>
      <div className="grid gap-3 lg:grid-cols-2">
        <Card className="space-y-3 p-4">
          <div className="flex items-start gap-3">
            <span className="grid size-12 shrink-0 place-items-center rounded-full" style={{ background: `${CROP_STAGE_COLOR[p.stageKey]}55` }}><Sprout className="size-6 text-[#365314]" /></span>
            <div className="min-w-0 flex-1">
              <p className="text-h2">{season ? `Vụ ${season.cropName}` : 'Chưa có vụ đang trồng'}</p>
              <p className="text-[14px] text-muted">{season ? `${season.variety} · từ ${fmtDate(season.startDate)} (${daysBetween(season.startDate, TODAY_ISO)} ngày)` : 'Bắt đầu vụ mới ở thẻ Mùa vụ'} · {p.manager}</p>
            </div>
          </div>
          <div className={cn('flex items-center gap-2 rounded-[12px] px-3 py-2.5 text-[15px] font-semibold', ready.ready ? 'bg-green-50 text-green-800 dark:bg-green-500/10 dark:text-green-300' : 'bg-surface-2 text-ink-2')}><Target className="size-5 shrink-0" />{ready.label}</div>
          <div>
            <p className="mb-1 text-caption font-semibold text-muted">Kiểm tra gần nhất{last ? ` · ${fmtDM(last.date)} ${fmtTime(last.at)} · ${userName(last.by)}` : ''}</p>
            <HealthBadges i={last} />
            {last && <p className="mt-1 text-[15px] text-ink-2">{last.note}</p>}
          </div>
        </Card>
        <div className="grid grid-cols-2 gap-3">
          <KpiCard icon={Scale} color={CROP} label="Thu vụ này" value={st ? dec(st.kg / 1000, 1) : '—'} unit="tấn" note={st ? `${st.cuts} lần thu` : undefined} />
          <KpiCard icon={BarChart3} color="#0369A1" label="Năng suất" value={st ? dec(st.tPerHa, 1) : '—'} unit="t/ha" />
          {showCost && <KpiCard icon={Wallet} color="#0F766E" label="Chi phí vụ" value={st ? lakShort(st.cost) : '—'} />}
          {showCost && <KpiCard icon={Wallet} color="#BE123C" label="Giá thành" value={st?.kg ? num(st.costPerKg) : '—'} unit="₭/kg" />}
          {!showCost && <KpiCard icon={Package} color="#92400E" label="Kho ảo" value={num(stock)} unit="kg" />}
        </div>
      </div>
      {stock > 0 && (
        <Card className="flex items-center gap-4 p-4">
          <span className="grid size-12 place-items-center rounded-full bg-amber-100 text-amber-700"><Package className="size-6" /></span>
          <div className="flex-1"><p className="text-caption text-muted">Đang để ở kho ảo của lô (chưa chuyển đi)</p><p className="num text-display">{num(stock)} kg</p></div>
          <Link to={`/crop/harvest?plot=${p.id}`}><Button size="sm" iconRight={ArrowRight}>Chuyển đi</Button></Link>
        </Card>
      )}
      <Tabs value={tab} onChange={setTab} tabs={[
        { value: 'thu', label: 'Thu hoạch', count: logs.filter((h) => h.kind === 'cat').length },
        { value: 'kt', label: 'Theo dõi', count: insp.length },
        ...(showCost ? [{ value: 'cp' as const, label: 'Chi phí', count: costs.length }] : []),
        { value: 'bon', label: 'Bón phân', count: ferts.length },
        { value: 'vu', label: 'Mùa vụ', count: seasons.length },
      ]} />
      {tab === 'thu' && <HarvestList logs={logs} />}
      {tab === 'kt' && <InspectList list={insp} />}
      {tab === 'cp' && showCost && (
        <>
          {canDo(perms, 'crop', 'edit') && <Button variant="outline" icon={Plus} onClick={() => setCostOpen(true)}>Thêm chi phí</Button>}
          <CostList costs={costs} seasons={seasons} />
        </>
      )}
      {tab === 'bon' && (ferts.length ? <ListCard>{ferts.map((f) => <ListItem key={f.id} icon={Leaf} iconColor={f.status === 'da_bon' ? '#16A34A' : '#CA8A04'} title={`${f.fertilizer} · ${num(f.kg)} kg`} subtitle={`${fmtDate(f.date)}${f.by ? ` · ${f.by}` : ''}`} right={<Badge tone={f.status === 'da_bon' ? 'green' : 'yellow'}>{f.status === 'da_bon' ? 'Đã bón' : 'Kế hoạch'}</Badge>} to="/crop/fert" />)}</ListCard> : <EmptyState icon={Leaf} title="Chưa có lịch bón" />)}
      {tab === 'vu' && <SeasonsTab plot={p} seasons={seasons} />}
      <PlotEditSheet plot={p} open={editing} onClose={() => setEditing(false)} />
      {costOpen && <CostSheet plotId={p.id} onClose={() => setCostOpen(false)} />}
    </Page>
  );
}

function CostList({ costs, seasons }: { costs: ReturnType<typeof useApp.getState>['plotCosts']; seasons: Season[] }) {
  const s = useApp();
  const p = usePerms();
  const [del, setDel] = useState<string | null>(null);
  if (!costs.length) return <EmptyState icon={Wallet} title="Chưa ghi chi phí" text="Giống, phân, thuốc, công, máy & dầu… ghi theo từng lô để tính giá thành." />;
  const bySeason = seasons.map((x) => ({ x, list: costs.filter((c) => c.seasonId === x.id) })).filter((g) => g.list.length);
  const loose = costs.filter((c) => !c.seasonId || !seasons.some((x) => x.id === c.seasonId));
  const row = (c: (typeof costs)[number]) => (
    <div key={c.id} className="flex items-center gap-3 px-4 py-3">
      <span className="size-3 shrink-0 rounded-full" style={{ background: COST_KIND_COLOR[c.kind] }} />
      <div className="min-w-0 flex-1"><p className="font-semibold">{c.desc}</p><p className="text-caption text-muted">{fmtDate(c.date)} · {COST_KIND_LABEL[c.kind]} · {userName(c.by)}</p></div>
      <b className="num">{lak(c.amountLAK)}</b>
      {canDo(p, 'crop', 'edit') && <button type="button" aria-label={`Xoá ${c.desc}`} className="grid size-11 place-items-center rounded-full text-muted hover:bg-surface-2" onClick={() => setDel(c.id)}><Trash2 className="size-4" /></button>}
    </div>
  );
  return (
    <>
      {bySeason.map(({ x, list }) => (
        <Section key={x.id} title={`Vụ ${x.cropName} · ${fmtDM(x.startDate)}${x.endDate ? `–${fmtDM(x.endDate)}` : ''}`} action={<b className="num">{lak(sum(list, (c) => c.amountLAK))}</b>}>
          <KindBar list={list} />
          <ListCard>{list.map(row)}</ListCard>
        </Section>
      ))}
      {loose.length > 0 && <Section title="Ngoài vụ"><ListCard>{loose.map(row)}</ListCard></Section>}
      <ConfirmSheet open={!!del} onClose={() => setDel(null)} mode="confirm" title="Xoá dòng chi phí?" confirmLabel="Xoá" onConfirm={() => del && void s.run('crop.costDelete', { id: del }, { toast: 'Đã xoá' })} />
    </>
  );
}

function KindBar({ list }: { list: { kind: CostKind; amountLAK: number }[] }) {
  const total = sum(list, (c) => c.amountLAK) || 1;
  const kinds = (Object.keys(COST_KIND_LABEL) as CostKind[]).map((k) => ({ k, v: sum(list.filter((c) => c.kind === k), (c) => c.amountLAK) })).filter((x) => x.v > 0);
  return (
    <div>
      <div className="flex h-3 overflow-hidden rounded-full">{kinds.map((x) => <span key={x.k} style={{ width: `${(x.v / total) * 100}%`, background: COST_KIND_COLOR[x.k] }} />)}</div>
      <div className="mt-1.5 flex flex-wrap gap-x-3 gap-y-1 text-caption text-ink-2">{kinds.map((x) => <span key={x.k} className="flex items-center gap-1"><span className="size-2.5 rounded-full" style={{ background: COST_KIND_COLOR[x.k] }} />{COST_KIND_LABEL[x.k]} {Math.round((x.v / total) * 100)}%</span>)}</div>
    </div>
  );
}

function CostSheet({ plotId, onClose }: { plotId: string; onClose: () => void }) {
  const s = useApp();
  const [kind, setKind] = useState<CostKind>('phan_bon');
  const [desc, setDesc] = useState('');
  const [amount, setAmount] = useState(0);
  const [date, setDate] = useState(TODAY_ISO);
  const save = () => void s.run('crop.costAdd', { plotId, kind, desc: desc.trim(), amount, currency: 'LAK', date }, { toast: 'Đã ghi chi phí ✓' }).then((r) => r && onClose());
  return (
    <Sheet open onClose={onClose} title={`Chi phí lô ${plotId}`} footer={<Button block size="lg" disabled={desc.trim().length < 2 || amount <= 0} onClick={save}>LƯU CHI PHÍ</Button>}>
      <div className="space-y-4 pt-2">
        <Field label="Loại chi phí"><ChipGroup value={kind} onChange={setKind} options={(Object.keys(COST_KIND_LABEL) as CostKind[]).map((k) => ({ value: k, label: COST_KIND_LABEL[k] }))} /></Field>
        <Field label="Nội dung" required><Input value={desc} onChange={(e) => setDesc(e.target.value)} placeholder="vd Giống ngô CP888 — 40 kg" /></Field>
        <div className="grid grid-cols-2 gap-3">
          <Field label="Số tiền"><NumInput value={amount} onChange={setAmount} suffix="₭" label="Số tiền" /></Field>
          <Field label="Ngày"><Input type="date" value={date} max={TODAY_ISO} onChange={(e) => setDate(e.target.value)} /></Field>
        </div>
        <p className="text-caption text-muted">Tự gắn vào vụ đang trồng của lô vào ngày đó. Chi phí lô dùng để tính giá thành cỏ / ngô, không thay sổ thu chi của Quang.</p>
      </div>
    </Sheet>
  );
}

function SeasonsTab({ plot, seasons }: { plot: Plot; seasons: Season[] }) {
  const s = useApp();
  const p = usePerms();
  const [startOpen, setStartOpen] = useState(false);
  const [end, setEnd] = useState<Season | null>(null);
  const [expect, setExpect] = useState<Season | null>(null);
  const edit = canDo(p, 'crop', 'edit');
  const cur = seasons.find((x) => x.status === 'dang_trong');
  return (
    <>
      {edit && <Button variant="outline" icon={Plus} onClick={() => setStartOpen(true)}>{cur ? 'Kết thúc vụ này & bắt đầu vụ mới' : 'Bắt đầu vụ mới'}</Button>}
      {seasons.length ? (
        <div className="space-y-2.5">
          {seasons.map((x) => {
            const st = seasonStats(x, plot, s.harvests, s.plotCosts);
            return (
              <Card key={x.id} className="space-y-2 p-4">
                <div className="flex items-start gap-2">
                  <div className="min-w-0 flex-1">
                    <p className="font-bold">{x.cropName} · {x.variety}</p>
                    <p className="text-[14px] text-muted">{fmtDate(x.startDate)} → {x.endDate ? fmtDate(x.endDate) : x.expectedHarvest ? `dự kiến ${fmtDate(x.expectedHarvest)}` : 'đang trồng'}</p>
                  </div>
                  <Badge tone={x.status === 'dang_trong' ? 'green' : 'gray'}>{x.status === 'dang_trong' ? 'Đang trồng' : 'Đã kết thúc'}</Badge>
                </div>
                <div className="grid grid-cols-3 gap-2 text-center">
                  <div className="rounded-[10px] bg-surface-2 p-2"><p className="num font-extrabold">{tons(st.kg)}</p><p className="text-[12px] text-muted">{st.cuts} lần thu</p></div>
                  <div className="rounded-[10px] bg-surface-2 p-2"><p className="num font-extrabold">{dec(st.tPerHa, 1)}</p><p className="text-[12px] text-muted">t/ha</p></div>
                  <div className="rounded-[10px] bg-surface-2 p-2"><p className="num font-extrabold">{st.kg ? `${num(st.costPerKg)} ₭` : '—'}</p><p className="text-[12px] text-muted">/kg</p></div>
                </div>
                {x.note && <p className="text-[14px] text-ink-2">{x.note}</p>}
                {edit && x.status === 'dang_trong' && (
                  <div className="flex flex-wrap gap-2">
                    {x.crop === 'ngo' && <Button size="sm" variant="ghost" icon={CalendarRange} onClick={() => setExpect(x)}>Ngày thu dự kiến</Button>}
                    <Button size="sm" variant="ghost" icon={Flag} onClick={() => setEnd(x)}>Kết thúc vụ</Button>
                  </div>
                )}
              </Card>
            );
          })}
        </div>
      ) : <EmptyState icon={CalendarRange} title="Chưa có mùa vụ" />}
      {startOpen && <SeasonStartSheet plot={plot} onClose={() => setStartOpen(false)} />}
      <ConfirmSheet open={!!end} onClose={() => setEnd(null)} mode="confirm" title="Kết thúc vụ hôm nay?" confirmLabel="Kết thúc vụ" onConfirm={() => end && void s.run('crop.seasonEnd', { id: end.id }, { toast: 'Đã kết thúc vụ ✓' })}>
        <p className="text-ink-2">Năng suất và giá thành của vụ được chốt lại. Phiếu thu hoạch sau ngày này tính vào vụ sau.</p>
      </ConfirmSheet>
      {expect && <ExpectSheet season={expect} onClose={() => setExpect(null)} />}
    </>
  );
}

function ExpectSheet({ season, onClose }: { season: Season; onClose: () => void }) {
  const s = useApp();
  const [d, setD] = useState(season.expectedHarvest ?? isoDate(addDays(new Date(`${season.startDate}T00:00:00`), 90)));
  return (
    <Sheet open onClose={onClose} title="Ngày thu hoạch dự kiến" footer={<Button block size="lg" disabled={d <= season.startDate} onClick={() => void s.run('crop.seasonUpdate', { id: season.id, expectedHarvest: d }, { toast: 'Đã lưu ✓' }).then((r) => r && onClose())}>LƯU</Button>}>
      <div className="space-y-3 pt-2">
        <Field label="Dự kiến thu hoạch" hint={`Gieo ${fmtDate(season.startDate)} · ngô ủ chua thường 85–95 ngày`}><Input type="date" value={d} min={season.startDate} onChange={(e) => setD(e.target.value)} /></Field>
      </div>
    </Sheet>
  );
}

function SeasonStartSheet({ plot, onClose }: { plot: Plot; onClose: () => void }) {
  const s = useApp();
  const [crop, setCrop] = useState<'ngo' | 'co'>(plot.crop === 'co' ? 'co' : 'ngo');
  const [cropName, setCropName] = useState(plot.crop === 'trong' ? '' : plot.cropName);
  const [variety, setVariety] = useState(plot.variety === '—' ? '' : plot.variety);
  const [start, setStart] = useState(TODAY_ISO);
  const [expect, setExpect] = useState('');
  const [note, setNote] = useState('');
  const save = () => void s.run('crop.seasonStart', { plotId: plot.id, crop, cropName: cropName.trim(), variety: variety.trim(), startDate: start, expectedHarvest: crop === 'ngo' && expect ? expect : undefined, note: note.trim() || undefined }, { toast: `Đã bắt đầu vụ mới lô ${plot.code} ✓` }).then((r) => r && onClose());
  return (
    <Sheet open onClose={onClose} title={`Vụ mới · lô ${plot.code}`} footer={<Button block size="lg" disabled={!cropName.trim()} onClick={save}>BẮT ĐẦU VỤ</Button>}>
      <div className="space-y-4 pt-2">
        <Field label="Loại"><ChipGroup value={crop} onChange={setCrop} options={[{ value: 'ngo', label: '🌽 Ngô' }, { value: 'co', label: '🌱 Cỏ' }]} /></Field>
        <Field label="Cây trồng" required><Input value={cropName} onChange={(e) => setCropName(e.target.value)} placeholder={crop === 'ngo' ? 'vd Ngô ủ chua' : 'vd Cỏ voi'} /></Field>
        <Field label="Giống"><Input value={variety} onChange={(e) => setVariety(e.target.value)} placeholder="vd CP888" /></Field>
        <div className="grid grid-cols-2 gap-3">
          <Field label="Ngày gieo / trồng"><Input type="date" value={start} onChange={(e) => setStart(e.target.value)} /></Field>
          {crop === 'ngo' && <Field label="Dự kiến thu"><Input type="date" value={expect} min={start} onChange={(e) => setExpect(e.target.value)} /></Field>}
        </div>
        <Field label="Ghi chú"><Input value={note} onChange={(e) => setNote(e.target.value)} /></Field>
        <p className="text-caption text-muted">Vụ đang trồng (nếu có) sẽ tự kết thúc trước ngày gieo vụ mới.</p>
      </div>
    </Sheet>
  );
}

/** Tùng sửa thông tin lô: cây trồng, giống, người quản lý, ngày trồng, giai đoạn. */
function PlotEditSheet({ plot, open, onClose }: { plot: Plot; open: boolean; onClose: () => void }) {
  const run = useApp((s) => s.run);
  const [f, setF] = useState(plot);
  const set = <K extends keyof Plot>(k: K, v: Plot[K]) => setF({ ...f, [k]: v });
  const save = () =>
    void run('crop.updatePlot', { id: plot.id, crop: f.crop, cropName: f.cropName, variety: f.variety, manager: f.manager, plantDate: f.plantDate, regrowthDays: f.regrowthDays, stage: f.stage, stageKey: f.stageKey, note: f.note, areaHa: f.areaHa, irrigated: f.irrigated }, { toast: `Đã cập nhật lô ${plot.code} ✓` })
      .then((r) => r && onClose());
  return (
    <Sheet open={open} onClose={onClose} title={`Sửa lô ${plot.code}`} size="lg" footer={<Button block size="lg" disabled={!f.cropName.trim() || !f.manager.trim()} onClick={save}>LƯU</Button>}>
      <div className="space-y-4 pt-2">
        <Field label="Loại"><ChipGroup value={f.crop} onChange={(v) => set('crop', v)} options={[{ value: 'co', label: '🌱 Cỏ' }, { value: 'ngo', label: '🌽 Ngô' }, { value: 'trong', label: 'Đất trống' }]} /></Field>
        <div className="grid grid-cols-2 gap-3">
          <Field label="Diện tích"><NumInput value={f.areaHa} onChange={(v) => set('areaHa', v)} suffix="ha" label="Diện tích lô" /></Field>
          <Field label="Tưới"><ChipGroup value={f.irrigated ? 'y' : 'n'} onChange={(v) => set('irrigated', v === 'y')} options={[{ value: 'y', label: 'Có tưới' }, { value: 'n', label: 'Không tưới' }]} /></Field>
        </div>
        <Field label="Cây trồng" required><Input value={f.cropName} onChange={(e) => set('cropName', e.target.value)} /></Field>
        <Field label="Giống"><Input value={f.variety} onChange={(e) => set('variety', e.target.value)} /></Field>
        <Field label="Người quản lý" required><Input value={f.manager} onChange={(e) => set('manager', e.target.value)} /></Field>
        <Field label="Ngày trồng"><Input type="date" value={f.plantDate} onChange={(e) => set('plantDate', e.target.value)} /></Field>
        {f.crop === 'co' && <Field label="Chu kỳ cắt (ngày)"><Stepper value={f.regrowthDays ?? 45} onChange={(v) => set('regrowthDays', v)} min={0} max={120} step={5} unit="ngày" /></Field>}
        <Field label="Giai đoạn"><ChipGroup value={f.stageKey} onChange={(v) => setF({ ...f, stageKey: v, stage: CROP_STAGE_LABEL[v] })} options={(Object.keys(CROP_STAGE_LABEL) as Plot['stageKey'][]).map((k) => ({ value: k, label: CROP_STAGE_LABEL[k] }))} /></Field>
        <Field label="Mô tả giai đoạn"><Input value={f.stage} onChange={(e) => set('stage', e.target.value)} placeholder="vd 53 ngày · trổ cờ" /></Field>
        <Field label="Ghi chú"><Input value={f.note ?? ''} onChange={(e) => set('note', e.target.value)} /></Field>
      </div>
    </Sheet>
  );
}

function HarvestList({ logs }: { logs: HarvestLog[] }) {
  if (!logs.length) return <EmptyState icon={Package} title="Chưa có lần thu hoạch" />;
  return (
    <ListCard>
      {logs.map((h) => {
        const I = h.kind === 'cat' ? Scissors : h.dest === 'kho' ? Warehouse : h.dest === 'u' ? Archive : Beef;
        return <ListItem key={h.id} to={h.kind === 'cat' ? `/crop/slip/${h.id}` : undefined} chevron={h.kind === 'cat'} icon={I} iconColor={h.kind === 'cat' ? CROP : '#92400E'} title={h.kind === 'cat' ? `Phiếu ${h.id} · +${num(h.kg)} kg ${PRODUCT_LABEL[h.product].toLowerCase()}` : `${DEST_LABEL[h.dest!]} −${num(h.kg)} kg${h.khuId ? ` → ${PENS.find((p) => p.id === h.khuId)?.code}` : ''}`} subtitle={`${fmtDM(h.date)} ${h.time} · Lô ${h.plotId} · ${userName(h.by)}${h.loads?.length ? ` · ${h.loads.length} lần cân` : ''}`} right={h.photos.length ? <span className="text-caption text-muted">📷 {h.photos.length}</span> : undefined} />;
      })}
    </ListCard>
  );
}

function InspectList({ list }: { list: Inspection[] }) {
  if (!list.length) return <EmptyState icon={Search} title="Chưa có lượt kiểm tra" />;
  return (
    <div className="space-y-2.5">
      {list.map((i) => (
        <Card key={i.id} className="space-y-1.5 p-4">
          <p className="font-semibold">Lô {i.plotId} · {fmtDM(i.date)} {fmtTime(i.at)} · {userName(i.by)}</p>
          <HealthBadges i={i} />
          <p className="text-[15px] text-ink-2">{i.note}</p>
          <p className="flex items-center gap-1 text-[14px] text-muted"><Users className="size-4" />{i.workers ? `${i.workers} nhân công · ${i.work}` : i.work}</p>
          <PhotoStrip urls={[...i.photos, ...i.workerPhotos]} at={i.at} size={72} />
        </Card>
      ))}
    </div>
  );
}

// ===================== F07 — Theo dõi phát triển (kiểm tra lô) =====================
export function Inspect() {
  const s = useApp();
  const p = usePerms();
  const [params] = useSearchParams();
  const [plot, setPlot] = useState(params.get('plot') ?? s.plots[0]?.id ?? '');
  const [note, setNote] = useState('');
  const [growth, setGrowth] = useState<Growth>('binh_thuong');
  const [issues, setIssues] = useState<string[]>([]);
  const [height, setHeight] = useState(0);
  const [photos, setPhotos] = useState<Photo[]>([]);
  const [workers, setWorkers] = useState(0);
  const [work, setWork] = useState<string>('Không có người làm');
  const [wPhotos, setWPhotos] = useState<Photo[]>([]);
  const ok = note.trim().length >= 3 && !!plot;
  const save = () => {
    void s.run('crop.inspect', { plotId: plot, note, photos: photoUrls(photos), workers, work: workers ? work : 'Không có người làm', workerPhotos: workers ? photoUrls(wPhotos) : [], growth, issues: issues as (typeof CROP_ISSUES)[number][], heightCm: height || undefined }, { toast: `Đã lưu kiểm tra lô ${plot} ✓` }).then((r) => {
      if (r) { setNote(''); setPhotos([]); setWorkers(0); setWPhotos([]); setIssues([]); setHeight(0); setGrowth('binh_thuong'); }
    });
  };
  return (
    <Page title="Theo dõi phát triển" subtitle="Kiểm tra lô: tình trạng, sâu bệnh, ảnh, nhân công" back id="F07" bar={canDo(p, 'crop', 'create') ? <Button block size="lg" disabled={!ok} onClick={save}>LƯU KIỂM TRA</Button> : undefined}>
      <Field label="Lô"><ChipGroup value={plot} onChange={setPlot} options={s.plots.map((x) => ({ value: x.id, label: x.code }))} /></Field>
      <Card className="space-y-4 p-4">
        <Field label="Phát triển"><ChipGroup value={growth} onChange={setGrowth} options={(Object.keys(GROWTH_LABEL) as Growth[]).map((k) => ({ value: k, label: GROWTH_LABEL[k] }))} /></Field>
        <Field label="Vấn đề gặp phải (nếu có)"><MultiChips value={issues} onChange={setIssues} options={CROP_ISSUES.map((x) => ({ value: x, label: x }))} /></Field>
        <Field label="Chiều cao cây trung bình (tuỳ chọn)"><NumInput value={height} onChange={setHeight} suffix="cm" label="Chiều cao cây" /></Field>
        <Field label="Tình hình lô" required><Textarea value={note} onChange={(e) => setNote(e.target.value)} placeholder="vd Cỏ cao 1,2 m, đủ cắt; sâu keo góc Tây…" /></Field>
        <PhotoPicker photos={photos} onChange={setPhotos} label="Ảnh lô" />
        {(issues.length > 0 || growth === 'cham') && <Callout tone="warn" icon={TriangleAlert}>Lô sẽ hiện dấu ⚠ trên bản đồ và báo cho Huna.</Callout>}
      </Card>
      <Card className="space-y-3 p-4">
        <p className="flex items-center gap-2 font-semibold"><Users className="size-5" /> Nhân công đang làm</p>
        <Stepper value={workers} onChange={(v) => { setWorkers(v); if (v && work === 'Không có người làm') setWork('Cắt cỏ'); }} min={0} max={50} unit="người" label="Số nhân công" />
        {workers > 0 && (
          <>
            <ChipGroup value={work} onChange={setWork} options={WORK_KINDS.filter((x) => x !== 'Không có người làm').map((x) => ({ value: x, label: x }))} />
            <PhotoPicker photos={wPhotos} onChange={setWPhotos} label="Ảnh nhân công" />
          </>
        )}
      </Card>
      <Section title="Lượt kiểm tra gần đây"><InspectList list={s.inspections.slice(0, 5)} /></Section>
    </Page>
  );
}

// ===================== F05 — Thu hoạch & phiếu thành phẩm =====================
export function Harvest() {
  const s = useApp();
  const p = usePerms();
  const [params] = useSearchParams();
  const [plot, setPlot] = useState(params.get('plot') ?? s.plots[0]?.id ?? '');
  const [sheet, setSheet] = useState<'thu' | 'chuyen' | null>(params.get('new') ? 'thu' : null);
  const stock = plotStock(s.harvests, plot);
  const logs = s.harvests.filter((h) => h.plotId === plot).sort((a, b) => (a.date + a.time < b.date + b.time ? 1 : -1));
  const today = s.harvests.filter((h) => h.date === TODAY_ISO);
  const canWrite = canDo(p, 'crop', 'create');
  const cur = s.plots.find((x) => x.id === plot);
  const season = currentSeason(s.seasons, plot);
  return (
    <Page title="Thu hoạch & phiếu thành phẩm" subtitle={fmtLongDate(TODAY)} back id="F05" bar={canWrite ? (
      <>
        {stock > 0 && <Button size="lg" variant="outline" className="flex-1" icon={ArrowRight} onClick={() => setSheet('chuyen')}>Chuyển kho ảo</Button>}
        <Button size="lg" className="flex-[2]" icon={Scale} onClick={() => setSheet('thu')}>THU HOẠCH & CÂN</Button>
      </>
    ) : undefined}>
      <ChipGroup scroll value={plot} onChange={setPlot} options={s.plots.map((x) => ({ value: x.id, label: x.code, count: plotStock(s.harvests, x.id) > 0 ? Math.round(plotStock(s.harvests, x.id) / 100) / 10 : undefined }))} />
      {cur && (
        <Card className="space-y-1 p-4">
          <p className="font-bold">Lô {cur.code} · {cur.cropName} · {dec(cur.areaHa, 1)} ha</p>
          <p className="text-[14px] text-muted">{season ? `Vụ từ ${fmtDate(season.startDate)}` : 'Chưa có vụ đang trồng'} · {plotReadiness(cur, season, s.harvests).label}</p>
          {stock > 0 && <p className="text-[15px] font-semibold text-amber-700">📦 Còn {num(stock)} kg trong kho ảo của lô — chưa chuyển đi</p>}
        </Card>
      )}
      <Card className="grid grid-cols-3 divide-x divide-line">
        <Stat className="p-3" label="Thu hôm nay" value={tons(sum(today.filter((h) => h.kind === 'cat'), (h) => h.kg))} />
        <Stat className="p-3" label="Cho ăn luôn" value={tons(sum(today.filter((h) => h.dest === 'cho_an'), (h) => h.kg))} />
        <Stat className="p-3" label="Đi ủ / nhập kho" value={tons(sum(today.filter((h) => h.dest === 'kho' || h.dest === 'u'), (h) => h.kg))} />
      </Card>
      <Callout tone="info" icon={Scale}>Thu hoạch → cân từng xe → <b>phiếu thành phẩm</b> của lô (tính năng suất mùa vụ) → chia ngay: cho ăn luôn cỏ tươi / đi ủ chua / nhập kho. Phần chưa chia nằm ở kho ảo của lô.</Callout>
      <Section title={`Lịch sử lô ${cur?.code ?? ''}`} icon={Package}><HarvestList logs={logs} /></Section>
      {sheet === 'thu' && cur && <HarvestSheet plot={cur} onClose={() => setSheet(null)} />}
      {sheet === 'chuyen' && <MoveSheet plotId={plot} stock={stock} onClose={() => setSheet(null)} />}
    </Page>
  );
}

function HarvestSheet({ plot, onClose }: { plot: Plot; onClose: () => void }) {
  const s = useApp();
  const navigate = useNavigate();
  const [product, setProduct] = useState<HarvestLog['product']>(plot.crop === 'ngo' ? 'ngo_cay' : 'co_tuoi');
  const [loads, setLoads] = useState<number[]>([]);
  const [load, setLoad] = useState(0);
  const [feed, setFeed] = useState(0);
  const [khu, setKhu] = useState(PENS[1]?.id ?? PENS[0]?.id ?? '');
  const [silage, setSilage] = useState(0);
  const [store, setStore] = useState(0);
  const [photos, setPhotos] = useState<Photo[]>([]);
  const [note, setNote] = useState('');
  const total = sum(loads, (x) => x) + (load > 0 ? load : 0);
  const alloc = feed + silage + store;
  const left = total - alloc;
  const addLoad = () => { if (load > 0) { setLoads([...loads, load]); setLoad(0); } };
  const save = () => {
    const all = load > 0 ? [...loads, load] : loads;
    const a = [feed > 0 && { dest: 'cho_an' as HarvestDest, kg: feed, khuId: khu }, silage > 0 && { dest: 'u' as HarvestDest, kg: silage }, store > 0 && { dest: 'kho' as HarvestDest, kg: store }].filter((x): x is { dest: HarvestDest; kg: number; khuId?: string } => !!x);
    void s.run('crop.cut', { plotId: plot.id, product, loads: all, alloc: a, photos: photoUrls(photos), note: note.trim() || undefined }, { toast: (r) => `Đã lập phiếu thành phẩm ${String(r.id)} · ${num(total)} kg ✓` })
      .then((r) => r && navigate(`/crop/slip/${String(r.id)}`));
  };
  return (
    <Sheet open onClose={onClose} title={`Thu hoạch · lô ${plot.code}`} size="lg" footer={<Button block size="lg" icon={FileText} disabled={total <= 0 || left < -0.01} onClick={save}>{left < -0.01 ? 'CHIA NHIỀU HƠN SỐ CÂN' : `LẬP PHIẾU THÀNH PHẨM · ${num(total)} KG`}</Button>}>
      <div className="space-y-4 pt-2">
        <Field label="Sản phẩm"><ChipGroup value={product} onChange={setProduct} options={(Object.keys(PRODUCT_LABEL) as HarvestLog['product'][]).map((k) => ({ value: k, label: PRODUCT_LABEL[k] }))} /></Field>
        <Field label="Cân từng xe / lần cân" hint="Nhập số cân rồi bấm “Thêm lần cân”; cân 1 lần thì nhập tổng là xong">
          <div className="flex gap-2"><NumInput value={load} onChange={setLoad} suffix="kg" label="Khối lượng lần cân" className="flex-1" /><Button variant="outline" icon={Plus} disabled={load <= 0} onClick={addLoad}>Thêm lần cân</Button></div>
          {loads.length > 0 && <div className="mt-2 flex flex-wrap gap-2">{loads.map((x, i) => <button key={i} type="button" aria-label={`Bỏ lần cân ${i + 1}`} onClick={() => setLoads(loads.filter((_, j) => j !== i))} className="num inline-flex h-10 items-center gap-1 rounded-full bg-surface-2 px-3 text-[14px] font-semibold">#{i + 1}: {num(x)} kg ✕</button>)}</div>}
        </Field>
        <Card className="flex items-center justify-between p-3"><span className="font-semibold text-muted">Tổng cân ({loads.length + (load > 0 ? 1 : 0)} lần)</span><b className="num text-[24px]">{num(total)} kg</b></Card>
        <div className="space-y-3">
          <p className="text-[15px] font-semibold text-ink-2">Chia ngay</p>
          <div className="grid grid-cols-[1fr_140px] items-center gap-2"><span className="flex items-center gap-2"><Beef className="size-5 text-[#92400E]" />Cho ăn luôn (cỏ tươi)</span><NumInput value={feed} onChange={setFeed} suffix="kg" label="Cho ăn luôn" /></div>
          {feed > 0 && <ChipGroup value={khu} onChange={setKhu} options={PENS.map((x) => ({ value: x.id, label: x.code }))} />}
          <div className="grid grid-cols-[1fr_140px] items-center gap-2"><span className="flex items-center gap-2"><Archive className="size-5 text-[#0F766E]" />Đi ủ chua</span><NumInput value={silage} onChange={setSilage} suffix="kg" label="Đi ủ chua" /></div>
          <div className="grid grid-cols-[1fr_140px] items-center gap-2"><span className="flex items-center gap-2"><Warehouse className="size-5 text-[#2563EB]" />Nhập kho thức ăn</span><NumInput value={store} onChange={setStore} suffix="kg" label="Nhập kho thức ăn" /></div>
          {total > 0 && <Button size="sm" variant="ghost" onClick={() => { setFeed(Math.max(0, total - silage - store)); }}>Phần còn lại → cho ăn luôn</Button>}
          <p className={cn('num text-[15px] font-semibold', left < -0.01 ? 'text-danger' : 'text-muted')}>{left < -0.01 ? `Chia vượt ${num(-left)} kg` : `Còn lại ở kho ảo lô: ${num(left)} kg`}</p>
          {(silage > 0 || store > 0) && <Callout tone="info" icon={Warehouse}>Đi ủ / nhập kho tạo phiếu nhập kho thức ăn, chờ <b>Tuấn</b> xác nhận.</Callout>}
        </div>
        <PhotoPicker photos={photos} onChange={setPhotos} label="Ảnh lúc cân" />
        <Field label="Ghi chú"><Input value={note} onChange={(e) => setNote(e.target.value)} placeholder="vd Cỏ hơi ướt, độ cao 1,3 m" /></Field>
      </div>
    </Sheet>
  );
}

function MoveSheet({ plotId, stock, onClose }: { plotId: string; stock: number; onClose: () => void }) {
  const s = useApp();
  const [dest, setDest] = useState<HarvestDest | null>(null);
  const [kg, setKg] = useState(stock);
  const [khu, setKhu] = useState(PENS[1]?.id ?? PENS[0]?.id ?? '');
  const [photos, setPhotos] = useState<Photo[]>([]);
  const save = () => dest && void s.run('crop.move', { plotId, kg, dest, khuId: dest === 'cho_an' ? khu : undefined, photos: photoUrls(photos) }, { toast: `${DEST_LABEL[dest]}: ${num(kg)} kg từ lô ${plotId} ✓` }).then((r) => r && onClose());
  return (
    <Sheet open onClose={onClose} title={`Chuyển từ kho ảo · lô ${plotId}`} footer={<Button block size="lg" disabled={!dest || kg <= 0 || kg > stock} onClick={save}>LƯU CHUYỂN</Button>}>
      <div className="space-y-4 pt-2">
        <Field label="Chuyển đi đâu">
          <TileChoice cols={3} value={dest} onChange={setDest} options={[
            { value: 'cho_an', label: 'Cho ăn luôn', icon: Beef, color: '#92400E' },
            { value: 'u', label: 'Đi ủ chua', icon: Archive, color: '#0F766E' },
            { value: 'kho', label: 'Nhập kho thức ăn', icon: Warehouse, color: '#2563EB' },
          ]} />
        </Field>
        {dest === 'cho_an' && <Field label="Khu nhận"><ChipGroup value={khu} onChange={setKhu} options={PENS.map((x) => ({ value: x.id, label: x.code }))} /></Field>}
        <Field label={`Số lượng (tối đa ${num(stock)} kg)`} error={kg > stock ? 'Vượt tồn kho ảo' : undefined}><Stepper size="lg" value={kg} onChange={setKg} step={50} unit="kg" state={kg > stock ? 'bad' : undefined} /></Field>
        <PhotoPicker photos={photos} onChange={setPhotos} label="Ảnh lúc chuyển" />
      </div>
    </Sheet>
  );
}

// ===================== Phiếu thành phẩm =====================
export function SlipDetail() {
  const { id } = useParams();
  const s = useApp();
  const h = s.harvests.find((x) => x.id === id && x.kind === 'cat');
  if (!h) return <Page title="Không tìm thấy phiếu" back><EmptyState icon={FileText} title="Phiếu thành phẩm không tồn tại" /></Page>;
  const plot = s.plots.find((x) => x.id === h.plotId);
  const season = s.seasons.find((x) => x.id === h.seasonId);
  const moves = s.harvests.filter((x) => x.kind === 'chuyen' && x.plotId === h.plotId && x.date === h.date && x.time === h.time);
  return (
    <Page title={`Phiếu thành phẩm ${h.id}`} subtitle={`Lô ${h.plotId} · ${fmtDate(h.date)} ${h.time}`} back id="F06" actions={<Button size="sm" variant="secondary" icon={Printer} onClick={() => setTimeout(() => window.print(), 50)}>In</Button>}>
      <article id="print-area" className="space-y-4">
        <div className="hidden items-center gap-3 border-b border-[#d1d5db] pb-3 print:flex"><Logo className="h-7 w-auto" /><div><p className="text-[18px] font-extrabold">PHIẾU THÀNH PHẨM THU HOẠCH — {h.id}</p><p className="text-[14px]">{farmName()} · Lô {h.plotId} · {fmtDate(h.date)} {h.time}</p></div></div>
        <Card className="grid grid-cols-3 divide-x divide-line">
          <Stat className="p-3" label={PRODUCT_LABEL[h.product]} value={`${num(h.kg)} kg`} />
          <Stat className="p-3" label="Năng suất lần này" value={plot?.areaHa ? `${dec(h.kg / 1000 / plot.areaHa, 1)} t/ha` : '—'} />
          <Stat className="p-3" label="Số lần cân" value={h.loads?.length ?? 1} />
        </Card>
        <Card className="px-4">
          <dl className="divide-y divide-line">
            <KV k="Lô" v={plot ? `${plot.code} · ${plot.cropName} · ${dec(plot.areaHa, 1)} ha` : h.plotId} />
            <KV k="Mùa vụ" v={season ? `${season.cropName} · ${season.variety} · từ ${fmtDate(season.startDate)}` : '—'} />
            <KV k="Người cân" v={userName(h.by)} />
            {h.note && <KV k="Ghi chú" v={h.note} />}
          </dl>
        </Card>
        {!!h.loads?.length && (
          <Section title="Các lần cân" icon={Scale}>
            <ListCard>
              {h.loads.map((x, i) => <div key={i} className="flex justify-between px-4 py-2"><span className="text-muted">Lần {i + 1}</span><b className="num">{num(x)} kg</b></div>)}
              <div className="flex justify-between px-4 py-2.5"><span className="font-semibold">Tổng</span><b className="num text-[18px]">{num(h.kg)} kg</b></div>
            </ListCard>
          </Section>
        )}
        <Section title="Phân bổ" icon={ArrowRight}>
          <ListCard>
            {moves.map((m) => <div key={m.id} className="flex justify-between px-4 py-2.5"><span>{DEST_LABEL[m.dest!]}{m.khuId ? ` → ${PENS.find((x) => x.id === m.khuId)?.code}` : ''}</span><b className="num">{num(m.kg)} kg</b></div>)}
            <div className="flex justify-between px-4 py-2.5 text-muted"><span>Để ở kho ảo lô</span><b className="num">{num(h.kg - sum(moves, (m) => m.kg))} kg</b></div>
          </ListCard>
        </Section>
        {!!h.photos.length && <PhotoStrip urls={h.photos} at={`${h.date}T${h.time}`} size={104} />}
        <div className="hidden grid-cols-2 gap-8 pt-10 text-center text-[14px] print:grid"><div>Người cân<br /><br /><br />{userName(h.by)}</div><div>Người nhận<br /><br /><br />&nbsp;</div></div>
      </article>
    </Page>
  );
}

// ===================== F08 — Kế hoạch thu hoạch =====================
export function HarvestPlan() {
  const s = useApp();
  const need = useMemo(() => feedNeed(s.animals, () => true), [s.animals]);
  const freshNeed = need.co_tuoi ?? 0;
  const silageNeed = need.u_chua ?? 0;
  const silageItem = s.items.find((i) => i.id === 'TA-UCHUA');
  const silageKg = silageItem ? stockOf(silageItem) * (silageItem.unit === 'tấn' ? 1000 : 1) : 0;
  const silageDays = silageNeed ? silageKg / silageNeed : Infinity;
  const fedToday = sum(s.harvests.filter((h) => h.date === TODAY_ISO && h.dest === 'cho_an'), (h) => h.kg);
  const rows = s.plots.map((p) => {
    const season = currentSeason(s.seasons, p.id);
    const r = plotReadiness(p, season, s.harvests);
    const prev = season ? seasonStats(season, p, s.harvests, []) : undefined;
    // Ước lượng lần thu tới = trung bình các lần thu trước của vụ (chỉ khi có số liệu thật).
    const est = prev && prev.cuts ? prev.kg / prev.cuts : 0;
    return { p, season, r, est };
  }).filter((x) => x.season);
  const grass = rows.filter((x) => x.season!.crop === 'co').sort((a, b) => (a.r.daysLeft ?? 999) - (b.r.daysLeft ?? 999));
  const corn = rows.filter((x) => x.season!.crop === 'ngo').sort((a, b) => (a.r.daysLeft ?? 999) - (b.r.daysLeft ?? 999));
  const readyGrass = grass.filter((x) => x.r.ready);
  return (
    <Page title="Kế hoạch thu hoạch" subtitle="Cân đối nhu cầu đàn bò với lô đến lứa" back id="F08" wide>
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <KpiCard icon={Beef} color="#92400E" label="Đàn cần cỏ tươi" value={tons(freshNeed)} note="mỗi ngày (theo chế độ ăn)" />
        <KpiCard icon={Beef} color="#16A34A" label="Đã cho ăn cỏ tươi hôm nay" value={tons(fedToday)} note={freshNeed ? `${Math.round((fedToday / freshNeed) * 100)}% nhu cầu` : undefined} noteTone={fedToday >= freshNeed ? 'ok' : 'warn'} />
        <KpiCard icon={Archive} color="#0F766E" label="Đàn cần ủ chua" value={tons(silageNeed)} note="mỗi ngày" />
        <KpiCard icon={Warehouse} color={silageDays < 30 ? '#DC2626' : '#2563EB'} label="Kho ủ chua đủ" value={Number.isFinite(silageDays) ? num(silageDays) : '—'} unit="ngày" note={`tồn ${tons(silageKg)}`} noteTone={silageDays < 30 ? 'bad' : 'ok'} />
      </div>
      <Callout tone="info" icon={Target} title="Quyết định thu hoạch theo 2 tín hiệu">
        <b>Nhu cầu đàn</b> (cỏ tươi cần mỗi ngày, số ngày kho ủ còn đủ) và <b>mùa vụ</b> (lô cỏ đến lứa theo chu kỳ cắt, ngô đến ngày thu). Cỏ đến lứa mà đàn ăn không hết → đi ủ; kho ủ dưới 30 ngày → ưu tiên thu ngô / cỏ đi ủ.
      </Callout>
      <Section title="Gợi ý hôm nay" icon={ListChecks}>
        <ListCard>
          {readyGrass.length ? (
            <ListItem icon={Scissors} iconColor={CROP} to={`/crop/harvest?plot=${readyGrass[0].p.id}&new=1`} title={`Cắt cỏ cho ăn: ${readyGrass.map((x) => x.p.code).join(', ')} đã đến lứa`} subtitle={`Đàn cần ≈ ${tons(freshNeed)}/ngày — cắt đủ lượng cho ăn luôn, phần dư đi ủ.`} />
          ) : <ListItem icon={Scissors} iconColor="#6B7280" chevron={false} title="Chưa có lô cỏ đến lứa" subtitle={grass[0] ? `Gần nhất: ${grass[0].p.code} — ${grass[0].r.label.toLowerCase()}` : 'Chưa có vụ cỏ đang trồng'} />}
          {silageDays < 30 && <ListItem icon={Archive} iconColor="#DC2626" to="/crop/plan" chevron={false} title={`Kho ủ chua chỉ đủ ${num(silageDays)} ngày`} subtitle={corn.find((x) => x.r.ready) ? `Thu ngô ${corn.filter((x) => x.r.ready).map((x) => x.p.code).join(', ')} đi ủ.` : 'Ưu tiên cắt cỏ dư đi ủ; cân nhắc mua thêm.'} />}
          {fedToday < freshNeed && <ListItem icon={Beef} iconColor="#D97706" chevron={false} title={`Hôm nay mới cho ăn ${tons(fedToday)} / ${tons(freshNeed)} cỏ tươi`} subtitle="Thiếu cỏ tươi thì bù bằng ủ chua theo chế độ ăn." />}
        </ListCard>
      </Section>
      <Section title="Lô cỏ — theo chu kỳ cắt" icon={Sprout} count={grass.length}>
        <DataTable rows={grass} rowKey={(x) => x.p.id} rowHref={(x) => `/crop/plots/${x.p.id}`} columns={[
          { key: 'c', label: 'Lô', render: (x) => <b>{x.p.code}</b> },
          { key: 't', label: 'Cỏ', render: (x) => `${x.p.cropName} · ${dec(x.p.areaHa, 1)} ha` },
          { key: 'r', label: 'Đến lứa', render: (x) => <span className={cn(x.r.ready && 'font-semibold text-brand-600')}>{x.r.label}</span> },
          { key: 'e', label: 'Lần thu trước (TB)', render: (x) => (x.est ? tons(x.est) : 'Chưa có số liệu'), align: 'right' },
          { key: 'd', label: 'Đủ cho đàn', render: (x) => (x.est && freshNeed ? `${dec(x.est / freshNeed, 1)} ngày` : '—'), align: 'right' },
        ]} />
      </Section>
      <Section title="Lô ngô — theo mùa vụ" icon={CalendarRange} count={corn.length}>
        <DataTable rows={corn} rowKey={(x) => x.p.id} rowHref={(x) => `/crop/plots/${x.p.id}`} columns={[
          { key: 'c', label: 'Lô', render: (x) => <b>{x.p.code}</b> },
          { key: 't', label: 'Ngô', render: (x) => `${x.season!.variety} · ${dec(x.p.areaHa, 1)} ha` },
          { key: 's', label: 'Gieo', render: (x) => `${fmtDate(x.season!.startDate)} (${daysBetween(x.season!.startDate, TODAY_ISO)} ngày)` },
          { key: 'r', label: 'Thu hoạch', render: (x) => <span className={cn(x.r.ready && 'font-semibold text-brand-600')}>{x.r.label}</span> },
        ]} />
      </Section>
    </Page>
  );
}

// ===================== F09 — Mùa vụ, năng suất & chi phí =====================
export function Yield() {
  const s = useApp();
  const showCost = useCostsVisible();
  const [crop, setCrop] = useState<'all' | 'ngo' | 'co'>('all');
  const [plot, setPlot] = useState('all');
  const rows = s.seasons
    .filter((x) => (crop === 'all' || x.crop === crop) && (plot === 'all' || x.plotId === plot))
    .map((x) => ({ x, p: s.plots.find((p) => p.id === x.plotId), st: seasonStats(x, s.plots.find((p) => p.id === x.plotId), s.harvests, s.plotCosts) }))
    .sort((a, b) => b.x.startDate.localeCompare(a.x.startDate));
  const totalKg = sum(rows, (r) => r.st.kg);
  const totalCost = sum(rows, (r) => r.st.cost);
  return (
    <Page title="Mùa vụ & năng suất" subtitle="Tổng hợp từ phiếu thành phẩm và chi phí từng lô" back id="F09" wide>
      <div className="flex flex-wrap gap-2">
        <ChipGroup value={crop} onChange={setCrop} options={[{ value: 'all', label: 'Tất cả' }, { value: 'co', label: '🌱 Cỏ' }, { value: 'ngo', label: '🌽 Ngô' }]} />
        <Select label="Lô" value={plot} onChange={setPlot} options={[{ value: 'all', label: 'Mọi lô' }, ...s.plots.map((p) => ({ value: p.id, label: `Lô ${p.code}` }))]} className="w-auto min-w-[140px]" />
      </div>
      <Card className={cn('grid divide-x divide-line', showCost ? 'grid-cols-3' : 'grid-cols-2')}>
        <Stat className="p-3" label="Tổng thu hoạch" value={tons(totalKg)} />
        <Stat className="p-3" label="Số vụ" value={rows.length} />
        {showCost && <Stat className="p-3" label="Giá thành TB" value={totalKg ? `${num(totalCost / totalKg)} ₭/kg` : '—'} />}
      </Card>
      {rows.length ? (
        <DataTable rows={rows} rowKey={(r) => r.x.id} rowHref={(r) => `/crop/plots/${r.x.plotId}`} columns={[
          { key: 'l', label: 'Lô · vụ', render: (r) => <span><b>{r.p?.code ?? r.x.plotId}</b> · {r.x.cropName}<br /><span className="text-caption text-muted">{fmtDM(r.x.startDate)}{r.x.endDate ? `–${fmtDM(r.x.endDate)}` : ' · đang trồng'}</span></span> },
          { key: 'k', label: 'Thu hoạch', render: (r) => `${tons(r.st.kg)} · ${r.st.cuts} lần`, align: 'right' },
          { key: 'y', label: 't/ha', render: (r) => dec(r.st.tPerHa, 1), align: 'right' },
          ...(showCost ? [
            { key: 'c', label: 'Chi phí', render: (r: (typeof rows)[number]) => lakShort(r.st.cost), align: 'right' as const },
            { key: 'u', label: '₭/kg', render: (r: (typeof rows)[number]) => (r.st.kg ? num(r.st.costPerKg) : '—'), align: 'right' as const },
          ] : []),
        ]} />
      ) : <EmptyState icon={BarChart3} title="Chưa có mùa vụ" />}
      <p className="text-caption text-muted">Năng suất = tổng các phiếu thành phẩm của vụ ÷ diện tích lô. Giá thành = chi phí ghi cho lô trong vụ ÷ khối lượng thu.</p>
    </Page>
  );
}

// ===================== F04 — Lịch bón phân =====================
export function Fert() {
  const s = useApp();
  const p = usePerms();
  const [doneFor, setDoneFor] = useState<string | null>(null);
  const [photos, setPhotos] = useState<Photo[]>([]);
  const [cost, setCost] = useState(0);
  const [adding, setAdding] = useState(false);
  const [form, setForm] = useState({ plotId: s.plots[0]?.id ?? '', fertilizer: 'Urê', kg: 200, date: isoDate(addDays(TODAY, 3)) });
  const planned = s.fert.filter((f) => f.status === 'ke_hoach').sort((a, b) => (a.date < b.date ? -1 : 1));
  const done = s.fert.filter((f) => f.status === 'da_bon').sort((a, b) => (a.date < b.date ? 1 : -1));
  const canWrite = canDo(p, 'crop', 'create');
  const open = (id: string) => {
    const f = s.fert.find((x) => x.id === id)!;
    const item = s.items.find((i) => i.name.toLowerCase().includes(f.fertilizer.toLowerCase()) && i.unit === 'kg');
    setCost(item ? Math.round(item.price * f.kg) : 0);
    setPhotos([]);
    setDoneFor(id);
  };
  const markDone = () => {
    if (!doneFor) return;
    void s.run('crop.fertDone', { id: doneFor, photos: photoUrls(photos), costLAK: cost > 0 ? Math.round(cost) : undefined }, { toast: 'Đã ghi bón phân ✓' }).then((r) => {
      if (r) { setDoneFor(null); setPhotos([]); }
    });
  };
  return (
    <Page title="Lịch bón phân" back id="F04" actions={canWrite ? <Button size="sm" variant="secondary" icon={Plus} onClick={() => setAdding(true)}>Thêm lịch</Button> : undefined}>
      <Section title="Cần bón" count={planned.length}>
        {planned.length ? <ListCard>{planned.map((f) => <ListItem key={f.id} icon={Leaf} iconColor={f.date < TODAY_ISO ? '#DC2626' : '#CA8A04'} title={`Lô ${f.plotId} · ${f.fertilizer}`} subtitle={`${num(f.kg)} kg · ngày ${fmtDate(f.date)}${f.date <= TODAY_ISO ? ' · đến hạn' : ''}`} right={canWrite ? <Button size="sm" onClick={() => open(f.id)}>Đã bón</Button> : undefined} />)}</ListCard> : <EmptyState icon={Check} title="Không có lịch cần bón" />}
      </Section>
      <Section title="Đã bón" count={done.length}>
        <ListCard>{done.map((f) => <ListItem key={f.id} icon={Check} iconColor="#16A34A" title={`Lô ${f.plotId} · ${f.fertilizer} · ${num(f.kg)} kg`} subtitle={`${fmtDate(f.date)} · ${f.by ?? ''}`} right={f.photos?.length ? <span className="text-caption text-muted">📷 {f.photos.length}</span> : undefined} />)}</ListCard>
      </Section>
      <Sheet open={!!doneFor} onClose={() => setDoneFor(null)} title="Xác nhận đã bón" footer={<Button block size="lg" onClick={markDone}>LƯU</Button>}>
        <div className="space-y-4 pt-2">
          {canDo(p, 'crop', 'edit') && <Field label="Chi phí phân (tuỳ chọn)" hint="Ghi vào chi phí lô để tính giá thành; để 0 nếu không ghi"><NumInput value={cost} onChange={setCost} suffix="₭" label="Chi phí phân" /></Field>}
          <PhotoPicker photos={photos} onChange={setPhotos} label="Ảnh bón phân" />
        </div>
      </Sheet>
      <Sheet open={adding} onClose={() => setAdding(false)} title="Thêm lịch bón phân" footer={<Button block size="lg" onClick={() => void s.run('crop.fertAdd', form, { toast: 'Đã thêm lịch bón ✓' }).then((r) => r && setAdding(false))}>LƯU LỊCH</Button>}>
        <div className="space-y-4 pt-2">
          <Field label="Lô"><ChipGroup value={form.plotId} onChange={(v) => setForm({ ...form, plotId: v })} options={s.plots.map((x) => ({ value: x.id, label: x.code }))} /></Field>
          <Field label="Loại phân"><ChipGroup value={form.fertilizer} onChange={(v) => setForm({ ...form, fertilizer: v })} options={FERTILIZERS.map((x) => ({ value: x, label: x }))} /></Field>
          <Field label="Lượng"><Stepper value={form.kg} onChange={(v) => setForm({ ...form, kg: v })} step={50} unit="kg" /></Field>
          <Field label="Ngày bón"><Input type="date" value={form.date} onChange={(e) => setForm({ ...form, date: e.target.value })} /></Field>
        </div>
      </Sheet>
    </Page>
  );
}
