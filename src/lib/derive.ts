// Số liệu dẫn xuất & cảnh báo. Mọi dashboard đọc từ đây để các màn luôn khớp nhau.
import { PENS, STAGE, STAGES, type Animal, type Pen } from '@/mock/herd';
import { RATION, ING, type Ration } from '@/mock/feed';
import { ASSETS, deprecInMonth, splitOf, type ProdZone } from '@/mock/finance';
import type { Collections } from '@/domain/model';
import type { Item, StockLot } from '@/mock/warehouse';
import { CAT, type CashEntry, type Expense } from '@/mock/finance';
import type { HarvestLog, Inspection, Plot, PlotCost, Season } from '@/mock/crop';
import { TODAY, TODAY_ISO, daysBetween, signed } from './format';
import { canDo, type PermissionSet } from './permissions';
import { sum } from './utils';

// ===================== Đàn =====================
export const isLive = (a: Animal) => a.status !== 'da_xuat' && a.status !== 'chet';
export const liveAnimals = (animals: Animal[]) => animals.filter(isLive);

export function adgOf(a: Animal): number {
  const d = daysBetween(a.prevWeighDate, a.lastWeighDate) || 30;
  return (a.currentWeight - a.prevWeight) / d;
}
export const isLocked = (a: Animal) => !!a.withdrawalUntil && daysBetween(TODAY, a.withdrawalUntil) >= 0;
export const lockDaysLeft = (a: Animal) => (a.withdrawalUntil ? daysBetween(TODAY, a.withdrawalUntil) : 0);

export interface PenStat {
  pen: Pen;
  count: number;
  byStage: { code: string; count: number }[];
  avgWeight: number;
  locked: number;
  sick: number;
  quarantine: number;
  over: boolean;
}

/** Thống kê theo khu (3 khu). */
export function penStats(animals: Animal[]): PenStat[] {
  const live = liveAnimals(animals);
  return PENS.map((pen) => {
    const xs = live.filter((a) => a.penId === pen.id);
    return {
      pen,
      count: xs.length,
      byStage: pen.stages.map((code) => ({ code, count: xs.filter((a) => a.stage === code).length })),
      avgWeight: xs.length ? sum(xs, (a) => a.currentWeight) / xs.length : 0,
      locked: xs.filter(isLocked).length,
      sick: xs.filter((a) => a.status === 'dieu_tri').length,
      quarantine: xs.filter((a) => a.status === 'cach_ly').length,
      over: xs.length > pen.capacity,
    };
  });
}

export function stageStats(animals: Animal[]) {
  const live = liveAnimals(animals);
  return STAGES.map((st) => {
    const xs = live.filter((a) => a.stage === st.code);
    return { stage: st, count: xs.length, avgWeight: xs.length ? sum(xs, (a) => a.currentWeight) / xs.length : 0 };
  });
}

// ===================== Thức ăn =====================
const kgOf = (ingId: string, qty: number) => (ING[ingId].unit === 'g' ? qty / 1000 : qty);
export const rationKg = (r: Ration) => sum(r.lines, (l) => kgOf(l.ing, l.qty));

/** Tổng lượng từng nguyên liệu cho 1 khu (hoặc 1 nhóm) trong 1 bữa / cả ngày. */
export function feedNeed(animals: Animal[], filter: (a: Animal) => boolean, shift?: 'sang' | 'chieu') {
  const live = liveAnimals(animals).filter(filter);
  const totals: Record<string, number> = {};
  for (const st of STAGES) {
    const n = live.filter((a) => a.stage === st.code).length;
    if (!n) continue;
    for (const l of RATION[st.code].lines) {
      const part = shift ? (shift === 'sang' ? l.sang : 1 - l.sang) : 1;
      totals[l.ing] = (totals[l.ing] ?? 0) + l.qty * n * part;
    }
  }
  return totals;
}

export function feedStatusToday(s: Pick<Collections, 'feedChecks'>) {
  return PENS.map((p) => ({
    pen: p,
    sang: s.feedChecks.find((f) => f.date === TODAY_ISO && f.khuId === p.id && f.shift === 'sang'),
    chieu: s.feedChecks.find((f) => f.date === TODAY_ISO && f.khuId === p.id && f.shift === 'chieu'),
  }));
}

// ===================== Kho =====================
export const stockOf = (i: Item) => i.opening + i.inQty - i.outQty;
export const isLow = (i: Item) => i.minStock > 0 && stockOf(i) < i.minStock;
export const lotDays = (l: StockLot) => daysBetween(TODAY, l.expiry);
export function lotStatus(l: StockLot): 'het_han' | 'sap_het' | 'con_han' {
  const d = lotDays(l);
  return d < 0 ? 'het_han' : d <= 30 ? 'sap_het' : 'con_han';
}

/** Dầu: sổ sách vs lần đo mức gần nhất. */
export function fuelStatus(s: Pick<Collections, 'items' | 'fuelCounts'>, itemId = 'MM-DO') {
  const item = s.items.find((i) => i.id === itemId) ?? { id: itemId, wh: 'MM', name: 'Dầu DO', group: '', unit: 'L', minStock: 0, opening: 0, inQty: 0, outQty: 0, price: 0, location: '', kind: 'nhien_lieu' } as Item;
  const book = stockOf(item);
  const last = s.fuelCounts.filter((c) => c.itemId === itemId).sort((a, b) => (a.date < b.date ? 1 : -1))[0];
  const diff = last ? last.liters - last.book : 0;
  // Ngưỡng ±1,5% tính trên lượng đã xuất trong kỳ (sai số que đo, nhiệt độ).
  const diffPct = last ? Math.abs(diff) / Math.max(item.outQty, 1) : 0;
  return { item, book, last, diff, diffPct, measured: last?.liters ?? book };
}

// ===================== Vùng trồng — kho ảo =====================
export function plotStock(harvests: HarvestLog[], plotId: string) {
  const xs = harvests.filter((h) => h.plotId === plotId);
  return sum(xs, (h) => (h.kind === 'cat' ? h.kg : -h.kg));
}

// ===================== Vùng trồng — mùa vụ, năng suất, kế hoạch thu hoạch =====================
export const latestInspection = (list: Inspection[], plotId: string) =>
  list.filter((i) => i.plotId === plotId).sort((a, b) => b.at.localeCompare(a.at))[0];

/** Lô đang có vấn đề (lần kiểm tra gần nhất báo sâu bệnh / chậm phát triển…). */
export const plotNeedsCare = (i: Inspection | undefined) => !!i && (i.growth === 'cham' || !!i.issues?.length);

export const currentSeason = (seasons: Season[], plotId: string) =>
  seasons.filter((x) => x.plotId === plotId && x.status === 'dang_trong').sort((a, b) => b.startDate.localeCompare(a.startDate))[0];

/** Thống kê một vụ: tổng thu hoạch (phiếu thành phẩm), số lần thu, năng suất / ha, chi phí, giá thành / kg. */
export function seasonStats(season: Season, plot: Plot | undefined, harvests: HarvestLog[], costs: PlotCost[]) {
  const slips = harvests.filter((h) => h.kind === 'cat' && (h.seasonId ? h.seasonId === season.id : h.plotId === season.plotId && h.date >= season.startDate && (!season.endDate || h.date <= season.endDate)));
  const kg = sum(slips, (h) => h.kg);
  const cost = sum(costs.filter((c) => (c.seasonId ? c.seasonId === season.id : c.plotId === season.plotId && c.date >= season.startDate && (!season.endDate || c.date <= season.endDate))), (c) => c.amountLAK);
  const area = plot?.areaHa ?? 0;
  const cutDays = new Set(slips.map((h) => h.date)).size;
  return { slips, kg, cuts: cutDays, tPerHa: area ? kg / 1000 / area : 0, cost, costPerKg: kg ? cost / kg : 0, lastCut: slips.map((h) => h.date).sort().pop() };
}

/** Lô đã đến lúc thu hoạch chưa: cỏ theo chu kỳ cắt (ngày từ lần cắt gần nhất), ngô theo ngày dự kiến của vụ. */
export function plotReadiness(plot: Plot, season: Season | undefined, harvests: HarvestLog[], today = TODAY_ISO): { ready: boolean; daysLeft: number | null; label: string } {
  if (!season) return { ready: false, daysLeft: null, label: plot.crop === 'trong' ? 'Đất trống' : 'Chưa có vụ' };
  if (season.crop === 'co') {
    const last = harvests.filter((h) => h.plotId === plot.id && h.kind === 'cat').map((h) => h.date).sort().pop() ?? season.startDate;
    const cycle = plot.regrowthDays || 45;
    const since = daysBetween(last, today);
    const left = cycle - since;
    return { ready: left <= 0, daysLeft: left, label: left <= 0 ? `Đến lứa cắt (${since} ngày từ lần cắt trước)` : `Còn ${left} ngày đến lứa (${since}/${cycle} ngày)` };
  }
  if (!season.expectedHarvest) return { ready: false, daysLeft: null, label: `Gieo ${daysBetween(season.startDate, today)} ngày · chưa đặt ngày thu dự kiến` };
  const left = daysBetween(today, season.expectedHarvest);
  return { ready: left <= 7, daysLeft: left, label: left <= 0 ? `Đến ngày thu hoạch (${-left} ngày trước)` : `Còn ${left} ngày đến thu hoạch dự kiến` };
}

// ===================== Thu chi =====================
export function cashMonth(cash: CashEntry[], month: string) {
  const xs = cash.filter((c) => c.date.startsWith(month) && c.status !== 'tu_choi');
  const booked = xs.filter((c) => c.status !== 'cho_duyet');
  const thu = sum(booked.filter((c) => c.type === 'thu'), (c) => c.amountLAK);
  const chi = sum(booked.filter((c) => c.type === 'chi'), (c) => c.amountLAK);
  const missing = xs.filter((c) => c.type === 'chi' && c.attachments.length === 0).length;
  const pending = xs.filter((c) => c.status === 'cho_duyet').length;
  return { thu, chi, con: thu - chi, missing, pending, entries: xs };
}

/** Chi phí theo tháng × vùng × hạng mục, tính từ phiếu chi thật (bỏ phiếu chờ duyệt / từ chối). */
export function expensesFromCash(cash: CashEntry[]): Expense[] {
  const map = new Map<string, Expense>();
  for (const c of cash) {
    if (c.type !== 'chi' || c.status === 'cho_duyet' || c.status === 'tu_choi') continue;
    const month = c.date.slice(0, 7);
    const category = CAT[c.category]?.label ?? c.category;
    const k = `${month}|${c.zone}|${category}`;
    const e = map.get(k) ?? { month, zone: c.zone, category, amount: 0 };
    e.amount += c.amountLAK;
    map.set(k, e);
  }
  return [...map.values()];
}
/** 'YYYY-MM' của tháng trước */
export const prevMonth = (m: string) => {
  const [y, mo] = m.split('-').map(Number);
  return mo === 1 ? `${y - 1}-12` : `${y}-${String(mo - 1).padStart(2, '0')}`;
};

// ===================== Cảnh báo =====================
export interface Alert {
  id: string;
  level: 'cao' | 'tb' | 'thap';
  module: 'herd' | 'vet' | 'feed' | 'warehouse' | 'crop';
  group: 'Đàn' | 'Thú y' | 'Thức ăn' | 'Kho' | 'Xăng dầu' | 'Vùng trồng';
  title: string;
  desc: string;
  link: string;
  action: string;
}

export function computeAlerts(s: Pick<Collections, 'animals' | 'vetSchedules' | 'rounds' | 'feedChecks' | 'items' | 'fuelCounts' | 'lots' | 'loans' | 'harvests' | 'fert'>): Alert[] {
  const out: Alert[] = [];
  for (const ps of penStats(s.animals)) {
    if (ps.over) out.push({ id: `over-${ps.pen.id}`, level: 'tb', module: 'herd', group: 'Đàn', title: `${ps.pen.code} vượt sức chứa`, desc: `${ps.count}/${ps.pen.capacity} con`, link: `/herd/pens/${ps.pen.id}`, action: 'Xem khu' });
    if (ps.quarantine) out.push({ id: `cl-${ps.pen.id}`, level: 'cao', module: 'vet', group: 'Thú y', title: `${ps.quarantine} bò đang cách ly ở ${ps.pen.code}`, desc: 'Lô nhập LN-2611 — theo dõi 21 ngày', link: '/vet/round', action: 'Đánh giá' });
  }
  const locked = liveAnimals(s.animals).filter(isLocked);
  if (locked.length) out.push({ id: 'locks', level: 'cao', module: 'vet', group: 'Thú y', title: `${locked.length} bò đang khóa xuất bán`, desc: locked.map((a) => a.earTag).join(', '), link: '/vet/withdrawal', action: 'Xem' });
  for (const v of s.vetSchedules.filter((x) => x.status === 'qua_han'))
    out.push({ id: `vs-${v.id}`, level: 'cao', module: 'vet', group: 'Thú y', title: `Lịch tiêm quá hạn: ${v.disease}`, desc: `${v.heads} con · ${v.stages.map((c) => STAGE[c].short).join(', ')}`, link: '/vet/schedule', action: 'Xem lịch' });
  const roundsToday = new Set(s.rounds.filter((r) => r.date === TODAY_ISO).map((r) => r.khuId));
  const missingRound = PENS.filter((p) => !roundsToday.has(p.id));
  if (missingRound.length) out.push({ id: 'round', level: 'tb', module: 'vet', group: 'Thú y', title: `Chưa đánh giá đàn sáng: ${missingRound.map((p) => p.code).join(', ')}`, desc: 'Thú y đi đánh giá sức khỏe buổi sáng', link: '/vet/round', action: 'Đánh giá' });
  for (const r of s.rounds.filter((x) => x.date === TODAY_ISO))
    for (const f of r.flagged) out.push({ id: `fl-${r.id}-${f.tag}`, level: 'tb', module: 'vet', group: 'Thú y', title: `${f.tag}: ${f.issue}`, desc: `Đánh giá sáng ${PENS.find((p) => p.id === r.khuId)?.code}`, link: `/herd/animals/${f.tag}`, action: 'Hồ sơ' });
  const feed = feedStatusToday(s);
  const noPhoto = feed.filter((f) => !f.sang);
  if (noPhoto.length) out.push({ id: 'feed-sang', level: 'tb', module: 'feed', group: 'Thức ăn', title: `Chưa có ảnh cho ăn sáng: ${noPhoto.map((f) => f.pen.code).join(', ')}`, desc: 'Chiến chụp ảnh lúc cho ăn', link: '/feed/today', action: 'Ghi' });
  for (const i of s.items.filter(isLow))
    out.push({ id: `low-${i.id}`, level: i.kind === 'nhien_lieu' ? 'cao' : 'tb', module: 'warehouse', group: i.kind === 'nhien_lieu' ? 'Xăng dầu' : 'Kho', title: `${i.name} dưới ngưỡng`, desc: `Tồn ${stockOf(i)} / tối thiểu ${i.minStock} ${i.unit}`, link: i.kind === 'nhien_lieu' ? '/warehouse/fuel' : `/warehouse/item/${i.id}`, action: 'Đề nghị mua' });
  const fs = fuelStatus(s);
  if (fs.last && fs.diffPct > 0.015) out.push({ id: 'fuel-diff', level: 'cao', module: 'warehouse', group: 'Xăng dầu', title: `Dầu DO lệch ${signed(fs.diff)} L so với sổ`, desc: `Đo ${fs.last.liters} L / sổ ${fs.last.book} L`, link: '/warehouse/fuel', action: 'Kiểm tra' });
  if (fs.last && daysBetween(fs.last.date, TODAY) >= 1) out.push({ id: 'fuel-dip', level: 'thap', module: 'warehouse', group: 'Xăng dầu', title: 'Chưa đo mức bồn dầu hôm nay', desc: `Lần đo gần nhất ${fs.last.date.slice(8, 10)}/${fs.last.date.slice(5, 7)}`, link: '/warehouse/fuel', action: 'Đo mức' });
  for (const l of s.lots.filter((x) => lotStatus(x) !== 'con_han' && x.qty > 0)) {
    const it = s.items.find((i) => i.id === l.itemId);
    const d = lotDays(l);
    out.push({ id: `lot-${l.id}`, level: d < 0 ? 'cao' : 'tb', module: 'warehouse', group: 'Kho', title: `${it?.name} lô ${l.lotNo} ${d < 0 ? 'đã hết hạn' : `hết hạn ${d} ngày`}`, desc: `Còn ${l.qty} ${it?.unit}`, link: '/warehouse/lots', action: 'Xem lô' });
  }
  for (const l of s.loans.filter((x) => !x.returnDate && x.dueDate < TODAY_ISO)) {
    const it = s.items.find((i) => i.id === l.itemId);
    out.push({ id: `loan-${l.id}`, level: 'tb', module: 'warehouse', group: 'Kho', title: `Quá hạn trả: ${it?.name}`, desc: `${l.holder} · hẹn ${l.dueDate.slice(8, 10)}/${l.dueDate.slice(5, 7)}`, link: '/warehouse/loans', action: 'Ghi trả' });
  }
  const plots = Array.from(new Set(s.harvests.map((h) => h.plotId)));
  for (const pid of plots) {
    const kg = plotStock(s.harvests, pid);
    if (kg > 0) out.push({ id: `ka-${pid}`, level: 'thap', module: 'crop', group: 'Vùng trồng', title: `Lô ${pid} còn ${kg.toLocaleString('vi-VN')} kg trong kho ảo`, desc: 'Chuyển: nhập kho / đi ủ / cho ăn luôn', link: `/crop/harvest?plot=${pid}`, action: 'Chuyển' });
  }
  for (const f of s.fert.filter((x) => x.status === 'ke_hoach' && x.date <= TODAY_ISO))
    out.push({ id: `bp-${f.id}`, level: f.date < TODAY_ISO ? 'tb' : 'thap', module: 'crop', group: 'Vùng trồng', title: `Bón ${f.fertilizer} lô ${f.plotId}`, desc: `${f.kg.toLocaleString('vi-VN')} kg · hạn ${f.date.slice(8, 10)}/${f.date.slice(5, 7)}`, link: `/crop/plots/${f.plotId}`, action: 'Ghi bón' });
  const order = { cao: 0, tb: 1, thap: 2 };
  return out.sort((a, b) => order[a.level] - order[b.level]);
}

/** Alerts visible to a given permission set. */
export function alertsFor(all: Alert[], p: PermissionSet | undefined) {
  return all.filter((a) => canDo(p, 'farm', 'approve') || canDo(p, a.module, 'view'));
}

export { RATION };

// ===================== Tính giá thành từ số liệu thật =====================
export const PROD_ZONES: ProdZone[] = ['trang_trai', 'ngo', 'co'];
const PROD = PROD_ZONES;
/** Chi phí tháng của từng vùng sản xuất = chi trực tiếp + chi vùng chung chia theo tỉ lệ + khấu hao. */
/** depFactor: phần khấu hao tính vào (tháng đang chạy: số ngày đã qua / số ngày của tháng). */
export function zoneCosts(cash: CashEntry[], month: string, depFactor = 1) {
  const out = Object.fromEntries(PROD.map((z) => [z, { direct: 0, shared: 0, dep: 0 }])) as Record<ProdZone, { direct: number; shared: number; dep: number }>;
  for (const c of cash) {
    if (c.type !== 'chi' || c.status === 'cho_duyet' || c.status === 'tu_choi' || c.date.slice(0, 7) !== month) continue;
    if (c.zone === 'chung') { const sp = splitOf(c.category); for (const z of PROD) out[z].shared += (c.amountLAK * sp[z]) / 100; }
    else out[c.zone as ProdZone].direct += c.amountLAK;
  }
  for (const a of ASSETS) {
    const d = deprecInMonth(a, month) * depFactor;
    if (!d) continue;
    for (const al of a.allocation) {
      if (al.zone === 'chung') { const sp = splitOf('khac'); for (const z of PROD) out[z].dep += (d * al.pct * sp[z]) / 10000; }
      else out[al.zone as ProdZone].dep += (d * al.pct) / 100;
    }
  }
  return out;
}

