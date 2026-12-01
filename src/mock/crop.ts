// Vùng trồng — Tùng quản lý. Mỗi lô có kho ảo: cắt → cân → nhập kho / đi ủ / cho ăn luôn.

export interface Plot {
  id: string;
  code: string;
  crop: 'ngo' | 'co' | 'trong';
  cropName: string;
  areaHa: number;
  /** Đa giác theo toạ độ pixel của ảnh sơ đồ (MAP_SIZE). */
  polygon: [number, number][];
  variety: string;
  manager: string;
  plantDate: string;
  regrowthDays?: number;
  stage: string;
  stageKey: 'lam_dat' | 'gieo' | 'sinh_truong' | 'thu_hoach' | 'tai_sinh' | 'san_cat' | 'bo_trong';
  irrigated: boolean;
  note?: string;
}

/** Ảnh sơ đồ khu vực đã đo đạc 25,6 ha — public/brand/farm-map.jpg */
export const MAP_IMAGE = 'brand/farm-map.jpg';
export const MAP_SIZE = { w: 1206, h: 1251 } as const;

/** Công trình trên sơ đồ (số 1–9 theo chú giải). Chuồng gắn với khu tạm K1–K3. */
export const MAP_BUILDINGS: { no: number; name: string; at: [number, number]; penId?: string }[] = [
  { no: 1, name: 'Nhà điều hành', at: [797, 132] },
  { no: 2, name: 'Hố khử trùng, diệt khuẩn', at: [866, 107] },
  { no: 3, name: 'Bàn cân', at: [803, 182] },
  { no: 4, name: 'Khu nhà ở công nhân', at: [622, 126] },
  { no: 5, name: 'Kho & khu chế biến thức ăn', at: [640, 420] },
  { no: 6, name: 'Chuồng nuôi bò thịt', at: [640, 480], penId: 'K2' },
  { no: 7, name: 'Nhà chứa phân, xử lý đệm lót', at: [873, 419] },
  { no: 8, name: 'Khu bò bệnh, cách ly, bò nhập', at: [767, 656], penId: 'K3' },
  { no: 9, name: 'Chuồng nuôi bò sinh sản', at: [695, 526], penId: 'K1' },
];

/** Diện tích theo sơ đồ: rừng 5,3 · có tưới 7,9 · không tưới 9,5 · hồ nước 0,6 (ha). */
/** Số liệu chung của trại (sửa ở Danh mục → Trang trại). Diện tích có tưới / không tưới tính từ các lô. */
export const MAP_SUMMARY = { totalHa: 30, forestHa: 5.3, irrigatedHa: 7.9, dryHa: 9.5, pondHa: 0.6 };

export const PLOTS: Plot[] = [
  // ——— Vùng trồng có hệ thống tưới (7,9 ha) ———
  { id: 'T1', code: 'T1', crop: 'co', cropName: 'Cỏ Mombasa', areaHa: 3.6, irrigated: true, variety: 'Mombasa', manager: 'Tùng', plantDate: '2025-07-02', regrowthDays: 40, stage: 'Đang cắt', stageKey: 'san_cat',
    polygon: [[600, 212], [700, 196], [855, 178], [858, 150], [900, 160], [965, 150], [978, 215], [965, 330], [920, 408], [830, 402], [690, 402], [682, 372], [592, 368], [596, 300]] },
  { id: 'T2', code: 'T2', crop: 'co', cropName: 'Cỏ voi', areaHa: 3.2, irrigated: true, variety: 'VA06', manager: 'Tùng', plantDate: '2025-05-20', regrowthDays: 45, stage: 'Vừa cắt · 1 ngày', stageKey: 'tai_sinh',
    polygon: [[370, 268], [572, 276], [566, 350], [548, 460], [500, 495], [430, 520], [362, 598], [292, 640], [250, 606], [330, 520], [380, 440], [388, 400], [372, 330]] },
  { id: 'T3', code: 'T3', crop: 'co', cropName: 'Cỏ voi', areaHa: 0.5, irrigated: true, variety: 'VA06', manager: 'A Pư', plantDate: '2025-06-10', regrowthDays: 45, stage: 'Tái sinh · 31 ngày', stageKey: 'tai_sinh',
    polygon: [[652, 104], [752, 96], [756, 168], [652, 190], [640, 140]] },
  { id: 'T4', code: 'T4', crop: 'co', cropName: 'Cỏ Mombasa', areaHa: 0.4, irrigated: true, variety: 'Mombasa', manager: 'A Pư', plantDate: '2026-03-15', regrowthDays: 40, stage: 'Tái sinh · 15 ngày', stageKey: 'tai_sinh',
    polygon: [[292, 652], [345, 642], [402, 690], [372, 722], [322, 742], [290, 730], [280, 690]] },
  { id: 'T5', code: 'T5', crop: 'co', cropName: 'Cỏ voi (vườn giống)', areaHa: 0.2, irrigated: true, variety: 'VA06', manager: 'Tùng', plantDate: '2025-06-10', stage: 'Lấy hom giống', stageKey: 'sinh_truong',
    polygon: [[870, 122], [905, 92], [955, 130], [962, 176], [880, 172]] },
  // ——— Vùng trồng không có hệ thống tưới (9,5 ha) ———
  { id: 'D1', code: 'D1', crop: 'ngo', cropName: 'Ngô ủ chua', areaHa: 0.8, irrigated: false, variety: 'NK7328', manager: 'Tùng', plantDate: '2026-10-08', stage: '53 ngày · trổ cờ', stageKey: 'sinh_truong',
    polygon: [[378, 216], [432, 178], [545, 172], [580, 180], [575, 266], [455, 272], [370, 262]] },
  { id: 'D2', code: 'D2', crop: 'trong', cropName: 'Đất trống', areaHa: 0.1, irrigated: false, variety: '—', manager: 'Tùng', plantDate: '', stage: 'Chưa trồng', stageKey: 'bo_trong',
    polygon: [[522, 126], [565, 114], [600, 104], [600, 152], [560, 166], [524, 160]] },
  { id: 'D3', code: 'D3', crop: 'ngo', cropName: 'Ngô ủ chua', areaHa: 3.0, irrigated: false, variety: 'NK7328', manager: 'Tùng', plantDate: '2026-06-20', stage: 'Đã thu hoạch', stageKey: 'thu_hoach', note: 'Khu bằng, nhiều nước — không lắp tưới',
    polygon: [[112, 760], [300, 742], [470, 800], [620, 815], [415, 1045]] },
  { id: 'D4', code: 'D4', crop: 'ngo', cropName: 'Chuẩn bị trồng', areaHa: 3.7, irrigated: false, variety: '—', manager: 'Tùng', plantDate: '2026-12-10', stage: 'Đang làm đất', stageKey: 'lam_dat',
    polygon: [[112, 760], [415, 1045], [470, 1100], [350, 1235], [240, 1180], [60, 1040], [30, 980], [62, 890]] },
  { id: 'D5', code: 'D5', crop: 'ngo', cropName: 'Ngô ủ chua', areaHa: 1.5, irrigated: false, variety: 'CP888', manager: 'A Pư', plantDate: '2026-11-11', stage: '19 ngày · 4–5 lá', stageKey: 'gieo',
    polygon: [[625, 815], [680, 822], [750, 870], [725, 940], [600, 1000], [510, 1100], [470, 1100], [415, 1045]] },
  { id: 'D6', code: 'D6', crop: 'co', cropName: 'Cỏ Mulato', areaHa: 0.4, irrigated: false, variety: 'Mulato II', manager: 'A Pư', plantDate: '2026-04-02', regrowthDays: 45, stage: 'Tái sinh · 20 ngày', stageKey: 'tai_sinh',
    polygon: [[666, 800], [720, 740], [800, 652], [830, 630], [836, 720], [780, 800], [690, 820]] },
];

export const CROP_STAGE_COLOR: Record<Plot['stageKey'], string> = {
  bo_trong: '#E7E5E4', lam_dat: '#A8A29E', gieo: '#BEF264', sinh_truong: '#65A30D', thu_hoach: '#D97706', tai_sinh: '#86EFAC', san_cat: '#15803D',
};
export const CROP_STAGE_LABEL: Record<Plot['stageKey'], string> = {
  bo_trong: 'Đất trống', lam_dat: 'Làm đất', gieo: 'Mới gieo', sinh_truong: 'Sinh trưởng', thu_hoach: 'Đã thu hoạch', tai_sinh: 'Cỏ tái sinh', san_cat: 'Đang cắt',
};

/** Lịch bón phân */
export interface Fertilizing {
  id: string;
  plotId: string;
  date: string;
  fertilizer: string;
  kg: number;
  status: 'ke_hoach' | 'da_bon';
  by?: string;
  photos?: string[];
}
export const FERTILIZERS = ['Phân chuồng ủ hoai', 'Urê', 'NPK 16-16-8', 'Lân', 'Kali'];
export const FERT_SEED: Fertilizing[] = [
  { id: 'BP-01', plotId: 'T2', date: '2026-11-30', fertilizer: 'Urê', kg: 250, status: 'ke_hoach' },
  { id: 'BP-02', plotId: 'T1', date: '2026-12-02', fertilizer: 'Phân chuồng ủ hoai', kg: 6000, status: 'ke_hoach' },
  { id: 'BP-03', plotId: 'D1', date: '2026-11-28', fertilizer: 'Urê', kg: 210, status: 'da_bon', by: 'Tùng', photos: ['Bón thúc D1'] },
  { id: 'BP-04', plotId: 'T3', date: '2026-11-20', fertilizer: 'NPK 16-16-8', kg: 200, status: 'da_bon', by: 'A Pư', photos: ['Bón T3'] },
  { id: 'BP-05', plotId: 'D5', date: '2026-12-05', fertilizer: 'NPK 16-16-8', kg: 300, status: 'ke_hoach' },
];

/** Lượt kiểm tra vùng trồng — ảnh báo cáo + ảnh nhân công */
export interface Inspection {
  id: string;
  plotId: string;
  date: string;
  at: string;
  by: string;
  note: string;
  photos: string[];
  workers: number;
  work: string;
  workerPhotos: string[];
  growth?: Growth;
  issues?: string[];
  /** Chiều cao cây trung bình (cm). */
  heightCm?: number;
}
/** Tình trạng phát triển ghi khi kiểm tra lô. */
export type Growth = 'tot' | 'binh_thuong' | 'cham';
export const GROWTH_LABEL: Record<Growth, string> = { tot: 'Phát triển tốt', binh_thuong: 'Bình thường', cham: 'Phát triển chậm' };
export const CROP_ISSUES = ['Sâu bệnh', 'Cỏ dại', 'Thiếu nước', 'Úng nước', 'Thiếu phân', 'Đổ ngã', 'Chuột / gia súc phá'] as const;

export const WORK_KINDS = ['Cắt cỏ', 'Bón phân', 'Tưới', 'Làm cỏ dại', 'Gieo trồng', 'Phun thuốc', 'Không có người làm'];
export const INSPECT_SEED: Inspection[] = [
  { id: 'KT-1130-01', plotId: 'T1', date: '2026-11-30', at: '2026-11-30T06:30', by: 'u-tung', note: 'Cỏ cao 1,2 m, đủ cắt. Bắt đầu cắt từ góc Bắc.', photos: ['Lô T1'], workers: 4, work: 'Cắt cỏ', workerPhotos: ['Tổ cắt cỏ T1'], growth: 'tot', issues: [], heightCm: 120 },
  { id: 'KT-1129-01', plotId: 'D1', date: '2026-11-29', at: '2026-11-29T08:10', by: 'u-tung', note: 'Ngô trổ cờ đều, có sâu keo rải rác góc Tây — cần phun.', photos: ['Lô D1'], workers: 0, work: 'Không có người làm', workerPhotos: [], growth: 'binh_thuong', issues: ['Sâu bệnh'], heightCm: 210 },
  { id: 'KT-1129-02', plotId: 'T2', date: '2026-11-29', at: '2026-11-29T09:00', by: 'u-tung', note: 'Cắt xong lứa 6, tưới ngay sau cắt.', photos: ['Lô T2'], workers: 5, work: 'Cắt cỏ', workerPhotos: ['Nhân công T2'], growth: 'tot', issues: [] },
  { id: 'KT-1128-01', plotId: 'D6', date: '2026-11-28', at: '2026-11-28T15:20', by: 'u-tung', note: 'Cỏ Mulato lên chậm, lá vàng — đất khô, không có tưới.', photos: [], workers: 0, work: 'Không có người làm', workerPhotos: [], growth: 'cham', issues: ['Thiếu nước', 'Thiếu phân'], heightCm: 35 },
];

/** Kho ảo của lô: "cat" = cắt & cân vào kho ảo; "chuyen" = chuyển ra (kho / ủ / cho ăn). */
export type HarvestDest = 'kho' | 'u' | 'cho_an';
export const DEST_LABEL: Record<HarvestDest, string> = { kho: 'Nhập kho thức ăn', u: 'Đi ủ chua', cho_an: 'Cho ăn luôn' };
export interface HarvestLog {
  id: string;
  plotId: string;
  date: string;
  time: string;
  kind: 'cat' | 'chuyen';
  product: 'co_tuoi' | 'ngo_cay';
  kg: number;
  dest?: HarvestDest;
  khuId?: string;
  by: string;
  photos: string[];
  /** Mùa vụ của lô lúc thu hoạch. */
  seasonId?: string;
  /** Các lần cân (từng xe / từng bao) — phiếu thành phẩm. */
  loads?: number[];
  note?: string;
}
export const PRODUCT_LABEL = { co_tuoi: 'Cỏ tươi', ngo_cay: 'Ngô cây' } as const;

const cut = (id: string, plotId: string, seasonId: string, date: string, product: HarvestLog['product'], loads: number[], photos: string[] = []): HarvestLog =>
  ({ id, plotId, seasonId, date, time: '08:00', kind: 'cat', product, kg: loads.reduce((a, b) => a + b, 0), loads, by: 'u-tung', photos });
const out = (id: string, plotId: string, seasonId: string, date: string, product: HarvestLog['product'], kg: number, dest: HarvestDest, khuId?: string): HarvestLog =>
  ({ id, plotId, seasonId, date, time: '09:00', kind: 'chuyen', product, kg, dest, khuId, by: 'u-tung', photos: [] });

/** "cat" = phiếu thành phẩm (cân lúc thu hoạch); "chuyen" = đưa đi cho ăn / ủ / nhập kho. */
export const HARVEST_SEED: HarvestLog[] = [
  // Vụ ngô ủ chua D3 (06–09/2026) — đã kết thúc
  cut('TP-0918-01', 'D3', 'MV-D3-2606', '2026-09-18', 'ngo_cay', [6200, 5900, 6100, 6400, 5800, 6000]),
  out('KA-0918-02', 'D3', 'MV-D3-2606', '2026-09-18', 'ngo_cay', 36400, 'u'),
  cut('TP-0919-01', 'D3', 'MV-D3-2606', '2026-09-19', 'ngo_cay', [6300, 6100, 5900, 6200, 6500, 6000, 5700]),
  out('KA-0919-02', 'D3', 'MV-D3-2606', '2026-09-19', 'ngo_cay', 42700, 'u'),
  cut('TP-0920-01', 'D3', 'MV-D3-2606', '2026-09-20', 'ngo_cay', [6000, 6200, 5800, 6100, 5900]),
  out('KA-0920-02', 'D3', 'MV-D3-2606', '2026-09-20', 'ngo_cay', 30000, 'u'),
  // Cỏ T2 — các lứa cắt gần đây
  cut('TP-1015-01', 'T2', 'MV-T2-2505', '2026-10-15', 'co_tuoi', [2600, 2500, 2700, 2400, 2600, 2700, 2500, 2600, 2400, 2600, 2500, 2600, 2700, 2500, 2400, 2600, 2500, 2600, 2400, 2500, 2600, 2700, 2500, 2600, 2400, 2500]),
  out('KA-1015-02', 'T2', 'MV-T2-2505', '2026-10-15', 'co_tuoi', 66200, 'u'),
  cut('TP-1129-01', 'T2', 'MV-T2-2505', '2026-11-29', 'co_tuoi', [2600, 2600], ['Cân cỏ T2']),
  { id: 'KA-1129-02', plotId: 'T2', seasonId: 'MV-T2-2505', date: '2026-11-29', time: '10:00', kind: 'chuyen', product: 'co_tuoi', kg: 3000, dest: 'u', by: 'u-tung', photos: ['Đưa vào hố ủ'] },
  { id: 'KA-1129-03', plotId: 'T2', seasonId: 'MV-T2-2505', date: '2026-11-29', time: '11:15', kind: 'chuyen', product: 'co_tuoi', kg: 2200, dest: 'kho', by: 'u-tung', photos: ['Nhập kho TA'] },
  // Cỏ T1 — sáng nay
  cut('TP-1020-01', 'T1', 'MV-T1-2507', '2026-10-20', 'co_tuoi', [2800, 2900, 2700, 2800, 3000, 2900, 2800, 2700, 2900, 2800, 3000, 2900, 2800, 2700, 2900, 2800, 3000, 2900, 2800, 2700, 2900, 2800, 3000, 2900, 2800, 2700, 2900, 2800, 3000, 2900]),
  out('KA-1020-02', 'T1', 'MV-T1-2507', '2026-10-20', 'co_tuoi', 85500, 'u'),
  { id: 'TP-1130-01', plotId: 'T1', seasonId: 'MV-T1-2507', date: '2026-11-30', time: '07:10', kind: 'cat', product: 'co_tuoi', kg: 3200, loads: [1600, 1600], by: 'u-tung', photos: ['Cân cỏ T1'] },
  { id: 'KA-1130-02', plotId: 'T1', seasonId: 'MV-T1-2507', date: '2026-11-30', time: '07:40', kind: 'chuyen', product: 'co_tuoi', kg: 2000, dest: 'cho_an', khuId: 'K2', by: 'u-tung', photos: ['Chở cỏ vào khu 2'] },
];

// ===================== Mùa vụ & chi phí lô =====================
/** Một vụ trồng của lô: ngô = từ gieo đến thu hoạch; cỏ lâu năm = từ trồng đến khi phá đi trồng lại. */
export interface Season {
  id: string;
  plotId: string;
  crop: 'ngo' | 'co';
  cropName: string;
  variety: string;
  startDate: string;
  /** Ngày dự kiến thu hoạch (ngô) — để lên kế hoạch. */
  expectedHarvest?: string;
  endDate?: string;
  status: 'dang_trong' | 'ket_thuc';
  note?: string;
}

export const SEASONS_SEED: Season[] = [
  { id: 'MV-D3-2606', plotId: 'D3', crop: 'ngo', cropName: 'Ngô ủ chua', variety: 'NK7328', startDate: '2026-06-20', expectedHarvest: '2026-09-18', endDate: '2026-09-20', status: 'ket_thuc' },
  { id: 'MV-T1-2507', plotId: 'T1', crop: 'co', cropName: 'Cỏ Mombasa', variety: 'Mombasa', startDate: '2025-07-02', status: 'dang_trong' },
  { id: 'MV-T2-2505', plotId: 'T2', crop: 'co', cropName: 'Cỏ voi', variety: 'VA06', startDate: '2025-05-20', status: 'dang_trong' },
  { id: 'MV-T3-2506', plotId: 'T3', crop: 'co', cropName: 'Cỏ voi', variety: 'VA06', startDate: '2025-06-10', status: 'dang_trong' },
  { id: 'MV-T4-2603', plotId: 'T4', crop: 'co', cropName: 'Cỏ Mombasa', variety: 'Mombasa', startDate: '2026-03-15', status: 'dang_trong' },
  { id: 'MV-T5-2506', plotId: 'T5', crop: 'co', cropName: 'Cỏ voi (vườn giống)', variety: 'VA06', startDate: '2025-06-10', status: 'dang_trong' },
  { id: 'MV-D1-2610', plotId: 'D1', crop: 'ngo', cropName: 'Ngô ủ chua', variety: 'NK7328', startDate: '2026-10-08', expectedHarvest: '2027-01-05', status: 'dang_trong' },
  { id: 'MV-D5-2611', plotId: 'D5', crop: 'ngo', cropName: 'Ngô ủ chua', variety: 'CP888', startDate: '2026-11-11', expectedHarvest: '2027-02-08', status: 'dang_trong' },
  { id: 'MV-D6-2604', plotId: 'D6', crop: 'co', cropName: 'Cỏ Mulato', variety: 'Mulato II', startDate: '2026-04-02', status: 'dang_trong' },
];

export type CostKind = 'giong' | 'phan_bon' | 'thuoc' | 'cong' | 'may_dau' | 'tuoi' | 'khac';
export const COST_KIND_LABEL: Record<CostKind, string> = { giong: 'Giống', phan_bon: 'Phân bón', thuoc: 'Thuốc BVTV', cong: 'Nhân công', may_dau: 'Máy & dầu', tuoi: 'Tưới', khac: 'Khác' };
export const COST_KIND_COLOR: Record<CostKind, string> = { giong: '#65A30D', phan_bon: '#CA8A04', thuoc: '#DC2626', cong: '#0F766E', may_dau: '#475569', tuoi: '#0369A1', khac: '#6B7280' };

export interface PlotCost {
  id: string;
  plotId: string;
  seasonId?: string;
  date: string;
  kind: CostKind;
  desc: string;
  amountLAK: number;
  by: string;
  at: string;
}

const PC = (id: string, plotId: string, seasonId: string, date: string, kind: CostKind, desc: string, amountLAK: number): PlotCost => ({ id, plotId, seasonId, date, kind, desc, amountLAK, by: 'u-tung', at: `${date}T17:00` });
export const PLOT_COSTS_SEED: PlotCost[] = [
  PC('CP-D3-01', 'D3', 'MV-D3-2606', '2026-06-18', 'may_dau', 'Cày bừa 3 ha (máy cày MC-01, 95 L dầu)', 4_200_000),
  PC('CP-D3-02', 'D3', 'MV-D3-2606', '2026-06-20', 'giong', 'Giống ngô NK7328 — 60 kg', 9_600_000),
  PC('CP-D3-03', 'D3', 'MV-D3-2606', '2026-06-20', 'phan_bon', 'NPK 16-16-8 bón lót 600 kg', 7_800_000),
  PC('CP-D3-04', 'D3', 'MV-D3-2606', '2026-07-15', 'phan_bon', 'Urê bón thúc 450 kg', 5_400_000),
  PC('CP-D3-05', 'D3', 'MV-D3-2606', '2026-07-28', 'thuoc', 'Phun sâu keo mùa thu', 1_900_000),
  PC('CP-D3-06', 'D3', 'MV-D3-2606', '2026-09-20', 'cong', 'Công thu hoạch 3 ngày × 8 người', 4_800_000),
  PC('CP-T2-01', 'T2', 'MV-T2-2505', '2026-10-16', 'phan_bon', 'Urê sau cắt 250 kg', 3_000_000),
  PC('CP-T2-02', 'T2', 'MV-T2-2505', '2026-11-29', 'cong', 'Công cắt cỏ 5 người', 1_000_000),
  PC('CP-T1-01', 'T1', 'MV-T1-2507', '2026-10-21', 'phan_bon', 'Phân chuồng ủ hoai 6 tấn', 2_400_000),
  PC('CP-T1-02', 'T1', 'MV-T1-2507', '2026-11-15', 'tuoi', 'Điện bơm tưới tháng 11', 850_000),
  PC('CP-D1-01', 'D1', 'MV-D1-2610', '2026-10-08', 'giong', 'Giống ngô NK7328 — 16 kg', 2_560_000),
  PC('CP-D1-02', 'D1', 'MV-D1-2610', '2026-11-28', 'phan_bon', 'Urê bón thúc 210 kg', 2_520_000),
];
