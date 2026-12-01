import type { Item } from './warehouse';
// Chế độ ăn đề xuất (khởi điểm) — Chiến xem, giao người làm theo, chụp ảnh báo cáo.
// Đơn vị: kg thức ăn tươi / con / ngày (men rượu, khoáng, muối tính theo gam). Nước sạch cho uống tự do.

export interface Ingredient {
  id: string;
  name: string;
  unit: 'kg' | 'g';
  itemId?: string; // mặt hàng trong kho thức ăn
  source: string;
}

export const INGREDIENTS: Ingredient[] = [
  { id: 'co_tuoi', name: 'Cỏ tươi', unit: 'kg', itemId: 'TA-COTUOI', source: 'Vùng trồng (cắt trong ngày)' },
  { id: 'u_chua', name: 'Ủ chua', unit: 'kg', itemId: 'TA-UCHUA', source: 'Kho thức ăn' },
  { id: 'rom', name: 'Rơm', unit: 'kg', itemId: 'TA-ROM', source: 'Kho thức ăn' },
  { id: 'cam', name: 'Cám hỗn hợp', unit: 'kg', itemId: 'TA-CAM', source: 'Kho thức ăn' },
  { id: 'mat_ri', name: 'Mật rỉ đường', unit: 'kg', itemId: 'TA-MATRI', source: 'Kho thức ăn' },
  { id: 'men', name: 'Men rượu', unit: 'g', itemId: 'TA-MEN', source: 'Kho thức ăn' },
  { id: 'khoang', name: 'Khoáng', unit: 'g', itemId: 'TA-KHOANG', source: 'Kho thức ăn' },
  { id: 'muoi', name: 'Muối', unit: 'g', itemId: 'TA-MUOI', source: 'Kho thức ăn' },
];
export const ING = Object.fromEntries(INGREDIENTS.map((i) => [i.id, i])) as Record<string, Ingredient>;

export interface RationLine {
  ing: string;
  qty: number; // kg/con/ngày, hoặc g với men/khoáng/muối
  sang: number; // phần bữa sáng (0–1)
}
export interface Ration {
  stage: string;
  title: string;
  lines: RationLine[];
  steps: string[];
  note?: string;
}

const L = (ing: string, qty: number, sang = 0.5): RationLine => ({ ing, qty, sang });

export const RATIONS: Ration[] = [
  {
    stage: 'SS', title: 'Bò sinh sản — giữ thể trạng, đủ sữa nuôi con',
    lines: [L('co_tuoi', 25), L('u_chua', 5), L('rom', 3), L('cam', 1.5), L('mat_ri', 0.3), L('khoang', 50), L('muoi', 30)],
    steps: ['Sáng: rải rơm + cỏ trước, sau 30 phút cho cám', 'Pha mật rỉ 1 phần + 3 phần nước, tưới đều lên rơm', 'Chiều: cỏ + ủ chua + phần cám còn lại', 'Khoáng, muối để máng riêng cho liếm tự do'],
    note: 'Bò chửa 2 tháng cuối: tăng cám lên 2 kg.',
  },
  {
    stage: 'VB', title: 'Bò vỗ béo — tăng trọng nhanh',
    lines: [L('co_tuoi', 12), L('u_chua', 10), L('rom', 2), L('cam', 4), L('mat_ri', 0.5), L('men', 50), L('khoang', 60), L('muoi', 40)],
    steps: ['Tối hôm trước: trộn men rượu với cám, ủ 6–12 giờ', 'Rải thô trước (rơm, cỏ, ủ chua), cho cám ủ men sau', 'Mật rỉ pha nước tưới lên rơm cho bò ăn hết', 'Tăng cám tối đa 0,5 kg/con mỗi 3–4 ngày'],
  },
  {
    stage: 'BE', title: 'Bê con — tập ăn, lớn khung',
    lines: [L('co_tuoi', 6), L('rom', 0.5), L('cam', 1), L('khoang', 20)],
    steps: ['Bê theo mẹ: vẫn bú mẹ, cho tập ăn cỏ non băm ngắn', 'Cám tập ăn để máng thấp, thay mới mỗi bữa', 'Nước sạch luôn đầy máng'],
  },
  {
    stage: 'BX', title: 'Bò xuất — vỗ béo kết thúc trước khi bán',
    lines: [L('co_tuoi', 8), L('u_chua', 14), L('rom', 2), L('cam', 5), L('mat_ri', 0.6), L('men', 50), L('khoang', 70), L('muoi', 40)],
    steps: ['Chia cám 2 bữa, không cho 1 lần', 'Rơm giữ ổn định dạ cỏ — không bỏ', 'Ngừng thuốc theo lịch thú y trước khi bán'],
  },
  {
    stage: 'CL', title: 'Bò cách ly — nhập mới / theo dõi bệnh',
    lines: [L('co_tuoi', 12), L('rom', 2), L('cam', 0.5), L('khoang', 50), L('muoi', 30)],
    steps: ['3 ngày đầu: chưa cho ủ chua, nước pha điện giải', 'Tăng cám dần từ 0,5 kg', 'Dụng cụ cho ăn riêng, không dùng chung khu khác'],
  },
  {
    stage: 'TR', title: 'Trâu — nuôi chung',
    lines: [L('co_tuoi', 22), L('u_chua', 4), L('rom', 4), L('cam', 1), L('khoang', 50), L('muoi', 30)],
    steps: ['Trâu ăn thô tốt: ưu tiên cỏ và rơm', 'Cho đầm/tắm nước buổi trưa khi nắng nóng'],
  },
];
export const RATION = Object.fromEntries(RATIONS.map((r) => [r.stage, r])) as Record<string, Ration>;

export const FEED_WORKERS = ['A Pư', 'Bình', 'Tâm', 'Sơn'];

/** Ghi nhận "đã cho ăn" theo khu × bữa, bắt buộc có ảnh. */
export interface FeedCheck {
  id: string;
  date: string;
  khuId: string;
  shift: 'sang' | 'chieu';
  at: string;
  by: string;
  workers: string[];
  photos: string[];
  note?: string;
}

export const FEED_CHECKS_SEED: FeedCheck[] = [
  { id: 'CA-1130-K1-sang', date: '2026-11-30', khuId: 'K1', shift: 'sang', at: '2026-11-30T06:40', by: 'u-chien', workers: ['A Pư'], photos: ['Máng khu 1 sáng'] },
  { id: 'CA-1130-K2-sang', date: '2026-11-30', khuId: 'K2', shift: 'sang', at: '2026-11-30T07:05', by: 'u-chien', workers: ['A Pư', 'Bình'], photos: ['Máng khu 2 sáng', 'Trộn cám men'] },
  { id: 'CA-1130-K3-sang', date: '2026-11-30', khuId: 'K3', shift: 'sang', at: '2026-11-30T07:25', by: 'u-apu', workers: ['A Pư'], photos: ['Khu 3 sáng'], note: 'Bò cách ly ăn tốt' },
  { id: 'CA-1129-K1-chieu', date: '2026-11-29', khuId: 'K1', shift: 'chieu', at: '2026-11-29T15:45', by: 'u-chien', workers: ['A Pư'], photos: ['Khu 1 chiều'] },
  { id: 'CA-1129-K2-chieu', date: '2026-11-29', khuId: 'K2', shift: 'chieu', at: '2026-11-29T16:10', by: 'u-chien', workers: ['Bình'], photos: ['Khu 2 chiều'] },
  { id: 'CA-1129-K3-chieu', date: '2026-11-29', khuId: 'K3', shift: 'chieu', at: '2026-11-29T16:30', by: 'u-apu', workers: ['A Pư'], photos: ['Khu 3 chiều'] },
];

// ===================== Phối trộn =====================
/** Công thức phối trộn: lượng từng thành phần (kg) cho 1 mẻ chuẩn. Trộn mẻ to / nhỏ hơn → nhân theo tỉ lệ. */
export interface MixRecipe {
  id: string;
  name: string;
  /** Nhóm đàn dùng hỗn hợp này. */
  stages: string[];
  lines: { ing: string; kg: number }[];
  steps: string[];
  note?: string;
}

const M = (ing: string, kg: number) => ({ ing, kg });
export const MIX_RECIPES: MixRecipe[] = [
  {
    id: 'TMR-VB', name: 'TMR bò vỗ béo', stages: ['VB', 'BX'],
    lines: [M('co_tuoi', 420), M('u_chua', 350), M('rom', 70), M('cam', 140), M('mat_ri', 17.5), M('men', 1.75), M('khoang', 2.1), M('muoi', 1.4)],
    steps: ['Băm cỏ tươi, rơm dài 3–5 cm', 'Cho thô vào máy trộn trước: cỏ, rơm, ủ chua', 'Cho cám ủ men, mật rỉ pha nước, khoáng, muối', 'Trộn 5–8 phút đến khi đều màu, không vón cục', 'Chia ra xe cho từng khu, ăn hết trong ngày'],
  },
  {
    id: 'TMR-SS', name: 'Hỗn hợp bò sinh sản', stages: ['SS', 'TR'],
    lines: [M('co_tuoi', 700), M('u_chua', 140), M('rom', 84), M('cam', 42), M('mat_ri', 8.4), M('khoang', 1.4), M('muoi', 0.84)],
    steps: ['Băm cỏ, rơm ngắn', 'Trộn thô trước, cám + mật rỉ sau', 'Khoáng, muối rắc đều lớp trên'],
  },
  {
    id: 'CAM-MEN', name: 'Cám ủ men rượu', stages: ['VB', 'BX'],
    lines: [M('cam', 100), M('men', 1.25)],
    steps: ['Giã nhỏ men rượu, trộn đều với cám khô', 'Tưới nước sạch vừa ẩm (nắm chặt không chảy nước)', 'Ủ kín 6–12 giờ trước khi cho ăn'],
    note: 'Dùng trong 24 giờ sau khi ủ.',
  },
];

/** Quy đổi đơn vị kho → kg (mặt hàng không tính bằng kg), sửa ở Danh mục → Phối trộn. */
export const UNIT_KG: Record<string, number> = { 'TA-ROM': 15 };

/** Lượng kg → số lượng theo đơn vị kho của mặt hàng (null = chưa có quy đổi). */
export function kgToUnit(item: Pick<Item, 'id' | 'unit'>, kg: number): number | null {
  if (item.unit === 'kg') return kg;
  if (item.unit === 'tấn') return kg / 1000;
  if (item.unit === 'g') return kg * 1000;
  const per = UNIT_KG[item.id];
  return per ? kg / per : null;
}

/** Mẻ trộn đã làm. */
export interface MixBatch {
  id: string;
  date: string;
  at: string;
  recipeId: string;
  recipeName: string;
  /** Tổng khối lượng mẻ (kg). */
  totalKg: number;
  /** plan = theo công thức, actual = cân thực tế (kg), fromStock = đã trừ kho thức ăn. */
  lines: { ing: string; plan: number; actual: number; fromStock: boolean }[];
  penIds: string[];
  workers: string[];
  by: string;
  photos: string[];
  note?: string;
  /** Phiếu xuất kho thức ăn tự tạo khi trừ kho. */
  txnId?: string;
}

export const MIX_BATCHES_SEED: MixBatch[] = [
  {
    id: 'MT-1130-01', date: '2026-11-30', at: '2026-11-30T05:50', recipeId: 'TMR-VB', recipeName: 'TMR bò vỗ béo', totalKg: 1000,
    lines: [
      { ing: 'co_tuoi', plan: 419, actual: 420, fromStock: false }, { ing: 'u_chua', plan: 349, actual: 350, fromStock: true }, { ing: 'rom', plan: 70, actual: 75, fromStock: true },
      { ing: 'cam', plan: 140, actual: 140, fromStock: true }, { ing: 'mat_ri', plan: 17.5, actual: 17, fromStock: true }, { ing: 'men', plan: 1.7, actual: 1.7, fromStock: true },
      { ing: 'khoang', plan: 2.1, actual: 2.1, fromStock: true }, { ing: 'muoi', plan: 1.4, actual: 1.4, fromStock: true },
    ],
    penIds: ['K2'], workers: ['A Pư', 'Bình'], by: 'u-chien', photos: ['Trộn cám men'], note: 'Rơm hơi ẩm, tăng 5 kg',
  },
];
