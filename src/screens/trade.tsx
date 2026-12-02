// Sổ mua bán bò — giao diện bảng tính cực đơn giản cho quản trị / chủ trại.
// Ghi từng dòng MUA / BÁN; app tự ghép theo "mã con" để ra giá mua – giá bán – số ngày nuôi – lãi lỗ.
import { useMemo, useState } from 'react';
import { ArrowDownToLine, ArrowUpFromLine, FileSpreadsheet, Search, Trash2 } from 'lucide-react';
import { useApp, useEffectiveUser, usePerms } from '@/store/app';
import { canDo } from '@/lib/permissions';
import { fmtDM, fmtTime, lak, lakShort, num, nowIso } from '@/lib/format';
import { cn } from '@/lib/utils';
import { buildExcelXml, download } from '@/lib/exporters';
import { LOT_STATUS_LABEL, openTags, tagKey, tradeLots, tradeSummary, type Trade, type TradeKind, type TradeLot } from '@/domain/trade';
import { NumInput } from '@/screens/catalog';
import { Page } from '@/components/shell';
import { Button, Card, EmptyState, Field, Input, Segmented } from '@/components/ui';
import { ConfirmSheet, Sheet } from '@/components/overlay';

const KIND: Record<TradeKind, { label: string; color: string; bg: string }> = {
  mua: { label: 'Mua', color: 'text-blue-700 dark:text-blue-300', bg: 'bg-blue-50 dark:bg-blue-500/10' },
  ban: { label: 'Bán', color: 'text-amber-700 dark:text-amber-300', bg: 'bg-amber-50 dark:bg-amber-500/10' },
};
const when = (at: string) => `${fmtDM(at.slice(0, 10))}/${at.slice(2, 4)} ${fmtTime(at)}`;
const profitCls = (v?: number) => (v == null ? 'text-muted' : v >= 0 ? 'text-success' : 'text-danger');
const signed = (v: number) => `${v > 0 ? '+' : ''}${lak(v)}`;

export function TradeBook() {
  const s = useApp();
  const p = usePerms();
  const me = useEffectiveUser();
  const canEdit = canDo(p, 'admin', 'edit');
  const [view, setView] = useState<'so' | 'con'>('so');
  const [q, setQ] = useState('');
  const [edit, setEdit] = useState<Trade | TradeKind | null>(null);
  const lots = useMemo(() => tradeLots(s.trades), [s.trades]);
  const sum = useMemo(() => tradeSummary(s.trades, lots), [s.trades, lots]);
  const needle = q.trim().toLowerCase();
  const match = (...xs: (string | undefined)[]) => !needle || xs.some((x) => x?.toLowerCase().includes(needle));
  // Sổ: cũ → mới như bảng tính (STT tăng dần), dòng mới nhất ở cuối.
  const rows = [...s.trades].sort((a, b) => (a.at < b.at ? -1 : a.at > b.at ? 1 : a.id < b.id ? -1 : 1));
  const shownRows = rows.map((t, i) => ({ t, stt: i + 1 })).filter(({ t }) => match(t.tag, t.breed, t.party, t.phone, t.address, t.note));
  const shownLots = lots.filter((l) => match(l.tag, l.breed, l.buy?.party, l.sell?.party));

  const exportExcel = () => {
    const xml = view === 'so'
      ? buildExcelXml('Sổ mua bán bò', 'Tất cả', {
        columns: [{ key: 'stt', label: 'STT', numeric: true }, { key: 'at', label: 'Ngày giờ' }, { key: 'kind', label: 'Loại' }, { key: 'tag', label: 'Mã con' }, { key: 'breed', label: 'Giống' }, { key: 'kg', label: 'Cân (kg)', numeric: true }, { key: 'lak', label: 'Số tiền (₭)', numeric: true }, { key: 'party', label: 'Người mua/bán' }, { key: 'phone', label: 'SĐT' }, { key: 'address', label: 'Địa chỉ' }, { key: 'note', label: 'Ghi chú' }],
        rows: shownRows.map(({ t, stt }) => ({ stt, at: t.at.replace('T', ' '), kind: KIND[t.kind].label, tag: t.tag, breed: t.breed, kg: t.weightKg, lak: t.amountLAK, party: t.party ?? '', phone: t.phone ?? '', address: t.address ?? '', note: t.note ?? '' })),
        summary: [['Đã mua (con)', sum.bought], ['Tiền mua', sum.boughtLAK], ['Đã bán (con)', sum.sold], ['Tiền bán', sum.soldLAK], ['Lãi các con đã bán', sum.profit]],
      }, { by: me?.name ?? '', at: nowIso().replace('T', ' ') })
      : buildExcelXml('Lãi lỗ theo con', 'Tất cả', {
        columns: [{ key: 'tag', label: 'Mã con' }, { key: 'breed', label: 'Giống' }, { key: 'buyAt', label: 'Ngày mua' }, { key: 'buyKg', label: 'Cân mua', numeric: true }, { key: 'buy', label: 'Giá mua', numeric: true }, { key: 'sellAt', label: 'Ngày bán' }, { key: 'sellKg', label: 'Cân bán', numeric: true }, { key: 'sell', label: 'Giá bán', numeric: true }, { key: 'days', label: 'Số ngày nuôi', numeric: true }, { key: 'gain', label: 'Tăng (kg)', numeric: true }, { key: 'profit', label: 'Lãi (₭)', numeric: true }, { key: 'status', label: 'Trạng thái' }],
        rows: shownLots.map((l) => ({ tag: l.tag, breed: l.breed, buyAt: l.buy?.at.replace('T', ' ') ?? '', buyKg: l.buy?.weightKg ?? '', buy: l.buy?.amountLAK ?? '', sellAt: l.sell?.at.replace('T', ' ') ?? '', sellKg: l.sell?.weightKg ?? '', sell: l.sell?.amountLAK ?? '', days: l.days ?? '', gain: l.gainKg ?? '', profit: l.profit ?? '', status: LOT_STATUS_LABEL[l.status] })),
        summary: [['Lãi các con đã bán', sum.profit], ['Đang nuôi (con)', sum.holding], ['Vốn đang nuôi', sum.holdingLAK]],
      }, { by: me?.name ?? '', at: nowIso().replace('T', ' ') });
    download(`so-mua-ban-bo-${nowIso().slice(0, 10)}.xls`, xml, 'application/vnd.ms-excel');
  };

  return (
    <Page title="Sổ mua bán bò" subtitle="Ghi từng lần mua / bán — app tự tính lãi theo mã con" back wide
      actions={s.trades.length ? <Button size="sm" variant="secondary" icon={FileSpreadsheet} onClick={exportExcel}>Excel</Button> : undefined}>
      {/* Tổng: 4 ô số, đọc trong 2 giây */}
      <div className="grid grid-cols-2 gap-2.5 lg:grid-cols-4" data-testid="trade-summary">
        <Stat label="Đã mua" value={`${sum.bought} con`} sub={lakShort(sum.boughtLAK)} />
        <Stat label="Đã bán" value={`${sum.sold} con`} sub={lakShort(sum.soldLAK)} />
        <Stat label="Lãi (con đã bán)" value={signed(sum.profit).replace(' ₭', '')} unit="₭" sub={`${sum.profitCount} con có đủ mua & bán`} tone={sum.profit >= 0 ? 'good' : 'bad'} />
        <Stat label="Đang nuôi" value={`${sum.holding} con`} sub={`vốn ${lakShort(sum.holdingLAK)}`} />
      </div>

      {canEdit && (
        <div className="grid grid-cols-2 gap-2.5">
          <Button size="lg" icon={ArrowDownToLine} onClick={() => setEdit('mua')}>Mua vào</Button>
          <Button size="lg" variant="secondary" icon={ArrowUpFromLine} className="bg-amber-500! text-white! hover:bg-amber-600!" onClick={() => setEdit('ban')}>Bán ra</Button>
        </div>
      )}

      <div className="flex flex-wrap items-center gap-2">
        <Segmented className="flex-1" value={view} onChange={setView} options={[{ value: 'so', label: 'Sổ ghi', count: s.trades.length }, { value: 'con', label: 'Lãi lỗ theo con', count: lots.length }]} />
        <Input className="w-full sm:w-64" prefixIcon={Search} value={q} onChange={(e) => setQ(e.target.value)} placeholder="Tìm mã con, giống, người…" aria-label="Tìm" />
      </div>

      {!s.trades.length ? (
        <Card><EmptyState icon={FileSpreadsheet} title="Chưa có dòng nào" text="Bấm “Mua vào” khi nhập bò, “Bán ra” khi bán. Ghi cùng mã con để app tự tính lãi." /></Card>
      ) : view === 'so' ? (
        <Sheetish>
          <thead>
            <tr>{['STT', 'Ngày giờ', 'Loại', 'Mã con', 'Giống', 'Cân (kg)', 'Số tiền', 'Người mua / bán', 'SĐT', 'Địa chỉ', 'Ghi chú'].map((h, i) => <Th key={h} num={i === 0 || i === 5 || i === 6} sticky={i < 1}>{h}</Th>)}</tr>
          </thead>
          <tbody>
            {shownRows.map(({ t, stt }) => (
              <tr key={t.id} onClick={canEdit ? () => setEdit(t) : undefined} className={cn('border-t border-line', canEdit && 'cursor-pointer hover:bg-surface-2')} data-testid="trade-row">
                <Td num sticky className="text-muted">{stt}</Td>
                <Td>{when(t.at)}</Td>
                <Td><span className={cn('rounded-md px-1.5 py-0.5 text-[13px] font-bold', KIND[t.kind].bg, KIND[t.kind].color)}>{KIND[t.kind].label}</span></Td>
                <Td className="font-semibold">{t.tag}</Td>
                <Td>{t.breed}</Td>
                <Td num>{t.weightKg ? num(t.weightKg, 1) : '—'}</Td>
                <Td num className="font-semibold">{num(t.amountLAK)}</Td>
                <Td>{t.party ?? ''}</Td>
                <Td>{t.phone ?? ''}</Td>
                <Td className="max-w-56 truncate">{t.address ?? ''}</Td>
                <Td className="max-w-56 truncate">{t.note ?? ''}</Td>
              </tr>
            ))}
          </tbody>
        </Sheetish>
      ) : (
        <Sheetish>
          <thead>
            <tr>{['Mã con', 'Giống', 'Ngày mua', 'Giá mua', 'Ngày bán', 'Giá bán', 'Nuôi', 'Tăng', 'Lãi', ''].map((h, i) => <Th key={h || i} num={[3, 5, 6, 7, 8].includes(i)} sticky={i < 1}>{h}</Th>)}</tr>
          </thead>
          <tbody>
            {shownLots.map((l) => <LotRow key={l.key} l={l} onOpen={canEdit ? (t) => setEdit(t) : undefined} />)}
          </tbody>
        </Sheetish>
      )}
      <p className="text-caption text-muted">Bấm vào một dòng để sửa. Lãi = giá bán − giá mua của cùng mã con (chưa trừ thức ăn, thuốc, công).</p>

      {edit && <TradeSheet key={typeof edit === 'string' ? edit : edit.id} init={edit} lots={lots} onClose={() => setEdit(null)} />}
    </Page>
  );
}

function Stat({ label, value, unit, sub, tone }: { label: string; value: string; unit?: string; sub?: string; tone?: 'good' | 'bad' }) {
  return (
    <Card className="p-3.5">
      <p className="text-[13px] text-muted">{label}</p>
      <p className={cn('num mt-0.5 text-[22px] font-bold leading-7', tone === 'good' && 'text-success', tone === 'bad' && 'text-danger')}>{value}{unit && <span className="ml-1 text-[14px] font-semibold">{unit}</span>}</p>
      {sub && <p className="num truncate text-[13px] text-muted">{sub}</p>}
    </Card>
  );
}

/** Khung bảng kiểu bảng tính: cuộn ngang trên điện thoại, cột đầu dính. */
function Sheetish({ children }: { children: React.ReactNode }) {
  return (
    <div className="overflow-x-auto rounded-[14px] border border-line bg-surface shadow-card">
      <table className="w-full min-w-[720px] border-collapse text-[14px]">{children}</table>
    </div>
  );
}
function Th({ children, num: n, sticky }: { children: React.ReactNode; num?: boolean; sticky?: boolean }) {
  return <th className={cn('whitespace-nowrap bg-surface-2 px-3 py-2.5 text-left text-[13px] font-semibold text-ink-2', n && 'text-right', sticky && 'sticky left-0 z-10')}>{children}</th>;
}
function Td({ children, num: n, sticky, className }: { children: React.ReactNode; num?: boolean; sticky?: boolean; className?: string }) {
  return <td className={cn('whitespace-nowrap px-3 py-2.5 text-ink', n && 'num text-right', sticky && 'sticky left-0 z-10 bg-surface', className)}>{children}</td>;
}

function LotRow({ l, onOpen }: { l: TradeLot; onOpen?: (t: Trade) => void }) {
  const open = onOpen ? () => onOpen((l.sell ?? l.buy)!) : undefined;
  return (
    <tr onClick={open} className={cn('border-t border-line', open && 'cursor-pointer hover:bg-surface-2')} data-testid="lot-row">
      <Td sticky className="font-semibold">{l.tag}</Td>
      <Td>{l.breed}</Td>
      <Td>{l.buy ? fmtDM(l.buy.at.slice(0, 10)) : <span className="text-danger">thiếu</span>}</Td>
      <Td num>{l.buy ? num(l.buy.amountLAK) : '—'}</Td>
      <Td>{l.sell ? fmtDM(l.sell.at.slice(0, 10)) : ''}</Td>
      <Td num>{l.sell ? num(l.sell.amountLAK) : ''}</Td>
      <Td num>{l.days != null ? `${l.days} ngày` : ''}</Td>
      <Td num>{l.gainKg != null ? `${l.gainKg > 0 ? '+' : ''}${num(l.gainKg, 1)} kg` : ''}</Td>
      <Td num className={cn('font-bold', profitCls(l.profit))}>{l.profit != null ? signed(l.profit).replace(' ₭', '') : ''}</Td>
      <Td className="text-[13px] text-muted">{LOT_STATUS_LABEL[l.status]}</Td>
    </tr>
  );
}

function TradeSheet({ init, lots, onClose }: { init: Trade | TradeKind; lots: TradeLot[]; onClose: () => void }) {
  const s = useApp();
  const old = typeof init === 'string' ? undefined : init;
  const [kind, setKind] = useState<TradeKind>(old?.kind ?? (init as TradeKind));
  const [at, setAt] = useState(old?.at ?? nowIso());
  const [tag, setTag] = useState(old?.tag ?? '');
  const [breed, setBreed] = useState(old?.breed ?? '');
  const [kg, setKg] = useState(old?.weightKg ?? 0);
  const [amount, setAmount] = useState(old?.amountLAK ?? 0);
  const [party, setParty] = useState(old?.party ?? '');
  const [phone, setPhone] = useState(old?.phone ?? '');
  const [address, setAddress] = useState(old?.address ?? '');
  const [note, setNote] = useState(old?.note ?? '');
  const [more, setMore] = useState(!!(old?.party || old?.phone || old?.address || old?.note));
  const [del, setDel] = useState(false);
  const breeds = useMemo(() => [...new Set(s.trades.map((t) => t.breed))], [s.trades]);
  const open = openTags(lots).filter((l) => l.key !== tagKey(old?.tag ?? '\u0000'));
  const bought = kind === 'ban' ? lots.find((l) => l.key === tagKey(tag))?.buy : undefined;
  const ok = tag.trim() && breed.trim() && amount > 0 && /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(at);
  const save = () => void s.run('trade.save', { id: old?.id, kind, at, tag: tag.trim(), breed: breed.trim(), weightKg: kg, amountLAK: amount, party: party.trim(), phone: phone.trim(), address: address.trim(), note: note.trim() }, { toast: old ? 'Đã sửa ✓' : 'Đã ghi ✓' }).then((r) => r && onClose());
  const pick = (l: TradeLot) => { setTag(l.tag); setBreed(l.breed); };
  return (
    <>
      <Sheet open onClose={onClose} title={old ? `Sửa dòng · ${old.tag}` : kind === 'mua' ? 'Mua vào' : 'Bán ra'}
        footer={<div className="flex gap-2">{old && <Button variant="outline" icon={Trash2} className="text-danger" onClick={() => setDel(true)}>Xoá</Button>}<Button block size="lg" disabled={!ok} onClick={save}>LƯU</Button></div>}>
        <div className="space-y-4 pt-2">
          <Segmented size="lg" value={kind} onChange={setKind} options={[{ value: 'mua', label: 'Mua vào' }, { value: 'ban', label: 'Bán ra' }]} />
          <div className="grid grid-cols-2 gap-3">
            <Field label="Mã con (số tai / STT)" required><Input value={tag} onChange={(e) => setTag(e.target.value)} placeholder="vd M-06" autoCapitalize="characters" /></Field>
            <Field label="Ngày giờ"><Input type="datetime-local" value={at} onChange={(e) => setAt(e.target.value)} /></Field>
          </div>
          {kind === 'ban' && !old && open.length > 0 && (
            <Field label="Hoặc chọn con đang nuôi">
              <div className="flex flex-wrap gap-2">
                {open.slice(0, 12).map((l) => (
                  <button key={l.key} type="button" onClick={() => pick(l)} className={cn('rounded-full border px-3 py-1.5 text-[14px] font-semibold', tagKey(tag) === l.key ? 'border-brand-600 bg-brand-50 text-brand-700' : 'border-line bg-surface text-ink-2')}>{l.tag}</button>
                ))}
              </div>
            </Field>
          )}
          <Field label="Giống" required>
            <Input value={breed} onChange={(e) => setBreed(e.target.value)} list="trade-breeds" placeholder="vd Brahman lai" />
            <datalist id="trade-breeds">{breeds.map((b) => <option key={b} value={b} />)}</datalist>
          </Field>
          <div className="grid grid-cols-2 gap-3">
            <Field label="Cân"><NumInput value={kg} onChange={setKg} suffix="kg" label="Cân" /></Field>
            <Field label="Số tiền" required><NumInput value={amount} onChange={setAmount} suffix="₭" label="Số tiền" /></Field>
          </div>
          {amount > 0 && <p className="num -mt-2 text-right text-[14px] font-semibold text-ink-2">{lak(amount)}{kg > 0 ? ` · ${num(amount / kg)} ₭/kg` : ''}</p>}
          {bought && amount > 0 && (
            <p className={cn('rounded-lg p-2.5 text-[14px] font-semibold', amount - bought.amountLAK >= 0 ? 'bg-green-50 text-green-800 dark:bg-green-500/10 dark:text-green-300' : 'bg-red-50 text-red-800 dark:bg-red-500/10 dark:text-red-300')}>
              Mua {fmtDM(bought.at.slice(0, 10))} giá {lak(bought.amountLAK)} → lãi {signed(amount - bought.amountLAK)}
            </p>
          )}
          {more ? (
            <div className="space-y-4">
              <Field label={kind === 'mua' ? 'Người bán' : 'Người mua'}><Input value={party} onChange={(e) => setParty(e.target.value)} /></Field>
              <div className="grid grid-cols-2 gap-3">
                <Field label="SĐT"><Input type="tel" inputMode="tel" value={phone} onChange={(e) => setPhone(e.target.value)} /></Field>
                <Field label="Địa chỉ"><Input value={address} onChange={(e) => setAddress(e.target.value)} /></Field>
              </div>
              <Field label="Ghi chú"><Input value={note} onChange={(e) => setNote(e.target.value)} /></Field>
            </div>
          ) : (
            <button type="button" onClick={() => setMore(true)} className="text-[15px] font-semibold text-brand-700 dark:text-brand-600">+ Thêm người mua/bán, SĐT, địa chỉ, ghi chú</button>
          )}
        </div>
      </Sheet>
      {old && (
        <ConfirmSheet open={del} onClose={() => setDel(false)} mode="confirm" title={`Xoá dòng ${KIND[old.kind].label.toLowerCase()} ${old.tag}?`} confirmLabel="Xoá" onConfirm={() => void s.run('trade.delete', { id: old.id }, { toast: 'Đã xoá' }).then((r) => { setDel(false); if (r) onClose(); })}>
          <p className="text-[15px] text-muted">Không khôi phục được.</p>
        </ConfirmSheet>
      )}
    </>
  );
}
