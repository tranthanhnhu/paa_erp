import { useState } from 'react';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { Stethoscope, ShieldAlert, Lock, Syringe, ClipboardPlus, HeartPulse, Check, CircleCheck, Plus, Trash2, Pill, ListChecks, Eye, TriangleAlert, Image as ImageIcon } from 'lucide-react';
import { useApp, usePerms, useEffectiveUser, type MedicalCase } from '@/store/app';
import { PENS, PEN, STAGE } from '@/mock/herd';
import { SYMPTOMS, HEALTH_LABEL, ROUND_CHECKS, DRUG_CATALOG, type HealthStatus, type VetSchedule } from '@/mock/vet';
import type { Item } from '@/mock/warehouse';
import { userName } from '@/mock/users';
import { liveAnimals, isLocked, lockDaysLeft, stockOf } from '@/lib/derive';
import { canDo } from '@/lib/permissions';
import { TODAY, TODAY_ISO, fmtDate, fmtDM, fmtTime, fmtLongDate, addDays, isoDate, dec, num, daysBetween } from '@/lib/format';
import { cn } from '@/lib/utils';
import { Page } from '@/components/shell';
import { KpiCard } from '@/components/blocks';
import { Badge, Button, Callout, Card, ChipGroup, EmptyState, Field, Input, KV, ListCard, ListItem, MultiChips, Progress, Section, SeeAll, Stepper, Tabs, ToggleRow, Select } from '@/components/ui';
import { PhotoPicker, PhotoStrip, Sheet, photoUrls, type Photo } from '@/components/overlay';
import { toast } from '@/store/toast';
import { useTodos } from '@/screens/common';
import { StageTag } from '@/screens/herd';

const VET = '#DC2626';
const HEALTH_STYLE: Record<HealthStatus, string> = {
  tot: 'border-success bg-green-50 text-success dark:bg-green-500/10',
  theo_doi: 'border-warning bg-amber-50 text-amber-700 dark:bg-amber-500/10 dark:text-amber-300',
  benh: 'border-danger bg-red-50 text-danger dark:bg-red-500/10',
};
const HEALTH_TONE: Record<HealthStatus, 'green' | 'yellow' | 'red'> = { tot: 'green', theo_doi: 'yellow', benh: 'red' };

// ===================== D01 — Tổng quan thú y (trang chủ Thú y) =====================
export function VetDashboard() {
  const s = useApp();
  const user = useEffectiveUser();
  const live = liveAnimals(s.animals);
  const todayRounds = s.rounds.filter((r) => r.date === TODAY_ISO);
  const locked = live.filter(isLocked);
  const todos = useTodos().filter((t) => !t.done);
  const isVet = user?.roles.includes('VET');
  return (
    <Page title={isVet ? `Chào ${user?.name} 👋` : 'Thú y'} subtitle={fmtLongDate(TODAY)} root={isVet} back={!isVet} wide id="D01">
      <Card className="overflow-hidden">
        <div className="flex items-center gap-3 border-b border-line p-4">
          <span className="grid size-12 place-items-center rounded-full bg-red-50 text-danger dark:bg-red-500/10"><HeartPulse className="size-6" /></span>
          <div className="flex-1"><p className="text-h2">Đánh giá đàn sáng nay</p><p className="text-[14px] text-muted">Đi từng khu, chấm sức khỏe từng nhóm, chụp ảnh</p></div>
          <span className="num text-display">{todayRounds.length}/3</span>
        </div>
        <div className="grid grid-cols-3 divide-x divide-line">
          {PENS.map((p) => {
            const r = todayRounds.find((x) => x.khuId === p.id);
            const worst = r ? (r.groups.some((g) => g.status === 'benh') ? 'benh' : r.groups.some((g) => g.status === 'theo_doi') ? 'theo_doi' : 'tot') : null;
            return (
              <Link key={p.id} to={`/vet/round?khu=${p.id}`} className="p-3 text-center hover:bg-surface-2">
                <p className="font-bold">{p.code}</p>
                {worst ? <Badge tone={HEALTH_TONE[worst]}>{HEALTH_LABEL[worst]} · {fmtTime(r!.at)}</Badge> : <Badge>Chưa đánh giá</Badge>}
              </Link>
            );
          })}
        </div>
        <div className="border-t border-line p-3"><Link to="/vet/round"><Button block size="lg" icon={HeartPulse}>Đánh giá đàn</Button></Link></div>
      </Card>
      <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
        <KpiCard icon={Stethoscope} color={VET} label="Đang điều trị" value={live.filter((a) => a.status === 'dieu_tri').length} unit="con" to="/vet/cases" />
        <KpiCard icon={ShieldAlert} color="#7C3AED" label="Đang cách ly" value={live.filter((a) => a.status === 'cach_ly').length} unit="con" to="/herd/pens/K3" />
        <KpiCard icon={Lock} color={VET} label="Khóa xuất bán" value={locked.length} unit="con" to="/vet/withdrawal" />
        <KpiCard icon={Syringe} color="#2563EB" label="Lịch tiêm 7 ngày" value={s.vetSchedules.filter((v) => v.status !== 'hoan_thanh' && daysBetween(TODAY, v.date) <= 7).length} unit="đợt" note={s.vetSchedules.some((v) => v.status === 'qua_han') ? '1 quá hạn' : undefined} noteTone="bad" to="/vet/schedule" />
      </div>
      <div className="grid gap-5 lg:grid-cols-2">
        <Section title="Việc hôm nay" icon={ListChecks} count={todos.length} action={<SeeAll to="/todo" />}>
          <ListCard>{todos.slice(0, 6).map((t) => <ListItem key={t.id} icon={t.icon} iconColor={t.color} title={t.title} subtitle={t.sub} to={t.to} />)}</ListCard>
        </Section>
        <Section title="Con cần theo dõi" icon={Eye}>
          <ListCard>
            {todayRounds.flatMap((r) => r.flagged.map((f) => <ListItem key={r.id + f.tag} to={`/herd/animals/${f.tag}`} icon={TriangleAlert} iconColor="#D97706" title={f.tag} subtitle={`${f.issue} · ${PEN[r.khuId].code}`} />))}
            {live.filter((a) => a.status === 'dieu_tri').map((a) => <ListItem key={a.id} to={`/herd/animals/${a.id}`} icon={isLocked(a) ? Lock : Stethoscope} iconColor={VET} title={a.earTag} subtitle={`${PEN[a.penId].code} · ${s.medical.find((m) => m.animalId === a.id)?.diagnosis ?? 'Đang điều trị'}`} right={isLocked(a) ? <Badge tone="red">{lockDaysLeft(a)} ngày</Badge> : undefined} />)}
          </ListCard>
        </Section>
      </div>
    </Page>
  );
}

// ===================== D10 — Đánh giá đàn buổi sáng =====================
export function MorningRoundScreen() {
  const s = useApp();
  const p = usePerms();
  const navigate = useNavigate();
  const [params] = useSearchParams();
  const doneToday = s.rounds.filter((r) => r.date === TODAY_ISO).map((r) => r.khuId);
  const [khuId, setKhuId] = useState(params.get('khu') ?? PENS.find((x) => !doneToday.includes(x.id))?.id ?? 'K1');
  const khu = PEN[khuId];
  const existing = s.rounds.find((r) => r.date === TODAY_ISO && r.khuId === khuId);
  const [groups, setGroups] = useState<Record<string, { status: HealthStatus | null; note: string }>>({});
  const [checks, setChecks] = useState<string[]>([]);
  const [flagged, setFlagged] = useState<{ tag: string; issue: string }[]>([]);
  const [tag, setTag] = useState('');
  const [issue, setIssue] = useState('');
  const [photos, setPhotos] = useState<Photo[]>([]);
  const g = (code: string) => groups[code] ?? { status: null, note: '' };
  const allRated = khu.stages.every((c) => g(c).status);
  const live = liveAnimals(s.animals);
  const addFlag = () => {
    const t = tag.trim().toUpperCase();
    const a = s.animals.find((x) => x.earTag === t || x.earTag === `PAA-${t.replace(/\D/g, '').padStart(4, '0')}`);
    if (!a) { toast.error('Không tìm thấy thẻ tai'); return; }
    setFlagged([...flagged, { tag: a.earTag, issue: issue.trim() || 'Cần theo dõi' }]);
    setTag('');
    setIssue('');
  };
  const save = async () => {
    const r = await s.run('vet.round', { khuId, groups: khu.stages.map((c) => ({ stage: c, status: g(c).status!, note: g(c).note || undefined })), flagged, photos: photoUrls(photos) }, { toast: `Đã lưu đánh giá ${khu.code} ✓` });
    if (!r) return;
    const next = PENS.find((x) => x.id !== khuId && !doneToday.includes(x.id));
    setGroups({}); setFlagged([]); setPhotos([]); setChecks([]);
    if (next) setKhuId(next.id); else navigate('/vet');
  };
  return (
    <Page title="Đánh giá đàn buổi sáng" subtitle={`${fmtLongDate(TODAY)} · đã xong ${doneToday.length}/3 khu`} back id="D10" bar={canDo(p, 'vet', 'create') ? <Button block size="lg" icon={Check} disabled={!allRated} onClick={save}>{!allRated ? 'CHẤM ĐỦ CÁC NHÓM' : `LƯU ĐÁNH GIÁ ${khu.code.toUpperCase()}`}</Button> : undefined}>
      <ChipGroup value={khuId} onChange={(v) => { setKhuId(v); setGroups({}); setFlagged([]); setPhotos([]); }} options={PENS.map((x) => ({ value: x.id, label: `${x.code}${doneToday.includes(x.id) ? ' ✓' : ''}` }))} />
      {existing && (
        <Callout tone="ok" icon={CircleCheck} title={`${khu.code} đã đánh giá lúc ${fmtTime(existing.at)} — ${userName(existing.by)}`}>
          {existing.groups.map((x) => `${STAGE[x.stage].short}: ${HEALTH_LABEL[x.status]}${x.note ? ` (${x.note})` : ''}`).join(' · ')}
          {existing.flagged.length > 0 && <><br />Theo dõi: {existing.flagged.map((f) => `${f.tag} — ${f.issue}`).join('; ')}</>}
          <PhotoStrip urls={existing.photos} at={existing.at} size={64} className="mt-2" />
        </Callout>
      )}
      {khu.stages.map((code) => {
        const n = live.filter((a) => a.penId === khuId && a.stage === code).length;
        return (
          <Card key={code} className="space-y-3 p-4">
            <div className="flex items-center gap-2"><StageTag code={code} /><span className="font-semibold">{STAGE[code].name}</span><span className="ml-auto text-[14px] text-muted">{n} con</span></div>
            <div className="grid grid-cols-3 gap-2">
              {(['tot', 'theo_doi', 'benh'] as HealthStatus[]).map((st) => (
                <button key={st} type="button" aria-pressed={g(code).status === st} onClick={() => setGroups({ ...groups, [code]: { ...g(code), status: st } })} className={cn('min-h-14 rounded-[12px] border-2 text-[16px] font-bold', g(code).status === st ? HEALTH_STYLE[st] : 'border-line bg-surface text-muted')}>{HEALTH_LABEL[st]}</button>
              ))}
            </div>
            {g(code).status && g(code).status !== 'tot' && <Input placeholder="Ghi chú: biểu hiện, số con…" value={g(code).note} onChange={(e) => setGroups({ ...groups, [code]: { ...g(code), note: e.target.value } })} />}
          </Card>
        );
      })}
      <Field label="Đã kiểm tra (chạm để đánh dấu)"><MultiChips value={checks} onChange={setChecks} options={ROUND_CHECKS.map((x) => ({ value: x, label: x }))} /></Field>
      <Card className="space-y-3 p-4">
        <p className="font-semibold">Con có vấn đề (gắn thẻ tai)</p>
        {flagged.map((f, i) => (
          <div key={i} className="flex items-center gap-2 rounded-[10px] bg-amber-50 px-3 py-2 dark:bg-amber-500/10">
            <b>{f.tag}</b><span className="flex-1 text-[14px]">{f.issue}</span>
            <Link to={`/vet/case/new?a=${f.tag}`} className="text-[14px] font-semibold text-brand-600">Ghi bệnh</Link>
            <button type="button" aria-label="Xóa" onClick={() => setFlagged(flagged.filter((_, j) => j !== i))} className="grid size-10 place-items-center"><Trash2 className="size-4 text-muted" /></button>
          </div>
        ))}
        <div className="grid grid-cols-[110px_1fr_auto] gap-2">
          <Input value={tag} onChange={(e) => setTag(e.target.value)} placeholder="Thẻ tai" inputMode="numeric" />
          <Input value={issue} onChange={(e) => setIssue(e.target.value)} placeholder="Vấn đề: bỏ ăn, ho…" />
          <Button variant="secondary" icon={Plus} aria-label="Thêm con" className="w-12 px-0" onClick={addFlag} disabled={!tag.trim()} />
        </div>
      </Card>
      <PhotoPicker photos={photos} onChange={setPhotos} label="Ảnh đàn / con có vấn đề" />
    </Page>
  );
}

// ===================== D02 — Lịch tiêm =====================
const VS_STATUS = { sap_toi: ['Sắp tới', 'blue'], hoan_thanh: ['Hoàn thành', 'green'], qua_han: ['Quá hạn', 'red'] } as const;
export function VetSchedule() {
  const s = useApp();
  const p = usePerms();
  const list = s.vetSchedules.slice().sort((a, b) => (a.date < b.date ? -1 : 1));
  const [doing, setDoing] = useState<string | null>(null);
  const tyStock = s.items.filter((i) => i.wh === 'TY' && stockOf(i) > 0);
  return (
    <Page title="Lịch tiêm phòng" back id="D02">
      <ListCard>
        {list.map((v) => (
          <ListItem key={v.id} icon={Syringe} iconColor={v.status === 'qua_han' ? VET : v.status === 'hoan_thanh' ? '#16A34A' : '#2563EB'} title={v.disease} subtitle={`${fmtDate(v.date)} · ${v.vaccine} · ${v.stages.map((c) => STAGE[c].short).join(', ')} · ${v.heads} con`}
            meta={<Badge tone={VS_STATUS[v.status][1]}>{VS_STATUS[v.status][0]}</Badge>}
            right={v.status !== 'hoan_thanh' && canDo(p, 'vet', 'create') ? <Button size="sm" onClick={() => setDoing(v.id)}>Đã tiêm</Button> : undefined} />
        ))}
      </ListCard>
      <Callout tone="info" icon={Syringe}>Vắc-xin lấy từ <b>kho thú y</b>: khi bấm “Đã tiêm”, chọn lọ/liều đã dùng để kho tự trừ.{tyStock.length ? '' : ' Kho thú y hiện chưa có hàng — Tuấn nhập khi mua về.'}</Callout>
      {doing && <VaccinateSheet key={doing} schedule={s.vetSchedules.find((x) => x.id === doing)!} stock={tyStock} onClose={() => setDoing(null)} />}
    </Page>
  );
}

function VaccinateSheet({ schedule: v, stock, onClose }: { schedule: VetSchedule; stock: Item[]; onClose: () => void }) {
  const s = useApp();
  const guess = stock.find((i) => v.vaccine.toLowerCase().split(/\s+/).some((w) => w.length > 3 && i.name.toLowerCase().includes(w)) || i.name.toLowerCase().includes(v.disease.split(' (')[0].toLowerCase()));
  const [itemId, setItemId] = useState(guess?.id ?? '');
  const item = stock.find((i) => i.id === itemId);
  const [useQty, setUseQty] = useState(item?.unit === 'liều' ? v.heads : 1);
  const [photos, setPhotos] = useState<Photo[]>([]);
  const over = item ? useQty > stockOf(item) : false;
  const save = () => void s.run('vet.scheduleDone', { id: v.id, photos: photoUrls(photos), ...(item ? { itemId: item.id, useQty } : {}) }, { toast: item ? `Đã tiêm xong · kho trừ ${num(useQty, 1)} ${item.unit} ✓` : 'Đã đánh dấu tiêm xong ✓' }).then((r) => r && onClose());
  return (
    <Sheet open onClose={onClose} title={`Tiêm xong: ${v.disease}`} footer={<Button block size="lg" disabled={over || (!!item && useQty <= 0)} onClick={save}>XÁC NHẬN ĐÃ TIÊM</Button>}>
      <div className="space-y-4 pt-2">
        <p className="text-[15px] text-ink-2">{v.vaccine} · {v.stages.map((c) => STAGE[c].short).join(', ')} · <b>{v.heads} con</b></p>
        <Field label="Lấy từ kho thú y">
          <Select value={itemId} onChange={(x) => { setItemId(x); const it = stock.find((i) => i.id === x); setUseQty(it?.unit === 'liều' ? v.heads : 1); }} options={[{ value: '', label: 'Không lấy từ kho (chỉ ghi đã tiêm)' }, ...stock.map((i) => ({ value: i.id, label: `${i.name} — còn ${num(stockOf(i), 1)} ${i.unit}` }))]} />
        </Field>
        {item && (
          <Field label={`Lượng đã dùng (${item.unit})`} error={over ? `Kho chỉ còn ${num(stockOf(item), 1)} ${item.unit}` : undefined}>
            <Stepper value={useQty} onChange={setUseQty} step={item.unit === 'liều' ? 1 : 0.5} decimals={item.unit === 'liều' ? 0 : 1} min={0} unit={item.unit} state={over ? 'bad' : undefined} />
          </Field>
        )}
        <PhotoPicker photos={photos} onChange={setPhotos} label="Ảnh (tùy chọn)" max={3} />
      </div>
    </Sheet>
  );
}

// ===================== D04 — Ca bệnh =====================
const OUTCOME = { khoi: ['Khỏi', 'green'], dang_dieu_tri: ['Đang điều trị', 'orange'], chet: ['Chết', 'gray'], loai_thai: ['Loại thải', 'purple'] } as const;

export function CaseList() {
  const s = useApp();
  const p = usePerms();
  const [tab, setTab] = useState<'all' | MedicalCase['outcome']>('all');
  const list = s.medical.filter((m) => tab === 'all' || m.outcome === tab).sort((a, b) => (a.date < b.date ? 1 : -1));
  return (
    <Page title="Ca bệnh" back id="D04" actions={canDo(p, 'vet', 'create') ? <Link to="/vet/case/new"><Button size="sm" variant="secondary" icon={ClipboardPlus}>Ghi bệnh</Button></Link> : undefined}>
      <Tabs value={tab} onChange={setTab} tabs={[{ value: 'all', label: 'Tất cả', count: s.medical.length }, { value: 'dang_dieu_tri', label: 'Đang điều trị' }, { value: 'khoi', label: 'Khỏi' }, { value: 'chet', label: 'Chết' }]} />
      {list.length ? <ListCard>{list.map((m) => <ListItem key={m.id} to={`/vet/cases/${m.id}`} icon={Stethoscope} iconColor={VET} title={`${m.animalId} · ${m.diagnosis}`} subtitle={`${fmtDate(m.date)} · ${m.symptoms.join(', ')}`} meta={<><Badge tone={OUTCOME[m.outcome][1]}>{OUTCOME[m.outcome][0]}</Badge>{m.withdrawalDays > 0 && <Badge tone="red" icon={Lock}>Ngừng thuốc {m.withdrawalDays}n</Badge>}</>} />)}</ListCard> : <EmptyState icon={Stethoscope} title="Không có ca bệnh" />}
    </Page>
  );
}

export function CaseDetail() {
  const { id } = useParams();
  const s = useApp();
  const m = s.medical.find((x) => x.id === id);
  if (!m) return <Page title="Không tìm thấy" back><EmptyState icon={Stethoscope} title="Ca bệnh không tồn tại" /></Page>;
  const a = s.animals.find((x) => x.id === m.animalId);
  const unlock = isoDate(addDays(m.lastDoseDate, m.withdrawalDays));
  return (
    <Page title={`Ca bệnh ${m.id}`} subtitle={m.animalId} back id="D04">
      <Card className="px-4">
        <dl className="divide-y divide-line">
          <KV k="Cá thể" v={<Link className="text-brand-600 underline" to={`/herd/animals/${m.animalId}`}>{m.animalId} · {a ? PEN[a.penId].code : ''}</Link>} />
          <KV k="Ngày khám" v={fmtDate(m.date)} />
          <KV k="Triệu chứng" v={m.symptoms.join(', ')} />
          <KV k="Nhiệt độ" v={<span className={m.temp >= 39.5 ? 'text-danger' : ''}>{dec(m.temp, 1)} °C</span>} />
          <KV k="Chẩn đoán" v={m.diagnosis} />
          <KV k="Lây nhiễm" v={m.contagious ? <Badge tone="red">Có — đã cách ly</Badge> : 'Không'} />
          <KV k="Thuốc" v={m.treatments.map((t) => `${t.drug} ${t.dose} × ${t.days} ngày${t.qty ? ` · lấy kho ${num(t.qty, 1)}` : ''}`).join('; ')} />
          <KV k="Ngừng thuốc" v={m.withdrawalDays ? `${m.withdrawalDays} ngày → mở khóa bán ${fmtDate(unlock)}` : 'Không'} />
          <KV k="Kết quả" v={<Badge tone={OUTCOME[m.outcome][1]}>{OUTCOME[m.outcome][0]}</Badge>} />
          <KV k="Thú y" v={userName(m.vet)} />
        </dl>
      </Card>
      {!!m.photos?.length && <Section title="Ảnh" icon={ImageIcon} count={m.photos.length}><PhotoStrip urls={m.photos} at={m.date} size={104} /></Section>}
    </Page>
  );
}

export function CaseNew() {
  const s = useApp();
  const navigate = useNavigate();
  const [params] = useSearchParams();
  const [tag, setTag] = useState(params.get('a') ?? '');
  const [sym, setSym] = useState<string[]>([]);
  const [temp, setTemp] = useState(39.0);
  const [diag, setDiag] = useState('');
  const [contagious, setContagious] = useState(false);
  const tyStock = s.items.filter((i) => i.wh === 'TY' && stockOf(i) > 0);
  const tyItems = tyStock.map((i) => i.name);
  const drugs = Array.from(new Set([...tyItems, ...DRUG_CATALOG.filter((d) => d.group !== 'Vắc-xin').map((d) => d.name)]));
  const [drug, setDrug] = useState(drugs[0]);
  const [dose, setDose] = useState('15 ml');
  const [days, setDays] = useState(3);
  const [wd, setWd] = useState(7);
  const [outcome, setOutcome] = useState<MedicalCase['outcome']>('dang_dieu_tri');
  const [photos, setPhotos] = useState<Photo[]>([]);
  const [useQty, setUseQty] = useState(1);
  const stockItem = tyStock.find((i) => i.name === drug);
  const a = s.animals.find((x) => x.earTag === tag.toUpperCase() || x.earTag === `PAA-${tag.replace(/\D/g, '').padStart(4, '0')}`);
  const lastDose = isoDate(addDays(TODAY, days - 1));
  const unlock = isoDate(addDays(lastDose, wd));
  const ok = a && sym.length && diag.trim() && (!stockItem || (useQty > 0 && useQty <= stockOf(stockItem)));
  const save = () => {
    if (!a) return;
    void s.run('vet.case', { animalId: a.id, symptoms: sym, temp, diagnosis: diag, contagious, drug, dose, days, withdrawalDays: wd, outcome, photos: photoUrls(photos), ...(stockItem && useQty > 0 ? { itemId: stockItem.id, useQty } : {}) },
      { toast: (r) => (r.unlock ? `Đã lưu ca bệnh · ${a.earTag} khóa bán đến ${fmtDM(r.unlock as string)} ✓` : 'Đã lưu ca bệnh ✓') }).then((r) => r && navigate(`/vet/cases/${r.id}`));
  };
  return (
    <Page title="Ghi bệnh" back id="D04" bar={<Button block size="lg" disabled={!ok} onClick={save}>LƯU CA BỆNH</Button>}>
      <Card className="space-y-4 p-4">
        <Field label="Thẻ tai" required hint={a ? `${PEN[a.penId].code} · ${STAGE[a.stage].short} · ${a.currentWeight} kg` : undefined} error={tag && !a ? 'Không tìm thấy' : undefined}><Input value={tag} onChange={(e) => setTag(e.target.value)} placeholder="vd 0052" /></Field>
        <Field label="Triệu chứng" required><MultiChips value={sym} onChange={setSym} options={SYMPTOMS.map((x) => ({ value: x, label: x }))} /></Field>
        <Field label="Nhiệt độ"><Stepper value={temp} onChange={setTemp} step={0.1} decimals={1} unit="°C" state={temp >= 40 ? 'bad' : temp >= 39.5 ? 'warn' : undefined} /></Field>
        <Field label="Chẩn đoán" required><Input value={diag} onChange={(e) => setDiag(e.target.value)} placeholder="vd Tiêu chảy" /></Field>
        <ToggleRow label={<b>Có lây nhiễm?</b>} hint="Bật → chuyển sang nhóm Cách ly (Khu 3)" checked={contagious} onChange={setContagious} />
      </Card>
      <Card className="space-y-4 p-4">
        <h3 className="flex items-center gap-2 font-semibold"><Pill className="size-5" /> Điều trị</h3>
        <Field label="Thuốc" hint={tyItems.length ? undefined : 'Kho thú y chưa có hàng — chọn từ danh sách gợi ý'}><Select value={drug} onChange={setDrug} options={drugs.map((d) => { const it = tyStock.find((i) => i.name === d); return { value: d, label: it ? `${d} — kho còn ${num(stockOf(it), 1)} ${it.unit}` : d }; })} /></Field>
        {stockItem ? (
          <Field label={`Lấy từ kho thú y (${stockItem.unit})`} hint="Kho tự trừ tồn và lô hết hạn sớm nhất; tạo phiếu xuất gắn với ca bệnh." error={useQty > stockOf(stockItem) ? `Kho chỉ còn ${num(stockOf(stockItem), 1)}` : undefined}>
            <Stepper value={useQty} onChange={setUseQty} step={0.5} min={0} decimals={1} unit={stockItem.unit} state={useQty > stockOf(stockItem) ? 'bad' : undefined} />
          </Field>
        ) : tyItems.length > 0 ? <p className="text-caption text-muted">Thuốc này không có trong kho thú y — chỉ ghi vào hồ sơ, không trừ kho.</p> : null}
        <div className="grid grid-cols-2 gap-3">
          <Field label="Liều"><Input value={dose} onChange={(e) => setDose(e.target.value)} /></Field>
          <Field label="Số ngày"><Stepper value={days} onChange={setDays} min={1} max={14} /></Field>
        </div>
        <Field label="Ngừng thuốc trước khi bán"><Stepper value={wd} onChange={setWd} min={0} max={60} unit="ngày" /></Field>
        {wd > 0 && <Callout tone="warn" icon={Lock}>Tự khóa bán đến <b>{fmtDate(unlock)}</b>.</Callout>}
        <PhotoPicker photos={photos} onChange={setPhotos} />
        <Field label="Kết quả"><ChipGroup value={outcome} onChange={setOutcome} options={Object.entries(OUTCOME).map(([k, v]) => ({ value: k as MedicalCase['outcome'], label: v[0] }))} /></Field>
      </Card>
    </Page>
  );
}

// ===================== D05 — Khóa xuất bán =====================
export function Withdrawal() {
  const animals = useApp((s) => s.animals);
  const locked = liveAnimals(animals).filter(isLocked).sort((a, b) => lockDaysLeft(a) - lockDaysLeft(b));
  return (
    <Page title="Khóa xuất bán" subtitle={`${locked.length} con đang ngừng thuốc`} back id="D05">
      <Callout tone="info" icon={Lock}>Khóa tự áp từ ca bệnh và <b>chặn</b> ở màn bán bò & phê duyệt.</Callout>
      {locked.length ? (
        <div className="grid gap-3 sm:grid-cols-2">
          {locked.map((a) => (
            <Link key={a.id} to={`/herd/animals/${a.id}`}>
              <Card className="p-4 transition hover:shadow-md">
                <div className="flex items-center gap-2"><Lock className="size-5 text-danger" /><span className="text-h2">{a.earTag}</span><StageTag code={a.stage} /><span className="ml-auto text-caption text-muted">{PEN[a.penId].code}</span></div>
                <p className="mt-1 text-[15px] text-ink-2">{a.withdrawalDrug}</p>
                <div className="mt-3 flex items-end justify-between">
                  <div><p className="text-caption text-muted">Mở khóa</p><p className="font-semibold">{fmtDate(a.withdrawalUntil!)}</p></div>
                  <div className="text-right"><p className="num text-display text-danger">{lockDaysLeft(a)}</p><p className="text-caption text-muted">ngày còn lại</p></div>
                </div>
                <Progress value={1 - Math.min(1, lockDaysLeft(a) / 10)} tone="bad" className="mt-2" />
              </Card>
            </Link>
          ))}
        </div>
      ) : <EmptyState icon={CircleCheck} title="Không có con nào đang khóa" />}
    </Page>
  );
}
