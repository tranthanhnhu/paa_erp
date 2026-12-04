// I02 — Danh mục: mọi cấu hình trại sửa được trong app (lưu máy chủ, áp dụng ngay cho mọi người).
import { useEffect, useMemo, useState, type ReactNode } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { Plus, Trash2, Save, RotateCcw, Pencil, Fuel, Package, Calculator, ArrowUp, ArrowDown, MapPinned } from 'lucide-react';
import { useApp, usePerms } from '@/store/app';
import { canDo } from '@/lib/permissions';
import { currentSettings, SETTING_LABEL, type SettingKey, type SettingsMap } from '@/domain/settings';
import { INGREDIENTS, ING } from '@/mock/feed';
import { STAGE } from '@/mock/herd';
import { CURRENCY_SYMBOL, type Currency } from '@/mock/finance';
import { WAREHOUSES, WH, baremLiters, type FuelTank, type Item, type WhCode } from '@/mock/warehouse';
import { stockOf } from '@/lib/derive';
import { num, dec } from '@/lib/format';
import { cn, sum } from '@/lib/utils';
import { Page } from '@/components/shell';
import { Badge, Button, Callout, Card, ChipGroup, EmptyState, Field, Input, ListCard, ListItem, Section, Select, Tabs, Textarea } from '@/components/ui';
import { ConfirmSheet, Sheet } from '@/components/overlay';

const clone = <T,>(v: T): T => JSON.parse(JSON.stringify(v)) as T;

// ===================== Ô nhập số (chấp nhận dấu phẩy) =====================
// Số 0 hiện là ô trống (chữ 0 mờ làm gợi ý) — bấm vào gõ luôn, không phải xoá số 0 trước.
const numText = (v: number) => (v === 0 ? '' : String(v).replace('.', ','));
export function NumInput({ value, onChange, suffix, className, label, min = 0, step }: { value: number; onChange: (v: number) => void; suffix?: ReactNode; className?: string; label?: string; min?: number; step?: number }) {
  const [text, setText] = useState(() => numText(value));
  useEffect(() => {
    const cur = Number(text.replace(/\s/g, '').replace(',', '.'));
    if (cur !== value) setText(numText(value));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [value]);
  return (
    <Input
      aria-label={label}
      inputMode="decimal"
      value={text}
      placeholder="0"
      suffix={suffix}
      className={className}
      step={step}
      onChange={(e) => {
        const t = e.target.value.replace(/[^\d.,]/g, '');
        setText(t);
        const n = Number(t.replace(',', '.'));
        if (t === '') onChange(Math.max(0, min));
        else if (Number.isFinite(n) && n >= min) onChange(n);
      }}
      onBlur={() => setText(numText(value))}
    />
  );
}

// ===================== Bản nháp một khoá cấu hình =====================
function useSettingDraft<K extends SettingKey>(key: K) {
  const s = useApp();
  const savedJson = JSON.stringify(s.settings.find((r) => r.id === key)?.value ?? null);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const saved = useMemo(() => currentSettings()[key], [savedJson, s.version]);
  const [draft, setDraft] = useState<SettingsMap[K]>(() => clone(saved));
  const savedStr = JSON.stringify(saved);
  useEffect(() => setDraft(clone(JSON.parse(savedStr) as SettingsMap[K])), [savedStr]);
  const dirty = JSON.stringify(draft) !== savedStr;
  const customized = s.settings.some((r) => r.id === key);
  const save = (value: SettingsMap[K] = draft) => void s.run('settings.save', { key, value }, { toast: `Đã lưu ${SETTING_LABEL[key].toLowerCase()} — áp dụng ngay ✓` });
  const reset = () => void s.run('settings.reset', { key }, { toast: 'Đã khôi phục mặc định' });
  return { draft, setDraft, dirty, customized, save, reset, discard: () => setDraft(clone(saved)) };
}

function SaveRow({ dirty, customized, onSave, onDiscard, onReset }: { dirty: boolean; customized: boolean; onSave: () => void; onDiscard: () => void; onReset: () => void }) {
  const [confirm, setConfirm] = useState(false);
  return (
    <div className="sticky bottom-[calc(76px+env(safe-area-inset-bottom))] z-10 flex flex-wrap items-center gap-2 rounded-[14px] border border-line bg-surface/95 p-2 shadow-card backdrop-blur md:bottom-4">
      {customized && <Button variant="ghost" size="sm" icon={RotateCcw} onClick={() => setConfirm(true)}>Về mặc định</Button>}
      <span className="flex-1 px-1 text-caption text-muted">{dirty ? 'Có thay đổi chưa lưu' : 'Đã lưu'}</span>
      {dirty && <Button variant="outline" onClick={onDiscard}>Huỷ</Button>}
      <Button icon={Save} disabled={!dirty} onClick={() => onSave()}>Lưu</Button>
      <ConfirmSheet open={confirm} onClose={() => setConfirm(false)} mode="confirm" title="Khôi phục mặc định?" confirmLabel="Khôi phục" onConfirm={() => { setConfirm(false); onReset(); }}>
        <p className="text-ink-2">Bỏ các chỉnh sửa đã lưu của mục này, dùng lại giá trị ban đầu của hệ thống.</p>
      </ConfirmSheet>
    </div>
  );
}

const IconBtn = ({ label, icon: I, onClick, danger, disabled }: { label: string; icon: typeof Trash2; onClick: () => void; danger?: boolean; disabled?: boolean }) => (
  <button type="button" aria-label={label} title={label} disabled={disabled} onClick={onClick} className={cn('grid size-11 shrink-0 place-items-center rounded-[10px] border border-line bg-surface disabled:opacity-30', danger ? 'text-danger hover:bg-red-50' : 'text-ink-2 hover:bg-surface-2')}>
    <I className="size-5" />
  </button>
);

// ===================== Trang trại =====================
function FarmEditor() {
  const s = useApp();
  const { draft, setDraft, dirty, customized, save, reset, discard } = useSettingDraft('farm');
  const irrigated = sum(s.plots.filter((p) => p.irrigated), (p) => p.areaHa);
  const dry = sum(s.plots.filter((p) => !p.irrigated), (p) => p.areaHa);
  const other = draft.totalHa - irrigated - dry - draft.forestHa - draft.pondHa;
  return (
    <>
      <Card className="space-y-4 p-4">
        <Field label="Tên trang trại"><Input value={draft.name} onChange={(e) => setDraft({ ...draft, name: e.target.value })} /></Field>
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
          <Field label="Tổng diện tích"><NumInput value={draft.totalHa} onChange={(v) => setDraft({ ...draft, totalHa: v })} suffix="ha" label="Tổng diện tích" /></Field>
          <Field label="Rừng"><NumInput value={draft.forestHa} onChange={(v) => setDraft({ ...draft, forestHa: v })} suffix="ha" label="Rừng" /></Field>
          <Field label="Hồ nước"><NumInput value={draft.pondHa} onChange={(v) => setDraft({ ...draft, pondHa: v })} suffix="ha" label="Hồ nước" /></Field>
        </div>
        <div className="grid grid-cols-2 gap-2 text-[14px] sm:grid-cols-4">
          <p className="rounded-lg bg-surface-2 p-2">Trồng có tưới<br /><b className="num">{dec(irrigated, 1)} ha</b></p>
          <p className="rounded-lg bg-surface-2 p-2">Không tưới<br /><b className="num">{dec(dry, 1)} ha</b></p>
          <p className="rounded-lg bg-surface-2 p-2">Rừng + hồ<br /><b className="num">{dec(draft.forestHa + draft.pondHa, 1)} ha</b></p>
          <p className={cn('rounded-lg p-2', other < -0.05 ? 'bg-red-50 text-danger' : 'bg-surface-2')}>Chuồng, đường, khác<br /><b className="num">{dec(other, 1)} ha</b></p>
        </div>
        {other < -0.05 && <Callout tone="bad">Tổng các phần lớn hơn tổng diện tích — kiểm tra lại số liệu.</Callout>}
      </Card>
      <SaveRow dirty={dirty} customized={customized} onSave={save} onDiscard={discard} onReset={reset} />
      <Section title="Lô trồng" icon={MapPinned} count={s.plots.length} action={<span className="text-right text-caption text-muted">Bấm từng lô để sửa cây trồng, diện tích…</span>}>
        <ListCard>{s.plots.map((p) => <ListItem key={p.id} to={`/crop/plots/${p.id}`} title={`${p.code} · ${p.cropName}`} subtitle={`${dec(p.areaHa, 1)} ha · ${p.irrigated ? 'có tưới' : 'không tưới'} · ${p.manager}`} />)}</ListCard>
      </Section>
    </>
  );
}

// ===================== Mặt hàng kho =====================
const KIND_LABEL: Record<Item['kind'], string> = { vat_tu: 'Vật tư / tiêu hao', tai_san: 'Tài sản / máy (có người giữ)', nhien_lieu: 'Xăng dầu' };

export function ItemsEditor({ initialWh = 'TA' }: { initialWh?: WhCode }) {
  const s = useApp();
  const [wh, setWh] = useState<WhCode>(initialWh);
  const [edit, setEdit] = useState<Item | 'new' | null>(null);
  const items = s.items.filter((i) => i.wh === wh);
  return (
    <>
      <div className="flex items-center gap-2">
        <ChipGroup scroll className="min-w-0 flex-1" value={wh} onChange={setWh} options={WAREHOUSES.map((w) => ({ value: w.code, label: w.short, count: s.items.filter((i) => i.wh === w.code).length }))} />
        <Button size="sm" variant="secondary" icon={Plus} className="shrink-0" onClick={() => setEdit('new')}>Thêm</Button>
      </div>
      {items.length ? (
        <ListCard>
          {items.map((i) => (
            <ListItem key={i.id} onClick={() => setEdit(i)} icon={Package} iconColor={WH[i.wh].color} title={i.name}
              subtitle={`${i.group || '—'} · ${i.unit} · tối thiểu ${num(i.minStock)} · ${i.location || 'chưa ghi vị trí'}`}
              right={<span className="num text-[14px] font-semibold text-ink-2">{num(stockOf(i), 1)} {i.unit}</span>} />
          ))}
        </ListCard>
      ) : <Card><EmptyState icon={Package} title="Kho chưa có mặt hàng" action={<Button icon={Plus} onClick={() => setEdit('new')}>Thêm mặt hàng</Button>} /></Card>}
      {edit && <ItemSheet key={edit === 'new' ? 'new' : edit.id} item={edit === 'new' ? null : edit} wh={wh} onClose={() => setEdit(null)} />}
    </>
  );
}

export function ItemSheet({ item, wh, onClose }: { item: Item | null; wh: WhCode; onClose: () => void }) {
  const s = useApp();
  const [f, setF] = useState(() => ({ name: item?.name ?? '', group: item?.group ?? '', unit: item?.unit ?? (wh === 'TY' ? 'chai' : 'kg'), minStock: item?.minStock ?? 0, location: item?.location ?? '', price: item?.price ?? 0, kind: item?.kind ?? (wh === 'NN' ? 'tai_san' : 'vat_tu'), holder: item?.holder ?? '' }));
  const [del, setDel] = useState(false);
  const stock = item ? stockOf(item) : 0;
  const ok = f.name.trim() && f.unit.trim();
  const save = () => void s.run('items.save', { id: item?.id, wh: item?.wh ?? wh, ...f, holder: f.kind === 'tai_san' ? f.holder || undefined : undefined }, { toast: item ? 'Đã lưu mặt hàng ✓' : `Đã thêm ${f.name} ✓` }).then((r) => r && onClose());
  return (
    <Sheet open onClose={onClose} title={item ? `Sửa: ${item.name}` : `Thêm mặt hàng · ${WH[wh].name}`} footer={<div className="flex gap-2">{item && <Button variant="outline" icon={Trash2} className="text-danger" onClick={() => setDel(true)}>Xoá</Button>}<Button block size="lg" icon={Save} disabled={!ok} onClick={save}>LƯU</Button></div>}>
      <div className="space-y-3 pt-2">
        <Field label="Tên mặt hàng" required><Input value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} placeholder="vd Cám hỗn hợp" /></Field>
        <div className="grid grid-cols-2 gap-3">
          <Field label="Đơn vị" required hint={item && stock ? 'Còn tồn — không đổi đơn vị' : undefined}><Input value={f.unit} disabled={!!item && Math.abs(stock) > 1e-9} onChange={(e) => setF({ ...f, unit: e.target.value })} placeholder="kg, bao, chai…" /></Field>
          <Field label="Nhóm"><Input value={f.group} onChange={(e) => setF({ ...f, group: e.target.value })} placeholder="vd Tinh, Thô…" /></Field>
          <Field label="Ngưỡng tối thiểu"><NumInput value={f.minStock} onChange={(v) => setF({ ...f, minStock: v })} suffix={f.unit} label="Ngưỡng tối thiểu" /></Field>
          <Field label="Đơn giá"><NumInput value={f.price} onChange={(v) => setF({ ...f, price: v })} suffix="₭" label="Đơn giá" /></Field>
        </div>
        <Field label="Vị trí trong kho"><Input value={f.location} onChange={(e) => setF({ ...f, location: e.target.value })} placeholder="vd Kệ B1" /></Field>
        <Field label="Loại"><Select value={f.kind} onChange={(v) => setF({ ...f, kind: v as Item['kind'] })} options={(Object.keys(KIND_LABEL) as Item['kind'][]).filter((k) => k !== 'nhien_lieu' || wh === 'MM').map((k) => ({ value: k, label: KIND_LABEL[k] }))} /></Field>
        {f.kind === 'tai_san' && <Field label="Người đang giữ"><Input value={f.holder} onChange={(e) => setF({ ...f, holder: e.target.value })} placeholder="vd Hùng" /></Field>}
        {item && <p className="text-caption text-muted">Mã {item.id} · tồn hiện tại {num(stock, 1)} {item.unit}. Tồn kho chỉ thay đổi qua phiếu nhập/xuất hoặc kiểm kê.</p>}
      </div>
      <ConfirmSheet open={del} onClose={() => setDel(false)} mode="confirm" title={`Xoá ${item?.name}?`} confirmLabel="Xoá" onConfirm={() => item && void s.run('items.delete', { id: item.id }, { toast: 'Đã xoá mặt hàng' }).then((r) => { setDel(false); if (r) onClose(); })}>
        <p className="text-ink-2">Chỉ xoá được mặt hàng chưa có phiếu nhập/xuất và tồn bằng 0. Mặt hàng đã dùng thì nên đổi tên thay vì xoá, để giữ lịch sử.</p>
      </ConfirmSheet>
    </Sheet>
  );
}

// ===================== Khu chuồng & nhóm đàn =====================
function PensEditor() {
  const { draft, setDraft, dirty, customized, save, reset, discard } = useSettingDraft('pens');
  const set = (i: number, p: Partial<SettingsMap['pens'][number]>) => setDraft(draft.map((x, j) => (j === i ? { ...x, ...p } : x)));
  return (
    <>
      {draft.map((p, i) => (
        <Card key={p.id} className="grid gap-3 p-4 sm:grid-cols-[120px_1fr_1fr_140px]">
          <Field label={`Tên (${p.id})`}><Input value={p.code} onChange={(e) => set(i, { code: e.target.value })} /></Field>
          <Field label="Mô tả"><Input value={p.zoneName} onChange={(e) => set(i, { zoneName: e.target.value })} /></Field>
          <Field label="Loại chuồng"><Input value={p.type} onChange={(e) => set(i, { type: e.target.value })} /></Field>
          <Field label="Sức chứa"><NumInput value={p.capacity} onChange={(v) => set(i, { capacity: Math.round(v) })} suffix="con" label={`Sức chứa ${p.code}`} /></Field>
        </Card>
      ))}
      <p className="text-caption text-muted">Mỗi khu gắn cố định với nhóm đàn (K1: sinh sản + bê, K2: vỗ béo + bò xuất, K3: cách ly + trâu) để tự chuyển khu khi đổi nhóm.</p>
      <SaveRow dirty={dirty} customized={customized} onSave={save} onDiscard={discard} onReset={reset} />
    </>
  );
}

function StagesEditor() {
  const { draft, setDraft, dirty, customized, save, reset, discard } = useSettingDraft('stages');
  const set = (i: number, p: Partial<SettingsMap['stages'][number]>) => setDraft(draft.map((x, j) => (j === i ? { ...x, ...p } : x)));
  return (
    <>
      {draft.map((st, i) => (
        <Card key={st.code} className="grid gap-3 p-4 sm:grid-cols-[1fr_160px_2fr]">
          <Field label={<span className="flex items-center gap-2"><span className="rounded px-1.5 text-caption font-bold" style={{ background: STAGE[st.code]?.tint, color: STAGE[st.code]?.color }}>{st.code}</span>Tên nhóm</span>}><Input value={st.name} onChange={(e) => set(i, { name: e.target.value })} /></Field>
          <Field label="Tên ngắn"><Input value={st.short} onChange={(e) => set(i, { short: e.target.value })} /></Field>
          <Field label="Mô tả"><Input value={st.desc} onChange={(e) => set(i, { desc: e.target.value })} /></Field>
        </Card>
      ))}
      <SaveRow dirty={dirty} customized={customized} onSave={save} onDiscard={discard} onReset={reset} />
    </>
  );
}

// ===================== Chế độ ăn =====================
export function RationsEditor({ initialStage }: { initialStage?: string }) {
  const { draft, setDraft, dirty, customized, save, reset, discard } = useSettingDraft('rations');
  const [stage, setStage] = useState(initialStage && draft.some((r) => r.stage === initialStage) ? initialStage : draft[0]?.stage);
  const idx = draft.findIndex((r) => r.stage === stage);
  const r = draft[idx];
  const setR = (p: Partial<typeof r>) => setDraft(draft.map((x, j) => (j === idx ? { ...x, ...p } : x)));
  const unused = INGREDIENTS.filter((g) => !r?.lines.some((l) => l.ing === g.id));
  return (
    <>
      <ChipGroup scroll value={stage} onChange={setStage} options={draft.map((x) => ({ value: x.stage, label: STAGE[x.stage]?.short ?? x.stage }))} />
      {r && (
        <Card className="space-y-4 p-4">
          <Field label="Tiêu đề"><Input value={r.title} onChange={(e) => setR({ title: e.target.value })} /></Field>
          <div>
            <p className="mb-2 text-[15px] font-semibold text-ink-2">Thành phần</p>
            <div className="space-y-2">
              <div className="grid grid-cols-[1fr_112px_92px_44px] gap-2 text-caption font-semibold text-muted sm:grid-cols-[1fr_140px_120px_44px]"><span /><span>Mỗi con / ngày</span><span>Phần bữa sáng</span><span /></div>
              {r.lines.map((l, i) => (
                <div key={l.ing} className="grid grid-cols-[1fr_112px_92px_44px] items-center gap-2 sm:grid-cols-[1fr_140px_120px_44px]">
                  <span className="min-w-0 truncate font-semibold">{ING[l.ing].name}</span>
                  <NumInput value={l.qty} onChange={(v) => setR({ lines: r.lines.map((x, j) => (j === i ? { ...x, qty: v } : x)) })} suffix={ING[l.ing].unit} label={`Lượng ${ING[l.ing].name}`} />
                  <NumInput value={Math.round(l.sang * 100)} onChange={(v) => setR({ lines: r.lines.map((x, j) => (j === i ? { ...x, sang: Math.min(100, v) / 100 } : x)) })} suffix="%" label={`Phần bữa sáng ${ING[l.ing].name}`} />
                  <IconBtn label={`Bỏ ${ING[l.ing].name}`} icon={Trash2} danger onClick={() => setR({ lines: r.lines.filter((_, j) => j !== i) })} />
                </div>
              ))}
            </div>
            {unused.length > 0 && (
              <div className="mt-3 flex flex-wrap gap-2">
                {unused.map((g) => <Button key={g.id} size="sm" variant="outline" icon={Plus} onClick={() => setR({ lines: [...r.lines, { ing: g.id, qty: 0, sang: 0.5 }] })}>{g.name}</Button>)}
              </div>
            )}
          </div>
          <Field label="Cách làm (mỗi dòng một bước)"><Textarea className="min-h-[120px]" value={r.steps.join('\n')} onChange={(e) => setR({ steps: e.target.value.split('\n') })} /></Field>
          <Field label="Lưu ý"><Input value={r.note ?? ''} onChange={(e) => setR({ note: e.target.value || undefined })} /></Field>
        </Card>
      )}
      <SaveRow dirty={dirty} customized={customized} onSave={() => { const clean = draft.map((x) => ({ ...x, steps: x.steps.map((t) => t.trim()).filter(Boolean), note: x.note?.trim() || undefined })); setDraft(clean); save(clean); }} onDiscard={discard} onReset={reset} />
    </>
  );
}

// ===================== Công thức phối trộn =====================
export function MixesEditor({ initial }: { initial?: string }) {
  const s = useApp();
  const { draft, setDraft, dirty, customized, save, reset, discard } = useSettingDraft('mixes');
  const unit = useSettingDraft('unitKg');
  const [id, setId] = useState<string | undefined>(initial && draft.some((r) => r.id === initial) ? initial : draft[0]?.id);
  const idx = draft.findIndex((r) => r.id === id);
  const r = draft[idx];
  const setR = (p: Partial<NonNullable<typeof r>>) => setDraft(draft.map((x, j) => (j === idx ? { ...x, ...p } : x)));
  const unused = INGREDIENTS.filter((g) => !r?.lines.some((l) => l.ing === g.id));
  const add = () => {
    let n = draft.length + 1;
    while (draft.some((x) => x.id === `CT-${n}`)) n++;
    setDraft([...draft, { id: `CT-${n}`, name: `Công thức ${n}`, stages: [], lines: [{ ing: 'co_tuoi', kg: 500 }], steps: [] }]);
    setId(`CT-${n}`);
  };
  // Mặt hàng kho tính theo đơn vị khác kg (cuộn, bao…) cần quy đổi để trừ kho khi trộn.
  const odd = INGREDIENTS.map((g) => s.items.find((i) => i.id === g.itemId)).filter((i): i is Item => !!i && !['kg', 'tấn', 'g'].includes(i.unit));
  return (
    <>
      <div className="flex items-center gap-2">
        <ChipGroup scroll className="min-w-0 flex-1" value={id ?? null} onChange={setId} options={draft.map((x) => ({ value: x.id, label: x.name }))} />
        <Button size="sm" variant="outline" icon={Plus} onClick={add}>Thêm</Button>
      </div>
      {r ? (
        <Card className="space-y-4 p-4">
          <div className="flex items-end gap-2">
            <Field label="Tên công thức" className="flex-1"><Input value={r.name} onChange={(e) => setR({ name: e.target.value })} /></Field>
            <IconBtn label={`Xoá ${r.name}`} icon={Trash2} danger onClick={() => { setDraft(draft.filter((_, j) => j !== idx)); setId(draft.find((_, j) => j !== idx)?.id); }} />
          </div>
          <Field label="Dùng cho nhóm"><div className="flex flex-wrap gap-2">{Object.values(STAGE).map((st) => <Button key={st.code} size="sm" variant={r.stages.includes(st.code) ? 'secondary' : 'outline'} aria-pressed={r.stages.includes(st.code)} onClick={() => setR({ stages: r.stages.includes(st.code) ? r.stages.filter((c) => c !== st.code) : [...r.stages, st.code] })}>{st.short}</Button>)}</div></Field>
          <div>
            <p className="mb-2 text-[15px] font-semibold text-ink-2">Thành phần cho 1 mẻ chuẩn · tổng <span className="num">{num(sum(r.lines, (l) => l.kg), 1)} kg</span></p>
            <div className="space-y-2">
              {r.lines.map((l, i) => (
                <div key={l.ing} className="grid grid-cols-[1fr_130px_44px] items-center gap-2">
                  <span className="min-w-0 truncate font-semibold">{ING[l.ing].name}</span>
                  <NumInput value={l.kg} onChange={(v) => setR({ lines: r.lines.map((x, j) => (j === i ? { ...x, kg: v } : x)) })} suffix="kg" label={`Lượng ${ING[l.ing].name}`} />
                  <IconBtn label={`Bỏ ${ING[l.ing].name}`} icon={Trash2} danger onClick={() => setR({ lines: r.lines.filter((_, j) => j !== i) })} />
                </div>
              ))}
            </div>
            {unused.length > 0 && <div className="mt-3 flex flex-wrap gap-2">{unused.map((g) => <Button key={g.id} size="sm" variant="outline" icon={Plus} onClick={() => setR({ lines: [...r.lines, { ing: g.id, kg: 1 }] })}>{g.name}</Button>)}</div>}
          </div>
          <Field label="Cách trộn (mỗi dòng một bước)"><Textarea className="min-h-[120px]" value={r.steps.join('\n')} onChange={(e) => setR({ steps: e.target.value.split('\n') })} /></Field>
          <Field label="Lưu ý"><Input value={r.note ?? ''} onChange={(e) => setR({ note: e.target.value || undefined })} /></Field>
        </Card>
      ) : <Card><EmptyState icon={Package} title="Chưa có công thức" action={<Button icon={Plus} onClick={add}>Thêm công thức</Button>} /></Card>}
      <SaveRow dirty={dirty} customized={customized} onSave={() => { const clean = draft.map((x) => ({ ...x, name: x.name.trim(), lines: x.lines.filter((l) => l.kg > 0), steps: x.steps.map((t) => t.trim()).filter(Boolean), note: x.note?.trim() || undefined })); setDraft(clean); save(clean); }} onDiscard={discard} onReset={reset} />
      {odd.length > 0 && (
        <Section title="Quy đổi đơn vị kho ra kg" icon={Calculator}>
          <Card className="space-y-3 p-4">
            <p className="text-caption text-muted">Trộn mẻ tính bằng kg; kho tính theo đơn vị riêng. Nhập 1 đơn vị nặng bao nhiêu kg để app trừ kho đúng.</p>
            {odd.map((i) => (
              <div key={i.id} className="grid grid-cols-[1fr_150px] items-center gap-2">
                <span className="font-semibold">1 {i.unit} {i.name.toLowerCase()} =</span>
                <NumInput value={unit.draft[i.id] ?? 0} onChange={(v) => unit.setDraft({ ...unit.draft, [i.id]: v })} suffix="kg" label={`Số kg mỗi ${i.unit} ${i.name}`} />
              </div>
            ))}
            <SaveRow dirty={unit.dirty} customized={unit.customized} onSave={() => { const clean = Object.fromEntries(Object.entries(unit.draft).filter(([, v]) => v > 0)); unit.setDraft(clean); unit.save(clean); }} onDiscard={unit.discard} onReset={unit.reset} />
          </Card>
        </Section>
      )}
    </>
  );
}

// ===================== Bồn dầu & barem =====================
export function TanksEditor() {
  const s = useApp();
  const { draft, setDraft, dirty, customized, save, reset, discard } = useSettingDraft('tanks');
  const fuels = s.items.filter((i) => i.wh === 'MM' && (i.kind === 'nhien_lieu' || i.id === 'MM-NHOT'));
  const set = (i: number, p: Partial<FuelTank>) => setDraft(draft.map((x, j) => (j === i ? { ...x, ...p } : x)));
  const add = () => {
    let n = draft.length + 1;
    while (draft.some((t) => t.id === `BON${n}`)) n++;
    setDraft([...draft, { id: `BON${n}`, name: `Bồn ${n}`, itemId: draft[0]?.itemId ?? fuels.find((f) => f.kind === 'nhien_lieu')?.id ?? fuels[0]?.id ?? 'MM-DO', capacityL: 1000, diameterCm: 120 }]);
  };
  return (
    <>
      <Callout tone="info" icon={Fuel}>Mỗi bồn gắn với một loại dầu. Khi đo que, nhập cm của từng bồn → app đổi ra lít. Có bảng barem của nhà sản xuất thì nhập vào (app nội suy giữa các dòng); chưa có thì app tính theo bồn trụ nằm từ dung tích và đường kính.</Callout>
      {draft.map((t, i) => (
        <Card key={t.id} className="space-y-3 p-4">
          <div className="flex items-start gap-2">
            <div className="grid flex-1 gap-3 sm:grid-cols-2">
              <Field label="Tên bồn"><Input value={t.name} onChange={(e) => set(i, { name: e.target.value })} /></Field>
              <Field label="Chứa loại dầu"><Select value={t.itemId} onChange={(v) => set(i, { itemId: v })} options={fuels.map((f) => ({ value: f.id, label: f.name }))} /></Field>
              <Field label="Dung tích"><NumInput value={t.capacityL} onChange={(v) => set(i, { capacityL: v })} suffix="L" label={`Dung tích ${t.name}`} /></Field>
              <Field label="Đường kính (bồn trụ nằm)"><NumInput value={t.diameterCm} onChange={(v) => set(i, { diameterCm: v })} suffix="cm" label={`Đường kính ${t.name}`} /></Field>
            </div>
            <IconBtn label={`Xoá ${t.name}`} icon={Trash2} danger onClick={() => setDraft(draft.filter((_, j) => j !== i))} />
          </div>
          <BaremRows tank={t} onChange={(barem) => set(i, { barem })} />
        </Card>
      ))}
      <Button variant="outline" icon={Plus} onClick={add} disabled={!fuels.length}>Thêm bồn</Button>
      <SaveRow dirty={dirty} customized={customized} onSave={save} onDiscard={discard} onReset={reset} />
    </>
  );
}

function BaremRows({ tank, onChange }: { tank: FuelTank; onChange: (b: FuelTank['barem']) => void }) {
  const rows = tank.barem ?? [];
  const custom = rows.length > 0;
  const fromFormula = () => {
    const out: { cm: number; liters: number }[] = [];
    for (let cm = 0; cm <= tank.diameterCm; cm += 10) out.push({ cm, liters: baremLiters(cm, { ...tank, barem: undefined }) });
    if (out[out.length - 1].cm !== tank.diameterCm) out.push({ cm: tank.diameterCm, liters: tank.capacityL });
    onChange(out);
  };
  const set = (i: number, p: Partial<{ cm: number; liters: number }>) => onChange(rows.map((r, j) => (j === i ? { ...r, ...p } : r)));
  const sorted = rows.every((r, i) => i === 0 || (r.cm > rows[i - 1].cm && r.liters >= rows[i - 1].liters));
  return (
    <div className="space-y-2 rounded-[12px] bg-surface-2 p-3">
      <div className="flex flex-wrap items-center gap-2">
        <p className="flex-1 font-semibold">Bảng barem {custom ? <Badge tone="brand">{rows.length} dòng nhập tay</Badge> : <Badge>tính theo công thức</Badge>}</p>
        {!custom && <Button size="sm" variant="outline" icon={Calculator} onClick={fromFormula}>Tạo bảng để sửa</Button>}
        {custom && <Button size="sm" variant="ghost" onClick={() => onChange(undefined)}>Bỏ bảng, dùng công thức</Button>}
      </div>
      {custom ? (
        <>
          <div className="grid max-h-[340px] grid-cols-1 gap-1.5 overflow-y-auto pr-1 sm:grid-cols-2">
            {rows.map((r, i) => (
              <div key={i} className="grid grid-cols-[1fr_1fr_44px] items-center gap-1.5">
                <NumInput value={r.cm} onChange={(v) => set(i, { cm: v })} suffix="cm" label={`Dòng ${i + 1} cm`} />
                <NumInput value={r.liters} onChange={(v) => set(i, { liters: v })} suffix="L" label={`Dòng ${i + 1} lít`} />
                <IconBtn label={`Xoá dòng ${i + 1}`} icon={Trash2} danger onClick={() => onChange(rows.filter((_, j) => j !== i))} />
              </div>
            ))}
          </div>
          <div className="flex flex-wrap gap-2">
            <Button size="sm" variant="outline" icon={Plus} onClick={() => onChange([...rows, { cm: (rows[rows.length - 1]?.cm ?? 0) + 10, liters: rows[rows.length - 1]?.liters ?? 0 }])}>Thêm dòng</Button>
            <Button size="sm" variant="ghost" icon={ArrowUp} onClick={() => onChange([...rows].sort((a, b) => a.cm - b.cm))}>Sắp xếp theo cm</Button>
          </div>
          {!sorted && <p className="text-caption font-semibold text-amber-600">Bảng chưa tăng dần theo cm / lít — kiểm tra lại (app vẫn sắp xếp khi tính).</p>}
        </>
      ) : (
        <div className="grid grid-cols-3 gap-x-4 text-[13px] sm:grid-cols-5">
          {Array.from({ length: Math.floor(tank.diameterCm / 20) + 1 }, (_, k) => k * 20).map((cm) => <span key={cm} className="num flex justify-between border-b border-line py-0.5"><span className="text-muted">{cm}</span><b>{num(baremLiters(cm, tank))}</b></span>)}
        </div>
      )}
    </div>
  );
}

// ===================== Danh sách tên (máy, nhân công) =====================
function NameListEditor({ k, placeholder, hint }: { k: 'machines' | 'staff'; placeholder: string; hint: string }) {
  const { draft, setDraft, dirty, customized, save, reset, discard } = useSettingDraft(k);
  const [add, setAdd] = useState('');
  const push = () => { const v = add.trim(); if (v && !draft.includes(v)) setDraft([...draft, v]); setAdd(''); };
  return (
    <>
      <Card className="space-y-2 p-4">
        {draft.map((x, i) => (
          <div key={i} className="flex items-center gap-2">
            <Input value={x} onChange={(e) => setDraft(draft.map((y, j) => (j === i ? e.target.value : y)))} aria-label={`Tên ${i + 1}`} />
            <IconBtn label="Lên" icon={ArrowUp} disabled={i === 0} onClick={() => { const n = [...draft]; [n[i - 1], n[i]] = [n[i], n[i - 1]]; setDraft(n); }} />
            <IconBtn label="Xuống" icon={ArrowDown} disabled={i === draft.length - 1} onClick={() => { const n = [...draft]; [n[i + 1], n[i]] = [n[i], n[i + 1]]; setDraft(n); }} />
            <IconBtn label={`Xoá ${x}`} icon={Trash2} danger onClick={() => setDraft(draft.filter((_, j) => j !== i))} />
          </div>
        ))}
        <form className="flex gap-2 pt-2" onSubmit={(e) => { e.preventDefault(); push(); }}>
          <Input value={add} onChange={(e) => setAdd(e.target.value)} placeholder={placeholder} aria-label="Thêm mới" />
          <Button type="submit" icon={Plus} disabled={!add.trim()}>Thêm</Button>
        </form>
        <p className="text-caption text-muted">{hint}</p>
      </Card>
      <SaveRow dirty={dirty} customized={customized} onSave={save} onDiscard={discard} onReset={reset} />
    </>
  );
}

// ===================== Hạng mục thu chi & tỉ giá =====================
function CashCatsEditor() {
  const { draft, setDraft, dirty, customized, save, reset, discard } = useSettingDraft('cashCats');
  return (
    <>
      <Card className="space-y-2 p-4">
        {draft.map((c, i) => <Field key={c.key} label={`Mã ${c.key}`}><Input value={c.label} onChange={(e) => setDraft(draft.map((x, j) => (j === i ? { ...x, label: e.target.value } : x)))} /></Field>)}
        <p className="text-caption text-muted">Đổi tên hiển thị. Mã giữ cố định để báo cáo các tháng trước vẫn cộng đúng.</p>
      </Card>
      <SaveRow dirty={dirty} customized={customized} onSave={save} onDiscard={discard} onReset={reset} />
    </>
  );
}

function RatesEditor() {
  const { draft, setDraft, dirty, customized, save, reset, discard } = useSettingDraft('rates');
  return (
    <>
      <Card className="space-y-3 p-4">
        {(['THB', 'USD', 'VND'] as Currency[]).map((c) => (
          <Field key={c} label={`1 ${CURRENCY_SYMBOL[c]} (${c}) bằng`}><NumInput value={draft[c]} onChange={(v) => setDraft({ ...draft, [c]: v })} suffix="₭" label={`Tỉ giá ${c}`} /></Field>
        ))}
        <p className="text-caption text-muted">Dùng khi ghi thu/chi bằng ngoại tệ. Phiếu đã ghi giữ nguyên số ₭ lúc ghi.</p>
      </Card>
      <SaveRow dirty={dirty} customized={customized} onSave={save} onDiscard={discard} onReset={reset} />
    </>
  );
}

// ===================== Trang Danh mục =====================
type Tab = 'farm' | 'items' | 'pens' | 'stages' | 'rations' | 'mixes' | 'tanks' | 'machines' | 'staff' | 'cashCats' | 'rates';
const TABS: { value: Tab; label: string }[] = [
  { value: 'farm', label: 'Trang trại' }, { value: 'items', label: 'Mặt hàng kho' }, { value: 'tanks', label: 'Bồn dầu & barem' }, { value: 'rations', label: 'Chế độ ăn' }, { value: 'mixes', label: 'Phối trộn' },
  { value: 'pens', label: 'Khu chuồng' }, { value: 'stages', label: 'Nhóm đàn' }, { value: 'staff', label: 'Nhân công thời vụ' }, { value: 'machines', label: 'Máy nhận dầu' },
  { value: 'cashCats', label: 'Hạng mục thu chi' }, { value: 'rates', label: 'Tỉ giá' },
];

/** Quyền sửa từng mục (khớp với máy chủ). */
function useCanEdit() {
  const p = usePerms();
  const admin = canDo(p, 'admin', 'edit');
  return (t: Tab) => admin || ((t === 'rations' || t === 'mixes') && canDo(p, 'feed', 'edit')) || ((t === 'tanks' || t === 'machines' || t === 'items') && canDo(p, 'warehouse', 'edit'));
}

export function CatalogBody({ tab }: { tab: Tab }) {
  const [params] = useSearchParams();
  switch (tab) {
    case 'farm': return <FarmEditor />;
    case 'items': return <ItemsEditor initialWh={(params.get('wh') as WhCode) || 'TA'} />;
    case 'pens': return <PensEditor />;
    case 'stages': return <StagesEditor />;
    case 'rations': return <RationsEditor initialStage={params.get('stage') ?? undefined} />;
    case 'mixes': return <MixesEditor initial={params.get('recipe') ?? undefined} />;
    case 'tanks': return <TanksEditor />;
    case 'machines': return <NameListEditor k="machines" placeholder="vd Máy cày MC-02" hint="Danh sách máy hiện khi xuất dầu." />;
    case 'staff': return <NameListEditor k="staff" placeholder="vd Phong" hint="Người làm không có tài khoản app: hiện khi chọn người cho ăn, người nhận dầu, và có dòng trong bảng chấm công." />;
    case 'cashCats': return <CashCatsEditor />;
    case 'rates': return <RatesEditor />;
  }
}

export function Catalog() {
  const [params, setParams] = useSearchParams();
  const canEdit = useCanEdit();
  const tabs = TABS.filter((t) => canEdit(t.value));
  const tab = (tabs.find((t) => t.value === params.get('tab'))?.value ?? tabs[0]?.value) as Tab | undefined;
  return (
    <Page title="Danh mục" subtitle="Sửa ở đây — áp dụng ngay cho mọi người" back id="I02" wide>
      {tab ? (
        <>
          <Tabs value={tab} onChange={(v) => setParams({ tab: v }, { replace: true })} tabs={tabs} />
          <CatalogBody tab={tab} />
        </>
      ) : <Card><EmptyState icon={Pencil} title="Bạn không có quyền sửa danh mục" /></Card>}
    </Page>
  );
}

/** Trang sửa riêng một mục (Tuấn: bồn dầu / mặt hàng; Chiến: chế độ ăn) — không cần vào Quản trị. */
export function CatalogSection({ tab, title, back }: { tab: Tab; title: string; back?: string }) {
  const canEdit = useCanEdit();
  return (
    <Page title={title} back={back ?? true} wide>
      {canEdit(tab) ? <CatalogBody tab={tab} /> : <Card><EmptyState icon={Pencil} title="Bạn không có quyền sửa mục này" /></Card>}
      {tab === 'items' && <p className="text-caption text-muted">Thuốc thú y nhập kèm số lô & hạn dùng ở <Link className="text-brand-600 underline" to="/warehouse/TY">Kho thú y</Link>.</p>}
    </Page>
  );
}
