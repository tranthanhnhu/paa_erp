// Cấu hình trại sửa được trong app (Danh mục): thông tin trại, khu chuồng, nhóm đàn, chế độ ăn, tỉ giá,
// bồn dầu + barem, máy nhận dầu, nhân công thời vụ, tên hạng mục thu chi.
// Lưu ở bảng `settings` (mỗi khoá một dòng). Không có dòng → dùng mặc định trong mã.
// applySettings() ghi đè trực tiếp các hằng số dùng chung (PENS, RATIONS, RATES, FUEL_TANKS…) để mọi màn hình
// và lệnh nghiệp vụ (cả trình duyệt lẫn máy chủ) dùng cùng một cấu hình.
import { z } from 'zod';
import { PENS, STAGES } from '@/mock/herd';
import { RATIONS, RATION, ING, FEED_WORKERS, MIX_RECIPES, UNIT_KG, type Ration, type MixRecipe } from '@/mock/feed';
import { RATES, CASH_CATEGORIES, ASSETS, SHARED_SPLIT, type Currency, type FixedAsset, type ProdZone } from '@/mock/finance';
import { FUEL_TANKS, FUEL_MACHINES, type FuelTank } from '@/mock/warehouse';
import { STAFF } from '@/mock/users';
import { MAP_SUMMARY } from '@/mock/crop';
import { DEFAULT_GO_KG } from './trade';

export interface FarmInfo { name: string; totalHa: number; forestHa: number; pondHa: number }
export interface PenEdit { id: string; code: string; zoneName: string; type: string; capacity: number }
export interface StageEdit { code: string; name: string; short: string; desc: string }

export interface SettingsMap {
  farm: FarmInfo;
  pens: PenEdit[];
  stages: StageEdit[];
  rations: Ration[];
  rates: Record<Currency, number>;
  tanks: FuelTank[];
  machines: string[];
  staff: string[];
  cashCats: { key: string; label: string }[];
  assets: FixedAsset[];
  sharedSplit: Record<string, Record<ProdZone, number>>;
  mixes: MixRecipe[];
  unitKg: Record<string, number>;
  trade: { goKg: number };
}
export type SettingKey = keyof SettingsMap;
export interface SettingRow { id: string; value: unknown }

export const SETTING_LABEL: Record<SettingKey, string> = {
  farm: 'Thông tin trang trại', pens: 'Khu chuồng', stages: 'Nhóm đàn', rations: 'Chế độ ăn', rates: 'Tỉ giá',
  tanks: 'Bồn dầu & barem', machines: 'Máy nhận dầu', staff: 'Nhân công thời vụ', cashCats: 'Hạng mục thu chi', assets: 'Tài sản cố định', sharedSplit: 'Tỉ lệ phân bổ chi phí chung',
  mixes: 'Công thức phối trộn', unitKg: 'Quy đổi đơn vị ra kg', trade: 'Mức cân đi luôn (sổ mua bán)',
};

const clone = <T,>(v: T): T => JSON.parse(JSON.stringify(v)) as T;

let GO_KG = DEFAULT_GO_KG;
/** Mức cân (kg): mua về từ mức này trở lên → ưu tiên đi luôn; nhẹ hơn → nuôi. */
export const tradeGoKg = () => GO_KG;

/** Cấu hình hiện hành, đọc từ các hằng số đang dùng. */
export function currentSettings(): SettingsMap {
  return {
    farm: { name: 'PAA Farm', totalHa: MAP_SUMMARY.totalHa, forestHa: MAP_SUMMARY.forestHa, pondHa: MAP_SUMMARY.pondHa },
    pens: PENS.map((p) => ({ id: p.id, code: p.code, zoneName: p.zoneName, type: p.type, capacity: p.capacity })),
    stages: STAGES.map((s) => ({ code: s.code, name: s.name, short: s.short, desc: s.desc })),
    rations: clone(RATIONS),
    rates: { ...RATES },
    tanks: clone(FUEL_TANKS),
    machines: [...FUEL_MACHINES],
    staff: [...STAFF],
    cashCats: CASH_CATEGORIES.map((c) => ({ key: c.key, label: c.label })),
    assets: clone(ASSETS),
    sharedSplit: clone(SHARED_SPLIT),
    mixes: clone(MIX_RECIPES),
    unitKg: { ...UNIT_KG },
    trade: { goKg: GO_KG },
  };
}

// Ảnh chụp mặc định lúc nạp module (trước khi áp cấu hình) — dùng để khôi phục khi xoá cấu hình.
const DEFAULTS = currentSettings();
let FARM_NAME = DEFAULTS.farm.name;
export const farmName = () => FARM_NAME;
export const settingsDefaults = (): SettingsMap => clone(DEFAULTS);

const replace = <T,>(arr: T[], next: T[]) => { arr.splice(0, arr.length, ...next); };

/** Áp cấu hình (thiếu khoá nào thì dùng mặc định khoá đó). */
export function applySettings(rows: SettingRow[] | undefined) {
  const map = Object.fromEntries((rows ?? []).map((r) => [r.id, r.value])) as Partial<SettingsMap>;
  const pick = <K extends SettingKey>(k: K): SettingsMap[K] => {
    const parsed = SETTING_SCHEMA[k].safeParse(map[k]);
    return (parsed.success ? parsed.data : clone(DEFAULTS[k])) as SettingsMap[K];
  };
  const farm = pick('farm');
  FARM_NAME = farm.name;
  Object.assign(MAP_SUMMARY, { totalHa: farm.totalHa, forestHa: farm.forestHa, pondHa: farm.pondHa });
  for (const p of pick('pens')) { const pen = PENS.find((x) => x.id === p.id); if (pen) Object.assign(pen, p); }
  for (const s of pick('stages')) { const st = STAGES.find((x) => x.code === s.code); if (st) Object.assign(st, s); }
  replace(RATIONS, pick('rations'));
  for (const k of Object.keys(RATION)) delete RATION[k];
  for (const r of RATIONS) RATION[r.stage] = r;
  Object.assign(RATES, pick('rates'), { LAK: 1 });
  replace(FUEL_TANKS, pick('tanks'));
  replace(FUEL_MACHINES, pick('machines'));
  const staff = pick('staff');
  replace(STAFF, staff);
  replace(FEED_WORKERS, ['A Pư', ...staff.filter((x) => x !== 'A Pư')]);
  const labels = new Map(pick('cashCats').map((c) => [c.key, c.label]));
  for (const c of CASH_CATEGORIES as unknown as { key: string; label: string }[]) c.label = labels.get(c.key) ?? DEFAULTS.cashCats.find((d) => d.key === c.key)!.label;
  replace(ASSETS, pick('assets'));
  for (const k of Object.keys(SHARED_SPLIT)) delete SHARED_SPLIT[k];
  Object.assign(SHARED_SPLIT, pick('sharedSplit'));
  replace(MIX_RECIPES, pick('mixes'));
  for (const k of Object.keys(UNIT_KG)) delete UNIT_KG[k];
  Object.assign(UNIT_KG, pick('unitKg'));
  GO_KG = pick('trade').goKg;
}

// ===================== Kiểm tra dữ liệu từng khoá =====================
const name = (max = 80) => z.string().trim().min(1, 'Không để trống').max(max);
const ha = z.number().min(0).max(100_000);
const list = (max = 60) => z.array(name(max)).max(100).refine((a) => new Set(a).size === a.length, 'Có tên bị trùng');

export const SETTING_SCHEMA = {
  farm: z.object({ name: name(80), totalHa: ha.positive('Diện tích phải > 0'), forestHa: ha, pondHa: ha }),
  pens: z.array(z.object({ id: z.string(), code: name(30), zoneName: name(120), type: name(60), capacity: z.number().int().min(0).max(100_000) })).refine((a) => a.every((p) => PENS.some((x) => x.id === p.id)), 'Khu chuồng không hợp lệ'),
  stages: z.array(z.object({ code: z.string(), name: name(60), short: name(20), desc: z.string().trim().max(200) })).refine((a) => a.every((s) => STAGES.some((x) => x.code === s.code)), 'Nhóm đàn không hợp lệ'),
  rations: z.array(z.object({
    stage: z.string(), title: name(160), note: z.string().trim().max(300).optional(),
    lines: z.array(z.object({ ing: z.string().refine((x) => !!ING[x], 'Thành phần không hợp lệ'), qty: z.number().min(0).max(1000), sang: z.number().min(0).max(1) })).max(20),
    steps: z.array(z.string().trim().min(1).max(300)).max(20),
  })).refine((a) => a.every((r) => STAGES.some((x) => x.code === r.stage)), 'Nhóm đàn không hợp lệ'),
  rates: z.object({ LAK: z.number(), THB: z.number().positive(), USD: z.number().positive(), VND: z.number().positive() }),
  tanks: z.array(z.object({
    id: z.string().min(1).max(30), name: name(60), itemId: z.string().min(1).max(64), capacityL: z.number().positive().max(1_000_000), diameterCm: z.number().positive().max(2000),
    barem: z.array(z.object({ cm: z.number().min(0).max(2000), liters: z.number().min(0).max(1_000_000) })).max(400).optional(),
  })).max(20).refine((a) => new Set(a.map((t) => t.id)).size === a.length, 'Mã bồn bị trùng'),
  machines: list(80),
  staff: list(60),
  cashCats: z.array(z.object({ key: z.string(), label: name(40) })).refine((a) => a.every((c) => CASH_CATEGORIES.some((x) => x.key === c.key)), 'Hạng mục không hợp lệ'),
  assets: z.array(z.object({
    id: z.string().min(1).max(30), name: name(120), category: name(40), cost: z.number().min(0).max(1e15), renovation: z.number().min(0).max(1e15),
    startDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Ngày không hợp lệ'), lifeMonths: z.number().int().min(1, 'Thời gian khấu hao ≥ 1 tháng').max(600),
    allocation: z.array(z.object({ zone: z.enum(['trang_trai', 'ngo', 'co', 'chung']), pct: z.number().min(0).max(100) })).min(1).refine((a) => Math.abs(a.reduce((s, x) => s + x.pct, 0) - 100) < 0.01, 'Tỉ lệ phân bổ phải cộng đủ 100%'),
  })).max(500).refine((a) => new Set(a.map((x) => x.id)).size === a.length, 'Mã tài sản bị trùng'),
  sharedSplit: z.record(z.string(), z.object({ trang_trai: z.number().min(0).max(100), ngo: z.number().min(0).max(100), co: z.number().min(0).max(100) })
    .refine((x) => Math.abs(x.trang_trai + x.ngo + x.co - 100) < 0.01, 'Tỉ lệ phải cộng đủ 100%')),
  mixes: z.array(z.object({
    id: z.string().min(1).max(30), name: name(120), stages: z.array(z.string()).max(20).refine((a) => a.every((c) => STAGES.some((x) => x.code === c)), 'Nhóm đàn không hợp lệ'),
    lines: z.array(z.object({ ing: z.string().refine((x) => !!ING[x], 'Thành phần không hợp lệ'), kg: z.number().positive('Lượng phải > 0').max(100_000) })).min(1, 'Công thức cần ít nhất 1 thành phần').max(20)
      .refine((a) => new Set(a.map((l) => l.ing)).size === a.length, 'Thành phần bị trùng'),
    steps: z.array(z.string().trim().min(1).max(300)).max(20), note: z.string().trim().max(300).optional(),
  })).max(30).refine((a) => new Set(a.map((r) => r.id)).size === a.length, 'Mã công thức bị trùng'),
  unitKg: z.record(z.string().max(64), z.number().positive('Phải > 0').max(10_000)),
  trade: z.object({ goKg: z.number().positive('Mức cân phải > 0').max(3000) }),
} satisfies { [K in SettingKey]: z.ZodType<SettingsMap[K]> };

export const SETTING_KEYS = Object.keys(SETTING_SCHEMA) as SettingKey[];
