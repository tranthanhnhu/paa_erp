// Sổ mua bán bò (dạng bảng tính) — mỗi dòng là một lần MUA hoặc BÁN một con.
// Ghép dòng mua với dòng bán cùng "mã con" để biết: nhập ngày nào, giá bao nhiêu, bán bao nhiêu, nuôi bao lâu, lãi lỗ.
// Thuần TypeScript: dùng chung trình duyệt + máy chủ.

export type TradeKind = 'mua' | 'ban';
export type TradeSex = 'duc' | 'cai';
export const SEX_LABEL: Record<TradeSex, string> = { duc: 'Đực', cai: 'Cái' };

export interface Trade {
  id: string;
  kind: TradeKind;
  /** Ngày giờ giao dịch YYYY-MM-DDTHH:mm */
  at: string;
  /** Mã con (số tai / số thứ tự trên con bò) — dùng để ghép mua ↔ bán. */
  tag: string;
  breed: string;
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
    const lot: TradeLot = { key, no: 0, tag: first.tag.trim(), breed: (buy ?? sell)!.breed, sex: buy?.sex ?? sell?.sex, buy, sell, status: sell ? (buy ? 'da_ban' : 'thieu_mua') : 'dang_nuoi', cost: costOf(buy) + costOf(sell) };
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

/** Giống hay mua — chọn nhanh; vẫn tự nhập được giống khác. */
export const BREEDS = ['Bò Thái', 'Bò 3B', 'Bò cỏ', 'Bò lai', 'Bò Wagyu'];

/** Mã con tự động: số thứ tự tiếp theo (lấy số lớn nhất đang có + 1) — người dùng không phải nhập. */
export function nextTag(trades: readonly Trade[]): string {
  const max = trades.reduce((m, t) => Math.max(m, Number(/(\d+)\s*$/.exec(t.tag)?.[1] ?? 0)), 0);
  return String(max + 1);
}

/** Mã con đang nuôi (đã mua, chưa bán) — để chọn nhanh khi ghi dòng bán. */
export const openTags = (lots: readonly TradeLot[]) => lots.filter((l) => l.status === 'dang_nuoi');
