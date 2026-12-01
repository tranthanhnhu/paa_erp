// Phê duyệt — Huna duyệt: xuất bán, bò chết, mua hàng

export type ApprovalKind = 'xuat_ban' | 'bo_chet' | 'mua_hang';
export type ApprovalStatus = 'cho_xac_nhan' | 'cho_duyet' | 'da_duyet' | 'da_mua' | 'tu_choi';

/** Dòng hàng đề xuất mua: chọn từ danh mục kho (itemId) hoặc gõ tên hàng mới. */
export interface PurchaseLine { name: string; qty: number; unit: string; price: number; itemId?: string }

export const APPROVAL_KIND_LABEL: Record<ApprovalKind, string> = {
  xuat_ban: 'Xuất bán',
  bo_chet: 'Bò chết',
  mua_hang: 'Mua hàng',
};

export interface HistoryStep {
  at: string;
  by: string;
  text: string;
}

export interface Approval {
  id: string;
  kind: ApprovalKind;
  title: string;
  requestedBy: string;
  at: string;
  status: ApprovalStatus;
  animalIds?: string[];
  pricePerKg?: number;
  buyer?: string;
  cause?: string;
  photos?: string[];
  items?: PurchaseLine[];
  /** Đề xuất mua: cần gấp. */
  urgent?: boolean;
  /** Đề xuất mua: đã mua — số tiền thực chi (₭) và phiếu chi liên kết. */
  paidLAK?: number;
  cashId?: string;
  refId?: string;
  note?: string;
  history: HistoryStep[];
  decidedBy?: string;
  reason?: string;
}

const tags = (from: number, to: number) => Array.from({ length: to - from + 1 }, (_, i) => `PAA-${String(from + i).padStart(4, '0')}`);

export const APPROVALS_SEED: Approval[] = [
  {
    id: 'DX-1130-01', kind: 'xuat_ban', title: 'Xuất bán 12 con – nhóm Bò xuất', requestedBy: 'u-chien', at: '2026-11-30T07:30', status: 'cho_duyet',
    animalIds: tags(366, 377), pricePerKg: 40_000, buyer: 'Thương lái Somsak', photos: ['Ảnh 1', 'Ảnh 2'],
    history: [
      { at: '2026-11-30T07:30', by: 'u-chien', text: 'Lập đề nghị xuất bán' },
      { at: '2026-11-30T08:05', by: 'u-thuy', text: 'Thú y xác nhận sức khỏe đạt' },
    ],
  },
  {
    id: 'BC-0150', kind: 'bo_chet', title: 'Bò chết PAA-0150 – Khu 2', requestedBy: 'u-chien', at: '2026-11-30T05:50', status: 'cho_duyet',
    animalIds: ['PAA-0150'], cause: 'Bệnh thường', photos: ['Ảnh 1', 'Ảnh 2', 'Ảnh 3'], note: 'Phát hiện 05:30, bụng chướng to.',
    history: [
      { at: '2026-11-30T05:50', by: 'u-chien', text: 'Báo bò chết (3 ảnh)' },
      { at: '2026-11-30T06:40', by: 'u-thuy', text: 'Thú y xác nhận: chướng hơi dạ cỏ cấp, không truyền nhiễm. Đã chôn xác & khử trùng.' },
    ],
  },
  {
    id: 'MH-1129-01', kind: 'mua_hang', title: 'Mua 2 tấn cám hỗn hợp', requestedBy: 'u-tuan', at: '2026-11-29T15:30', status: 'cho_duyet',
    items: [{ name: 'Cám hỗn hợp', qty: 2000, unit: 'kg', price: 9000, itemId: 'TA-CAM' }], note: 'Tồn 1.850 kg, dùng ≈ 1.300 kg/ngày theo chế độ ăn mới.', urgent: true,
    history: [{ at: '2026-11-29T15:30', by: 'u-tuan', text: 'Gửi đề xuất mua cho kế toán' }],
  },
  {
    id: 'MH-1130-02', kind: 'mua_hang', title: 'Mua giống ngô CP888 + thuốc sâu keo', requestedBy: 'u-tung', at: '2026-11-30T09:20', status: 'da_duyet',
    items: [{ name: 'Giống ngô CP888', qty: 40, unit: 'kg', price: 165_000 }, { name: 'Thuốc trừ sâu keo (Emamectin)', qty: 4, unit: 'chai', price: 95_000 }],
    note: 'Gieo D4 ngày 10/12 (3,7 ha). Phun D1 đang có sâu keo.',
    history: [{ at: '2026-11-30T09:20', by: 'u-tung', text: 'Gửi đề xuất mua cho kế toán' }, { at: '2026-11-30T10:05', by: 'u-quang', text: 'Kế toán duyệt — sẽ mua' }], decidedBy: 'u-quang',
  },
  {
    id: 'MH-1126-01', kind: 'mua_hang', title: 'Mua 4 tấm tôn sửa mái kho', requestedBy: 'u-tuan', at: '2026-11-26T08:00', status: 'da_mua',
    items: [{ name: 'Tôn lạnh 0,4 mm × 3 m', qty: 4, unit: 'tấm', price: 210_000 }], paidLAK: 860_000,
    history: [{ at: '2026-11-26T08:00', by: 'u-tuan', text: 'Gửi đề xuất mua cho kế toán' }, { at: '2026-11-26T09:00', by: 'u-quang', text: 'Kế toán duyệt — sẽ mua' }, { at: '2026-11-27T15:00', by: 'u-quang', text: 'Đã mua · 860.000 ₭' }], decidedBy: 'u-quang',
  },
  {
    id: 'DX-1129-02', kind: 'xuat_ban', title: 'Xuất bán 6 con – nhóm Bò xuất', requestedBy: 'u-chien', at: '2026-11-29T16:00', status: 'cho_duyet',
    animalIds: tags(378, 383), pricePerKg: 40_000, buyer: 'Lò mổ Paksan', photos: ['Ảnh 1'],
    history: [{ at: '2026-11-29T16:00', by: 'u-chien', text: 'Lập đề nghị xuất bán' }],
  },
];
