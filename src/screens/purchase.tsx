// Đề xuất mua: mọi bộ phận gửi thẳng cho kế toán → kế toán duyệt → mua → ghi phiếu chi (tuỳ chọn) → kho nhập khi hàng về.
import { useMemo, useState } from 'react';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { ShoppingCart, Plus, Trash2, Check, History, Camera, Receipt, Zap, Package, CircleCheck } from 'lucide-react';
import { useApp, usePerms, useEffectiveUser, type Approval } from '@/store/app';
import { isLow, stockOf } from '@/lib/derive';
import { canDo } from '@/lib/permissions';
import { CASH_CATEGORIES, ZONES, RATES, CURRENCY_SYMBOL, type Currency, type Zone } from '@/mock/finance';
import type { PurchaseLine } from '@/mock/approvals';
import { userName } from '@/mock/users';
import { TODAY_ISO, fmtDM, fmtDateTime, lak, lakShort, num } from '@/lib/format';
import { sum } from '@/lib/utils';
import { Page } from '@/components/shell';
import { Avatar, Badge, Button, Callout, Card, Chip, ChipGroup, EmptyState, Field, Input, KV, ListCard, ListItem, Section, Select, StatusBadge, Tabs, Textarea, ToggleRow } from '@/components/ui';
import { ConfirmSheet, PhotoPicker, PhotoStrip, Sheet, photoUrls, type Photo } from '@/components/overlay';
import { NumInput } from '@/screens/catalog';

const total = (a: Approval) => sum(a.items ?? [], (i) => i.qty * i.price);
const canHandle = (p: ReturnType<typeof usePerms>) => canDo(p, 'accounting', 'approve') || canDo(p, 'farm', 'approve');

// ===================== Danh sách =====================
export function PurchaseList() {
  const s = useApp();
  const p = usePerms();
  const me = useEffectiveUser();
  const handler = canHandle(p);
  const [tab, setTab] = useState<'cho' | 'mua' | 'xong' | 'tu_choi'>('cho');
  const all = s.approvals.filter((a) => a.kind === 'mua_hang' && (handler || a.requestedBy === me?.id));
  const by = (k: typeof tab) => all.filter((a) => (k === 'cho' ? a.status === 'cho_duyet' : k === 'mua' ? a.status === 'da_duyet' : k === 'xong' ? a.status === 'da_mua' : a.status === 'tu_choi'));
  const list = by(tab);
  return (
    <Page title={handler ? 'Đề xuất mua' : 'Đề xuất mua của tôi'} subtitle={handler ? 'Các bộ phận gửi thẳng cho kế toán' : 'Gửi thẳng cho kế toán xử lý'} back id="M01" actions={canDo(p, 'work', 'create') ? <Link to="/purchase/new"><Button size="sm" variant="secondary" icon={Plus}>Đề xuất</Button></Link> : undefined}>
      <Tabs value={tab} onChange={setTab} tabs={[{ value: 'cho', label: 'Chờ duyệt', count: by('cho').length }, { value: 'mua', label: 'Chờ mua', count: by('mua').length }, { value: 'xong', label: 'Đã mua' }, { value: 'tu_choi', label: 'Từ chối' }]} />
      {list.length ? (
        <ListCard>
          {list.map((a) => (
            <ListItem key={a.id} to={`/purchase/${a.id}`} icon={ShoppingCart} iconColor={a.urgent ? '#DC2626' : '#0F766E'} title={a.title}
              subtitle={`${userName(a.requestedBy)} · ${fmtDM(a.at)}${total(a) ? ` · ước ${lakShort(total(a))}` : ''}${a.paidLAK != null ? ` · đã chi ${lakShort(a.paidLAK)}` : ''}`}
              meta={a.urgent && a.status !== 'da_mua' ? <Badge tone="red" icon={Zap}>Gấp</Badge> : undefined} right={<StatusBadge status={a.status} />} />
          ))}
        </ListCard>
      ) : <EmptyState icon={ShoppingCart} title="Không có đề xuất" text={tab === 'cho' ? 'Đề xuất mới sẽ hiện ở đây.' : undefined} />}
    </Page>
  );
}

// ===================== Lập đề xuất =====================
interface Line extends PurchaseLine { key: string }

export function PurchaseNew() {
  const s = useApp();
  const navigate = useNavigate();
  const [params] = useSearchParams();
  const pre = params.get('item');
  const fromItem = (id: string): Line | null => {
    const it = s.items.find((i) => i.id === id);
    return it ? { key: it.id, itemId: it.id, name: it.name, unit: it.unit, qty: Math.max(Math.ceil(it.minStock * 2 - stockOf(it)), 1), price: it.price } : null;
  };
  const [lines, setLines] = useState<Line[]>(() => (pre ? [fromItem(pre)].filter((x): x is Line => !!x) : []));
  const [q, setQ] = useState('');
  const [note, setNote] = useState('');
  const [urgent, setUrgent] = useState(false);
  const [photos, setPhotos] = useState<Photo[]>([]);
  const low = s.items.filter((i) => i.kind !== 'tai_san' && isLow(i));
  const found = useMemo(() => {
    const t = q.trim().toLowerCase();
    return t.length < 1 ? [] : s.items.filter((i) => i.kind !== 'tai_san' && i.name.toLowerCase().includes(t)).slice(0, 8);
  }, [q, s.items]);
  const has = (id: string) => lines.some((l) => l.itemId === id);
  const toggleItem = (id: string) => setLines(has(id) ? lines.filter((l) => l.itemId !== id) : [...lines, fromItem(id)!]);
  const addFree = () => {
    const name = q.trim();
    if (!name) return;
    setLines([...lines, { key: `free-${Date.now()}`, name, unit: 'cái', qty: 1, price: 0 }]);
    setQ('');
  };
  const set = (key: string, patch: Partial<Line>) => setLines(lines.map((l) => (l.key === key ? { ...l, ...patch } : l)));
  const valid = lines.length > 0 && lines.every((l) => l.name.trim() && l.unit.trim() && l.qty > 0);
  const sumAll = sum(lines, (l) => l.qty * l.price);
  const submit = () =>
    void s.run('purchase.request', { lines: lines.map((l) => ({ itemId: l.itemId, name: l.name.trim(), unit: l.unit.trim(), qty: l.qty, price: l.price })), note: note.trim() || undefined, urgent, photos: photoUrls(photos) }, { toast: 'Đã gửi đề xuất cho kế toán ✓' })
      .then((r) => r && navigate(`/purchase/${r.id}`, { replace: true }));
  return (
    <Page title="Đề xuất mua" subtitle="Gửi thẳng cho kế toán" back id="M01" bar={<Button block size="lg" icon={ShoppingCart} disabled={!valid} onClick={submit}>GỬI KẾ TOÁN{sumAll ? ` · ước ${lakShort(sumAll)}` : ''}</Button>}>
      {low.length > 0 && (
        <Field label="Hàng trong kho đang dưới mức tối thiểu">
          <div className="flex flex-wrap gap-2">{low.map((i) => <Chip key={i.id} active={has(i.id)} onClick={() => toggleItem(i.id)}>{i.name} ⚠</Chip>)}</div>
        </Field>
      )}
      <Field label="Thêm hàng" hint="Gõ tên: chọn hàng có trong kho, hoặc bấm “Thêm hàng mới” nếu kho chưa có (giống, phụ tùng, vật tư…)">
        <div className="flex gap-2">
          <Input value={q} onChange={(e) => setQ(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); addFree(); } }} placeholder="vd Cám, giống ngô, tôn lợp…" aria-label="Tên hàng" maxLength={120} />
          <Button variant="outline" icon={Plus} disabled={!q.trim()} onClick={addFree}>Thêm</Button>
        </div>
        {found.length > 0 && <div className="mt-2 flex flex-wrap gap-2">{found.map((i) => <Chip key={i.id} active={has(i.id)} onClick={() => { toggleItem(i.id); setQ(''); }}>{i.name} · kho {i.wh}</Chip>)}</div>}
      </Field>
      {lines.length ? (
        <ListCard>
          {lines.map((l) => {
            const it = l.itemId ? s.items.find((i) => i.id === l.itemId) : undefined;
            return (
              <div key={l.key} className="space-y-2 px-4 py-3">
                <div className="flex items-center gap-2">
                  {it ? <span className="min-w-0 flex-1 font-bold">{l.name}</span> : <Input value={l.name} onChange={(e) => set(l.key, { name: e.target.value })} aria-label="Tên hàng" className="flex-1" />}
                  <button type="button" aria-label={`Bỏ ${l.name}`} className="grid size-11 place-items-center rounded-full text-muted hover:bg-surface-2" onClick={() => setLines(lines.filter((x) => x.key !== l.key))}><Trash2 className="size-5" /></button>
                </div>
                {it && <p className="num text-caption text-muted">Tồn {num(stockOf(it), 1)} {it.unit} · tối thiểu {num(it.minStock)} · {it.location}</p>}
                <div className="grid grid-cols-[1fr_90px] gap-2 sm:grid-cols-[1fr_110px_1fr]">
                  <Field label="Số lượng"><NumInput value={l.qty} onChange={(v) => set(l.key, { qty: v })} label={`Số lượng ${l.name}`} /></Field>
                  <Field label="Đơn vị">{it ? <Input value={l.unit} disabled /> : <Input value={l.unit} onChange={(e) => set(l.key, { unit: e.target.value })} maxLength={16} />}</Field>
                  <Field label="Đơn giá ước (₭)" className="col-span-2 sm:col-span-1"><NumInput value={l.price} onChange={(v) => set(l.key, { price: v })} label={`Đơn giá ${l.name}`} suffix="₭" /></Field>
                </div>
              </div>
            );
          })}
        </ListCard>
      ) : <EmptyState icon={Package} title="Chưa có mặt hàng" text="Chọn hàng dưới mức tối thiểu hoặc gõ tên hàng cần mua." />}
      <Card className="px-4"><ToggleRow label="Cần gấp" hint="Kế toán nhận thông báo ưu tiên cao" checked={urgent} onChange={setUrgent} /></Card>
      <Field label="Lý do / ghi chú"><Textarea value={note} onChange={(e) => setNote(e.target.value)} placeholder="Dùng cho việc gì, nhà cung cấp đề xuất, cần trước ngày nào…" /></Field>
      <PhotoPicker photos={photos} onChange={setPhotos} label="Ảnh (báo giá, hàng hỏng…)" />
    </Page>
  );
}

// ===================== Chi tiết & xử lý =====================
export function PurchaseDetail() {
  const { id } = useParams();
  const s = useApp();
  const p = usePerms();
  const a = s.approvals.find((x) => x.id === id && x.kind === 'mua_hang');
  const [sheet, setSheet] = useState<'confirm' | 'reject' | null>(null);
  const [buying, setBuying] = useState(false);
  if (!a) return <Page title="Không tìm thấy đề xuất" back><EmptyState icon={ShoppingCart} title="Đề xuất không tồn tại" /></Page>;
  const handler = canHandle(p);
  const est = total(a);
  return (
    <Page title="Đề xuất mua" subtitle={a.id} back id="M02" bar={handler && (a.status === 'cho_duyet' || a.status === 'da_duyet') ? (
      a.status === 'cho_duyet' ? (
        <>
          <Button variant="outline" size="lg" className="flex-1 border-danger text-danger" onClick={() => setSheet('reject')}>Từ chối</Button>
          <Button size="lg" className="flex-[2]" icon={Check} onClick={() => setSheet('confirm')}>Duyệt mua</Button>
        </>
      ) : <Button block size="lg" icon={Receipt} onClick={() => setBuying(true)}>ĐÃ MUA · GHI SỐ TIỀN</Button>
    ) : undefined}>
      <Card className="p-4">
        <div className="flex items-start gap-3">
          <span className="grid size-12 place-items-center rounded-full bg-teal-100 text-teal-700 dark:bg-teal-500/15"><ShoppingCart className="size-6" /></span>
          <div className="min-w-0 flex-1">
            <h2 className="text-h2">{a.title}</h2>
            <p className="text-[14px] text-muted">Đề xuất bởi <b className="text-ink-2">{userName(a.requestedBy)}</b> · {fmtDateTime(a.at)}</p>
          </div>
          <div className="flex flex-col items-end gap-1"><StatusBadge status={a.status} />{a.urgent && <Badge tone="red" icon={Zap}>Gấp</Badge>}</div>
        </div>
        {a.note && <p className="mt-3 whitespace-pre-line text-[15px] text-ink-2">{a.note}</p>}
        {a.reason && <Callout tone="bad" className="mt-3" title="Lý do từ chối">{a.reason}</Callout>}
        {a.status === 'da_mua' && <Callout tone="ok" icon={CircleCheck} className="mt-3" title={`Đã mua · ${lak(a.paidLAK)}`}>{a.cashId ? <>Phiếu chi <Link to="/cash/book" className="font-semibold underline">{a.cashId}</Link> đã vào sổ thu chi.</> : 'Chưa ghi phiếu chi.'}{(a.items ?? []).some((i) => i.itemId) && ' Hàng về: kho lập phiếu nhập.'}</Callout>}
      </Card>
      <Section title="Mặt hàng" icon={Package} count={a.items?.length}>
        <ListCard>
          {(a.items ?? []).map((it, i) => (
            <div key={i} className="flex items-center gap-3 px-4 py-3">
              <div className="min-w-0 flex-1">
                <p className="font-semibold">{it.name}{!it.itemId && <span className="ml-2 text-caption font-normal text-muted">(hàng mới)</span>}</p>
                <p className="num text-caption text-muted">{num(it.qty)} {it.unit}{it.price ? ` × ${num(it.price)} ₭` : ''}</p>
              </div>
              <b className="num">{it.price ? lak(it.qty * it.price) : '—'}</b>
            </div>
          ))}
          <div className="flex items-center justify-between px-4 py-3"><span className="font-semibold text-muted">Ước tính</span><b className="num text-[18px]">{est ? lak(est) : 'Chưa có giá'}</b></div>
        </ListCard>
      </Section>
      {a.status === 'da_mua' && canDo(p, 'warehouse', 'create') && (a.items ?? []).filter((i) => i.itemId).map((i) => {
        const it = s.items.find((x) => x.id === i.itemId);
        return it ? <Link key={it.id} to={`/warehouse/txn/new?type=nhap&wh=${it.wh}&item=${it.id}`}><Button block variant="outline" icon={Package}>Lập phiếu nhập kho · {it.name}</Button></Link> : null;
      })}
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
      <ConfirmSheet open={sheet !== null} mode={sheet ?? 'confirm'} title={sheet === 'reject' ? 'Từ chối đề xuất' : `Duyệt mua “${a.title}”?`} confirmLabel="Duyệt mua" onClose={() => setSheet(null)}
        onConfirm={(reason) => { const ok = sheet === 'confirm'; void s.run('purchase.decide', { id: a.id, approve: ok, reason }, { toast: ok ? 'Đã duyệt — chờ mua' : 'Đã từ chối đề xuất', kind: ok ? 'success' : 'info' }); }}>
        {sheet === 'confirm' && <p className="text-ink-2">{userName(a.requestedBy)} nhận thông báo. Mua xong bấm “Đã mua” để ghi số tiền.</p>}
      </ConfirmSheet>
      {buying && <BoughtSheet a={a} onClose={() => setBuying(false)} />}
    </Page>
  );
}

function BoughtSheet({ a, onClose }: { a: Approval; onClose: () => void }) {
  const s = useApp();
  const p = usePerms();
  const canCash = canDo(p, 'cash', 'create');
  const [amount, setAmount] = useState(total(a));
  const [currency, setCurrency] = useState<Currency>('LAK');
  const [date, setDate] = useState(TODAY_ISO);
  const [note, setNote] = useState('');
  const [toBook, setToBook] = useState(canCash);
  const [category, setCategory] = useState<string>((a.items ?? []).some((i) => i.itemId?.startsWith('TA-')) ? 'thuc_an' : (a.items ?? []).some((i) => i.itemId?.startsWith('TY-')) ? 'thu_y' : 'vat_tu');
  const [zone, setZone] = useState<Zone>('chung');
  const [method, setMethod] = useState<'tien_mat' | 'chuyen_khoan'>(amount >= 5_000_000 ? 'chuyen_khoan' : 'tien_mat');
  const [counterparty, setCounterparty] = useState('');
  const [bills, setBills] = useState<Photo[]>([]);
  const save = () =>
    void s.run('purchase.bought', { id: a.id, amount, currency, date, note: note.trim() || undefined, cash: toBook && amount > 0 ? { category, zone, method, counterparty: counterparty.trim() || undefined, attachments: photoUrls(bills) } : undefined }, { toast: (r) => (r.cashId ? `Đã ghi mua + phiếu chi ${String(r.cashId)} ✓` : 'Đã ghi đã mua ✓') })
      .then((r) => r && onClose());
  return (
    <Sheet open onClose={onClose} title="Đã mua hàng" size="lg" footer={<Button block size="lg" icon={Check} disabled={amount < 0 || !date} onClick={save}>LƯU</Button>}>
      <div className="space-y-4 pt-2">
        <div className="grid grid-cols-[1fr_110px] gap-2">
          <Field label="Số tiền thực chi"><NumInput value={amount} onChange={setAmount} label="Số tiền thực chi" suffix={CURRENCY_SYMBOL[currency]} /></Field>
          <Field label="Tiền tệ"><Select value={currency} onChange={(v) => setCurrency(v as Currency)} options={(Object.keys(RATES) as Currency[]).map((c) => ({ value: c, label: c }))} label="Tiền tệ" /></Field>
        </div>
        {currency !== 'LAK' && <p className="num text-caption text-muted">≈ {lak(amount * RATES[currency])}</p>}
        <Field label="Ngày mua"><Input type="date" value={date} max={TODAY_ISO} onChange={(e) => setDate(e.target.value)} /></Field>
        <Field label="Ghi chú"><Input value={note} onChange={(e) => setNote(e.target.value)} placeholder="vd Mua ở cửa hàng X, giao ngày mai" /></Field>
        {canCash ? (
          <Card className="space-y-3 px-4 pb-4">
            <ToggleRow label="Ghi luôn phiếu chi vào sổ thu chi" checked={toBook} onChange={setToBook} />
            {toBook && (
              <>
                <Field label="Hạng mục"><ChipGroup value={category} onChange={setCategory} options={CASH_CATEGORIES.filter((c) => c.key !== 'ban_bo').map((c) => ({ value: c.key, label: c.label }))} /></Field>
                <Field label="Tính chi phí cho"><ChipGroup value={zone} onChange={setZone} options={ZONES.map((z) => ({ value: z.key, label: z.label }))} /></Field>
                <Field label="Hình thức"><ChipGroup value={method} onChange={setMethod} options={[{ value: 'tien_mat', label: 'Tiền mặt' }, { value: 'chuyen_khoan', label: 'Chuyển khoản' }]} /></Field>
                <Field label="Người bán"><Input value={counterparty} onChange={(e) => setCounterparty(e.target.value)} /></Field>
                <PhotoPicker photos={bills} onChange={setBills} label="Ảnh hoá đơn" />
              </>
            )}
          </Card>
        ) : <Callout tone="info" icon={Receipt}>Chỉ Quang ghi sổ thu chi — bạn chỉ ghi “đã mua”.</Callout>}
        <KV k="Ước tính lúc đề xuất" v={total(a) ? lak(total(a)) : '—'} />
      </div>
    </Sheet>
  );
}
