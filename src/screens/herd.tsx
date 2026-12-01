import { useMemo, useState } from 'react';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import {
  Beef, ArrowLeftRight, Utensils, ScanLine, ShieldAlert, Lock, ArrowDownToLine, Skull, BadgeDollarSign, Search, ChevronRight, Check,
  Camera, Route, TriangleAlert, ListChecks, FileCheck, Layers, BookOpen, Stethoscope, Sun, Sunset, Grid3x3,
  Blend,
} from 'lucide-react';
import { useApp, useEffectiveUser, usePerms, type Animal } from '@/store/app';
import { PENS, PEN, STAGE, STAGES, PURCHASE_BATCHES } from '@/mock/herd';
import { userName } from '@/mock/users';
import { penStats, stageStats, liveAnimals, isLocked, lockDaysLeft, isLive, feedStatusToday, type PenStat } from '@/lib/derive';
import { canDo } from '@/lib/permissions';
import { TODAY, TODAY_ISO, fmtLongDate, fmtDate, fmtDM, num, lak, daysBetween } from '@/lib/format';
import { cn, sum } from '@/lib/utils';
import { Page } from '@/components/shell';
import { DataTable, AlertRow } from '@/components/blocks';
import {
  Badge, Button, Callout, Card, Chip, ChipGroup, EmptyState, Field, GroupTag, Input, KV, ListCard, ListItem, ModuleIcon, Progress, Section, SeeAll,
  Segmented, Stat, Tabs, TileChoice, Textarea, Stepper,
} from '@/components/ui';
import { ChartCard, Donut, Legend, useChartTheme } from '@/components/charts';
import { PhotoPicker, Sheet, photoUrls, type Photo } from '@/components/overlay';
import { useTodos } from '@/screens/common';

const HERD = '#92400E';

export function StageTag({ code, className }: { code: string; className?: string }) {
  const st = STAGE[code];
  if (!st) return null;
  return <GroupTag code={code} label={st.short} color={st.color} tint={st.tint} className={className} />;
}

export function animalStatusBadge(a: Animal) {
  if (isLocked(a)) return <Badge tone="red" icon={Lock}>Ngừng thuốc đến {fmtDM(a.withdrawalUntil!)}</Badge>;
  if (a.status === 'dieu_tri') return <Badge tone="orange">Đang điều trị</Badge>;
  if (a.status === 'cach_ly') return <Badge tone="purple" icon={ShieldAlert}>Cách ly</Badge>;
  if (a.status === 'chet') return <Badge>Đã chết</Badge>;
  if (a.status === 'da_xuat') return <Badge tone="blue">Đã bán</Badge>;
  return <Badge tone="green">Khỏe</Badge>;
}

const MOVE_LABEL = { nhap: 'Nhập', chuyen_o: 'Chuyển nhóm / khu', cach_ly: 'Cách ly', xuat_ban: 'Xuất bán', chet: 'Chết' } as const;

// ===================== Khu card (sơ đồ 3 khu) =====================
function KhuCard({ ps }: { ps: PenStat }) {
  const fill = ps.count / ps.pen.capacity;
  return (
    <Link to={`/herd/pens/${ps.pen.id}`} className={cn('block rounded-[16px] border-2 bg-surface p-4 shadow-card transition hover:shadow-md active:scale-[0.99]', ps.over ? 'border-danger' : 'border-line')} aria-label={`${ps.pen.code}: ${ps.count} trên ${ps.pen.capacity} con`}>
      <div className="flex items-start gap-3">
        <div className="min-w-0 flex-1">
          <p className="text-[20px] font-extrabold text-ink">{ps.pen.code}</p>
          <p className="text-[14px] text-muted">{ps.pen.zoneName.split('— ')[1]}</p>
        </div>
        <div className="text-right">
          <p className={cn('num text-[26px] font-extrabold leading-7', ps.over && 'text-danger')}>{ps.count}<span className="text-[15px] font-medium text-muted">/{ps.pen.capacity}</span></p>
          <p className="text-caption text-muted">con</p>
        </div>
      </div>
      <Progress value={fill} tone={ps.over ? 'bad' : 'brand'} className="mt-2" />
      <div className="mt-3 grid grid-cols-2 gap-2">
        {ps.byStage.map((b) => (
          <div key={b.code} className="flex items-center justify-between rounded-[12px] px-3 py-2" style={{ background: STAGE[b.code].tint }}>
            <span className="text-[14px] font-bold" style={{ color: STAGE[b.code].color }}>{STAGE[b.code].short}</span>
            <span className="num text-[18px] font-extrabold text-[#111827]">{b.count}</span>
          </div>
        ))}
      </div>
      {(ps.locked > 0 || ps.sick > 0 || ps.quarantine > 0) && (
        <div className="mt-2 flex flex-wrap gap-1.5">
          {ps.locked > 0 && <Badge tone="red" icon={Lock}>{ps.locked} khóa bán</Badge>}
          {ps.sick > 0 && <Badge tone="orange">{ps.sick} điều trị</Badge>}
          {ps.quarantine > 0 && <Badge tone="purple" icon={ShieldAlert}>{ps.quarantine} cách ly</Badge>}
        </div>
      )}
    </Link>
  );
}

// ===================== Trang chủ Chiến =====================
export function HerdHome() {
  const s = useApp();
  const user = useEffectiveUser();
  const stats = useMemo(() => penStats(s.animals), [s.animals]);
  const todos = useTodos().filter((t) => !t.done);
  const feed = feedStatusToday(s);
  const done = { sang: feed.filter((f) => f.sang).length, chieu: feed.filter((f) => f.chieu).length };
  const live = liveAnimals(s.animals);
  return (
    <Page title={`Chào ${user?.name} 👋`} subtitle={fmtLongDate(TODAY)} root wide>
      <Card className="overflow-hidden">
        <div className="flex items-center gap-3 border-b border-line p-4">
          <ModuleIcon icon={Utensils} color="#D97706" size={44} />
          <div className="flex-1">
            <p className="text-h2">Cho ăn hôm nay</p>
            <p className="text-[14px] text-muted">Xem chế độ ăn → giao người làm → chụp ảnh</p>
          </div>
        </div>
        <div className="grid grid-cols-2 divide-x divide-line">
          {(['sang', 'chieu'] as const).map((sh) => (
            <div key={sh} className="p-3">
              <p className="flex items-center gap-1.5 text-[14px] font-semibold text-muted">{sh === 'sang' ? <Sun className="size-4" /> : <Sunset className="size-4" />}Bữa {sh === 'sang' ? 'sáng' : 'chiều'}</p>
              <p className={cn('num text-[22px] font-extrabold', done[sh] === 3 ? 'text-success' : 'text-amber-600')}>{done[sh]}/3 khu</p>
              <div className="mt-1 flex flex-wrap gap-1">{feed.map((f) => <span key={f.pen.id} className={cn('rounded-md px-1.5 text-caption font-bold', f[sh] ? 'bg-green-100 text-green-800' : 'bg-surface-2 text-muted')}>{f.pen.code.replace('Khu ', 'K')}{f[sh] ? ' ✓' : ''}</span>)}</div>
            </div>
          ))}
        </div>
        <div className="grid grid-cols-2 gap-2 border-t border-line p-3 sm:grid-cols-3">
          <Link to="/feed"><Button block variant="outline" icon={BookOpen} className="px-3!">Chế độ ăn</Button></Link>
          <Link to="/feed/mix"><Button block variant="outline" icon={Blend} className="px-3!">Phối trộn</Button></Link>
          <Link to="/feed/today" className="col-span-2 sm:col-span-1"><Button block icon={Camera} className="px-3!">Cho ăn – ảnh</Button></Link>
        </div>
      </Card>

      <Section title="Sơ đồ 3 khu" icon={Grid3x3} action={<SeeAll to="/herd/pens" label={`${live.length} con`} />}>
        <div className="grid gap-3 md:grid-cols-3">{stats.map((ps) => <KhuCard key={ps.pen.id} ps={ps} />)}</div>
      </Section>

      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        {[
          { to: '/herd/intake', label: 'Nhập bò', icon: ArrowDownToLine, color: '#16A34A' },
          { to: '/herd/sale', label: 'Bán bò', icon: BadgeDollarSign, color: HERD },
          { to: '/herd/death', label: 'Báo chết', icon: Skull, color: '#6B7280' },
          { to: '/herd/movement', label: 'Chuyển nhóm', icon: ArrowLeftRight, color: '#2563EB' },
        ].map((q) => (
          <Link key={q.to} to={q.to} className="flex min-h-[88px] flex-col items-center justify-center gap-1.5 rounded-[16px] border border-line bg-surface shadow-card active:scale-[0.98]">
            <ModuleIcon icon={q.icon} color={q.color} size={40} />
            <span className="font-semibold text-ink">{q.label}</span>
          </Link>
        ))}
      </div>

      <div className="grid gap-5 lg:grid-cols-2">
        <Section title="Việc hôm nay" icon={ListChecks} count={todos.length} action={<SeeAll to="/todo" />}>
          <ListCard>{todos.slice(0, 5).map((t) => <ListItem key={t.id} icon={t.icon} iconColor={t.color} title={t.title} subtitle={t.sub} to={t.to} />)}</ListCard>
        </Section>
        <Section title="Cần chú ý" icon={TriangleAlert}>
          <ListCard>
            {live.filter(isLocked).map((a) => <AlertRow key={a.id} level="cao" title={`${a.earTag} khóa xuất bán còn ${lockDaysLeft(a)} ngày`} desc={a.withdrawalDrug} to={`/herd/animals/${a.id}`} />)}
            {live.filter((a) => a.status === 'dieu_tri' && !isLocked(a)).map((a) => <AlertRow key={a.id} level="tb" title={`${a.earTag} đang điều trị`} desc={`${PEN[a.penId].code} · ${STAGE[a.stage].short}`} to={`/herd/animals/${a.id}`} />)}
          </ListCard>
        </Section>
      </div>
    </Page>
  );
}

// ===================== C01 — Tổng quan đàn =====================
export function HerdOverview() {
  const s = useApp();
  const st = useMemo(() => stageStats(s.animals), [s.animals]);
  const t = useChartTheme();
  const total = sum(st, (x) => x.count);
  const donut = st.map((x, i) => ({ label: x.stage.short, value: x.count, slot: i }));
  return (
    <Page title="Tổng quan đàn" subtitle={`${total} con · 5 nhóm bò + trâu · 3 khu`} back id="C01" wide>
      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
        {st.map((x) => {
          const khu = PENS.find((p) => p.stages.includes(x.stage.code))!;
          return (
            <Link key={x.stage.code} to={`/herd/animals?stage=${x.stage.code}`}>
              <Card className="overflow-hidden transition hover:shadow-md">
                <div className="h-1.5" style={{ background: x.stage.color }} />
                <div className="flex items-center gap-4 p-4">
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-2"><StageTag code={x.stage.code} /><span className="text-caption text-muted">{khu.code}</span></div>
                    <p className="mt-1 font-semibold">{x.stage.name}</p>
                    <p className="text-caption text-muted">{x.stage.desc}</p>
                  </div>
                  <div className="text-right">
                    <p className="num text-display">{x.count}</p>
                    <p className="text-caption text-muted">TB {num(x.avgWeight)} kg</p>
                  </div>
                </div>
              </Card>
            </Link>
          );
        })}
      </div>
      <ChartCard title="Cơ cấu đàn" rows={donut} columns={[{ key: 'label', label: 'Nhóm' }, { key: 'value', label: 'Số con', fmt: (v) => num(v as number) }]} legend={<Legend items={donut.map((d) => ({ label: `${d.label} ${d.value}`, color: t.series[d.slot] }))} />}>
        <Donut data={donut} unit="con" center={<div><div className="num text-display">{total}</div><div className="text-caption text-muted">con</div></div>} />
      </ChartCard>
    </Page>
  );
}

// ===================== C02 — Sơ đồ 3 khu =====================
export function PenMap() {
  const animals = useApp((s) => s.animals);
  const stats = useMemo(() => penStats(animals), [animals]);
  return (
    <Page title="Sơ đồ chuồng" subtitle={`${sum(stats, (x) => x.count)} con · 3 khu (tạm)`} back id="C02" wide>
      <div className="grid gap-4 md:grid-cols-3">{stats.map((ps) => <KhuCard key={ps.pen.id} ps={ps} />)}</div>
      <Callout tone="info" icon={Grid3x3}>Sơ đồ chuồng thật chưa có — đang chia tạm 3 khu. Khi có sơ đồ, mỗi khu sẽ tách thành các ô.</Callout>
    </Page>
  );
}

// ===================== C03 — Chi tiết khu =====================
export function PenDetail() {
  const { id } = useParams();
  const s = useApp();
  const p = usePerms();
  const pen = id ? PEN[id] : undefined;
  const [tab, setTab] = useState<'ca_the' | 'bien_dong'>('ca_the');
  const [stage, setStage] = useState('all');
  const [moveOpen, setMoveOpen] = useState(false);
  if (!pen) return <Page title="Không tìm thấy khu" back><EmptyState icon={Grid3x3} title="Khu không tồn tại" /></Page>;
  const ps = penStats(s.animals).find((x) => x.pen.id === pen.id)!;
  const xs = liveAnimals(s.animals).filter((a) => a.penId === pen.id && (stage === 'all' || a.stage === stage));
  const moves = s.movements.filter((m) => m.fromPenId === pen.id || m.toPenId === pen.id);
  return (
    <Page title={pen.code} subtitle={pen.zoneName.split('— ')[1]} back id="C03" bar={canDo(p, 'herd', 'create') ? (
      <>
        <Button variant="outline" icon={ArrowLeftRight} className="flex-1" onClick={() => setMoveOpen(true)}>Chuyển nhóm</Button>
        <Link to="/feed/today" className="flex-1"><Button icon={Camera} block>Cho ăn</Button></Link>
      </>
    ) : undefined}>
      <KhuCard ps={ps} />
      <Tabs value={tab} onChange={setTab} tabs={[{ value: 'ca_the', label: 'Cá thể', count: ps.count }, { value: 'bien_dong', label: 'Biến động', count: moves.length }]} />
      {tab === 'ca_the' ? (
        <>
          <ChipGroup scroll value={stage} onChange={setStage} options={[{ value: 'all', label: 'Tất cả' }, ...pen.stages.map((c) => ({ value: c, label: STAGE[c].short }))]} />
          <AnimalTable rows={xs} />
        </>
      ) : moves.length ? (
        <ListCard>{moves.map((m) => <ListItem key={m.id} icon={ArrowLeftRight} iconColor={HERD} title={`${MOVE_LABEL[m.type]} · ${m.animalIds.length} con`} subtitle={`${fmtDM(m.date)} ${m.time} · ${m.reason ?? ''}`} />)}</ListCard>
      ) : <EmptyState icon={ArrowLeftRight} title="Chưa có biến động" />}
      <MoveSheet open={moveOpen} onClose={() => setMoveOpen(false)} fromPen={pen.id} />
    </Page>
  );
}

function AnimalTable({ rows, limit = 40 }: { rows: Animal[]; limit?: number }) {
  const [n, setN] = useState(limit);
  if (!rows.length) return <EmptyState icon={Beef} title="Không có con nào" />;
  return (
    <>
      <DataTable
        rows={rows.slice(0, n)}
        rowKey={(a) => a.id}
        rowHref={(a) => `/herd/animals/${a.id}`}
        card={(a) => (
          <div className="flex items-center gap-3 p-3">
            <div className="min-w-0 flex-1">
              <p className="flex items-center gap-2 font-bold text-ink">{isLocked(a) && <Lock className="size-4 text-danger" />}{a.earTag}<StageTag code={a.stage} /></p>
              <p className="text-[14px] text-muted">{PEN[a.penId].code} · {a.sex === 'duc' ? 'Đực' : 'Cái'} · {a.breed}</p>
            </div>
            <p className="num font-bold text-ink">{a.currentWeight} kg</p>
            <ChevronRight className="size-5 text-muted" />
          </div>
        )}
        columns={[
          { key: 't', label: 'Thẻ tai', render: (a) => <span className="font-bold">{isLocked(a) && <Lock className="mr-1 inline size-4 text-danger" />}{a.earTag}</span> },
          { key: 'g', label: 'Nhóm', render: (a) => <StageTag code={a.stage} /> },
          { key: 'o', label: 'Khu', render: (a) => PEN[a.penId].code },
          { key: 's', label: 'Giới', render: (a) => (a.sex === 'duc' ? 'Đực' : 'Cái') },
          { key: 'b', label: 'Giống', render: (a) => a.breed },
          { key: 'w', label: 'Cân nặng', render: (a) => `${a.currentWeight} kg`, align: 'right' },
          { key: 'st', label: 'Trạng thái', render: (a) => animalStatusBadge(a) },
        ]}
      />
      {rows.length > n && <Button variant="outline" block onClick={() => setN(n + 60)}>Xem thêm (còn {rows.length - n} con)</Button>}
    </>
  );
}

// ===================== C04 — Danh sách cá thể =====================
export function AnimalList() {
  const animals = useApp((s) => s.animals);
  const [params] = useSearchParams();
  const [q, setQ] = useState('');
  const [stage, setStage] = useState(params.get('stage') ?? 'all');
  const [status, setStatus] = useState('all');
  const rows = useMemo(() => liveAnimals(animals).filter((a) => (!q || a.earTag.toLowerCase().includes(q.toLowerCase())) && (stage === 'all' || a.stage === stage) && (status === 'all' || (status === 'khoa' ? isLocked(a) : a.status === status))), [animals, q, stage, status]);
  return (
    <Page title="Danh sách cá thể" subtitle={`${rows.length} con`} back id="C04" wide>
      <div className="flex gap-2">
        <Input prefixIcon={Search} placeholder="Tìm thẻ tai (vd 0380)" value={q} onChange={(e) => setQ(e.target.value)} className="flex-1" />
        <Link to="/scan"><Button variant="secondary" icon={ScanLine} className="w-12 px-0" aria-label="Quét thẻ tai" /></Link>
      </div>
      <ChipGroup scroll value={stage} onChange={setStage} options={[{ value: 'all', label: 'Mọi nhóm' }, ...STAGES.map((x) => ({ value: x.code, label: x.short }))]} />
      <ChipGroup scroll value={status} onChange={setStatus} options={[{ value: 'all', label: 'Mọi trạng thái' }, { value: 'khoe', label: 'Khỏe' }, { value: 'dieu_tri', label: 'Đang điều trị' }, { value: 'cach_ly', label: 'Cách ly' }, { value: 'khoa', label: 'Khóa xuất bán', icon: Lock }]} />
      <AnimalTable rows={rows} />
    </Page>
  );
}

// ===================== C05 — Hồ sơ cá thể =====================
export function AnimalProfile() {
  const { id } = useParams();
  const s = useApp();
  const p = usePerms();
  const a = s.animals.find((x) => x.id === id);
  const [tab, setTab] = useState<'tong_quan' | 'thu_y' | 'di_chuyen'>('tong_quan');
  const [moveOpen, setMoveOpen] = useState(false);
  if (!a) return <Page title="Không tìm thấy" back><EmptyState icon={Beef} title="Không có cá thể này" /></Page>;
  const st = STAGE[a.stage];
  const cases = s.medical.filter((m) => m.animalId === a.id);
  const moves = s.movements.filter((m) => m.animalIds.includes(a.id));
  const batch = PURCHASE_BATCHES.find((b) => b.id === a.purchaseBatchId);
  const daysIn = daysBetween(a.entryDate, TODAY);
  return (
    <Page title={a.earTag} subtitle={`${st.name} · ${PEN[a.penId].code}`} back id="C05" bar={canDo(p, 'herd', 'create') && isLive(a) ? (
      <>
        <Button variant="outline" icon={ArrowLeftRight} className="flex-1" onClick={() => setMoveOpen(true)}>Chuyển nhóm</Button>
        {canDo(p, 'vet', 'create') ? <Link to={`/vet/case/new?a=${a.id}`} className="flex-1"><Button block variant="outline" icon={Stethoscope}>Ghi bệnh</Button></Link> : <Link to={`/herd/death?a=${a.id}`} className="flex-1"><Button block variant="outline" icon={Skull}>Báo chết</Button></Link>}
      </>
    ) : undefined}>
      {isLocked(a) && <Callout tone="bad" icon={Lock} title={`Đang khóa xuất bán — ngừng thuốc đến ${fmtDate(a.withdrawalUntil!)}`}>{a.withdrawalDrug} · còn <b>{lockDaysLeft(a)} ngày</b>. Không được đưa vào phiếu bán.</Callout>}
      <Card className="overflow-hidden">
        <div className="flex gap-4 p-4">
          <div className="grid size-24 shrink-0 place-items-center rounded-[14px]" style={{ background: st.tint, color: st.color }}><Beef className="size-12" /></div>
          <div className="min-w-0 flex-1">
            <p className="num text-[30px] font-extrabold leading-9 tracking-tight">{a.earTag}</p>
            <div className="mt-1 flex flex-wrap gap-1.5"><StageTag code={a.stage} />{animalStatusBadge(a)}</div>
            <p className="mt-1.5 text-[14px] text-muted">{a.species === 'bo' ? 'Bò' : 'Trâu'} · {a.breed} · {a.sex === 'duc' ? 'Đực' : 'Cái'} · {a.ageMonths} tháng</p>
          </div>
        </div>
        <div className="grid grid-cols-3 divide-x divide-line border-t border-line">
          <Stat className="p-3" label="Cân nặng" value={`${a.currentWeight} kg`} />
          <Stat className="p-3" label="Khu" value={PEN[a.penId].code} />
          <Stat className="p-3" label="Ngày ở trại" value={daysIn} />
        </div>
      </Card>
      <Tabs value={tab} onChange={setTab} tabs={[{ value: 'tong_quan', label: 'Tổng quan' }, { value: 'thu_y', label: 'Thú y', count: cases.length || undefined }, { value: 'di_chuyen', label: 'Di chuyển' }]} />
      {tab === 'tong_quan' && (
        <Card className="px-4">
          <dl className="divide-y divide-line">
            <KV k="Ngày nhập" v={`${fmtDate(a.entryDate)} (${daysIn} ngày)`} />
            <KV k="Cân lúc nhập" v={`${a.entryWeight} kg`} />
            <KV k="Cân gần nhất" v={`${a.currentWeight} kg · ${fmtDM(a.lastWeighDate)}`} />
            <KV k="Nguồn" v={batch ? `${batch.id} · ${batch.supplier}` : 'Sinh tại trại'} />
            <KV k="Giá vốn" v={lak(a.purchaseCost)} />
            <KV k="Chế độ ăn" v={<Link to={`/feed?stage=${a.stage}`} className="text-brand-600 underline">{st.short}</Link>} />
          </dl>
        </Card>
      )}
      {tab === 'thu_y' && (cases.length ? <ListCard>{cases.map((c) => <ListItem key={c.id} to={`/vet/cases/${c.id}`} icon={Stethoscope} iconColor="#DC2626" title={c.diagnosis} subtitle={`${fmtDate(c.date)} · ${c.treatments.map((x) => x.drug).join(', ')}`} />)}</ListCard> : <EmptyState icon={Stethoscope} title="Chưa có ghi nhận thú y" />)}
      {tab === 'di_chuyen' && (moves.length ? <ListCard>{moves.map((m) => <ListItem key={m.id} icon={Route} iconColor={HERD} title={MOVE_LABEL[m.type]} subtitle={`${fmtDM(m.date)} ${m.time} · ${m.reason ?? ''} · ${userName(m.createdBy)}`} />)}</ListCard> : <EmptyState icon={Route} title="Chưa di chuyển" />)}
      <MoveSheet open={moveOpen} onClose={() => setMoveOpen(false)} fromPen={a.penId} animalIds={[a.id]} />
    </Page>
  );
}

// ===================== Chuyển nhóm / khu =====================
function MoveSheet({ open, onClose, fromPen, animalIds }: { open: boolean; onClose: () => void; fromPen: string; animalIds?: string[] }) {
  const s = useApp();
  const [toStage, setToStage] = useState<string | null>(null);
  const [picked, setPicked] = useState<string[]>([]);
  const [q, setQ] = useState('');
  const inPen = liveAnimals(s.animals).filter((a) => a.penId === fromPen && (!q || a.earTag.includes(q)));
  const ids = animalIds ?? picked;
  const toPen = toStage ? PENS.find((p) => p.stages.includes(toStage))!.id : null;
  const submit = () => {
    if (!toStage || !toPen || !ids.length) return;
    void s.run('herd.move', { ids, toStage }, { toast: `Đã chuyển ${ids.length} con → ${STAGE[toStage].short} · ${PEN[toPen].code} ✓` }).then((r) => {
      if (!r) return;
      setToStage(null);
      setPicked([]);
      onClose();
    });
  };
  return (
    <Sheet open={open} onClose={onClose} title={`Chuyển nhóm / khu (từ ${PEN[fromPen]?.code})`} footer={<Button block size="lg" disabled={!toStage || !ids.length} onClick={submit}>Chuyển {ids.length || ''} con{toStage ? ` → ${STAGE[toStage].short}` : ''}</Button>}>
      <div className="space-y-4 pt-2">
        {!animalIds && (
          <Field label={`Chọn con (${picked.length})`}>
            <Input prefixIcon={Search} value={q} onChange={(e) => setQ(e.target.value)} placeholder="Lọc thẻ tai" className="mb-2" />
            <div className="flex max-h-44 flex-wrap gap-2 overflow-y-auto">
              {inPen.slice(0, 80).map((a) => <Chip key={a.id} active={picked.includes(a.id)} onClick={() => setPicked(picked.includes(a.id) ? picked.filter((x) => x !== a.id) : [...picked, a.id])}>{a.earTag.slice(4)} · {STAGE[a.stage].short}</Chip>)}
            </div>
          </Field>
        )}
        <Field label="Sang nhóm">
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
            {STAGES.map((x) => (
              <button key={x.code} type="button" aria-pressed={toStage === x.code} onClick={() => setToStage(x.code)} className={cn('flex min-h-14 flex-col items-start justify-center rounded-[12px] border-2 px-3 text-left', toStage === x.code ? 'border-brand-600' : 'border-transparent')} style={{ background: x.tint }}>
                <span className="font-bold" style={{ color: x.color }}>{x.short}</span>
                <span className="text-caption text-black/60">{PENS.find((p) => p.stages.includes(x.code))!.code}</span>
              </button>
            ))}
          </div>
        </Field>
      </div>
    </Sheet>
  );
}

// ===================== C06 — Nhập bò =====================
export function Intake() {
  const s = useApp();
  const navigate = useNavigate();
  const [step, setStep] = useState(1);
  const [info, setInfo] = useState({ supplier: 'HTX chăn nuôi Xaysetha', date: TODAY_ISO, heads: 3, totalWeight: 690 });
  const [docs, setDocs] = useState<Photo[]>([]);
  const nextTag = Math.max(...s.animals.map((a) => Number(a.earTag.slice(4)))) + 1;
  const [rows, setRows] = useState<{ tag: string; weight: number; sex: 'duc' | 'cai'; done: boolean }[]>([]);
  const [stage, setStage] = useState('CL');
  const done = rows.filter((r) => r.done).length;
  const ensureRows = (n: number) => setRows(Array.from({ length: n }, (_, i) => rows[i] ?? { tag: `PAA-${String(nextTag + i).padStart(4, '0')}`, weight: Math.round(info.totalWeight / n), sex: 'duc', done: false }));
  const pen = PENS.find((p) => p.stages.includes(stage))!;
  const save = () => {
    void s.run('herd.intake', { supplier: info.supplier, date: info.date, stage, docs: photoUrls(docs), rows: rows.map((r) => ({ tag: r.tag, weight: r.weight, sex: r.sex })) }, { toast: `Đã nhập ${rows.length} con vào ${STAGE[stage].short} · ${pen.code} ✓` })
      .then((r) => r && navigate(`/herd/pens/${pen.id}`));
  };
  const steps = ['Thông tin lô', 'Thẻ tai từng con', 'Nhóm & khu'];
  return (
    <Page title="Nhập bò" subtitle={`Bước ${step}/3 · ${steps[step - 1]}`} back id="C06" bar={
      <>
        {step > 1 && <Button variant="outline" size="lg" className="flex-1" onClick={() => setStep(step - 1)}>Quay lại</Button>}
        {step < 3 ? (
          <Button size="lg" className="flex-[2]" disabled={(step === 1 && !info.heads) || (step === 2 && done < rows.length)} onClick={() => { if (step === 1) ensureRows(info.heads); setStep(step + 1); }}>Tiếp tục</Button>
        ) : <Button size="lg" className="flex-[2]" icon={Check} onClick={save}>LƯU NHẬP BÒ</Button>}
      </>
    }>
      <ol className="flex gap-1.5">{steps.map((t, i) => <li key={t} className={cn('h-1.5 flex-1 rounded-full', i < step ? 'bg-brand-600' : 'bg-line')} />)}</ol>
      {step === 1 && (
        <Card className="space-y-4 p-4">
          <Field label="Nhà cung cấp"><Input value={info.supplier} onChange={(e) => setInfo({ ...info, supplier: e.target.value })} /></Field>
          <div className="grid grid-cols-2 gap-3">
            <Field label="Ngày nhập"><Input type="date" value={info.date} onChange={(e) => setInfo({ ...info, date: e.target.value })} /></Field>
            <Field label="Số con"><Stepper value={info.heads} onChange={(v) => setInfo({ ...info, heads: v })} min={1} max={60} /></Field>
          </div>
          <Field label="Tổng cân nặng"><Stepper value={info.totalWeight} step={10} onChange={(v) => setInfo({ ...info, totalWeight: v })} unit="kg" /></Field>
          <PhotoPicker photos={docs} onChange={setDocs} label="Ảnh giấy tờ / kiểm dịch" max={3} />
          <p className="text-caption text-muted">Tiền mua bò do Quang (kế toán) ghi vào sổ thu chi.</p>
        </Card>
      )}
      {step === 2 && (
        <>
          <Card className="flex items-center gap-3 p-4"><span className="num text-display text-brand-600">{done}/{rows.length}</span><span className="text-muted">con đã bấm thẻ</span><Progress value={done / rows.length} className="ml-auto max-w-40" /></Card>
          {rows.map((r, i) => (
            <Card key={r.tag} className={cn('space-y-3 p-4', r.done && 'border-green-300')}>
              <div className="flex items-center gap-2"><span className="num text-h2">{r.tag}</span>{r.done && <Badge tone="green" icon={Check} className="ml-auto">Đã bấm thẻ</Badge>}</div>
              <div className="grid grid-cols-[1fr_auto] gap-3">
                <Stepper value={r.weight} step={5} unit="kg" onChange={(v) => setRows(rows.map((x, j) => (j === i ? { ...x, weight: v } : x)))} label={`Cân nặng ${r.tag}`} />
                <Segmented value={r.sex} onChange={(v) => setRows(rows.map((x, j) => (j === i ? { ...x, sex: v } : x)))} options={[{ value: 'duc', label: 'Đực' }, { value: 'cai', label: 'Cái' }]} />
              </div>
              {!r.done && <Button block variant="secondary" icon={Camera} onClick={() => setRows(rows.map((x, j) => (j === i ? { ...x, done: true } : x)))}>Chụp ảnh & xác nhận thẻ</Button>}
            </Card>
          ))}
        </>
      )}
      {step === 3 && (
        <>
          <Field label="Vào nhóm"><ChipGroup value={stage} onChange={setStage} options={STAGES.filter((x) => x.code !== 'BX').map((x) => ({ value: x.code, label: x.short }))} /></Field>
          {stage === 'CL' && <Callout tone="info" icon={ShieldAlert}>Bò mới nhập nên vào <b>cách ly (Khu 3)</b> để thú y theo dõi trước khi nhập đàn.</Callout>}
          <Card className="px-4">
            <dl className="divide-y divide-line">
              <KV k="Nhà cung cấp" v={info.supplier} />
              <KV k="Số con · tổng cân" v={`${rows.length} con · ${num(sum(rows, (r) => r.weight))} kg`} />
              <KV k="Thẻ tai" v={`${rows[0]?.tag} … ${rows[rows.length - 1]?.tag}`} />
              <KV k="Nhóm · khu" v={`${STAGE[stage].short} · ${pen.code}`} />
            </dl>
          </Card>
        </>
      )}
    </Page>
  );
}

// ===================== C07 — Biến động =====================
export function Movement() {
  const s = useApp();
  const p = usePerms();
  const navigate = useNavigate();
  const [moveFrom, setMoveFrom] = useState<string | null>(null);
  const today = s.movements.filter((m) => m.date === TODAY_ISO);
  const stats = penStats(s.animals);
  const cnt = (penId: string, type: 'nhap' | 'xuat_ban' | 'chet') => sum(today.filter((m) => m.type === type && (type === 'nhap' ? m.toPenId === penId : m.fromPenId === penId)), (m) => m.animalIds.length);
  const tr = (penId: string) => sum(today.filter((m) => m.type === 'chuyen_o' && m.fromPenId !== m.toPenId), (m) => (m.toPenId === penId ? m.animalIds.length : 0) - (m.fromPenId === penId ? m.animalIds.length : 0));
  const rows = stats.map((x) => { const n = cnt(x.pen.id, 'nhap'), xb = cnt(x.pen.id, 'xuat_ban'), c = cnt(x.pen.id, 'chet'), t = tr(x.pen.id); return { khu: x.pen.code, start: x.count - n + xb + c - t, n, xb, c, t, end: x.count }; });
  const total = { khu: 'Toàn trại', start: sum(rows, (r) => r.start), n: sum(rows, (r) => r.n), xb: sum(rows, (r) => r.xb), c: sum(rows, (r) => r.c), t: 0, end: sum(rows, (r) => r.end) };
  const sign = (v: number) => (v > 0 ? `+${v}` : v < 0 ? `−${-v}` : '0');
  return (
    <Page title="Biến động đàn" subtitle={fmtLongDate(TODAY)} back id="C07" wide>
      {canDo(p, 'herd', 'create') && (
        <TileChoice cols={4} value={null} onChange={(v) => (v === 'chuyen' ? setMoveFrom('K2') : navigate(v))} options={[
          { value: '/herd/intake', label: 'Nhập', icon: ArrowDownToLine, color: '#16A34A' },
          { value: 'chuyen', label: 'Chuyển nhóm / khu', icon: ArrowLeftRight, color: '#2563EB' },
          { value: '/herd/sale', label: 'Xuất bán', icon: BadgeDollarSign, color: HERD },
          { value: '/herd/death', label: 'Chết', icon: Skull, color: '#6B7280' },
        ]} />
      )}
      {moveFrom && <ChipGroup value={moveFrom} onChange={setMoveFrom} options={PENS.map((x) => ({ value: x.id, label: `Từ ${x.code}` }))} />}
      <Section title="Tổng hợp hôm nay" icon={Layers}>
        <DataTable rows={[...rows, total]} rowKey={(r) => r.khu} card={(r) => (
          <div className={cn('grid grid-cols-6 items-center gap-1 px-3 py-2.5 text-center text-[14px]', r.khu === 'Toàn trại' && 'bg-brand-50 font-bold')}>
            <span className="text-left font-bold">{r.khu.replace('Khu ', 'K')}</span>
            <span className="num">{r.start}</span>
            <span className={cn('num', r.n && 'text-success')}>{sign(r.n)}</span>
            <span className={cn('num', r.xb && 'text-danger')}>{r.xb ? `−${r.xb}` : '0'}</span>
            <span className={cn('num', r.c && 'text-danger')}>{r.c ? `−${r.c}` : '0'}</span>
            <span className="num font-bold">{r.end}</span>
          </div>
        )} columns={[
          { key: 'k', label: 'Khu', render: (r) => <b>{r.khu}</b> },
          { key: 's', label: 'Đầu ngày', render: (r) => r.start, align: 'right' },
          { key: 'n', label: '+Nhập', render: (r) => <span className={r.n ? 'text-success' : ''}>{sign(r.n)}</span>, align: 'right' },
          { key: 'x', label: '−Bán', render: (r) => <span className={r.xb ? 'text-danger' : ''}>{r.xb ? `−${r.xb}` : 0}</span>, align: 'right' },
          { key: 'c', label: '−Chết', render: (r) => <span className={r.c ? 'text-danger' : ''}>{r.c ? `−${r.c}` : 0}</span>, align: 'right' },
          { key: 'e', label: 'Cuối ngày', render: (r) => <b>{r.end}</b>, align: 'right' },
        ]} />
        <p className="text-caption text-muted md:hidden">Cột: Khu · Đầu ngày · +Nhập · −Bán · −Chết · Cuối ngày</p>
      </Section>
      <Section title="Phiếu hôm nay" count={today.length}>
        {today.length ? <ListCard>{today.map((m) => <ListItem key={m.id} icon={ArrowLeftRight} iconColor={HERD} title={`${MOVE_LABEL[m.type]} · ${m.animalIds.length} con`} subtitle={`${m.time} · ${m.reason ?? ''} · ${userName(m.createdBy)}`} />)}</ListCard> : <EmptyState icon={ArrowLeftRight} title="Chưa có biến động hôm nay" />}
      </Section>
      {moveFrom && <MoveSheet open onClose={() => setMoveFrom(null)} fromPen={moveFrom} />}
    </Page>
  );
}

// ===================== C08 — Rủi ro: báo bò chết =====================
export function DeathReport() {
  const s = useApp();
  const navigate = useNavigate();
  const [params] = useSearchParams();
  const [tag, setTag] = useState(params.get('a') ?? '');
  const [cause, setCause] = useState<string | null>(null);
  const [photos, setPhotos] = useState<Photo[]>([]);
  const [note, setNote] = useState('');
  const a = s.animals.find((x) => x.earTag === tag.toUpperCase() || x.earTag === `PAA-${tag.replace(/\D/g, '').padStart(4, '0')}`);
  const ok = a && isLive(a) && cause;
  const submit = () => {
    if (!a || !cause) return;
    void s.run('herd.reportDeath', { animalId: a.id, cause, photos: photoUrls(photos), note: note || undefined }, { toast: 'Đã gửi báo bò chết ✓ — đã tạo việc cho thú y' })
      .then((r) => r && navigate('/herd/movement'));
  };
  return (
    <Page title="Rủi ro – báo bò chết" back id="C08" bar={<Button block size="lg" disabled={!ok} onClick={submit}>GỬI HUNA DUYỆT</Button>}>
      <Card className="space-y-4 p-4">
        <Field label="Thẻ tai" required hint={a ? `${PEN[a.penId].code} · ${STAGE[a.stage].short} · ${a.currentWeight} kg` : 'Nhập số hoặc quét thẻ'} error={tag && !a ? 'Không tìm thấy thẻ tai' : undefined}>
          <div className="flex gap-2"><Input value={tag} onChange={(e) => setTag(e.target.value)} placeholder="vd 0150" inputMode="numeric" className="flex-1" /><Link to="/scan"><Button variant="secondary" icon={ScanLine} aria-label="Quét" className="w-12 px-0" /></Link></div>
        </Field>
        <Field label="Nguyên nhân" required><ChipGroup value={cause} onChange={setCause} options={['Bệnh truyền nhiễm', 'Bệnh thường', 'Tai nạn', 'Không rõ', 'Khác'].map((x) => ({ value: x, label: x }))} /></Field>
        {cause === 'Bệnh truyền nhiễm' && <Callout tone="bad" icon={ShieldAlert}>Cô lập khu ngay, không di chuyển xác khi thú y chưa đến.</Callout>}
        <PhotoPicker photos={photos} onChange={setPhotos} label="Ảnh hiện trường" />
        <Field label="Ghi chú"><Textarea value={note} onChange={(e) => setNote(e.target.value)} placeholder="Biểu hiện trước khi chết, vị trí…" /></Field>
      </Card>
      <Callout tone="info" icon={FileCheck}>Sau khi gửi: tạo việc cho <b>thú y</b> xác nhận nguyên nhân → <b>Huna duyệt</b> → giảm đàn.</Callout>
    </Page>
  );
}

// ===================== C09 — Xuất / bán bò =====================
export function SaleRequest() {
  const s = useApp();
  const navigate = useNavigate();
  const [stage, setStage] = useState('BX');
  const [picked, setPicked] = useState<string[]>([]);
  const [price, setPrice] = useState(40_000);
  const [buyer, setBuyer] = useState('Thương lái Somsak');
  const xs = liveAnimals(s.animals).filter((a) => a.stage === stage).sort((a, b) => b.currentWeight - a.currentWeight);
  const sel = xs.filter((a) => picked.includes(a.id));
  const locked = sel.filter(isLocked);
  const inPending = new Set(s.approvals.filter((a) => a.kind === 'xuat_ban' && a.status === 'cho_duyet').flatMap((a) => a.animalIds ?? []));
  const submit = () => {
    void s.run('herd.requestSale', { animalIds: sel.map((a) => a.id), pricePerKg: price, buyer }, { toast: `Đã gửi đề nghị bán ${sel.length} con ✓` })
      .then((r) => r && navigate(`/farm/approvals/${r.id}`));
  };
  return (
    <Page title="Xuất / bán bò" back id="C09" bar={<Button block size="lg" disabled={!sel.length || locked.length > 0} onClick={submit}>{locked.length ? `Bỏ ${locked.length} con đang khóa để gửi` : `GỬI DUYỆT ${sel.length} CON · ${num(sum(sel, (a) => a.currentWeight))} kg`}</Button>}>
      <ChipGroup value={stage} onChange={(v) => { setStage(v); setPicked([]); }} options={['BX', 'VB', 'TR', 'SS'].map((c) => ({ value: c, label: STAGE[c].short, count: liveAnimals(s.animals).filter((a) => a.stage === c).length }))} />
      {locked.length > 0 && <Callout tone="bad" icon={Lock} title="Có con đang ngừng thuốc — hệ thống chặn">{locked.map((a) => `${a.earTag} (mở khóa ${fmtDate(a.withdrawalUntil!)})`).join(', ')}</Callout>}
      <Card className="space-y-3 p-4">
        <div className="grid grid-cols-2 gap-3">
          <Field label="Giá (₭/kg hơi)"><Input inputMode="numeric" value={price.toLocaleString('vi-VN')} onChange={(e) => setPrice(Number(e.target.value.replace(/\D/g, '')) || 0)} /></Field>
          <Field label="Người mua"><Input value={buyer} onChange={(e) => setBuyer(e.target.value)} /></Field>
        </div>
        <p className="text-[15px]">Ước tính: <b className="num">{lak(sum(sel, (a) => a.currentWeight) * price)}</b></p>
      </Card>
      <div className="flex items-center justify-between">
        <span className="font-semibold">{sel.length}/{xs.length} con đã chọn</span>
        <Button size="sm" variant="ghost" onClick={() => setPicked(picked.length ? [] : xs.filter((a) => !isLocked(a) && !inPending.has(a.id)).slice(0, 12).map((a) => a.id))}>{picked.length ? 'Bỏ chọn' : 'Chọn 12 con nặng nhất'}</Button>
      </div>
      <ListCard>
        {xs.map((a) => {
          const on = picked.includes(a.id);
          const pend = inPending.has(a.id);
          return (
            <label key={a.id} className={cn('flex min-h-14 cursor-pointer items-center gap-3 px-4 py-2', isLocked(a) && 'bg-red-50 dark:bg-red-500/10', pend && 'opacity-50')}>
              <input type="checkbox" disabled={pend} checked={on} onChange={() => setPicked(on ? picked.filter((x) => x !== a.id) : [...picked, a.id])} className="size-6 accent-[var(--brand-600)]" />
              <span className="flex-1 font-semibold">{isLocked(a) && <Lock className="mr-1 inline size-4 text-danger" />}{a.earTag}</span>
              {pend && <Badge tone="yellow">Đã ở phiếu khác</Badge>}
              {isLocked(a) && <Badge tone="red">Khóa đến {fmtDM(a.withdrawalUntil!)}</Badge>}
              <span className="num w-20 text-right font-bold">{a.currentWeight} kg</span>
            </label>
          );
        })}
      </ListCard>
    </Page>
  );
}
