// Sổ mua bán bò (dạng bảng tính) — mỗi dòng là một lần MUA hoặc BÁN một con.
// Ghép dòng mua với dòng bán cùng "mã con" để biết: nhập ngày nào, giá bao nhiêu, bán bao nhiêu, nuôi bao lâu, lãi lỗ.
// Thuần TypeScript: dùng chung trình duyệt + máy chủ.

export type TradeKind = 'mua' | 'ban';
export type TradeSex = 'duc' | 'cai';
export const SEX_LABEL: Record<TradeSex, string> = { duc: 'Đực', cai: 'Cái' };
/** Loài: bò / trâu — mỗi loài có các loại nhỏ riêng (vỗ béo, sinh sản…). */
export type Species = 'bo' | 'trau';
export const SPECIES_LABEL: Record<Species, string> = { bo: 'Bò', trau: 'Trâu' };
/** Mua cân (cân × giá/kg) hoặc mua cash (thoả thuận nguyên con). */
/** Mua cân (cân × giá/kg) hoặc mua cash. 'lo' = mua cash trả cả lô một giá (app chia ra từng con theo cân). */
export type PriceMode = 'can' | 'cash' | 'lo';
export const PRICE_MODE_LABEL: Record<PriceMode, string> = { can: 'Mua cân', cash: 'Mua cap', lo: 'Mua cap · trả cả lô' };

/** Chia tổng tiền cả lô cho từng con: theo cân nếu con nào cũng có cân, không thì chia đều; con cuối nhận phần lẻ để cộng đủ tổng. */
export function splitLot(total: number, kgs: number[]): number[] {
  const n = kgs.length;
  if (!n) return [];
  const byKg = kgs.every((k) => k > 0);
  const sum = byKg ? kgs.reduce((a, k) => a + k, 0) : n;
  const parts = kgs.map((k) => Math.floor((total * (byKg ? k : 1)) / sum));
  parts[n - 1] = total - parts.slice(0, -1).reduce((a, x) => a + x, 0);
  return parts;
}
/** Một lần cân lại khi đang nuôi. */
export interface TradeWeigh { at: string; kg: number }

export interface Trade {
  id: string;
  kind: TradeKind;
  /** Ngày giờ giao dịch YYYY-MM-DDTHH:mm */
  at: string;
  /** Mã con (số tai / số thứ tự trên con bò) — dùng để ghép mua ↔ bán. */
  tag: string;
  /** Loại nhỏ trong loài (Bò Thái, Bò vỗ béo, Trâu nội…). */
  breed: string;
  /** Không có = bò (dữ liệu cũ). */
  species?: Species;
  /** Không có = cash (nhập tay). */
  priceMode?: PriceMode;
  pricePerKg?: number;
  /** Mã đơn hàng — một lần đi mua ở một nhà được nhiều con thì chung một mã. */
  orderNo?: string;
  /** Các lần cân lại khi đang nuôi (chỉ ở dòng mua). */
  weighs?: TradeWeigh[];
  /** Giới tính: đực / cái (tuỳ chọn). */
  sex?: TradeSex;
  weightKg: number;
  amountLAK: number;
  /** Nhân viên đi mua / đi bán. */
  staff?: string;
  /** Chủ bò (khi mua) hoặc khách mua (khi bán) — tuỳ chọn. */
  party?: string;
  phone?: string;
  address?: string;
  note?: string;
  photos?: string[];
  /** Chi phí phát sinh của lần mua / bán này (phí đi mua, xăng dầu, xe chở…). */
  costs?: TradeCost[];
  by: string;
  createdAt: string;
}

export interface TradeCost {
  desc: string;
  amountLAK: number;
}

export const costOf = (t?: Pick<Trade, 'costs'>) => (t?.costs ?? []).reduce((s, c) => s + c.amountLAK, 0);

/** So khớp mã con không phân biệt hoa thường / khoảng trắng: "paa-01 " = "PAA-01". */
export const tagKey = (t: string) => t.trim().toUpperCase().replace(/\s+/g, '');

export type LotStatus = 'dang_nuoi' | 'da_ban' | 'thieu_mua';
export const LOT_STATUS_LABEL: Record<LotStatus, string> = { dang_nuoi: 'Đang nuôi', da_ban: 'Đã bán', thieu_mua: 'Chưa có dòng mua' };

/** Một con: dòng mua + dòng bán (nếu có) và kết quả. */
export interface TradeLot {
  key: string;
  /** Số thứ tự con hiển thị (1, 2, 3… theo ngày mua) — tự dồn lại khi xoá dòng nhập nhầm. */
  no: number;
  tag: string;
  breed: string;
  species: Species;
  sex?: TradeSex;
  buy?: Trade;
  sell?: Trade;
  status: LotStatus;
  /** Chi phí phát sinh lúc mua + lúc bán. */
  cost: number;
  /** Lãi = giá bán − giá mua − chi phí (chỉ khi có đủ mua & bán). */
  profit?: number;
  days?: number;
  gainKg?: number;
}

const dayDiff = (a: string, b: string) => Math.round((Date.parse(`${b.slice(0, 10)}T00:00:00Z`) - Date.parse(`${a.slice(0, 10)}T00:00:00Z`)) / 86400000);

/** Ghép theo mã con: lần mua đầu tiên + lần bán cuối cùng. */
export function tradeLots(trades: readonly Trade[]): TradeLot[] {
  const by = new Map<string, Trade[]>();
  for (const t of trades) {
    const k = tagKey(t.tag);
    by.set(k, [...(by.get(k) ?? []), t]);
  }
  const lots: TradeLot[] = [];
  for (const [key, list] of by) {
    const sorted = [...list].sort((a, b) => (a.at < b.at ? -1 : 1));
    const buy = sorted.find((t) => t.kind === 'mua');
    const sell = [...sorted].reverse().find((t) => t.kind === 'ban');
    const first = buy ?? sell!;
    const lot: TradeLot = { key, no: 0, tag: first.tag.trim(), breed: (buy ?? sell)!.breed, species: (buy ?? sell)!.species ?? 'bo', sex: buy?.sex ?? sell?.sex, buy, sell, status: sell ? (buy ? 'da_ban' : 'thieu_mua') : 'dang_nuoi', cost: costOf(buy) + costOf(sell) };
    if (buy && sell) {
      lot.profit = sell.amountLAK - buy.amountLAK - lot.cost;
      lot.days = Math.max(0, dayDiff(buy.at, sell.at));
      if (buy.weightKg && sell.weightKg) lot.gainKg = sell.weightKg - buy.weightKg;
    }
    lots.push(lot);
  }
  const first = (l: TradeLot) => (l.buy ?? l.sell)!.at;
  [...lots].sort((a, b) => (first(a) < first(b) ? -1 : first(a) > first(b) ? 1 : a.key < b.key ? -1 : 1)).forEach((l, i) => { l.no = i + 1; });
  return lots.sort((a, b) => ((a.sell ?? a.buy)!.at < (b.sell ?? b.buy)!.at ? 1 : -1));
}

export interface TradeSummary {
  bought: number;
  boughtLAK: number;
  sold: number;
  soldLAK: number;
  /** Lãi của những con đã bán và có giá mua. */
  profit: number;
  profitCount: number;
  holding: number;
  holdingLAK: number;
}

export function tradeSummary(trades: readonly Trade[], lots: readonly TradeLot[] = tradeLots(trades)): TradeSummary {
  const buys = trades.filter((t) => t.kind === 'mua');
  const sells = trades.filter((t) => t.kind === 'ban');
  const closed = lots.filter((l) => l.profit != null);
  const holding = lots.filter((l) => l.status === 'dang_nuoi');
  return {
    bought: buys.length,
    boughtLAK: buys.reduce((s, t) => s + t.amountLAK, 0),
    sold: sells.length,
    soldLAK: sells.reduce((s, t) => s + t.amountLAK, 0),
    profit: closed.reduce((s, l) => s + (l.profit ?? 0), 0),
    profitCount: closed.length,
    holding: holding.length,
    holdingLAK: holding.reduce((s, l) => s + (l.buy?.amountLAK ?? 0) + l.cost, 0),
  };
}

/** Loại hay mua theo từng loài — chọn nhanh; vẫn tự nhập được loại khác. */
export const BREEDS_BY: Record<Species, string[]> = {
  bo: ['Bò Thái', 'Bò Brahman', 'Bò 3B', 'Bò cỏ', 'Bò lai', 'Bò Wagyu', 'Bò vỗ béo', 'Bò sinh sản'],
  trau: ['Trâu Thái', 'Trâu nội', 'Trâu lai', 'Trâu Murrah', 'Trâu vỗ béo', 'Trâu sinh sản'],
};
export const BREEDS = [...BREEDS_BY.bo, ...BREEDS_BY.trau];

/** Mức cân mặc định: con mua về nặng từ mức này trở lên → ưu tiên bán đi luôn; nhẹ hơn → đưa vào nuôi. */
export const DEFAULT_GO_KG = 350;
export type LotRoute = 'di_luon' | 'nuoi';
export const ROUTE_LABEL: Record<LotRoute, string> = { di_luon: 'Đi luôn', nuoi: 'Nuôi' };
export const routeOf = (l: TradeLot, goKg: number): LotRoute => ((l.buy?.weightKg ?? 0) >= goKg ? 'di_luon' : 'nuoi');

/** Theo dõi nuôi: cân gần nhất (cân lại / lúc bán), số ngày, tăng bao nhiêu kg, bình quân kg/ngày. */
export function feedingOf(l: TradeLot, today: string) {
  const b = l.buy!;
  const marks = [...(b.weighs ?? []), ...(l.sell?.weightKg ? [{ at: l.sell.at, kg: l.sell.weightKg }] : [])].sort((x, y) => (x.at < y.at ? -1 : 1));
  const last = marks[marks.length - 1];
  const days = Math.max(0, dayDiff(b.at, l.sell?.at ?? today));
  const gain = last && b.weightKg ? last.kg - b.weightKg : undefined;
  const gDays = last ? Math.max(0, dayDiff(b.at, last.at)) : 0;
  return { days, last, gain, perDay: gain != null && gDays > 0 ? gain / gDays : undefined };
}

/** Đơn hàng mua: các dòng mua cùng mã đơn (dòng cũ không có mã → mỗi dòng một đơn). */
export interface TradeOrder { no: string; at: string; party?: string; staff?: string; rows: Trade[]; total: number; cost: number; kg: number; duc: number; cai: number }
export function tradeOrders(trades: readonly Trade[]): TradeOrder[] {
  const by = new Map<string, Trade[]>();
  for (const t of trades) if (t.kind === 'mua') { const k = t.orderNo || `#${t.id}`; by.set(k, [...(by.get(k) ?? []), t]); }
  return [...by.entries()].map(([k, rows]) => {
    rows.sort((a, b) => (a.at < b.at ? -1 : a.at > b.at ? 1 : a.id < b.id ? -1 : 1));
    return {
      no: k.startsWith('#') ? '' : k, at: rows[0].at, party: rows.find((r) => r.party)?.party, staff: rows.find((r) => r.staff)?.staff, rows,
      total: rows.reduce((s, r) => s + r.amountLAK, 0), cost: rows.reduce((s, r) => s + costOf(r), 0), kg: rows.reduce((s, r) => s + (r.weightKg || 0), 0),
      duc: rows.filter((r) => r.sex === 'duc').length, cai: rows.filter((r) => r.sex === 'cai').length,
    };
  }).sort((a, b) => (a.at < b.at ? 1 : -1));
}

/** Mã đơn tự động theo ngày: DH-YYMMDD-01 (đơn nhiều con), ML-YYMMDD-01 (mua lẻ 1 con). */
export function nextOrderNo(trades: readonly Trade[], day: string, kind: 'DH' | 'ML' = 'DH'): string {
  const pre = `${kind}-${day.slice(2, 4)}${day.slice(5, 7)}${day.slice(8, 10)}-`;
  const max = trades.reduce((m, t) => (t.orderNo?.startsWith(pre) ? Math.max(m, Number(t.orderNo.slice(pre.length)) || 0) : m), 0);
  return `${pre}${String(max + 1).padStart(2, '0')}`;
}

/** Mã con tự động: số thứ tự tiếp theo (lấy số lớn nhất đang có + 1) — người dùng không phải nhập. */
export function nextTag(trades: readonly Trade[]): string {
  const max = trades.reduce((m, t) => Math.max(m, Number(/(\d+)\s*$/.exec(t.tag)?.[1] ?? 0)), 0);
  return String(max + 1);
}

/** Mã con đang nuôi (đã mua, chưa bán) — để chọn nhanh khi ghi dòng bán. */
export const openTags = (lots: readonly TradeLot[]) => lots.filter((l) => l.status === 'dang_nuoi');
