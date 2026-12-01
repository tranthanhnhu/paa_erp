// Finance — spec §6.H, §9 (currency LAK ₭)

export type Zone = 'trang_trai' | 'ngo' | 'co' | 'chung';
export const ZONES: { key: Zone; label: string; color: string }[] = [
  { key: 'co', label: 'Vùng cỏ', color: '#65A30D' },
  { key: 'ngo', label: 'Vùng ngô', color: '#CA8A04' },
  { key: 'trang_trai', label: 'Trang trại', color: '#92400E' },
  { key: 'chung', label: 'Vùng chung', color: '#64748B' },
];
export const ZONE_LABEL = Object.fromEntries(ZONES.map((z) => [z.key, z.label])) as Record<Zone, string>;
export const ZONE_SHORT: Record<Zone, string> = { trang_trai: 'Trang trại', ngo: 'Ngô', co: 'Cỏ', chung: 'Chung' };

export const CASH_CATEGORIES = [
  { key: 'thuc_an', label: 'Thức ăn', icon: 'Wheat', color: '#D97706' },
  { key: 'thu_y', label: 'Thú y', icon: 'Syringe', color: '#DC2626' },
  { key: 'dau', label: 'Dầu', icon: 'Fuel', color: '#475569' },
  { key: 'vat_tu', label: 'Vật tư', icon: 'Package', color: '#2563EB' },
  { key: 'cong', label: 'Công', icon: 'UserCheck', color: '#0F766E' },
  { key: 'sua_chua', label: 'Sửa chữa', icon: 'Wrench', color: '#7C3AED' },
  { key: 'dien_nuoc', label: 'Điện nước', icon: 'Zap', color: '#0369A1' },
  { key: 'ban_bo', label: 'Bán bò', icon: 'Beef', color: '#16A34A' },
  { key: 'khac', label: 'Khác', icon: 'Tag', color: '#6B7280' },
] as const;
export type CashCategory = (typeof CASH_CATEGORIES)[number]['key'];
export const CAT = Object.fromEntries(CASH_CATEGORIES.map((c) => [c.key, c])) as Record<CashCategory, (typeof CASH_CATEGORIES)[number]>;

export type Currency = 'LAK' | 'THB' | 'USD' | 'VND';
/** Daily exchange rates to ₭ (entered in I02). */
export const RATES: Record<Currency, number> = { LAK: 1, THB: 640, USD: 21_900, VND: 0.86 };
export const CURRENCY_SYMBOL: Record<Currency, string> = { LAK: '₭', THB: '฿', USD: '$', VND: '₫' };

export interface CashEntry {
  id: string;
  type: 'thu' | 'chi';
  amount: number;
  currency: Currency;
  amountLAK: number;
  note: string;
  category: CashCategory;
  zone: Zone;
  method: 'tien_mat' | 'chuyen_khoan';
  counterparty?: string;
  date: string;
  time: string;
  /** Ảnh hoá đơn (đường dẫn ảnh thật hoặc nhãn ảnh mẫu). */
  attachments: string[];
  status: 'da_ghi' | 'cho_duyet' | 'da_kiem' | 'tu_choi';
  createdBy: string;
  link?: string;
}

const C = (id: string, type: 'thu' | 'chi', amount: number, note: string, category: CashCategory, zone: Zone, date: string, time: string, createdBy: string, attachments: number, status: CashEntry['status'] = 'da_ghi', extra: Partial<CashEntry> = {}): CashEntry => ({
  id, type, amount, currency: 'LAK', amountLAK: amount, note, category, zone, method: amount >= 5_000_000 ? 'chuyen_khoan' : 'tien_mat', date, time, attachments: Array.from({ length: attachments }, (_, i) => `Hoá đơn ${i + 1}`), status, createdBy, ...extra,
});

// November: Thu 48.500.000 · Chi 36.210.000 (TĂ tinh 14,2tr · dầu 9,8tr · thú y 3,1tr · công 7,5tr · khác 1,61tr) · 4 missing invoices
export const CASH_SEED: CashEntry[] = [
  C('PT-1105', 'thu', 16_800_000, 'Bán bò PAA-0042 (412 kg) — thương lái Somsak', 'ban_bo', 'trang_trai', '2026-11-05', '10:20', 'u-quang', 2, 'da_kiem', { counterparty: 'Somsak' }),
  C('PT-1118', 'thu', 15_900_000, 'Bán bò PAA-0019 (398 kg)', 'ban_bo', 'trang_trai', '2026-11-18', '09:05', 'u-quang', 1, 'da_kiem', { counterparty: 'Somsak' }),
  C('PT-1126', 'thu', 15_800_000, 'Bán bò loại thải PAA-0007', 'ban_bo', 'trang_trai', '2026-11-26', '14:40', 'u-quang', 1, 'da_ghi', { counterparty: 'Lò mổ Paksan' }),
  // thức ăn tinh 14.200.000
  C('PC-1103', 'chi', 7_200_000, 'Mua 800 kg cám hỗn hợp', 'thuc_an', 'trang_trai', '2026-11-03', '08:30', 'u-quang', 2, 'da_kiem'),
  C('PC-1127', 'chi', 7_000_000, 'Cám hỗn hợp — đợt 2 (trả trước)', 'thuc_an', 'trang_trai', '2026-11-27', '16:10', 'u-quang', 1, 'da_ghi'),
  // dầu 9.800.000
  C('PC-1125', 'chi', 8_900_000, 'Dầu DO — xe bồn Petro Lao (đặt cọc)', 'dau', 'chung', '2026-11-25', '11:00', 'u-quang', 2, 'da_kiem'),
  C('PC-1126A', 'chi', 900_000, 'Xăng xe máy + máy cắt cỏ', 'dau', 'chung', '2026-11-26', '07:10', 'u-quang', 0, 'da_ghi'),
  // thú y 3.100.000
  C('PC-1112', 'chi', 2_400_000, 'Vắc-xin LMLM 300 liều (bổ sung)', 'thu_y', 'trang_trai', '2026-11-12', '09:40', 'u-quang', 1, 'da_kiem'),
  C('PC-1124', 'chi', 700_000, 'Oxytetracycline LA 6 chai', 'thu_y', 'trang_trai', '2026-11-24', '15:00', 'u-quang', 0, 'da_ghi'),
  // công 7.500.000
  C('PC-1115', 'chi', 3_750_000, 'Công thời vụ thu hoạch cỏ (nửa đầu tháng)', 'cong', 'co', '2026-11-15', '17:30', 'u-quang', 1, 'da_kiem'),
  C('PC-1128', 'chi', 3_750_000, 'Công thời vụ làm đất D4', 'cong', 'ngo', '2026-11-28', '17:45', 'u-quang', 1, 'da_ghi'),
  // khác 1.610.000
  C('PC-1129A', 'chi', 1_250_000, 'Mua 2 bao muối + dây buộc', 'vat_tu', 'trang_trai', '2026-11-29', '08:15', 'u-quang', 1, 'da_ghi'),
  C('PC-1120', 'chi', 360_000, 'Bóng đèn chuồng + ổ cắm', 'dien_nuoc', 'trang_trai', '2026-11-20', '10:00', 'u-quang', 0, 'da_ghi'),
];
// Missing invoice: PC-1126A, PC-1124, PC-1120 = 3.

/** Sổ thu chi 5 tháng trước (T6–T10), đã kiểm — để biểu đồ chi phí theo tháng có lịch sử. Số liệu mẫu cố định. */
export const CASH_HISTORY_SEED: CashEntry[] = (() => {
  const out: CashEntry[] = [];
  const months: [string, number][] = [['2026-06', 0.92], ['2026-07', 1.05], ['2026-08', 0.97], ['2026-09', 1.12], ['2026-10', 1.0]];
  const r = (v: number, k: number) => Math.round((v * k) / 10_000) * 10_000;
  months.forEach(([m, k], mi) => {
    const mm = m.slice(5);
    const d = (day: number) => `${m}-${String(day).padStart(2, '0')}`;
    const sold = 2 + (mi % 2);
    for (let i = 0; i < sold; i++) out.push(C(`PT-${mm}${String(6 + i * 9).padStart(2, '0')}`, 'thu', r(16_000_000, 0.95 + i * 0.04), `Bán bò vỗ béo (${405 + i * 7 + mi} kg)`, 'ban_bo', 'trang_trai', d(6 + i * 9), '10:00', 'u-quang', 1, 'da_kiem', { counterparty: i % 2 ? 'Lò mổ Paksan' : 'Somsak' }));
    out.push(
      C(`PC-${mm}03`, 'chi', r(7_000_000, k), 'Cám hỗn hợp — đợt 1', 'thuc_an', 'trang_trai', d(3), '08:30', 'u-quang', 1, 'da_kiem'),
      C(`PC-${mm}18`, 'chi', r(6_800_000, k), 'Cám hỗn hợp — đợt 2', 'thuc_an', 'trang_trai', d(18), '08:40', 'u-quang', 1, 'da_kiem'),
      C(`PC-${mm}10`, 'chi', r(8_600_000, k), 'Dầu DO — xe bồn Petro Lao', 'dau', 'chung', d(10), '11:00', 'u-quang', 1, 'da_kiem'),
      C(`PC-${mm}12`, 'chi', r(1_900_000, k), mi % 2 ? 'Thuốc kháng sinh + vitamin' : 'Vắc-xin + thuốc tẩy ký sinh trùng', 'thu_y', 'trang_trai', d(12), '09:30', 'u-quang', 1, 'da_kiem'),
      C(`PC-${mm}15`, 'chi', r(3_600_000, k), 'Công thời vụ cắt cỏ', 'cong', 'co', d(15), '17:30', 'u-quang', 1, 'da_kiem'),
      C(`PC-${mm}25`, 'chi', r(mi < 2 ? 5_200_000 : 2_400_000, 1), mi < 2 ? 'Phân NPK + công gieo ngô vụ mùa' : 'Công làm cỏ ngô', mi < 2 ? 'vat_tu' : 'cong', 'ngo', d(25), '16:00', 'u-quang', 1, 'da_kiem'),
      C(`PC-${mm}28`, 'chi', r(650_000, k), 'Tiền điện bơm tưới + chuồng', 'dien_nuoc', 'chung', d(28), '10:00', 'u-quang', 1, 'da_kiem'),
    );
    if (mi === 1 || mi === 3) out.push(C(`PC-${mm}21`, 'chi', 2_300_000, mi === 1 ? 'Sửa bơm tưới T1' : 'Thay lốp máy cày MC-01', 'sua_chua', 'chung', d(21), '14:00', 'u-quang', 1, 'da_kiem'));
  });
  return out.sort((a, b) => b.date.localeCompare(a.date));
})();
export const CASH_PENDING_SEED: CashEntry[] = [];

export interface Expense {
  month: string; // YYYY-MM
  zone: Zone;
  category: string;
  amount: number;
}
const MONTHS = ['2026-06', '2026-07', '2026-08', '2026-09', '2026-10', '2026-11'];
const EXP_CATS: { cat: string; base: Record<Zone, number> }[] = [
  { cat: 'Thức ăn mua ngoài', base: { trang_trai: 21_000_000, ngo: 0, co: 0, chung: 0 } },
  { cat: 'Giống', base: { trang_trai: 0, ngo: 3_200_000, co: 900_000, chung: 0 } },
  { cat: 'Phân bón', base: { trang_trai: 0, ngo: 6_800_000, co: 3_100_000, chung: 0 } },
  { cat: 'Thuốc thú y / BVTV', base: { trang_trai: 3_300_000, ngo: 1_200_000, co: 300_000, chung: 0 } },
  { cat: 'Nhân công', base: { trang_trai: 14_000_000, ngo: 6_400_000, co: 5_200_000, chung: 6_000_000 } },
  { cat: 'Nhiên liệu', base: { trang_trai: 6_300_000, ngo: 7_800_000, co: 4_500_000, chung: 2_100_000 } },
  { cat: 'Khấu hao', base: { trang_trai: 18_400_000, ngo: 4_100_000, co: 2_600_000, chung: 7_300_000 } },
  { cat: 'Điện, nước', base: { trang_trai: 2_400_000, ngo: 600_000, co: 900_000, chung: 1_300_000 } },
];
export const EXPENSES: Expense[] = (() => {
  const out: Expense[] = [];
  MONTHS.forEach((m, mi) => {
    for (const { cat, base } of EXP_CATS) {
      for (const z of Object.keys(base) as Zone[]) {
        if (!base[z]) continue;
        const season = cat === 'Phân bón' || cat === 'Giống' ? (mi === 3 || mi === 5 ? 1.6 : 0.6) : 1;
        const wave = 1 + 0.06 * Math.sin(mi * 1.7 + cat.length);
        out.push({ month: m, zone: z, category: cat, amount: Math.round((base[z] * season * wave) / 10000) * 10000 });
      }
    }
  });
  return out;
})();

export const RISK_GROUPS = [
  { key: 'phong_dich', label: 'Phòng dịch bệnh' },
  { key: 'bao_tri', label: 'Bảo trì định kỳ' },
  { key: 'xu_ly_rui_ro', label: 'Xử lý rủi ro' },
  { key: 'khong', label: 'Không' },
] as const;

export const RISK_COSTS = [
  { group: 'phong_dich', item: 'Vắc-xin LMLM, THT, VDNC', amount: 5_640_000 },
  { group: 'phong_dich', item: 'Thuốc sát trùng, vôi bột', amount: 2_130_000 },
  { group: 'bao_tri', item: 'Nhớt, lọc máy cày/máy múc', amount: 3_480_000 },
  { group: 'bao_tri', item: 'Răng gầu MX-01', amount: 1_340_000 },
  { group: 'xu_ly_rui_ro', item: 'Khử trùng ô B3 sau bò chết', amount: 620_000 },
  { group: 'xu_ly_rui_ro', item: 'Chôn xác, vôi, nhân công', amount: 450_000 },
];

export interface FixedAsset {
  id: string;
  name: string;
  category: string;
  cost: number;
  renovation: number;
  startDate: string;
  lifeMonths: number;
  allocation: { zone: Zone; pct: number }[];
}
const FA = (id: string, name: string, category: string, cost: number, renovation: number, startDate: string, lifeMonths: number, allocation: { zone: Zone; pct: number }[]): FixedAsset => ({ id, name, category, cost, renovation, startDate, lifeMonths, allocation });
const TT = [{ zone: 'trang_trai' as Zone, pct: 100 }];
const CH = [{ zone: 'chung' as Zone, pct: 100 }];
/** Tài sản mẫu (chỉ nạp ở chế độ demo). Danh sách thật sửa ở Kế toán → Tài sản cố định. */
export const ASSETS_SAMPLE: FixedAsset[] = [
  FA('TS-01', 'Chuồng trại dãy A, B', 'Nhà xưởng', 1_480_000_000, 120_000_000, '2025-03-01', 180, TT),
  FA('TS-02', 'Chuồng dãy C, D + khu cách ly', 'Nhà xưởng', 860_000_000, 0, '2025-05-01', 180, TT),
  FA('TS-03', 'Máng ăn uống (16 ô)', 'Nhà xưởng', 240_000_000, 18_000_000, '2025-03-01', 96, TT),
  FA('TS-04', 'Hố ủ U1–U4', 'Công trình', 320_000_000, 0, '2025-06-01', 120, TT),
  FA('TS-05', 'Nhà ở công nhân', 'Nhà xưởng', 410_000_000, 0, '2025-02-01', 180, CH),
  FA('TS-06', 'Bếp ăn', 'Nhà xưởng', 95_000_000, 0, '2025-02-01', 120, CH),
  FA('TS-07', 'Kho bãi', 'Nhà xưởng', 380_000_000, 0, '2025-02-15', 180, CH),
  FA('TS-08', 'Trạm điện 160 kVA', 'Thiết bị', 520_000_000, 0, '2025-02-01', 120, [{ zone: 'trang_trai', pct: 50 }, { zone: 'chung', pct: 30 }, { zone: 'co', pct: 10 }, { zone: 'ngo', pct: 10 }]),
  FA('TS-09', 'Giếng khoan & hệ thống tưới tổng', 'Công trình', 690_000_000, 0, '2025-04-01', 120, [{ zone: 'co', pct: 55 }, { zone: 'ngo', pct: 45 }]),
  FA('TS-10', 'San ủi mặt bằng 30 ha', 'Công trình', 1_150_000_000, 0, '2025-01-15', 120, [{ zone: 'ngo', pct: 57 }, { zone: 'co', pct: 36 }, { zone: 'chung', pct: 7 }]),
  FA('TS-11', 'Máy băm cỏ MB-01', 'Máy móc', 85_000_000, 0, '2025-06-01', 60, TT),
  FA('TS-12', 'Máy trộn thức ăn', 'Máy móc', 160_000_000, 0, '2025-09-01', 84, TT),
  FA('TS-13', 'Cân điện tử 2 tấn', 'Thiết bị', 18_000_000, 0, '2025-03-01', 60, TT),
  FA('TS-14', 'Máy cày MC-01', 'Máy móc', 980_000_000, 0, '2025-01-20', 120, [{ zone: 'ngo', pct: 60 }, { zone: 'co', pct: 30 }, { zone: 'chung', pct: 10 }]),
  FA('TS-15', 'Máy múc MX-01', 'Máy móc', 1_850_000_000, 0, '2025-01-10', 120, [{ zone: 'trang_trai', pct: 58 }, { zone: 'ngo', pct: 32 }, { zone: 'chung', pct: 10 }]),
  FA('TS-16', 'Xe tải XT-01', 'Phương tiện', 760_000_000, 0, '2025-02-01', 96, CH),
];

/** Danh sách tài sản cố định đang dùng (nạp từ cấu hình trại). */
export const ASSETS: FixedAsset[] = [];
export const monthDeprec = (a: FixedAsset) => (a.lifeMonths > 0 ? (a.cost + a.renovation) / a.lifeMonths : 0);
/** Còn khấu hao trong tháng `month` (YYYY-MM) không: đã đưa vào dùng và chưa hết thời gian khấu hao. */
export function deprecInMonth(a: FixedAsset, month: string): number {
  const [y, m] = month.split('-').map(Number);
  const [sy, sm] = a.startDate.split('-').map(Number);
  const idx = (y - sy) * 12 + (m - sm);
  return idx >= 0 && idx < a.lifeMonths ? monthDeprec(a) : 0;
}

/** Chia chi phí "vùng chung" cho 3 vùng sản xuất, theo hạng mục (%). Thiếu hạng mục nào → dùng mặc định. */
export type ProdZone = 'trang_trai' | 'ngo' | 'co';
export const SHARED_SPLIT_DEFAULT: Record<ProdZone, number> = { trang_trai: 60, ngo: 20, co: 20 };
export const SHARED_SPLIT: Record<string, Record<ProdZone, number>> = {};
export const splitOf = (cat: string) => SHARED_SPLIT[cat] ?? SHARED_SPLIT_DEFAULT;

/** @deprecated số liệu mẫu cũ — không dùng nữa. */
export const SHARED_COSTS = [
  { item: 'Điện lưới', amount: 4_200_000, rule: 'Theo công tơ phụ', split: { trang_trai: 55, chung: 25, co: 10, ngo: 10 } },
  { item: 'Nước sinh hoạt', amount: 600_000, rule: 'Tỉ lệ cố định', split: { trang_trai: 40, chung: 60, co: 0, ngo: 0 } },
  { item: 'Internet', amount: 450_000, rule: 'Chung', split: { trang_trai: 0, chung: 100, co: 0, ngo: 0 } },
  { item: 'Bảo vệ', amount: 6_000_000, rule: 'Theo diện tích', split: { trang_trai: 20, chung: 10, co: 33, ngo: 37 } },
  { item: 'Bếp ăn công nhân', amount: 5_400_000, rule: 'Theo số công', split: { trang_trai: 46, chung: 14, co: 18, ngo: 22 } },
] as const;

export interface Attendance {
  person: string;
  userId?: string;
  days: Record<string, 'x' | 'h' | 'p' | ''>; // x = đủ công, h = nửa công, p = phép
  zone: Zone;
  /** Giờ vào / ra ca tự chấm (HH:MM) + ảnh selfie, theo ngày. */
  shifts?: Record<string, ShiftLog>;
}
export interface ShiftLog {
  in?: string;
  out?: string;
  photo?: string;
  outPhoto?: string;
}
export const ATTENDANCE: Attendance[] = (() => {
  const people: [string, string | undefined, Zone][] = [
    ['Chiến', 'u-chien', 'trang_trai'], ['Tuấn', 'u-tuan', 'chung'], ['Tùng', 'u-tung', 'ngo'], ['Quang', 'u-quang', 'chung'],
    ['Thú y', 'u-thuy', 'trang_trai'], ['A Pư', 'u-apu', 'trang_trai'], ['Khăm', undefined, 'chung'], ['Hùng', undefined, 'ngo'], ['Long', undefined, 'chung'],
    ['Bình', undefined, 'trang_trai'], ['Sơn', undefined, 'chung'], ['Tâm', undefined, 'co'],
  ];
  return people.map(([person, userId, zone], pi) => {
    const days: Attendance['days'] = {};
    for (let d = 1; d <= 29; d++) {
      const key = `2026-11-${String(d).padStart(2, '0')}`;
      const r = (d * 7 + pi * 13) % 23;
      days[key] = d === 29 ? (pi % 4 === 3 ? '' : 'x') : r === 0 ? 'p' : r === 5 ? 'h' : 'x';
    }
    return { person, userId, days, zone };
  });
})();
