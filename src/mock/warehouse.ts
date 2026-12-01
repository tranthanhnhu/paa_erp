// 4 kho — yêu cầu 30/11. Xăng dầu nằm trong kho vật dụng máy móc.

export type WhCode = 'TA' | 'MM' | 'NN' | 'TY';

export interface Warehouse {
  code: WhCode;
  name: string;
  short: string;
  desc: string;
  color: string;
  countFreq: string;
}

export const WAREHOUSES: Warehouse[] = [
  { code: 'TA', name: 'Kho thức ăn', short: 'Thức ăn', desc: 'Cám, rơm, mật rỉ đường, men rượu, khoáng… và cỏ / ủ chua nhận từ vùng trồng', color: '#D97706', countFreq: 'Kiểm kê hằng tuần' },
  { code: 'MM', name: 'Kho vật dụng máy móc', short: 'Máy móc', desc: 'Máy cày, máy múc, xe máy, phụ tùng — và xăng dầu (có đo mức bồn)', color: '#475569', countFreq: 'Dầu đo hằng ngày · kho kiểm hằng tháng' },
  { code: 'NN', name: 'Kho nông nghiệp', short: 'Nông nghiệp', desc: 'Cuốc, xẻng, liềm, dao, cưa… cho mượn / trả', color: '#65A30D', countFreq: 'Kiểm kê hằng tháng' },
  { code: 'TY', name: 'Kho thú y', short: 'Thú y', desc: 'Thuốc, vắc-xin cho bò — có số lô & hạn dùng', color: '#DC2626', countFreq: 'Kiểm 2 tuần/lần (hạn dùng)' },
];
export const WH = Object.fromEntries(WAREHOUSES.map((w) => [w.code, w])) as Record<WhCode, Warehouse>;

export interface Item {
  id: string;
  wh: WhCode;
  name: string;
  group: string;
  unit: string;
  minStock: number;
  opening: number;
  inQty: number;
  outQty: number;
  price: number;
  location: string;
  kind: 'vat_tu' | 'tai_san' | 'nhien_lieu';
  /** Người đang giữ (máy móc là tài sản). */
  holder?: string;
  /** Ảnh mặt hàng (nhãn ảnh mẫu, hoặc ảnh thật người dùng chụp). */
  photo?: string;
}

const I = (id: string, wh: WhCode, name: string, group: string, unit: string, minStock: number, opening: number, inQty: number, outQty: number, price: number, location: string, kind: Item['kind'] = 'vat_tu', holder?: string): Item => ({ id, wh, name, group, unit, minStock, opening, inQty, outQty, price, location, kind, holder, photo: name });

export const ITEMS_SEED: Item[] = [
  // Kho thức ăn
  I('TA-CAM', 'TA', 'Cám hỗn hợp', 'Tinh', 'kg', 1500, 2600, 4000, 4750, 9000, 'Kệ B1'),
  I('TA-ROM', 'TA', 'Rơm cuộn', 'Thô', 'cuộn', 60, 140, 40, 60, 45000, 'Kệ A1'),
  I('TA-MATRI', 'TA', 'Mật rỉ đường', 'Phụ gia', 'kg', 200, 600, 0, 220, 4500, 'Thùng phuy M1'),
  I('TA-MEN', 'TA', 'Men rượu', 'Phụ gia', 'kg', 5, 20, 0, 8, 60000, 'Tủ khô'),
  I('TA-KHOANG', 'TA', 'Khoáng', 'Khoáng', 'kg', 50, 70, 0, 32, 15000, 'Kệ C1'),
  I('TA-MUOI', 'TA', 'Muối', 'Khoáng', 'kg', 40, 120, 50, 62, 5000, 'Kệ C1'),
  I('TA-COTUOI', 'TA', 'Cỏ tươi (từ vùng trồng)', 'Thô', 'kg', 0, 0, 2200, 0, 600, 'Sân kho'),
  I('TA-UCHUA', 'TA', 'Ủ chua', 'Thô', 'tấn', 60, 183, 3, 0, 1_200_000, 'Hố ủ U1–U4'),
  // Kho vật dụng máy móc
  I('MM-MC01', 'MM', 'Máy cày 80 HP (MC-01)', 'Máy móc', 'chiếc', 0, 1, 0, 0, 980_000_000, 'Nhà máy', 'tai_san', 'Hùng'),
  I('MM-MX01', 'MM', 'Máy múc bánh xích (MX-01)', 'Máy móc', 'chiếc', 0, 1, 0, 0, 1_850_000_000, 'Bãi máy', 'tai_san', 'Khăm'),
  I('MM-XM01', 'MM', 'Xe máy công vụ (XM-01)', 'Phương tiện', 'chiếc', 0, 1, 0, 0, 28_000_000, 'Nhà xe', 'tai_san', 'Chiến'),
  I('MM-MB01', 'MM', 'Máy băm cỏ (MB-01)', 'Máy móc', 'chiếc', 0, 1, 0, 0, 85_000_000, 'Khu chuồng', 'tai_san', 'A Pư'),
  I('MM-LOCDAU', 'MM', 'Lọc dầu máy cày', 'Phụ tùng', 'cái', 2, 3, 0, 2, 280000, 'Tủ phụ tùng'),
  I('MM-NHOT', 'MM', 'Nhớt 15W-40', 'Dầu mỡ', 'L', 20, 60, 0, 18, 42000, 'Kệ dầu'),
  I('MM-DO', 'MM', 'Dầu DO', 'Xăng dầu', 'L', 500, 1200, 1000, 1758, 13500, 'Bồn tổng 3.000 L', 'nhien_lieu'),
  I('MM-XANG', 'MM', 'Xăng A95', 'Xăng dầu', 'L', 40, 80, 40, 52, 15500, 'Can 20 L', 'nhien_lieu'),
  // Kho nông nghiệp
  I('NN-CUOC', 'NN', 'Cuốc', 'Dụng cụ', 'cái', 4, 10, 0, 0, 90000, 'Giá D1'),
  I('NN-XENG', 'NN', 'Xẻng', 'Dụng cụ', 'cái', 4, 12, 0, 0, 85000, 'Giá D1'),
  I('NN-LIEM', 'NN', 'Liềm', 'Dụng cụ', 'cái', 6, 15, 0, 0, 40000, 'Giá D2'),
  I('NN-DAO', 'NN', 'Dao phát', 'Dụng cụ', 'cái', 4, 8, 0, 0, 70000, 'Giá D2'),
  I('NN-CUA', 'NN', 'Cưa tay', 'Dụng cụ', 'cái', 2, 4, 0, 0, 120000, 'Giá D3'),
  I('NN-BINHPHUN', 'NN', 'Bình phun 16 L', 'Dụng cụ', 'cái', 2, 5, 0, 0, 450000, 'Giá D3'),
  // Kho thú y: tạm chưa có — thêm từ danh sách thuốc gợi ý
];

export interface StockLot {
  id: string;
  itemId: string;
  lotNo: string;
  expiry: string;
  qty: number;
}
/** Kho thú y mẫu (chỉ dữ liệu demo — bản dùng thật để trống, Tuấn nhập khi mua thuốc về). */
export const TY_DEMO_ITEMS: Item[] = [
  I('TY-OXY', 'TY', 'Oxytetracycline LA', 'Kháng sinh', 'chai 100ml', 3, 2, 6, 2, 115_000, 'Tủ thuốc ngăn 1'),
  I('TY-IVM', 'TY', 'Ivermectin 1% (tẩy KST)', 'Ký sinh trùng', 'chai 100ml', 2, 3, 0, 1, 180_000, 'Tủ thuốc ngăn 1'),
  I('TY-ANA', 'TY', 'Analgin (hạ sốt)', 'Hạ sốt', 'chai 100ml', 2, 2, 0, 1, 60_000, 'Tủ thuốc ngăn 2'),
  I('TY-ADE', 'TY', 'Vitamin ADE', 'Bổ trợ', 'chai 100ml', 2, 1, 4, 0, 90_000, 'Tủ thuốc ngăn 2'),
  I('TY-LMLM', 'TY', 'Vắc-xin LMLM Aftovax', 'Vắc-xin', 'liều', 50, 40, 300, 0, 8_000, 'Tủ lạnh vắc-xin'),
  I('TY-BEN', 'TY', 'Thuốc sát trùng Benkocid', 'Sát trùng', 'lít', 2, 5, 5, 2, 210_000, 'Kệ hố sát trùng'),
];
export const LOTS_SEED: StockLot[] = [
  { id: 'L-OXY-1', itemId: 'TY-OXY', lotNo: 'OX2406', expiry: '2026-12-20', qty: 2 },
  { id: 'L-OXY-2', itemId: 'TY-OXY', lotNo: 'OX2511', expiry: '2028-05-31', qty: 4 },
  { id: 'L-IVM-1', itemId: 'TY-IVM', lotNo: 'IV2503', expiry: '2027-03-15', qty: 2 },
  { id: 'L-ANA-1', itemId: 'TY-ANA', lotNo: 'AN2501', expiry: '2027-01-10', qty: 1 },
  { id: 'L-ADE-1', itemId: 'TY-ADE', lotNo: 'AD2509', expiry: '2027-09-30', qty: 5 },
  { id: 'L-LMLM-1', itemId: 'TY-LMLM', lotNo: 'FMD2510', expiry: '2027-02-28', qty: 340 },
  { id: 'L-BEN-1', itemId: 'TY-BEN', lotNo: 'BK2504', expiry: '2028-04-30', qty: 8 },
];

export interface ToolLoan {
  id: string;
  itemId: string;
  holder: string;
  issueDate: string;
  dueDate: string;
  returnDate?: string;
  returnCondition?: 'tot' | 'hong_nhe' | 'hong' | 'mat';
  qty: number;
}
export const LOANS_SEED: ToolLoan[] = [
  { id: 'TM-01', itemId: 'NN-XENG', holder: 'A Pư', issueDate: '2026-11-25', dueDate: '2026-12-02', qty: 2 },
  { id: 'TM-02', itemId: 'NN-LIEM', holder: 'Tùng', issueDate: '2026-11-30', dueDate: '2026-11-30', qty: 4 },
  { id: 'TM-03', itemId: 'NN-CUA', holder: 'Bình', issueDate: '2026-11-20', dueDate: '2026-11-27', qty: 1 },
  { id: 'TM-04', itemId: 'NN-BINHPHUN', holder: 'Tùng', issueDate: '2026-11-28', dueDate: '2026-12-05', qty: 1 },
  { id: 'TM-05', itemId: 'NN-DAO', holder: 'Tâm', issueDate: '2026-11-10', dueDate: '2026-11-15', returnDate: '2026-11-15', returnCondition: 'tot', qty: 2 },
];

export type TxnStatus = 'nhap' | 'cho_xac_nhan' | 'da_xac_nhan' | 'cho_duyet' | 'da_duyet' | 'tu_choi' | 'da_huy';

export interface StockTxn {
  id: string;
  type: 'nhap' | 'xuat';
  wh: WhCode;
  date: string;
  time?: string;
  lines: { itemId: string; qty: number; lotNo?: string; expiry?: string }[];
  partner: string;
  target?: string;
  /** Xuất dầu: cho máy nào */
  machine?: string;
  receiverId?: string;
  note?: string;
  status: TxnStatus;
  createdBy: string;
  /** Ảnh: đường dẫn ảnh thật (/uploads/…) hoặc nhãn ảnh mẫu. */
  photos: string[];
}

export const TXNS_SEED: StockTxn[] = [
  { id: 'PX-TA-1130-01', type: 'xuat', wh: 'TA', date: '2026-11-30', time: '06:20', lines: [{ itemId: 'TA-ROM', qty: 40 }], partner: 'Chiến', target: 'Khu 1, 2 — cho ăn', receiverId: 'u-chien', status: 'cho_xac_nhan', createdBy: 'u-tuan', photos: ['Ảnh phiếu 1'] },
  { id: 'PX-MM-1129-01', type: 'xuat', wh: 'MM', date: '2026-11-29', time: '17:20', lines: [{ itemId: 'MM-DO', qty: 240 }], partner: 'Hùng', machine: 'Máy cày MC-01', target: 'Làm đất lô D4', status: 'da_xac_nhan', createdBy: 'u-tuan', photos: ['Ảnh phiếu 1', 'Ảnh phiếu 2'] },
  { id: 'PX-MM-1128-01', type: 'xuat', wh: 'MM', date: '2026-11-28', time: '16:40', lines: [{ itemId: 'MM-DO', qty: 270 }], partner: 'Khăm', machine: 'Máy múc MX-01', target: 'Đào hố ủ U5', status: 'da_xac_nhan', createdBy: 'u-tuan', photos: ['Ảnh phiếu 1', 'Ảnh phiếu 2'] },
  { id: 'PN-MM-1125-01', type: 'nhap', wh: 'MM', date: '2026-11-25', time: '11:00', lines: [{ itemId: 'MM-DO', qty: 1000 }], partner: 'Xe bồn Petro Lao', status: 'da_duyet', createdBy: 'u-tuan', photos: ['Ảnh phiếu 1', 'Ảnh phiếu 2'] },
  { id: 'PN-TA-1127-01', type: 'nhap', wh: 'TA', date: '2026-11-27', time: '09:30', lines: [{ itemId: 'TA-CAM', qty: 2000 }], partner: 'Vientiane Feed', status: 'da_duyet', createdBy: 'u-tuan', photos: ['Ảnh phiếu 1', 'Ảnh phiếu 2'] },
  { id: 'PX-NN-1130-01', type: 'xuat', wh: 'NN', date: '2026-11-30', time: '06:00', lines: [{ itemId: 'NN-LIEM', qty: 4 }], partner: 'Tùng', target: 'Mượn: cắt cỏ T1', status: 'da_xac_nhan', createdBy: 'u-tuan', photos: ['Ảnh phiếu 1'] },
];

/** Máy nhận dầu (chọn khi xuất dầu). */
export const FUEL_MACHINES = ['Máy cày MC-01', 'Máy múc MX-01', 'Xe máy XM-01', 'Máy băm cỏ MB-01', 'Xe tải XT-01', 'Máy phát điện', 'Máy bơm nước'];

// ===== Bồn dầu — đo mức bằng que, đổi ra lít theo barem (sửa ở Danh mục → Bồn dầu) =====
export interface FuelTank {
  id: string;
  name: string;
  /** Mặt hàng xăng dầu chứa trong bồn. */
  itemId: string;
  capacityL: number;
  /** Bồn trụ nằm: đường kính (cm) — dùng tính barem khi chưa nhập bảng barem riêng. */
  diameterCm: number;
  /** Bảng barem của nhà sản xuất: cm → lít. Có ≥ 2 dòng thì dùng bảng này (nội suy), bỏ qua công thức. */
  barem?: { cm: number; liters: number }[];
}
export const FUEL_TANKS: FuelTank[] = [{ id: 'BON', name: 'Bồn tổng', itemId: 'MM-DO', capacityL: 3000, diameterCm: 180 }];
/** Bồn đầu tiên (tương thích chỗ cũ). */
export const FUEL_TANK = FUEL_TANKS[0];
export const tanksOf = (itemId: string) => FUEL_TANKS.filter((t) => t.itemId === itemId);

/** Số lít ở độ sâu que đo h (cm): theo bảng barem nếu có, ngược lại tính hình học bồn trụ nằm. */
export function baremLiters(cm: number, tank: FuelTank = FUEL_TANKS[0] ?? FUEL_TANK): number {
  const rows = (tank.barem ?? []).filter((r) => Number.isFinite(r.cm) && Number.isFinite(r.liters)).sort((a, b) => a.cm - b.cm);
  if (rows.length >= 2) {
    if (cm <= rows[0].cm) return Math.round(rows[0].liters);
    for (let i = 1; i < rows.length; i++) {
      const a = rows[i - 1];
      const b = rows[i];
      if (cm <= b.cm) return Math.round(a.liters + ((b.liters - a.liters) * (cm - a.cm)) / Math.max(b.cm - a.cm, 1e-9));
    }
    return Math.round(rows[rows.length - 1].liters);
  }
  const r = tank.diameterCm / 2;
  const h = Math.min(Math.max(cm, 0), tank.diameterCm);
  const seg = r * r * Math.acos((r - h) / r) - (r - h) * Math.sqrt(Math.max(0, 2 * r * h - h * h));
  return Math.round((seg / (Math.PI * r * r)) * tank.capacityL);
}
export function baremTable(step = 10, tank: FuelTank = FUEL_TANKS[0] ?? FUEL_TANK) {
  if (tank.barem && tank.barem.length >= 2) return [...tank.barem].sort((a, b) => a.cm - b.cm);
  const rows: { cm: number; liters: number }[] = [];
  for (let cm = 0; cm <= tank.diameterCm; cm += step) rows.push({ cm, liters: baremLiters(cm, tank) });
  return rows;
}

/** Lần kiểm kê dầu: đo que (cm) hoặc nhập mức lít trực tiếp (phuy, can) + ảnh. */
export interface FuelCount {
  id: string;
  date: string;
  itemId: string;
  method: 'que_do' | 'nhap_lit';
  cm?: number;
  /** Đo que nhiều bồn cùng loại dầu: từng bồn. */
  readings?: { tankId: string; cm: number; liters: number }[];
  liters: number;
  book: number;
  photos: string[];
  by: string;
  note?: string;
}
export const FUEL_COUNTS_SEED: FuelCount[] = [
  { id: 'DM-1123', date: '2026-11-23', itemId: 'MM-DO', method: 'que_do', cm: 75.8, liters: baremLiters(75.8), book: 1200, photos: ['Ảnh que đo'], by: 'u-tuan' },
  { id: 'DM-1129', date: '2026-11-29', itemId: 'MM-DO', method: 'que_do', cm: 35.6, liters: baremLiters(35.6), book: 442, photos: ['Ảnh que đo'], by: 'u-tuan', note: 'Lệch trong ngưỡng ±1,5%' },
  { id: 'DM-1129-X', date: '2026-11-29', itemId: 'MM-XANG', method: 'nhap_lit', liters: 68, book: 68, photos: ['Ảnh que đo'], by: 'u-tuan' },
];

export const PURCHASE_TARGETS = ['Chăn nuôi', 'Vùng trồng', 'Máy móc', 'Chung'] as const;
