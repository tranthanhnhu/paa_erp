// Thông báo mẫu (dữ liệu demo)
import type { Notification } from '@/domain/model';

export const NOTIFICATIONS_SEED: Notification[] = [
  { id: 'N-1', at: '2026-11-30T06:40', title: 'Thú y xác nhận nguyên nhân chết PAA-0150', body: 'Chướng hơi dạ cỏ cấp, không truyền nhiễm. Phiếu chờ Huna duyệt.', kind: 'cho_duyet', level: 'tb', to: ['u-huna', 'u-chien'], link: '/farm/approvals/BC-0150', linkLabel: 'Xem phiếu' },
  { id: 'N-2', at: '2026-11-30T08:05', title: 'Xuất bán 12 con đã qua thú y', body: 'Chờ duyệt — không có con nào đang ngừng thuốc ✓', kind: 'cho_duyet', level: 'tb', to: ['u-huna'], link: '/farm/approvals/DX-1130-01', linkLabel: 'Duyệt' },
  { id: 'N-3', at: '2026-11-30T06:20', title: 'Phiếu xuất 40 cuộn rơm chờ bạn xác nhận', body: 'Kho thức ăn → Khu 1, 2 (Tuấn lập)', kind: 'cho_duyet', level: 'thap', to: ['u-chien'], link: '/warehouse/txn/PX-TA-1130-01', linkLabel: 'Xác nhận' },
  { id: 'N-4', at: '2026-11-30T06:00', title: 'PAA Farm đã chạy trên máy chủ', body: 'Mọi người dùng chung một dữ liệu — phiếu ai ghi, người có quyền đều thấy ngay.', kind: 'he_thong', level: 'thap', to: ['*'] },
  { id: 'N-5', at: '2026-11-30T07:45', title: 'Lô T1 còn 1.200 kg cỏ trong kho ảo', body: 'Chuyển đi: nhập kho, đi ủ hoặc cho ăn luôn.', kind: 'canh_bao', level: 'thap', to: ['u-tung'], link: '/crop/harvest?plot=T1', linkLabel: 'Chuyển' },
  { id: 'N-6', at: '2026-11-29T16:45', title: 'Máy cày MC-01 rò dầu thủy lực', body: 'Hùng báo — vẫn chạy được.', kind: 'canh_bao', level: 'tb', to: ['u-huna', 'u-tuan'], link: '/work/BC-1129-apu', linkLabel: 'Xem' },
];
