import { useState } from 'react';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import {
  Warehouse as WhIcon, Wheat, Wrench, Sprout, Syringe, Fuel, ArrowDownToLine, ArrowUpFromLine, ClipboardCheck, Camera, CalendarClock, Search, Check,
  ShoppingCart, FileDown, Package, History, Plus, Send, Ruler, Cylinder, Tractor, User, Image as ImageIcon, Pencil, CircleCheck, } from 'lucide-react';
import { useApp, useEffectiveUser, usePerms, type Item } from '@/store/app';
import { WAREHOUSES, WH, FUEL_MACHINES, baremLiters, baremTable, tanksOf, FUEL_TANKS, type FuelTank, type StockLot, type WhCode } from '@/mock/warehouse';
import { PeoplePicker } from '@/components/people';
import { ItemSheet } from '@/screens/catalog';
import { DRUG_CATALOG } from '@/mock/vet';
import { USERS, userName, STAFF } from '@/mock/users';
import { stockOf, isLow, lotStatus, lotDays, fuelStatus, computeAlerts } from '@/lib/derive';
import { canDo } from '@/lib/permissions';
import { TODAY, TODAY_ISO, fmtDate, fmtDM, fmtLongDate, num, signed, dec, lak, lakShort, addDays, isoDate, fmtDateTime } from '@/lib/format';
import { cn, sum } from '@/lib/utils';
import { Page } from '@/components/shell';
import { DataTable, AlertRow } from '@/components/blocks';
import { Badge, Button, Callout, Card, Chip, ChipGroup, EmptyState, Field, Input, KV, ListCard, ListItem, ModuleIcon, Progress, Section, Segmented, Stepper, StatusBadge, Tabs, Stat } from '@/components/ui';
import { ConfirmSheet, PhotoPicker, Sheet, photoUrls, type Photo, PhotoStrip } from '@/components/overlay';
import { isPhotoUrl } from '@/domain/model';

const WH_ICON: Record<WhCode, typeof Wheat> = { TA: Wheat, MM: Tractor, NN: Sprout, TY: Syringe };
const PEOPLE = ['Chiến', 'Tùng', 'A Pư', 'Thú y', 'Khăm', 'Hùng', 'Long', 'Bình', 'Tâm'];
const personId = (name: string) => USERS.find((u) => u.name === name)?.id;

/** Ảnh mặt hàng (ảnh mẫu theo kho, hoặc ảnh thật đã chụp). */
function ItemThumb({ item, size = 56 }: { item: Item; size?: number }) {
  const I = item.kind === 'nhien_lieu' ? Fuel : WH_ICON[item.wh];
  if (item.photo && isPhotoUrl(item.photo) && !item.photo.endsWith('.pdf')) return <img src={item.photo} alt={item.name} loading="lazy" className="shrink-0 rounded-[12px] object-cover" style={{ width: size, height: size }} />;
  return (
    <span className="grid shrink-0 place-items-center rounded-[12px]" style={{ width: size, height: size, background: `${WH[item.wh].color}1F`, color: WH[item.wh].color }} aria-label={`Ảnh ${item.name}`}>
      <I style={{ width: size * 0.45, height: size * 0.45 }} />
    </span>
  );
}

// ===================== G01 — Tổng quan 4 kho (trang chủ Tuấn) =====================
export function WarehouseOverview() {
  const s = useApp();
  const user = useEffectiveUser();
  const p = usePerms();
  const isWh = user?.roles.includes('WAREHOUSE');
  const alerts = computeAlerts(s).filter((a) => a.module === 'warehouse');
  const fs = fuelStatus(s);
  const pending = s.txns.filter((t) => t.status === 'cho_xac_nhan').length;
  return (
    <Page title={isWh ? `Chào ${user?.name} 👋` : 'Kho'} subtitle={fmtLongDate(TODAY)} root={isWh} back={!isWh} wide id="G01">
      {(alerts.length > 0 || pending > 0) && (
        <ListCard>
          {alerts.slice(0, 5).map((a) => <AlertRow key={a.id} level={a.level} title={a.title} desc={a.desc} to={a.link} action={a.action} />)}
          {pending > 0 && <AlertRow level="thap" title={`${pending} phiếu chờ người nhận xác nhận`} to="/warehouse/txns" action="Xem" />}
        </ListCard>
      )}
      <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
        {WAREHOUSES.map((w) => {
          const I = WH_ICON[w.code];
          const items = s.items.filter((i) => i.wh === w.code);
          const low = items.filter(isLow).length;
          return (
            <Link key={w.code} to={`/warehouse/${w.code}`} className="flex min-h-[140px] flex-col rounded-[16px] border border-line bg-surface p-4 shadow-card transition hover:shadow-md active:scale-[0.98]">
              <ModuleIcon icon={I} color={w.color} size={40} />
              <span className="mt-2 text-[17px] font-bold text-ink">{w.name}</span>
              <span className="text-caption text-muted">{items.length ? `${items.length} mặt hàng` : 'Chưa có hàng'}</span>
              {low ? <span className="mt-auto pt-1 text-caption font-bold text-amber-600">⚠ {low} dưới ngưỡng</span> : <span className="mt-auto pt-1 text-caption font-bold text-success">{items.length ? '✓ Ổn' : '—'}</span>}
            </Link>
          );
        })}
      </div>
      <Link to="/warehouse/fuel" className="block">
        <Card className="flex items-center gap-4 p-4 transition hover:shadow-md">
          <ModuleIcon icon={Fuel} color="#475569" size={48} />
          <div className="min-w-0 flex-1">
            <p className="font-bold">Xăng dầu <span className="font-normal text-muted">(kho máy móc)</span></p>
            <p className="num text-[15px] text-ink-2">Dầu DO: sổ <b>{num(fs.book)} L</b> · đo {fs.last ? `${fmtDM(fs.last.date)} ` : ''}<b>{num(fs.measured)} L</b></p>
            {fs.last && <p className={cn('text-caption font-semibold', fs.diffPct > 0.015 ? 'text-danger' : 'text-success')}>Chênh {signed(fs.diff)} L {fs.diffPct > 0.015 ? '⚠' : '✓'}</p>}
          </div>
          <Badge tone={fs.book < fs.item.minStock ? 'red' : 'green'}>{fs.book < fs.item.minStock ? '< 500 L' : 'Đủ'}</Badge>
        </Card>
      </Link>
      {canDo(p, 'warehouse', 'create') && (
        <div className="grid grid-cols-4 gap-2">
          {[
            { to: '/warehouse/txn/new?type=nhap', label: 'Nhập', icon: ArrowDownToLine },
            { to: '/warehouse/txn/new?type=xuat', label: 'Xuất', icon: ArrowUpFromLine },
            { to: '/warehouse/count', label: 'Kiểm kê', icon: ClipboardCheck },
            { to: '/warehouse/fuel', label: 'Xăng dầu', icon: Fuel },
          ].map((q) => (
            <Link key={q.to} to={q.to} className="flex min-h-[84px] flex-col items-center justify-center gap-1.5 rounded-[16px] border border-line bg-surface text-ink shadow-card transition hover:shadow-md active:scale-[0.97]">
              <span className="grid size-10 place-items-center rounded-full bg-[#2563EB1A] text-[#2563EB] dark:text-blue-400"><q.icon className="size-5" /></span>
              <span className="text-[14px] font-semibold">{q.label}</span>
            </Link>
          ))}
        </div>
      )}
      <ListCard>
        {([['/warehouse/txns', 'Phiếu nhập / xuất', ArrowDownToLine], ['/warehouse/loans', 'Mượn / trả dụng cụ & người giữ máy', Wrench], ['/warehouse/report', 'Báo cáo kho', FileDown], ['/warehouse/lots', 'Thuốc & hạn dùng', CalendarClock], ['/warehouse/purchase', 'Đề nghị mua hàng', ShoppingCart]] as const).map(([to, l, I]) => <ListItem key={to} to={to} icon={I} iconColor="#2563EB" title={l} />)}
        {(canDo(p, 'warehouse', 'edit') || canDo(p, 'admin', 'edit')) && <ListItem to="/warehouse/items" icon={Pencil} iconColor="#2563EB" title="Danh mục mặt hàng" subtitle="Thêm, sửa tên, đơn vị, ngưỡng tối thiểu…" />}
        {(canDo(p, 'warehouse', 'edit') || canDo(p, 'admin', 'edit')) && <ListItem to="/warehouse/tanks" icon={Fuel} iconColor="#2563EB" title="Bồn dầu & barem" subtitle={`${FUEL_TANKS.length} bồn — sửa số bồn, dung tích, bảng barem`} />}
      </ListCard>
    </Page>
  );
}

// ===================== G02 — Chi tiết kho =====================
export function WarehouseDetail() {
  const { code } = useParams<{ code: WhCode }>();
  const s = useApp();
  const p = usePerms();
  const [q, setQ] = useState('');
  const [addDrug, setAddDrug] = useState(false);
  const w = code ? WH[code] : undefined;
  if (!w) return <Page title="Không tìm thấy kho" back><EmptyState icon={WhIcon} title="Kho không tồn tại" /></Page>;
  const items = s.items.filter((i) => i.wh === w.code && (!q || i.name.toLowerCase().includes(q.toLowerCase())));
  const canWrite = canDo(p, 'warehouse', 'create');
  return (
    <Page title={w.name} subtitle={`${items.length} mặt hàng · ${w.countFreq}`} back id="G02" wide actions={w.code === 'TY' && canWrite ? <Button size="sm" variant="secondary" icon={Plus} onClick={() => setAddDrug(true)}>Thêm thuốc</Button> : undefined}>
      <Callout tone="info" icon={WH_ICON[w.code]}>{w.desc}</Callout>
      {w.code === 'MM' && <Link to="/warehouse/fuel"><Button block variant="secondary" icon={Fuel}>Xăng dầu: nhập · xuất · đo mức</Button></Link>}
      {items.length > 0 && <Input prefixIcon={Search} placeholder="Tìm mặt hàng…" value={q} onChange={(e) => setQ(e.target.value)} />}
      {!items.length && w.code === 'TY' ? (
        <Card><EmptyState icon={Syringe} title="Kho thú y chưa có thuốc" text="Khi mua thuốc về, bấm “Thêm thuốc” — chọn nhanh từ danh sách thuốc cho bò, nhập số lô và hạn dùng." action={canWrite ? <Button icon={Plus} onClick={() => setAddDrug(true)}>Thêm thuốc</Button> : undefined} /></Card>
      ) : (
        <div className="grid gap-2.5 sm:grid-cols-2 xl:grid-cols-3">
          {items.map((i) => (
            <Link key={i.id} to={i.kind === 'nhien_lieu' ? '/warehouse/fuel' : `/warehouse/item/${i.id}`}>
              <Card className="flex items-center gap-3 p-3 transition hover:shadow-md">
                <ItemThumb item={i} />
                <div className="min-w-0 flex-1">
                  <p className="truncate font-semibold">{i.name}</p>
                  {i.kind === 'tai_san' ? <p className="flex items-center gap-1 text-[14px] text-muted"><User className="size-3.5" />Đang giữ: <b className="text-ink-2">{i.holder}</b></p> : <p className="text-caption text-muted">{i.group}{i.minStock ? ` · tối thiểu ${num(i.minStock)} ${i.unit}` : ''}</p>}
                  {i.minStock > 0 && <Progress value={stockOf(i) / (i.minStock * 3)} tone={isLow(i) ? 'bad' : 'brand'} height={5} className="mt-1" />}
                </div>
                <div className="text-right"><p className={cn('num text-[20px] font-bold leading-6', isLow(i) && 'text-danger')}>{num(stockOf(i), 1)}</p><p className="text-caption text-muted">{i.unit}</p></div>
              </Card>
            </Link>
          ))}
        </div>
      )}
      <AddDrugSheet open={addDrug} onClose={() => setAddDrug(false)} />
    </Page>
  );
}

function AddDrugSheet({ open, onClose }: { open: boolean; onClose: () => void }) {
  const s = useApp();
  const [name, setName] = useState<string | null>(null);
  const [qty, setQty] = useState(10);
  const [lotNo, setLotNo] = useState('');
  const [expiry, setExpiry] = useState(isoDate(addDays(TODAY, 365)));
  const [photos, setPhotos] = useState<Photo[]>([]);
  const d = DRUG_CATALOG.find((x) => x.name === name);
  const save = () => {
    if (!d) return;
    void s.run('stock.addDrug', { name: d.name, qty, lotNo, expiry, photos: photoUrls(photos) }, { toast: `Đã nhập ${qty} ${d.unit} ${d.name} ✓` }).then((r) => {
      if (!r) return;
      setName(null); setLotNo(''); setPhotos([]);
      onClose();
    });
  };
  return (
    <Sheet open={open} onClose={onClose} title="Thêm thuốc vào kho thú y" size="lg" footer={<Button block size="lg" disabled={!d || !lotNo} onClick={save}>NHẬP KHO</Button>}>
      <div className="space-y-4 pt-2">
        <Field label="Chọn thuốc (danh sách gợi ý cho bò)"><div className="flex flex-wrap gap-2">{DRUG_CATALOG.map((x) => <Chip key={x.name} active={name === x.name} onClick={() => setName(x.name)}>{x.name}</Chip>)}</div></Field>
        <Field label={`Số lượng${d ? ` (${d.unit})` : ''}`}><Stepper value={qty} onChange={setQty} unit={d?.unit} /></Field>
        <div className="grid grid-cols-2 gap-3">
          <Field label="Số lô" required><Input value={lotNo} onChange={(e) => setLotNo(e.target.value)} placeholder="vd AF2612" /></Field>
          <Field label="Hạn dùng" required><Input type="date" value={expiry} onChange={(e) => setExpiry(e.target.value)} /></Field>
        </div>
        <PhotoPicker photos={photos} onChange={setPhotos} label="Ảnh hộp thuốc / hoá đơn" max={3} />
      </div>
    </Sheet>
  );
}

// ===================== G03 — Thẻ kho =====================
export function ItemCard() {
  const { id } = useParams();
  const s = useApp();
  const p = usePerms();
  const [photoOpen, setPhotoOpen] = useState(false);
  const [photos, setPhotos] = useState<Photo[]>([]);
  const [lotEdit, setLotEdit] = useState<StockLot | null>(null);
  const [editItem, setEditItem] = useState(false);
  const i = s.items.find((x) => x.id === id);
  if (!i) return <Page title="Không tìm thấy" back><EmptyState icon={Package} title="Mặt hàng không tồn tại" /></Page>;
  const canCatalog = canDo(p, 'warehouse', 'edit') || canDo(p, 'admin', 'edit');
  const txns = s.txns.filter((t) => t.lines.some((l) => l.itemId === i.id));
  const lots = s.lots.filter((l) => l.itemId === i.id).sort((a, b) => (a.expiry < b.expiry ? -1 : 1));
  return (
    <Page title={i.name} subtitle={`${WH[i.wh].name}`} back={`/warehouse/${i.wh}`} id="G03" actions={canCatalog ? <Button size="sm" variant="secondary" icon={Pencil} onClick={() => setEditItem(true)}>Sửa</Button> : undefined} bar={canDo(p, 'warehouse', 'create') ? (
      <>
        <Link to={`/warehouse/txn/new?type=nhap&wh=${i.wh}&item=${i.id}`} className="flex-1"><Button block variant="outline" icon={ArrowDownToLine}>Nhập</Button></Link>
        <Link to={`/warehouse/txn/new?type=xuat&wh=${i.wh}&item=${i.id}`} className="flex-1"><Button block icon={ArrowUpFromLine}>Xuất</Button></Link>
      </>
    ) : undefined}>
      <Card className="flex gap-4 p-4">
        <button type="button" onClick={() => setPhotoOpen(true)} className="relative" aria-label="Cập nhật ảnh mặt hàng">
          <ItemThumb item={i} size={104} />
          <span className="absolute -bottom-1 -right-1 grid size-8 place-items-center rounded-full bg-[#111827] text-white ring-2 ring-surface"><Camera className="size-4" /></span>
        </button>
        <div className="flex-1">
          <p className={cn('num text-[34px] font-extrabold leading-10', isLow(i) && 'text-danger')}>{num(stockOf(i), 1)} <span className="text-h2 font-medium text-muted">{i.unit}</span></p>
          {i.kind === 'tai_san' && <p className="text-[15px]">Đang giữ: <b>{i.holder}</b></p>}
          <p className="text-[14px] text-muted">Vị trí: {i.location}{i.minStock ? ` · tối thiểu ${num(i.minStock)}` : ''}</p>
          {i.price > 0 && <p className="text-[14px] text-muted">Đơn giá {lak(i.price)}</p>}
        </div>
      </Card>
      {lots.length > 0 && <Section title="Số lô & hạn dùng" icon={CalendarClock} action={<span className="text-caption text-muted">Bấm lô để sửa</span>}><ListCard>{lots.map((l) => <ListItem key={l.id} onClick={() => setLotEdit(l)} icon={CalendarClock} iconColor={lotStatus(l) === 'het_han' ? '#DC2626' : lotStatus(l) === 'sap_het' ? '#D97706' : '#16A34A'} title={`Lô ${l.lotNo} · ${num(l.qty, 1)} ${i.unit}`} subtitle={`HSD ${fmtDate(l.expiry)}`} right={<LotBadge days={lotDays(l)} />} />)}</ListCard></Section>}
      {lotEdit && <LotSheet lot={lotEdit} unit={i.unit} name={i.name} onClose={() => setLotEdit(null)} />}
      {editItem && <ItemSheet item={i} wh={i.wh} onClose={() => setEditItem(false)} />}
      <Section title="Lịch sử nhập / xuất" icon={History}>
        {txns.length ? <ListCard>{txns.map((t) => { const l = t.lines.find((x) => x.itemId === i.id)!; return <ListItem key={t.id} to={`/warehouse/txn/${t.id}`} icon={t.type === 'nhap' ? ArrowDownToLine : ArrowUpFromLine} iconColor={t.type === 'nhap' ? '#16A34A' : '#DC2626'} title={`${t.type === 'nhap' ? '+' : '−'}${num(l.qty)} ${i.unit} · ${t.partner}`} subtitle={`${fmtDM(t.date)} ${t.time ?? ''}${t.target ? ` · ${t.target}` : ''}`} right={<StatusBadge status={t.status} />} />; })}</ListCard> : <EmptyState icon={History} title="Chưa có phiếu" />}
      </Section>
      <Sheet open={photoOpen} onClose={() => setPhotoOpen(false)} title="Ảnh mặt hàng" footer={<Button block size="lg" disabled={!photos.length} onClick={() => void s.run('stock.itemPhoto', { itemId: i.id, photo: photos[0].url! }, { toast: 'Đã cập nhật ảnh ✓' }).then((r) => { if (r) { setPhotoOpen(false); setPhotos([]); } })}>LƯU ẢNH</Button>}>
        <div className="pt-2"><PhotoPicker photos={photos} onChange={setPhotos} label="Chụp hoặc chọn ảnh" max={1} /></div>
      </Sheet>
    </Page>
  );
}

function LotBadge({ days }: { days: number }) {
  return days < 0 ? <Badge tone="red">Hết hạn</Badge> : days <= 30 ? <Badge tone="yellow">≤ 30 ngày ({days}n)</Badge> : <Badge tone="green">Còn hạn</Badge>;
}

// ===================== G04 / G05 — Phiếu nhập / xuất =====================
export function TxnNew() {
  const s = useApp();
  const navigate = useNavigate();
  const [params] = useSearchParams();
  const [type, setType] = useState<'nhap' | 'xuat'>((params.get('type') as 'nhap' | 'xuat') ?? 'xuat');
  const [wh, setWh] = useState<WhCode>((params.get('wh') as WhCode) ?? 'TA');
  const items = s.items.filter((i) => i.wh === wh && i.kind !== 'nhien_lieu');
  const [itemId, setItemId] = useState<string | undefined>(params.get('item') ?? undefined);
  const item = items.find((i) => i.id === itemId) ?? items[0];
  const [qty, setQty] = useState(10);
  const [partner, setPartner] = useState<string | null>(type === 'xuat' ? 'Chiến' : null);
  const [supplier, setSupplier] = useState('');
  const [due, setDue] = useState(isoDate(addDays(TODAY, 7)));
  const [lotNo, setLotNo] = useState('');
  const [expiry, setExpiry] = useState(isoDate(addDays(TODAY, 365)));
  const [note, setNote] = useState('');
  const [photos, setPhotos] = useState<Photo[]>([]);
  const avail = item ? stockOf(item) : 0;
  const isTool = wh === 'NN' || item?.kind === 'tai_san';
  const errors: string[] = [];
  if (!item) errors.push('Kho chưa có mặt hàng');
  if (type === 'xuat' && qty > avail) errors.push(`Vượt tồn (${num(avail)} ${item?.unit})`);
  if (type === 'xuat' && !partner) errors.push('Chọn người nhận');
  if (type === 'nhap' && wh === 'TY' && !lotNo) errors.push('Thuốc: nhập số lô');
  const save = () => {
    if (!item) return;
    const receiverId = type === 'xuat' && partner ? personId(partner) : undefined;
    void s.run('stock.txn', {
      type, wh, itemId: item.id, qty, partner: type === 'nhap' ? supplier || undefined : partner ?? undefined, receiverId,
      due: isTool && type === 'xuat' ? due : undefined, lotNo: lotNo || undefined, expiry: wh === 'TY' && type === 'nhap' ? expiry : undefined, note: note || undefined, photos: photoUrls(photos),
    }, { toast: (r) => (r.status === 'cho_xac_nhan' ? `Đã lập ${r.id} · chờ ${partner} xác nhận` : `Đã lưu ${r.id} ✓`) }).then((r) => r && navigate(`/warehouse/txn/${r.id}`));
  };
  return (
    <Page title={type === 'nhap' ? 'Phiếu nhập kho' : 'Phiếu xuất kho'} subtitle={`Thời gian: ${fmtDateTime(new Date())} (tự điền)`} back id={type === 'nhap' ? 'G04' : 'G05'} bar={<Button block size="lg" disabled={errors.length > 0} onClick={save}>{errors[0] ?? (type === 'nhap' ? 'LƯU PHIẾU NHẬP' : 'LƯU PHIẾU XUẤT')}</Button>}>
      <Segmented size="lg" value={type} onChange={(v) => { setType(v); setPartner(v === 'xuat' ? 'Chiến' : null); }} options={[{ value: 'nhap', label: <span className="flex items-center gap-1.5"><ArrowDownToLine className="size-5" />Nhập</span> }, { value: 'xuat', label: <span className="flex items-center gap-1.5"><ArrowUpFromLine className="size-5" />Xuất</span> }]} />
      <Field label="Kho"><ChipGroup value={wh} onChange={(v) => { setWh(v); setItemId(undefined); }} options={WAREHOUSES.map((w) => ({ value: w.code, label: w.short, icon: WH_ICON[w.code] }))} /></Field>
      {wh === 'MM' && <Callout tone="info" icon={Fuel} action={<Link to="/warehouse/fuel"><Button size="sm">Xăng dầu</Button></Link>}>Xăng, dầu nhập/xuất ở màn <b>Xăng dầu</b> (có đo mức bồn).</Callout>}
      {!items.length ? (
        <Card><EmptyState icon={Package} title="Kho này chưa có mặt hàng" action={wh === 'TY' ? <Link to="/warehouse/TY"><Button icon={Plus}>Thêm thuốc</Button></Link> : undefined} /></Card>
      ) : (
        <>
          <Field label="Sản phẩm">
            <div className="grid gap-2 sm:grid-cols-2">
              {items.map((i) => (
                <button key={i.id} type="button" aria-pressed={item?.id === i.id} onClick={() => setItemId(i.id)} className={cn('flex items-center gap-3 rounded-[14px] border-2 p-2 text-left', item?.id === i.id ? 'border-brand-600 bg-brand-50' : 'border-line bg-surface')}>
                  <ItemThumb item={i} size={44} />
                  <span className="min-w-0 flex-1"><span className="block truncate font-semibold">{i.name}</span><span className="num text-caption text-muted">tồn {num(stockOf(i), 1)} {i.unit}</span></span>
                </button>
              ))}
            </div>
          </Field>
          <Field label={`Số lượng (${item?.unit})`} error={type === 'xuat' && qty > avail ? `Vượt tồn ${num(avail)}` : undefined}><Stepper size="lg" value={qty} onChange={setQty} step={item?.unit === 'kg' ? 50 : 1} unit={item?.unit} state={type === 'xuat' && qty > avail ? 'bad' : undefined} /></Field>
          {type === 'xuat' ? (
            <Field label="Người nhận" required><ChipGroup value={partner} onChange={setPartner} options={PEOPLE.map((x) => ({ value: x, label: x }))} /></Field>
          ) : (
            <Field label="Nhà cung cấp / nguồn"><Input value={supplier} onChange={(e) => setSupplier(e.target.value)} placeholder="vd Vientiane Feed" /></Field>
          )}
          {type === 'xuat' && isTool && <Field label="Hẹn trả ngày"><Input type="date" value={due} onChange={(e) => setDue(e.target.value)} /></Field>}
          {type === 'nhap' && wh === 'TY' && (
            <div className="grid grid-cols-2 gap-3">
              <Field label="Số lô" required><Input value={lotNo} onChange={(e) => setLotNo(e.target.value)} /></Field>
              <Field label="Hạn dùng" required><Input type="date" value={expiry} onChange={(e) => setExpiry(e.target.value)} /></Field>
            </div>
          )}
          <Field label="Ghi chú"><Input value={note} onChange={(e) => setNote(e.target.value)} placeholder="Mục đích, nơi dùng…" /></Field>
          <PhotoPicker photos={photos} onChange={setPhotos} label="Ảnh hàng / chứng từ" />
        </>
      )}
    </Page>
  );
}

export function TxnList() {
  const s = useApp();
  const [tab, setTab] = useState<'all' | 'nhap' | 'xuat' | 'pending'>('all');
  const rows = s.txns.filter((t) => tab === 'all' || (tab === 'pending' ? t.status === 'cho_xac_nhan' : t.type === tab));
  return (
    <Page title="Phiếu nhập / xuất" back id="G04" actions={<Link to="/warehouse/txn/new"><Button size="sm" variant="secondary" icon={Plus}>Lập phiếu</Button></Link>}>
      <Tabs value={tab} onChange={setTab} tabs={[{ value: 'all', label: 'Tất cả' }, { value: 'nhap', label: 'Nhập' }, { value: 'xuat', label: 'Xuất' }, { value: 'pending', label: 'Chờ xác nhận', count: s.txns.filter((t) => t.status === 'cho_xac_nhan').length }]} />
      <ListCard>
        {rows.map((t) => {
          const it = s.items.find((i) => i.id === t.lines[0].itemId);
          return <ListItem key={t.id} to={`/warehouse/txn/${t.id}`} leading={it ? <ItemThumb item={it} size={40} /> : undefined} title={`${t.type === 'nhap' ? '+' : '−'}${num(t.lines[0].qty)} ${it?.unit} ${it?.name ?? ''}`} subtitle={`${fmtDM(t.date)} ${t.time ?? ''} · ${t.partner}${t.machine ? ` · ${t.machine}` : ''}${t.target ? ` · ${t.target}` : ''}`} right={<StatusBadge status={t.status} />} />;
        })}
      </ListCard>
    </Page>
  );
}

export function TxnDetail() {
  const { id } = useParams();
  const s = useApp();
  const t = s.txns.find((x) => x.id === id);
  const [sheet, setSheet] = useState<'confirm' | 'reject' | null>(null);
  if (!t) return <Page title="Không tìm thấy phiếu" back><EmptyState icon={Package} title="Phiếu không tồn tại" /></Page>;
  const me = s.viewAsId ?? s.userId;
  const canConfirm = t.status === 'cho_xac_nhan' && (t.receiverId === me || (t.type === 'nhap' && canDo(s.perms[me ?? ''], 'warehouse', 'confirm')));
  const decide = (ok: boolean, reason?: string) => void s.run('stock.confirm', { id: t.id, ok, reason }, { toast: ok ? 'Đã xác nhận · tồn kho cập nhật ✓' : 'Đã từ chối phiếu', kind: ok ? 'success' : 'info' });
  return (
    <Page title={t.type === 'nhap' ? 'Phiếu nhập' : 'Phiếu xuất'} subtitle={t.id} back id={t.type === 'nhap' ? 'G04' : 'G05'} bar={canConfirm ? (
      <>
        <Button variant="outline" size="lg" className="flex-1" onClick={() => setSheet('reject')}>Từ chối</Button>
        <Button size="lg" className="flex-[2]" icon={Check} onClick={() => setSheet('confirm')}>XÁC NHẬN ĐÃ NHẬN</Button>
      </>
    ) : undefined}>
      <Card className="px-4">
        <dl className="divide-y divide-line">
          <KV k="Trạng thái" v={<StatusBadge status={t.status} />} />
          <KV k="Kho" v={WH[t.wh].name} />
          <KV k="Thời gian" v={`${fmtDate(t.date)} ${t.time ?? ''}`} />
          {t.lines.map((l) => { const it = s.items.find((i) => i.id === l.itemId); return <KV key={l.itemId} k={it?.name} v={`${num(l.qty)} ${it?.unit}${l.lotNo ? ` · lô ${l.lotNo}` : ''}`} />; })}
          <KV k={t.type === 'nhap' ? 'Nguồn' : 'Người nhận'} v={t.partner} />
          {t.machine && <KV k="Cho máy" v={t.machine} />}
          {t.target && <KV k="Ghi chú" v={t.target} />}
          <KV k="Người lập" v={userName(t.createdBy)} />
        </dl>
      </Card>
      {t.photos.length > 0 && <PhotoStrip urls={t.photos} at={`${t.date}T${t.time ?? '00:00'}`} size={96} />}
      <ConfirmSheet open={!!sheet} mode={sheet ?? 'confirm'} title={sheet === 'reject' ? 'Từ chối nhận hàng' : 'Xác nhận đã nhận đủ?'} onClose={() => setSheet(null)} onConfirm={(r) => decide(sheet === 'confirm', r)} />
    </Page>
  );
}

// ===================== G10 — Xăng dầu (kho máy móc) =====================
export function FuelScreen() {
  const s = useApp();
  const p = usePerms();
  const [sheet, setSheet] = useState<'nhap' | 'xuat' | 'do' | null>(null);
  const [itemId, setItemId] = useState('MM-DO');
  const [liters, setLiters] = useState(200);
  const [machine, setMachine] = useState<string | null>(null);
  const [person, setPerson] = useState<string | null>(null);
  const [supplier, setSupplier] = useState('Xe bồn Petro Lao');
  const [method, setMethod] = useState<'que_do' | 'nhap_lit'>('que_do');
  const [cms, setCms] = useState<Record<string, number>>({});
  const [photos, setPhotos] = useState<Photo[]>([]);
  const [barem, setBarem] = useState(false);
  const fuels = s.items.filter((i) => i.kind === 'nhien_lieu' || i.id === 'MM-NHOT');
  const item = s.items.find((i) => i.id === itemId)!;
  const book = stockOf(item);
  const tanks = tanksOf(itemId);
  const lastCount = s.fuelCounts.filter((c) => c.itemId === itemId).sort((a, b) => (a.date < b.date ? 1 : -1))[0];
  const cmOf = (t: FuelTank) => cms[t.id] ?? lastCount?.readings?.find((r) => r.tankId === t.id)?.cm ?? (tanks.length === 1 ? lastCount?.cm : undefined) ?? 0;
  const measured = method === 'que_do' ? sum(tanks, (t) => baremLiters(cmOf(t), t)) : liters;
  const canTanks = canDo(p, 'warehouse', 'edit') || canDo(p, 'admin', 'edit');
  const diff = measured - book;
  const canWrite = canDo(p, 'warehouse', 'create');
  const open = (k: 'nhap' | 'xuat' | 'do') => { setSheet(k); setPhotos([]); setLiters(k === 'do' ? book : k === 'nhap' ? 1000 : 100); setMachine(null); setPerson(null); setMethod(tanksOf(itemId).length ? 'que_do' : 'nhap_lit'); setCms({}); };
  const save = () => {
    const done = (r: Record<string, unknown> | null) => r && setSheet(null);
    if (sheet === 'nhap' || sheet === 'xuat') {
      void s.run('stock.fuel', { kind: sheet, itemId, liters, supplier: sheet === 'nhap' ? supplier : undefined, person: sheet === 'xuat' ? person ?? undefined : undefined, machine: sheet === 'xuat' ? machine ?? undefined : undefined, photos: photoUrls(photos) },
        { toast: sheet === 'nhap' ? `Đã nhập ${num(liters)} L ${item.name} ✓` : `Đã xuất ${num(liters)} L cho ${machine} ✓` }).then(done);
    } else if (sheet === 'do') {
      void s.run('stock.fuelCount', { itemId, method, readings: method === 'que_do' ? tanks.map((t) => ({ tankId: t.id, cm: cmOf(t) })) : undefined, liters: method === 'nhap_lit' ? liters : undefined, photos: photoUrls(photos) },
        { toast: (r) => `Đã kiểm kê ${item.name}: ${num(r.measured as number)} L (chênh ${signed(r.diff as number)} L) ✓` }).then(done);
    }
  };
  const history = [
    ...s.txns.filter((t) => t.wh === 'MM' && fuels.some((f) => f.id === t.lines[0].itemId)).map((t) => ({ key: t.id, date: t.date, time: t.time ?? '', icon: t.type === 'nhap' ? ArrowDownToLine : ArrowUpFromLine, color: t.type === 'nhap' ? '#16A34A' : '#475569', title: `${t.type === 'nhap' ? 'Nhập' : 'Xuất'} ${num(t.lines[0].qty)} L ${s.items.find((i) => i.id === t.lines[0].itemId)?.name}`, sub: t.type === 'xuat' ? `${t.machine ?? ''} · ${t.partner}` : t.partner, to: `/warehouse/txn/${t.id}` })),
    ...s.fuelCounts.map((c) => ({ key: c.id, date: c.date, time: '', icon: Ruler, color: '#2563EB', title: `Kiểm kê ${s.items.find((i) => i.id === c.itemId)?.name}: ${num(c.liters)} L`, sub: `${c.readings ? `Que ${c.readings.map((r) => `${dec(r.cm, 1)}`).join(' + ')} cm · ` : c.cm ? `Que ${dec(c.cm, 1)} cm · ` : ''}Sổ ${num(c.book)} L · chênh ${signed(c.liters - c.book)} L · ${userName(c.by)}`, to: undefined as string | undefined })),
  ].sort((a, b) => (a.date + a.time < b.date + b.time ? 1 : -1));
  return (
    <Page title="Xăng dầu" subtitle="Kho vật dụng máy móc" back id="G10" bar={canWrite ? (
      <>
        <Button size="lg" variant="outline" className="flex-1 px-2" onClick={() => open('nhap')}>Nhập</Button>
        <Button size="lg" variant="outline" className="flex-1 px-2" onClick={() => open('xuat')}>Xuất</Button>
        <Button size="lg" className="flex-[1.5] px-2" icon={Ruler} onClick={() => open('do')}>Đo mức</Button>
      </>
    ) : undefined}>
      <ChipGroup value={itemId} onChange={setItemId} options={fuels.map((f) => ({ value: f.id, label: f.name }))} />
      <Card className="p-4">
        <div className="flex items-center gap-4">
          {tanks.length > 0 && (
            <div className="flex shrink-0 gap-1.5" aria-hidden>
              {tanks.slice(0, 3).map((t) => (
                <div key={t.id} className="relative h-28 w-16 overflow-hidden rounded-[12px] border-2 border-slate-400 bg-surface-2" title={t.name}>
                  <div className="absolute inset-x-0 bottom-0 bg-amber-500/80" style={{ height: `${Math.min(100, (baremLiters(cmOf(t), t) / t.capacityL) * 100)}%` }} />
                </div>
              ))}
            </div>
          )}
          <div className="flex-1">
            <p className="text-caption text-muted">{item.name} · {item.location}</p>
            <div className="mt-1 grid grid-cols-2 gap-3">
              <Stat label="Tồn sổ sách" value={`${num(book)} L`} tone={book < item.minStock ? 'bad' : undefined} />
              {(() => { const last = s.fuelCounts.filter((c) => c.itemId === itemId).sort((a, b) => (a.date < b.date ? 1 : -1))[0]; return <Stat label={`Đo gần nhất${last ? ` ${fmtDM(last.date)}` : ''}`} value={last ? `${num(last.liters)} L` : '—'} sub={last ? `chênh ${signed(last.liters - last.book)} L` : undefined} />; })()}
            </div>
            {item.minStock > 0 && <p className="mt-1 text-caption text-muted">Ngưỡng tối thiểu {num(item.minStock)} L</p>}
          </div>
        </div>
      </Card>
      <Callout tone="info" icon={Cylinder}>Kiểm kê dầu: <b>đo que</b> ở bồn (cm → lít theo barem) hoặc <b>nhập mức lít</b> (phuy, can) + chụp ảnh. Nên đo cuối mỗi ngày.</Callout>
      <Section title="Lịch sử" icon={History} count={history.length}>
        <ListCard>{history.map((h) => <ListItem key={h.key} icon={h.icon} iconColor={h.color} title={h.title} subtitle={`${fmtDM(h.date)} ${h.time} · ${h.sub}`} to={h.to} />)}</ListCard>
      </Section>
      <div className="flex flex-wrap gap-2">
        {tanks.length > 0 && <Button variant="ghost" onClick={() => setBarem(!barem)}>{barem ? 'Ẩn' : 'Xem'} bảng barem ({tanks.length} bồn)</Button>}
        {canTanks && <Link to="/warehouse/tanks"><Button variant="outline" icon={Pencil}>Sửa bồn & barem</Button></Link>}
      </div>
      {barem && tanks.map((t) => (
        <Card key={t.id} className="p-4">
          <p className="mb-2 font-semibold">{t.name} · {num(t.capacityL)} L {t.barem?.length ? <Badge tone="brand">barem nhập tay</Badge> : <Badge>tính theo Ø{t.diameterCm} cm</Badge>}</p>
          <div className="grid grid-cols-3 gap-x-4 text-[14px] sm:grid-cols-4">{baremTable(10, t).map((r) => <div key={r.cm} className="num flex justify-between border-b border-line py-1"><span className="text-muted">{dec(r.cm, 1)} cm</span><b>{num(r.liters)} L</b></div>)}</div>
        </Card>
      ))}

      <Sheet open={!!sheet} onClose={() => setSheet(null)} title={sheet === 'nhap' ? `Nhập ${item.name}` : sheet === 'xuat' ? `Xuất ${item.name}` : `Kiểm kê ${item.name}`} footer={<Button block size="lg" disabled={sheet === 'xuat' && (!machine || !person || liters > book)} onClick={save}>LƯU</Button>}>
        <div className="space-y-4 pt-2">
          {sheet === 'nhap' && (
            <>
              <Field label="Số lít nhập"><Stepper size="lg" value={liters} onChange={setLiters} step={50} unit="L" /></Field>
              <Field label="Nhà cung cấp"><Input value={supplier} onChange={(e) => setSupplier(e.target.value)} /></Field>
              <PhotoPicker photos={photos} onChange={setPhotos} label="Ảnh hoá đơn / đồng hồ" />
            </>
          )}
          {sheet === 'xuat' && (
            <>
              <Field label="Cho máy nào" required><PeoplePicker single value={machine ? [machine] : []} onChange={(v) => setMachine(v[0] ?? null)} options={FUEL_MACHINES} placeholder="Máy khác: gõ tên rồi bấm Thêm" /></Field>
              <Field label="Số lít" error={liters > book ? `Vượt tồn ${num(book)} L` : undefined}><Stepper size="lg" value={liters} onChange={setLiters} step={10} unit="L" state={liters > book ? 'bad' : undefined} /></Field>
              <Field label="Người nhận" required><PeoplePicker single value={person ? [person] : []} onChange={(v) => setPerson(v[0] ?? null)} options={[...new Set(['Chiến', 'Tùng', 'A Pư', ...STAFF])]} /></Field>
              <PhotoPicker photos={photos} onChange={setPhotos} label="Ảnh đồng hồ bơm / máy" />
            </>
          )}
          {sheet === 'do' && (
            <>
              {tanks.length > 0 && <Segmented value={method} onChange={setMethod} options={[{ value: 'que_do', label: 'Đo que (bồn)' }, { value: 'nhap_lit', label: 'Nhập mức lít' }]} />}
              {method === 'que_do' && tanks.length ? (
                tanks.map((t) => (
                  <Field key={t.id} label={`Que đo · ${t.name}`} hint={`${num(t.capacityL)} L · ${t.barem?.length ? 'theo bảng barem' : `bồn trụ nằm Ø${t.diameterCm} cm`} → ${num(baremLiters(cmOf(t), t))} L`}>
                    <Stepper size="lg" value={cmOf(t)} onChange={(v) => setCms({ ...cms, [t.id]: v })} step={0.5} decimals={1} unit="cm" label={`Que đo ${t.name}`} max={t.barem?.length ? undefined : t.diameterCm} />
                  </Field>
                ))
              ) : (
                <Field label="Mức thực tế"><Stepper size="lg" value={liters} onChange={setLiters} step={5} unit="L" /></Field>
              )}
              <Card className={cn('grid grid-cols-3 divide-x divide-line', Math.abs(diff) / Math.max(item.outQty, 1) > 0.015 ? 'border-red-300' : 'border-green-300')}>
                <Stat className="p-3" label="Thực tế" value={`${num(measured)} L`} />
                <Stat className="p-3" label="Sổ sách" value={`${num(book)} L`} />
                <Stat className="p-3" label="Chênh" value={`${signed(diff)} L`} tone={Math.abs(diff) / Math.max(item.outQty, 1) > 0.015 ? 'bad' : 'ok'} />
              </Card>
              <p className="text-caption text-muted">Lưu sẽ điều chỉnh sổ theo số đo thực tế (ghi hao hụt nếu thiếu).</p>
              <PhotoPicker photos={photos} onChange={setPhotos} label="Ảnh que đo / mức dầu" />
            </>
          )}
        </div>
      </Sheet>
    </Page>
  );
}

// ===================== G06 — Kiểm kê kho =====================
type CountEntry = { mode: 'ok' } | { mode: 'count'; text: string };
const parseQty = (t: string) => { const n = Number(t.replace(/\s/g, '').replace(',', '.')); return t.trim() !== '' && Number.isFinite(n) && n >= 0 ? n : null; };

export function StockCount() {
  const s = useApp();
  const navigate = useNavigate();
  const [params] = useSearchParams();
  const [wh, setWh] = useState<WhCode>((params.get('wh') as WhCode) || 'TA');
  const items = s.items.filter((i) => i.wh === wh && i.kind !== 'nhien_lieu');
  const [entries, setEntries] = useState<Record<string, CountEntry>>({});
  const [photos, setPhotos] = useState<Record<string, Photo[]>>({});
  const [notes, setNotes] = useState<Record<string, string>>({});
  const [overview, setOverview] = useState<Photo[]>([]);
  const [filter, setFilter] = useState<'all' | 'todo' | 'diff'>('all');
  const [q, setQ] = useState('');
  const [confirm, setConfirm] = useState(false);
  const actualOf = (i: Item): number | null => {
    const e = entries[i.id];
    if (!e) return null;
    return e.mode === 'ok' ? stockOf(i) : parseQty(e.text);
  };
  const counted = items.filter((i) => actualOf(i) != null);
  const diffs = counted.filter((i) => Math.abs(actualOf(i)! - stockOf(i)) > 1e-9);
  const todo = items.length - counted.length;
  const set = (id: string, e: CountEntry | null) => setEntries((x) => { const n = { ...x }; if (e) n[id] = e; else delete n[id]; return n; });
  const finish = () => {
    const lines = counted.map((i) => ({ itemId: i.id, actual: actualOf(i)!, photos: photoUrls(photos[i.id] ?? []), note: notes[i.id] || undefined }));
    void s.run('stock.count', { wh, lines, overview: photoUrls(overview) }, { toast: `Đã gửi biên bản kiểm kê ${WH[wh].name} (${lines.length} mặt hàng) ✓` }).then((r) => r && navigate('/warehouse/report'));
  };
  const shown = items.filter((i) => (!q || i.name.toLowerCase().includes(q.toLowerCase())) && (filter === 'all' || (filter === 'todo' ? actualOf(i) == null : diffs.includes(i))));
  const switchWh = (v: WhCode) => { setWh(v); setEntries({}); setPhotos({}); setNotes({}); setFilter('all'); };
  return (
    <Page title={`Kiểm kê · ${WH[wh].short}`} subtitle={`${fmtDate(TODAY)} · ${userName(s.viewAsId ?? s.userId ?? undefined)}`} back id="G06" bar={
      <Button size="lg" block icon={Send} disabled={!counted.length} onClick={() => (todo ? setConfirm(true) : finish())}>
        {counted.length ? `GỬI BIÊN BẢN · ${counted.length}/${items.length}` : 'CHƯA KIỂM MẶT HÀNG NÀO'}
      </Button>
    }>
      <ChipGroup scroll value={wh} onChange={switchWh} options={WAREHOUSES.map((w) => ({ value: w.code, label: w.short, icon: WH_ICON[w.code] }))} />
      {wh === 'MM' && <Callout tone="info" icon={Fuel} action={<Link to="/warehouse/fuel"><Button size="sm">Đo mức dầu</Button></Link>}>Xăng dầu kiểm kê bằng đo mức ở màn Xăng dầu.</Callout>}
      {!items.length ? <Card><EmptyState icon={Package} title="Kho chưa có mặt hàng" /></Card> : (
        <>
          <Card className="space-y-3 p-4">
            <div className="grid grid-cols-3 gap-2 text-center">
              <div className="rounded-[12px] bg-surface-2 p-2"><p className="num text-[22px] font-extrabold">{counted.length}/{items.length}</p><p className="text-caption text-muted">đã kiểm</p></div>
              <div className="rounded-[12px] bg-green-50 p-2 dark:bg-green-500/10"><p className="num text-[22px] font-extrabold text-success">{counted.length - diffs.length}</p><p className="text-caption text-muted">khớp sổ</p></div>
              <div className={cn('rounded-[12px] p-2', diffs.length ? 'bg-amber-50 dark:bg-amber-500/10' : 'bg-surface-2')}><p className={cn('num text-[22px] font-extrabold', diffs.length && 'text-amber-600')}>{diffs.length}</p><p className="text-caption text-muted">lệch</p></div>
            </div>
            <Progress value={counted.length / items.length} height={8} />
            <p className="text-caption text-muted">Đếm thực tế từng mặt hàng. Đúng bằng sổ thì bấm <b className="text-success">Khớp sổ sách</b>; khác thì bấm <b>Nhập số đếm</b>. Gửi biên bản sẽ điều chỉnh tồn theo số đếm.</p>
          </Card>
          <div className="flex flex-wrap items-center gap-2">
            <ChipGroup value={filter} onChange={setFilter} options={[{ value: 'all', label: 'Tất cả', count: items.length }, { value: 'todo', label: 'Chưa kiểm', count: todo }, { value: 'diff', label: 'Lệch', count: diffs.length }]} />
            {items.length > 8 && <Input prefixIcon={Search} placeholder="Tìm mặt hàng…" value={q} onChange={(e) => setQ(e.target.value)} className="min-w-[180px] flex-1" />}
          </div>
          <div className="space-y-2.5">
            {shown.map((i) => {
              const book = stockOf(i);
              const e = entries[i.id];
              const a = actualOf(i);
              const d = a == null ? 0 : a - book;
              const diff = a != null && Math.abs(d) > 1e-9;
              return (
                <Card key={i.id} className={cn('space-y-3 p-3.5', e?.mode === 'ok' && 'border-green-300 dark:border-green-500/40', diff && 'border-amber-300 dark:border-amber-500/40')}>
                  <div className="flex items-center gap-3">
                    <ItemThumb item={i} size={44} />
                    <div className="min-w-0 flex-1">
                      <p className="truncate font-bold">{i.name}</p>
                      <p className="num text-[14px] text-muted">Sổ sách <b className="text-[16px] text-ink">{num(book, 1)}</b> {i.unit}{i.location ? ` · ${i.location}` : ''}</p>
                    </div>
                    {e && <button type="button" onClick={() => set(i.id, null)} className="min-h-11 rounded-lg px-2 text-[14px] font-semibold text-muted hover:bg-surface-2">Làm lại</button>}
                  </div>
                  {!e && (
                    <div className="grid grid-cols-2 gap-2">
                      <button type="button" onClick={() => set(i.id, { mode: 'ok' })} className="flex min-h-12 items-center justify-center gap-2 rounded-[12px] border-2 border-green-600 bg-green-50 px-2 text-[15px] font-bold text-green-800 active:scale-[0.98] dark:bg-green-500/10 dark:text-green-300">
                        <CircleCheck className="size-5 shrink-0" /> Khớp sổ sách
                      </button>
                      <button type="button" onClick={() => set(i.id, { mode: 'count', text: '' })} className="flex min-h-12 items-center justify-center gap-2 rounded-[12px] border-2 border-line bg-surface px-2 text-[15px] font-bold text-ink active:scale-[0.98]">
                        <Pencil className="size-5 shrink-0" /> Nhập số đếm
                      </button>
                    </div>
                  )}
                  {e?.mode === 'ok' && (
                    <p className="flex items-center gap-2 rounded-[10px] bg-green-50 px-3 py-2.5 font-semibold text-green-800 dark:bg-green-500/10 dark:text-green-300"><CircleCheck className="size-5" /> Đã kiểm: khớp sổ sách ({num(book, 1)} {i.unit})</p>
                  )}
                  {e?.mode === 'count' && (
                    <>
                      <div className="flex items-center gap-2">
                        <Input autoFocus inputMode="decimal" aria-label={`Số đếm thực tế ${i.name}`} placeholder="Số đếm thực tế" value={e.text} suffix={i.unit} onChange={(ev) => set(i.id, { mode: 'count', text: ev.target.value.replace(/[^\d.,]/g, '') })} className="flex-1" />
                        <span className={cn('num min-w-[92px] rounded-[10px] px-2 py-2 text-center text-[14px] font-bold', a == null ? 'bg-surface-2 text-muted' : diff ? 'bg-amber-100 text-amber-800 dark:bg-amber-500/15 dark:text-amber-300' : 'bg-green-100 text-green-800 dark:bg-green-500/15 dark:text-green-300')}>
                          {a == null ? 'chưa nhập' : diff ? `${d > 0 ? 'Thừa +' : 'Thiếu −'}${num(Math.abs(d), 1)}` : 'Bằng sổ'}
                        </span>
                      </div>
                      {diff && (
                        <>
                          <Input placeholder="Lý do chênh lệch (vd ướt mốc, hao hụt…)" value={notes[i.id] ?? ''} onChange={(ev) => setNotes({ ...notes, [i.id]: ev.target.value })} aria-label={`Lý do lệch ${i.name}`} />
                          <PhotoPicker photos={photos[i.id] ?? []} onChange={(ph) => setPhotos({ ...photos, [i.id]: ph })} label="Ảnh mặt hàng lệch" max={3} />
                        </>
                      )}
                    </>
                  )}
                </Card>
              );
            })}
            {!shown.length && <Card><EmptyState icon={Check} title={filter === 'todo' ? 'Đã kiểm hết' : 'Không có mặt hàng'} /></Card>}
          </div>
          <Card className="p-4"><PhotoPicker photos={overview} onChange={setOverview} label="Ảnh tổng quan kho" /></Card>
        </>
      )}
      <ConfirmSheet open={confirm} onClose={() => setConfirm(false)} mode="confirm" title={`Còn ${todo} mặt hàng chưa kiểm`} confirmLabel="Gửi phần đã kiểm" onConfirm={() => { setConfirm(false); finish(); }}>
        <p className="text-ink-2">Biên bản chỉ gồm {counted.length} mặt hàng đã kiểm; mặt hàng chưa kiểm giữ nguyên tồn sổ sách.</p>
      </ConfirmSheet>
    </Page>
  );
}

// ===================== G07 — Báo cáo kho =====================
export function WarehouseReport() {
  const s = useApp();
  const [tab, setTab] = useState<'kk' | 'nxt'>('kk');
  const [wh, setWh] = useState<WhCode>('TA');
  const [ci, setCi] = useState(0);
  const demo = s.counts[Math.min(ci, s.counts.length - 1)];
  const diffs = demo ? demo.lines.filter((l) => l.actual !== l.book) : [];
  const value = sum(diffs, (l) => (l.actual - l.book) * (s.items.find((i) => i.id === l.itemId)?.price ?? 0));
  return (
    <Page title="Báo cáo kho" back id="G07" actions={<Link to={tab === 'kk' ? '/reports/view/bien_ban_kiem_ke' : '/reports/view/nxt_kho'}><Button size="sm" variant="secondary" icon={FileDown}>Xuất PDF</Button></Link>}>
      <Tabs value={tab} onChange={setTab} tabs={[{ value: 'kk', label: 'Biên bản kiểm kê' }, { value: 'nxt', label: 'Nhập – xuất – tồn' }]} />
      {tab === 'kk' && !demo ? (
        <Card><EmptyState icon={ClipboardCheck} title="Chưa có biên bản kiểm kê" text="Kiểm kê xong sẽ hiện biên bản ở đây." action={<Link to="/warehouse/count"><Button icon={ClipboardCheck}>Kiểm kê</Button></Link>} /></Card>
      ) : tab === 'kk' && demo ? (
        <>
          {s.counts.length > 1 && <ChipGroup scroll value={String(ci)} onChange={(v) => setCi(Number(v))} options={s.counts.map((c, i) => ({ value: String(i), label: `${WH[c.wh].short} ${fmtDM(c.date)}` }))} />}
          <Card className="p-4">
            <p className="text-h2">{WH[demo.wh].name} · {demo.id}</p>
            <p className="text-[14px] text-muted">{fmtDate(demo.date)} · người kiểm {userName(demo.by)}</p>
            <div className="mt-3 grid grid-cols-3 gap-2"><Stat label="Mặt hàng" value={demo.lines.length} /><Stat label="Chênh lệch" value={diffs.length} tone={diffs.length ? 'warn' : 'ok'} /><Stat label="Giá trị lệch" value={lakShort(value)} tone={value < 0 ? 'bad' : undefined} /></div>
          </Card>
          {diffs.length > 0 && <DataTable rows={diffs} rowKey={(l) => l.itemId} columns={[{ key: 'n', label: 'Mặt hàng', render: (l) => s.items.find((i) => i.id === l.itemId)?.name }, { key: 'b', label: 'Sổ sách', render: (l) => num(l.book, 1), align: 'right' }, { key: 'a', label: 'Thực tế', render: (l) => num(l.actual, 1), align: 'right' }, { key: 'd', label: 'Δ', render: (l) => <b className="text-amber-600">{num(l.actual - l.book, 1)}</b>, align: 'right' }, { key: 'g', label: 'Ghi chú', render: (l) => l.note ?? '—' }]} />}
          <Section title="Ảnh kiểm kê" icon={ImageIcon}><PhotoStrip urls={[...demo.overviewPhotos, ...demo.lines.flatMap((l) => l.photos)]} at={demo.date} size={96} /></Section>
        </>
      ) : (
        <>
          <ChipGroup scroll value={wh} onChange={setWh} options={WAREHOUSES.map((w) => ({ value: w.code, label: w.short }))} />
          <DataTable rows={s.items.filter((i) => i.wh === wh)} rowKey={(i) => i.id} empty={<EmptyState icon={Package} title="Kho chưa có hàng" />} columns={[
            { key: 'n', label: 'Mặt hàng', render: (i) => <b>{i.name}</b> },
            { key: 'o', label: 'Đầu kỳ', render: (i) => num(i.opening, 1), align: 'right' },
            { key: 'i', label: 'Nhập', render: (i) => num(i.inQty, 1), align: 'right' },
            { key: 'x', label: 'Xuất', render: (i) => num(i.outQty, 1), align: 'right' },
            { key: 'c', label: 'Cuối kỳ', render: (i) => <b>{num(stockOf(i), 1)} {i.unit}</b>, align: 'right' },
          ]} />
        </>
      )}
    </Page>
  );
}

// ===================== G08 — Thuốc & hạn dùng =====================
/** Sửa số lô / hạn dùng (gõ nhầm khi nhập, hoặc nhà cung cấp đổi tem). */
function LotSheet({ lot, unit, name, onClose }: { lot: StockLot; unit: string; name: string; onClose: () => void }) {
  const s = useApp();
  const [lotNo, setLotNo] = useState(lot.lotNo);
  const [expiry, setExpiry] = useState(lot.expiry);
  return (
    <Sheet open onClose={onClose} title={`Sửa lô · ${name}`} footer={<Button block size="lg" disabled={!lotNo.trim() || !expiry} onClick={() => void s.run('stock.lotEdit', { id: lot.id, lotNo: lotNo.trim(), expiry }, { toast: 'Đã lưu số lô & hạn dùng ✓' }).then((r) => r && onClose())}>LƯU</Button>}>
      <div className="space-y-3 pt-2">
        <Field label="Số lô" required><Input value={lotNo} onChange={(e) => setLotNo(e.target.value)} /></Field>
        <Field label="Hạn dùng" required><Input type="date" value={expiry} onChange={(e) => setExpiry(e.target.value)} /></Field>
        <p className="text-caption text-muted">Còn {num(lot.qty, 1)} {unit} trong lô này. Số lượng thay đổi qua phiếu xuất / kiểm kê.</p>
      </div>
    </Sheet>
  );
}

export function Lots() {
  const s = useApp();
  const p = usePerms();
  const [lotEdit, setLotEdit] = useState<StockLot | null>(null);
  const canEditLot = canDo(p, 'warehouse', 'create') || canDo(p, 'vet', 'create');
  const lots = s.lots.filter((l) => l.qty > 0).sort((a, b) => (a.expiry < b.expiry ? -1 : 1));
  return (
    <Page title="Thuốc & hạn dùng" subtitle="Hết hạn trước — dùng trước" back id="G08">
      {lots.length ? <ListCard>{lots.map((l) => { const it = s.items.find((i) => i.id === l.itemId); return <ListItem key={l.id} onClick={canEditLot ? () => setLotEdit(l) : undefined} to={canEditLot ? undefined : `/warehouse/item/${l.itemId}`} icon={CalendarClock} iconColor={lotStatus(l) === 'het_han' ? '#DC2626' : lotStatus(l) === 'sap_het' ? '#D97706' : '#16A34A'} title={it?.name ?? ''} subtitle={`Lô ${l.lotNo} · HSD ${fmtDate(l.expiry)} · còn ${l.qty} ${it?.unit}`} right={<span className="flex items-center gap-2"><LotBadge days={lotDays(l)} />{canEditLot && <Pencil className="size-4 text-muted" />}</span>} />; })}</ListCard> : <Card><EmptyState icon={Syringe} title="Kho thú y chưa có thuốc" action={<Link to="/warehouse/TY"><Button icon={Plus}>Thêm thuốc</Button></Link>} /></Card>}
      {lotEdit && <LotSheet lot={lotEdit} unit={s.items.find((i) => i.id === lotEdit.itemId)?.unit ?? ''} name={s.items.find((i) => i.id === lotEdit.itemId)?.name ?? ''} onClose={() => setLotEdit(null)} />}
    </Page>
  );
}

// ===================== G09 — Mượn / trả & người giữ máy =====================
export function Loans() {
  const s = useApp();
  const p = usePerms();
  const [tab, setTab] = useState<'open' | 'may' | 'history'>('open');
  const [ret, setRet] = useState<string | null>(null);
  const [cond, setCond] = useState<'tot' | 'hong_nhe' | 'hong' | 'mat'>('tot');
  const open = s.loans.filter((l) => !l.returnDate);
  const COND = { tot: 'Tốt', hong_nhe: 'Hỏng nhẹ', hong: 'Hỏng', mat: 'Mất' };
  const machines = s.items.filter((i) => i.kind === 'tai_san');
  return (
    <Page title="Mượn / trả dụng cụ" back id="G09" actions={canDo(p, 'warehouse', 'create') ? <Link to="/warehouse/txn/new?type=xuat&wh=NN"><Button size="sm" variant="secondary" icon={Plus}>Cho mượn</Button></Link> : undefined}>
      <Tabs value={tab} onChange={setTab} tabs={[{ value: 'open', label: 'Đang mượn', count: open.length }, { value: 'may', label: 'Người giữ máy', count: machines.length }, { value: 'history', label: 'Đã trả' }]} />
      {tab === 'may' ? (
        <ListCard>{machines.map((m) => <ListItem key={m.id} to={`/warehouse/item/${m.id}`} leading={<ItemThumb item={m} size={44} />} title={m.name} subtitle={`Đang giữ: ${m.holder}`} />)}</ListCard>
      ) : (
        <div className="space-y-2.5">
          {(tab === 'open' ? open : s.loans.filter((l) => l.returnDate)).map((l) => {
            const it = s.items.find((i) => i.id === l.itemId);
            const late = !l.returnDate && l.dueDate < TODAY_ISO;
            return (
              <Card key={l.id} className={cn('flex items-center gap-3 p-3.5', late && 'border-red-300')}>
                {it && <ItemThumb item={it} size={44} />}
                <div className="min-w-0 flex-1">
                  <p className="font-semibold">{it?.name} × {l.qty}</p>
                  <p className="text-[14px] text-muted">Người giữ: <b className="text-ink-2">{l.holder}</b> · hẹn trả <span className={late ? 'font-bold text-danger' : ''}>{fmtDM(l.dueDate)}</span></p>
                  {l.returnDate && <p className="text-[14px] text-success">Đã trả {fmtDM(l.returnDate)} · {COND[l.returnCondition!]}</p>}
                </div>
                {!l.returnDate && canDo(p, 'warehouse', 'create') && <Button size="sm" onClick={() => setRet(l.id)}>Ghi trả</Button>}
              </Card>
            );
          })}
        </div>
      )}
      <Sheet open={!!ret} onClose={() => setRet(null)} title="Ghi trả dụng cụ" footer={<Button block size="lg" onClick={() => ret && void s.run('stock.returnLoan', { id: ret, cond }, { toast: `Đã ghi trả · ${COND[cond]} ✓` }).then((r) => r && setRet(null))}>LƯU</Button>}>
        <div className="space-y-4 pt-2">
          <Field label="Tình trạng khi trả"><ChipGroup value={cond} onChange={setCond} options={Object.entries(COND).map(([k, v]) => ({ value: k as typeof cond, label: v }))} /></Field>
        </div>
      </Sheet>
    </Page>
  );
}
