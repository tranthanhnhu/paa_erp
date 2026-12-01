// Phối trộn thức ăn: công thức (kg / mẻ chuẩn) → trộn mẻ theo khối lượng cần → cân thực tế → tự trừ kho thức ăn.
import { useMemo, useState } from 'react';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { Blend, Plus, Printer, Pencil, Package, Users, ClipboardList, Scale, FileText, Info } from 'lucide-react';
import { useApp, usePerms } from '@/store/app';
import { ING, MIX_RECIPES, FEED_WORKERS, kgToUnit, type MixBatch, type MixRecipe } from '@/mock/feed';
import { PENS, STAGE } from '@/mock/herd';
import { userName } from '@/mock/users';
import { stockOf, liveAnimals } from '@/lib/derive';
import { canDo } from '@/lib/permissions';
import { TODAY, TODAY_ISO, fmtDate, fmtDM, fmtLongDate, fmtTime, num } from '@/lib/format';
import { cn, sum } from '@/lib/utils';
import { Page } from '@/components/shell';
import { Logo } from '@/components/blocks';
import { Badge, Button, Callout, Card, Checkbox, ChipGroup, EmptyState, Field, KV, ListCard, ListItem, MultiChips, Section, Stat, Stepper, Textarea } from '@/components/ui';
import { PhotoPicker, PhotoStrip, photoUrls, type Photo } from '@/components/overlay';
import { PeoplePicker } from '@/components/people';
import { NumInput } from '@/screens/catalog';
import { StageTag } from '@/screens/herd';

const FEED = '#D97706';
/** 0,35 kg → "350 g"; 17,5 → "17,5 kg"; 1.250 → "1.250 kg". */
export const fmtKg = (kg: number) => (kg > 0 && kg < 1 ? `${num(kg * 1000)} g` : `${num(kg, kg < 100 ? 1 : 0)} kg`);
const baseKg = (r: MixRecipe) => sum(r.lines, (l) => l.kg);

// ===================== Danh sách mẻ trộn =====================
export function MixList() {
  const s = useApp();
  const p = usePerms();
  const canWrite = canDo(p, 'feed', 'create');
  const today = s.mixes.filter((m) => m.date === TODAY_ISO);
  const days = useMemo(() => {
    const g = new Map<string, MixBatch[]>();
    for (const m of [...s.mixes].sort((a, b) => b.at.localeCompare(a.at)).slice(0, 60)) g.set(m.date, [...(g.get(m.date) ?? []), m]);
    return [...g.entries()];
  }, [s.mixes]);
  return (
    <Page title="Phối trộn" subtitle={fmtLongDate(TODAY)} back id="E05" wide actions={canDo(p, 'feed', 'edit') ? <Link to="/feed/mix/recipes"><Button size="sm" variant="secondary" icon={Pencil}>Sửa công thức</Button></Link> : undefined} bar={canWrite ? <Link to="/feed/mix/new" className="flex-1"><Button block size="lg" icon={Plus}>TRỘN MẺ MỚI</Button></Link> : undefined}>
      <Card className="grid grid-cols-3 divide-x divide-line">
        <Stat className="p-3" label="Mẻ hôm nay" value={today.length} />
        <Stat className="p-3" label="Đã trộn hôm nay" value={fmtKg(sum(today, (m) => m.totalKg))} />
        <Stat className="p-3" label="7 ngày qua" value={`${s.mixes.filter((m) => m.date > shift(TODAY_ISO, -7)).length} mẻ`} />
      </Card>
      <Section title="Công thức" icon={ClipboardList}>
        <div className="grid gap-2.5 sm:grid-cols-2 lg:grid-cols-3">
          {MIX_RECIPES.map((r) => (
            <Link key={r.id} to={canWrite ? `/feed/mix/new?recipe=${r.id}` : '/feed/mix'} className="rounded-[14px] border border-line bg-surface p-3.5 shadow-card transition hover:bg-surface-2">
              <div className="flex items-center gap-2"><Blend className="size-5" style={{ color: FEED }} /><span className="min-w-0 flex-1 truncate font-bold">{r.name}</span><span className="num text-caption text-muted">{fmtKg(baseKg(r))}/mẻ</span></div>
              <div className="mt-1.5 flex flex-wrap gap-1">{r.stages.map((c) => <StageTag key={c} code={c} />)}</div>
              <p className="mt-1.5 line-clamp-2 text-caption text-muted">{r.lines.map((l) => ING[l.ing]?.name).join(' · ')}</p>
            </Link>
          ))}
        </div>
      </Section>
      {days.length ? days.map(([d, list]) => (
        <Section key={d} title={d === TODAY_ISO ? 'Hôm nay' : fmtDate(d)} count={list.length}>
          <ListCard>
            {list.map((m) => <ListItem key={m.id} to={`/feed/mix/${m.id}`} icon={Blend} iconColor={FEED} title={`${m.recipeName} · ${fmtKg(m.totalKg)}`} subtitle={`${fmtTime(m.at)} · ${m.workers.join(', ')}${m.penIds.length ? ` → ${m.penIds.map((k) => PENS.find((x) => x.id === k)?.code ?? k).join(', ')}` : ''}`} right={m.txnId ? <Badge tone="blue" icon={Package}>Đã trừ kho</Badge> : undefined} />)}
          </ListCard>
        </Section>
      )) : <EmptyState icon={Blend} title="Chưa có mẻ trộn" text="Bấm “Trộn mẻ mới”, chọn công thức và khối lượng." />}
    </Page>
  );
}

const shift = (d: string, n: number) => {
  const t = new Date(`${d}T00:00:00Z`);
  t.setUTCDate(t.getUTCDate() + n);
  return t.toISOString().slice(0, 10);
};

// ===================== Trộn mẻ mới =====================
interface Row { ing: string; plan: number; actual: number; fromStock: boolean }

export function MixNew() {
  const s = useApp();
  const navigate = useNavigate();
  const [params] = useSearchParams();
  const [recipeId, setRecipeId] = useState(() => (MIX_RECIPES.some((r) => r.id === params.get('recipe')) ? params.get('recipe')! : MIX_RECIPES[0]?.id ?? ''));
  const r = MIX_RECIPES.find((x) => x.id === recipeId);
  const [total, setTotal] = useState(() => (r ? Math.round(baseKg(r)) : 1000));
  const itemOf = (ing: string) => (ING[ing]?.itemId ? s.items.find((i) => i.id === ING[ing].itemId) : undefined);
  /** Mặc định trừ kho khi kho có hàng & đủ; cỏ tươi thường lấy thẳng từ vùng trồng. */
  const build = (rec: MixRecipe | undefined, t: number): Row[] => {
    if (!rec) return [];
    const k = t / baseKg(rec);
    return rec.lines.map((l) => {
      const plan = Math.round(l.kg * k * 100) / 100;
      const it = itemOf(l.ing);
      const q = it ? kgToUnit(it, plan) : null;
      return { ing: l.ing, plan, actual: plan, fromStock: !!it && l.ing !== 'co_tuoi' && q != null && q <= stockOf(it) };
    });
  };
  const [rows, setRows] = useState<Row[]>(() => build(r, total));
  const [pens, setPens] = useState<string[]>(() => (r ? PENS.filter((x) => x.stages.some((c) => r.stages.includes(c))).map((x) => x.id) : []));
  const [workers, setWorkers] = useState<string[]>(['A Pư']);
  const [photos, setPhotos] = useState<Photo[]>([]);
  const [note, setNote] = useState('');
  const pick = (id: string) => {
    const rec = MIX_RECIPES.find((x) => x.id === id);
    setRecipeId(id);
    const t = rec ? Math.round(baseKg(rec)) : total;
    setTotal(t);
    setRows(build(rec, t));
    setPens(rec ? PENS.filter((x) => x.stages.some((c) => rec.stages.includes(c))).map((x) => x.id) : []);
  };
  const resize = (t: number) => {
    setTotal(t);
    setRows(build(r, t).map((n) => ({ ...n, fromStock: rows.find((o) => o.ing === n.ing)?.fromStock ?? n.fromStock })));
  };
  const set = (ing: string, patch: Partial<Row>) => setRows(rows.map((x) => (x.ing === ing ? { ...x, ...patch } : x)));
  const problems = rows.filter((x) => x.fromStock).map((x) => {
    const it = itemOf(x.ing);
    const q = it ? kgToUnit(it, x.actual) : null;
    return it && (q == null || q > stockOf(it) + 1e-9) ? `${ING[x.ing].name}: ${q == null ? `chưa quy đổi 1 ${it.unit} = ? kg` : `kho còn ${num(stockOf(it), 2)} ${it.unit}`}` : null;
  }).filter(Boolean);
  const actualSum = sum(rows, (x) => x.actual);
  const heads = liveAnimals(s.animals).filter((a) => pens.includes(a.penId) && (!r || r.stages.includes(a.stage))).length;
  const save = () =>
    void s.run('feed.mix', { recipeId, totalKg: total, lines: rows.map((x) => ({ ing: x.ing, actual: x.actual, fromStock: x.fromStock })), penIds: pens, workers, photos: photoUrls(photos), note: note.trim() || undefined }, { toast: (res) => `Đã ghi mẻ trộn${res.txnId ? ' · đã trừ kho thức ăn' : ''} ✓` })
      .then((res) => res && navigate(`/feed/mix/${String(res.id)}`, { replace: true }));
  if (!r) return <Page title="Trộn mẻ mới" back><EmptyState icon={Blend} title="Chưa có công thức" action={<Link to="/feed/mix/recipes"><Button>Thêm công thức</Button></Link>} /></Page>;
  return (
    <Page title="Trộn mẻ mới" subtitle={r.name} back id="E06" wide bar={<Button block size="lg" icon={Scale} disabled={!workers.length || total <= 0 || problems.length > 0} onClick={save}>{problems.length ? 'KHO KHÔNG ĐỦ — XEM DÒNG ĐỎ' : `LƯU MẺ ${fmtKg(actualSum)}`}</Button>}>
      <Field label="Công thức"><ChipGroup scroll value={recipeId} onChange={pick} options={MIX_RECIPES.map((x) => ({ value: x.id, label: x.name }))} /></Field>
      <div className="grid gap-4 md:grid-cols-2">
        <Field label="Khối lượng mẻ" hint={`Công thức chuẩn ${fmtKg(baseKg(r))}/mẻ — đổi số này, lượng từng thành phần tự tính lại`}><Stepper size="lg" value={total} onChange={resize} step={50} min={0} max={100_000} unit="kg" /></Field>
        <Field label="Cho khu" hint={heads ? `${heads} con thuộc nhóm của công thức · ≈ ${num(total / heads, 1)} kg/con` : undefined}><MultiChips value={pens} onChange={setPens} options={PENS.map((x) => ({ value: x.id, label: x.code }))} /></Field>
      </div>
      <Section title="Thành phần — cân thực tế" icon={Scale}>
        <ListCard>
          {rows.map((x) => {
            const it = itemOf(x.ing);
            const q = it ? kgToUnit(it, x.actual) : null;
            const short = x.fromStock && it && (q == null || q > stockOf(it) + 1e-9);
            return (
              <div key={x.ing} className={cn('grid grid-cols-[1fr_120px] items-center gap-x-3 gap-y-1 px-4 py-3 sm:grid-cols-[1fr_140px_150px]', short && 'bg-red-50 dark:bg-red-500/10')}>
                <div className="min-w-0">
                  <p className="font-bold">{ING[x.ing]?.name}</p>
                  <p className="num text-caption text-muted">Theo công thức {fmtKg(x.plan)}{it ? ` · kho còn ${num(stockOf(it), 2)} ${it.unit}` : ' · không quản lý trong kho'}</p>
                </div>
                <NumInput value={x.actual} onChange={(v) => set(x.ing, { actual: v })} suffix="kg" label={`Cân thực tế ${ING[x.ing]?.name}`} />
                <div className="col-span-2 sm:col-span-1">
                  {it ? <Checkbox checked={x.fromStock} onChange={(v) => set(x.ing, { fromStock: v })} label={<span className={cn('text-[14px]', short && 'font-semibold text-danger')}>{short ? (q == null ? 'Chưa có quy đổi' : 'Kho không đủ') : x.ing === 'co_tuoi' ? 'Lấy từ kho (không: cắt thẳng)' : 'Trừ kho'}</span>} /> : <span className="text-caption text-muted">—</span>}
                </div>
              </div>
            );
          })}
        </ListCard>
        <p className="num text-right text-[15px] font-semibold">Tổng cân thực tế: {fmtKg(actualSum)}{Math.abs(actualSum - total) > total * 0.02 ? <span className="ml-2 text-warning">(lệch {num(actualSum - total, 1)} kg so với mẻ)</span> : null}</p>
      </Section>
      {problems.length > 0 && <Callout tone="bad" icon={Package} title="Kho thức ăn không đủ">{problems.join(' · ')}. Bỏ chọn “Trừ kho” cho dòng đó, hoặc nhập kho trước.</Callout>}
      <Card className="space-y-2 p-4">
        <p className="flex items-center gap-1.5 font-semibold"><ClipboardList className="size-5" /> Cách trộn</p>
        <ol className="list-decimal space-y-1 pl-6 text-[15px] text-ink-2">{r.steps.map((x, i) => <li key={i}>{x}</li>)}</ol>
        {r.note && <Callout tone="info" icon={Info}>{r.note}</Callout>}
      </Card>
      <Field label={<span className="flex items-center gap-1"><Users className="size-4" />Người trộn</span>}><PeoplePicker value={workers} onChange={setWorkers} options={FEED_WORKERS} /></Field>
      <PhotoPicker photos={photos} onChange={setPhotos} label="Ảnh mẻ trộn / lúc cân" />
      <Field label="Ghi chú"><Textarea value={note} onChange={(e) => setNote(e.target.value)} placeholder="vd Rơm ẩm, tăng 5 kg; trộn 2 lần…" className="min-h-[64px]" /></Field>
    </Page>
  );
}

// ===================== Chi tiết mẻ =====================
export function MixDetail() {
  const { id } = useParams();
  const s = useApp();
  const m = s.mixes.find((x) => x.id === id);
  if (!m) return <Page title="Không tìm thấy mẻ trộn" back><EmptyState icon={Blend} title="Mẻ trộn không tồn tại" /></Page>;
  const actual = sum(m.lines, (l) => l.actual);
  return (
    <Page title={m.recipeName} subtitle={`${m.id} · ${fmtDM(m.date)} ${fmtTime(m.at)}`} back id="E05" actions={<Button size="sm" variant="secondary" icon={Printer} onClick={() => setTimeout(() => window.print(), 50)}>In</Button>}>
      <article id="print-area" className="space-y-4">
        <div className="hidden items-center gap-3 border-b border-[#d1d5db] pb-3 print:flex"><Logo className="h-7 w-auto" /><div><p className="text-[18px] font-extrabold">PHIẾU TRỘN THỨC ĂN — {m.recipeName.toUpperCase()}</p><p className="text-[14px]">{m.id} · {fmtDate(m.date)} {fmtTime(m.at)}</p></div></div>
        <Card className="grid grid-cols-3 divide-x divide-line">
          <Stat className="p-3" label="Khối lượng mẻ" value={fmtKg(m.totalKg)} />
          <Stat className="p-3" label="Cân thực tế" value={fmtKg(actual)} tone={Math.abs(actual - m.totalKg) > m.totalKg * 0.02 ? 'warn' : undefined} />
          <Stat className="p-3" label="Cho khu" value={m.penIds.map((k) => PENS.find((x) => x.id === k)?.code ?? k).join(', ') || '—'} />
        </Card>
        <ListCard>
          <div className="grid grid-cols-[1fr_90px_90px] gap-2 px-4 py-2 text-caption font-semibold text-muted"><span>Thành phần</span><span className="text-right">Công thức</span><span className="text-right">Thực tế</span></div>
          {m.lines.map((l) => (
            <div key={l.ing} className="grid grid-cols-[1fr_90px_90px] items-center gap-2 px-4 py-2.5">
              <span className="font-semibold">{ING[l.ing]?.name ?? l.ing}{l.fromStock && <Badge tone="blue" className="ml-2">kho</Badge>}</span>
              <span className="num text-right text-muted">{fmtKg(l.plan)}</span>
              <b className={cn('num text-right', l.plan && Math.abs(l.actual - l.plan) > l.plan * 0.05 && 'text-warning')}>{fmtKg(l.actual)}</b>
            </div>
          ))}
        </ListCard>
        <Card className="px-4">
          <dl className="divide-y divide-line">
            <KV k="Người trộn" v={m.workers.join(', ')} />
            <KV k="Ghi bởi" v={userName(m.by)} />
            {m.txnId && <KV k="Phiếu xuất kho" v={<Link to={`/warehouse/txn/${m.txnId}`} className="font-semibold text-brand-600 underline"><FileText className="mr-1 inline size-4" />{m.txnId}</Link>} />}
            {m.note && <KV k="Ghi chú" v={m.note} />}
          </dl>
        </Card>
        {!!m.photos.length && <PhotoStrip urls={m.photos} at={m.at} size={104} />}
      </article>
    </Page>
  );
}

/** Thẻ công thức trong trang Chế độ ăn: nhóm này đang dùng hỗn hợp nào. */
export function MixHint({ stage }: { stage: string }) {
  const list = MIX_RECIPES.filter((r) => r.stages.includes(stage));
  if (!list.length) return null;
  return (
    <Card className="flex flex-wrap items-center gap-2 p-3">
      <Blend className="size-5" style={{ color: FEED }} />
      <span className="text-[15px] font-semibold">Phối trộn cho {STAGE[stage]?.short ?? stage}:</span>
      {list.map((r) => <Link key={r.id} to={`/feed/mix/new?recipe=${r.id}`} className="rounded-full bg-amber-50 px-3 py-1 text-[14px] font-semibold text-amber-800 dark:bg-amber-500/15 dark:text-amber-200">{r.name}</Link>)}
      <Link to="/feed/mix" className="ml-auto text-[14px] font-semibold text-brand-600"><Pencil className="mr-1 inline size-4" />Phối trộn</Link>
    </Card>
  );
}
