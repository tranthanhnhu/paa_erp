// Work reports, issues, tasks — spec §6.K, §6.L (L04)
import type { Review, Routine, RoutineLog } from '@/domain/org';

export type IssueLevel = 'thap' | 'can_xu_ly' | 'khan_cap';
export type IssueStatus = 'moi' | 'dang_xu_ly' | 'da_xong';
export const ISSUE_LEVEL_LABEL: Record<IssueLevel, string> = { thap: 'Thấp', can_xu_ly: 'Cần xử lý', khan_cap: 'Khẩn cấp' };
export const ISSUE_TYPES = ['Bò', 'Máy', 'Kho', 'Thức ăn', 'Người', 'Khác'] as const;
export const ISSUE_STATUS_LABEL: Record<IssueStatus, string> = { moi: 'Mới', dang_xu_ly: 'Đang xử lý', da_xong: 'Đã xong' };

export interface Comment {
  id: string;
  userId: string;
  text: string;
  at: string;
  photos?: string[];
}

export interface WorkReport {
  id: string;
  userId: string;
  date: string;
  at: string;
  text: string;
  autoSummary: string[];
  /** Đường dẫn ảnh (/uploads/…) hoặc nhãn ảnh mẫu */
  photos: string[];
  issue?: {
    level: IssueLevel;
    type: (typeof ISSUE_TYPES)[number];
    desc: string;
    status: IssueStatus;
    assigneeId?: string;
    due?: string;
  };
  links?: { label: string; to: string }[];
  sentTo: string[];
  seenBy: string[];
  comments: Comment[];
}

export const REPORTS_SEED: WorkReport[] = [
  {
    id: 'BC-1130-chien', userId: 'u-chien', date: '2026-11-30', at: '2026-11-30T08:10',
    text: 'Cho ăn sáng xong cả 3 khu theo chế độ mới, A Pư và Bình làm. Bò vỗ béo ăn hết cám ủ men. Chuyển 6 con sang nhóm Bò xuất.',
    autoSummary: ['Cho ăn sáng: 3/3 khu (4 ảnh)', 'Chuyển nhóm 6 con → Bò xuất', 'Báo bò chết PAA-0150'],
    photos: ['Máng khu 1 sáng', 'Máng khu 2 sáng', 'Trộn cám men'],
    links: [{ label: 'Khu 2', to: '/herd/pens/K2' }, { label: 'Chế độ ăn', to: '/feed' }],
    sentTo: ['u-huna'], seenBy: ['u-huna'], comments: [],
  },
  {
    id: 'BC-1130-thuy', userId: 'u-thuy', date: '2026-11-30', at: '2026-11-30T06:50',
    text: 'Đánh giá đàn sáng khu 1: bò sinh sản tốt, 2 bê đi phân lỏng (PAA-0052) đang theo dõi. Khu 2, 3 đi tiếp sau 8 giờ.',
    autoSummary: ['Đánh giá đàn sáng: Khu 1'],
    photos: ['Khu 1 sáng', 'Bê PAA-0052'],
    links: [{ label: 'Đánh giá đàn', to: '/vet/round' }],
    sentTo: ['u-huna'], seenBy: [], comments: [],
  },
  {
    id: 'BC-1130-tung', userId: 'u-tung', date: '2026-11-30', at: '2026-11-30T08:00',
    text: 'Kiểm tra lô T1, cắt được 3,2 tấn cỏ, đã chở 2 tấn vào khu 2 cho ăn luôn. Còn 1,2 tấn trong kho ảo lô T1.',
    autoSummary: ['Kiểm tra vùng T1 (4 nhân công)', 'Cắt & cân 3.200 kg cỏ T1', 'Cho ăn luôn 2.000 kg → Khu 2'],
    photos: ['Lô T1', 'Tổ cắt cỏ T1', 'Cân cỏ T1'],
    links: [{ label: 'Lô T1', to: '/crop/plots/T1' }],
    sentTo: ['u-huna'], seenBy: [], comments: [],
  },
  {
    id: 'BC-1130-tuan', userId: 'u-tuan', date: '2026-11-30', at: '2026-11-30T07:10',
    text: 'Xuất 40 cuộn rơm cho Chiến, cho Tùng mượn 4 liềm. Kiểm kê kho thức ăn tuần trước lệch −2 cuộn rơm (ướt mốc).',
    autoSummary: ['Phiếu xuất PX-TA-1130-01 (40 cuộn rơm)', 'Phiếu xuất PX-NN-1130-01 (4 liềm)'],
    photos: ['Rơm ướt mốc'],
    issue: { level: 'can_xu_ly', type: 'Kho', desc: 'Mái kho thức ăn dột góc phía Bắc, rơm bị ướt mốc. Cần sửa trước mưa.', status: 'moi' },
    links: [{ label: 'Kho thức ăn', to: '/warehouse/TA' }],
    sentTo: ['u-huna'], seenBy: [], comments: [
      { id: 'cm1', userId: 'u-huna', text: 'Tách riêng rơm mốc, không cho bò ăn nhé.', at: '2026-11-30T07:30' },
      { id: 'cm2', userId: 'u-tuan', text: 'Dạ, đã để riêng góc kho ạ.', at: '2026-11-30T07:35' },
    ],
  },
  {
    id: 'BC-1130-quang', userId: 'u-quang', date: '2026-11-30', at: '2026-11-30T09:05',
    text: 'Chốt sổ thu chi tháng 11. Còn 3 phiếu chi thiếu hóa đơn, đã nhắc người chi tiền gửi ảnh.',
    autoSummary: [],
    photos: [],
    sentTo: ['u-huna'], seenBy: [], comments: [],
  },
  {
    id: 'BC-1129-apu', userId: 'u-apu', date: '2026-11-29', at: '2026-11-29T16:40',
    text: 'Cho ăn chiều khu 3, vệ sinh máng uống khu 1. Anh Hùng báo máy cày MC-01 rò dầu thủy lực, vẫn chạy được.',
    autoSummary: ['Cho ăn chiều: Khu 3 (1 ảnh)'],
    photos: ['Khu 3 chiều'],
    issue: { level: 'can_xu_ly', type: 'Máy', desc: 'Máy cày MC-01 rò dầu thủy lực, nhỏ giọt. Cần thay phớt xi-lanh.', status: 'dang_xu_ly', assigneeId: 'u-tuan', due: '2026-12-01' },
    links: [{ label: 'Kho máy móc', to: '/warehouse/MM' }],
    sentTo: ['u-huna'], seenBy: ['u-huna'], comments: [],
  },
];


export interface Task {
  id: string;
  title: string;
  assignees: string[];
  due: string;
  priority: 'thap' | 'tb' | 'cao';
  checklist: { text: string; done: boolean }[];
  requirePhoto: boolean;
  recurrence?: string;
  status: 'moi' | 'dang_lam' | 'xong';
  fromReportId?: string;
  createdBy: string;
  doneAt?: string;
  link?: string;
  donePhotos?: string[];
  /** Người làm trả lời / ghi chú khi báo xong. */
  doneNote?: string;
  doneBy?: string;
  /** Người làm thực tế (gõ tên — kể cả người không có tài khoản). */
  doneWorkers?: string[];
  /** Mảng việc (org.AREAS) nếu việc thuộc một mảng. */
  area?: string;
  /** Cấp trên / người giao kiểm tra kết quả. */
  review?: Review;
}

export const TASKS_SEED: Task[] = [
  { id: 'V-03', title: 'Tiêm LMLM bò vỗ béo (quá hạn 3 ngày)', assignees: ['u-thuy', 'u-chien'], due: '2026-11-27', priority: 'cao', checklist: [], requirePhoto: true, status: 'moi', createdBy: 'u-huna', link: '/vet/schedule' },
  { id: 'V-04', title: 'Sửa mái kho thức ăn góc phía Bắc', assignees: ['u-tuan'], due: '2026-12-01', priority: 'cao', checklist: [{ text: 'Mua 4 tấm tôn', done: false }, { text: 'Thay tôn', done: false }], requirePhoto: true, status: 'moi', fromReportId: 'BC-1130-tuan', createdBy: 'u-huna' },
  { id: 'V-05', title: 'Thay phớt xi-lanh máy cày MC-01', assignees: ['u-tuan'], due: '2026-12-01', priority: 'tb', checklist: [], requirePhoto: true, status: 'dang_lam', fromReportId: 'BC-1129-apu', createdBy: 'u-huna', link: '/warehouse/MM' },
  { id: 'V-08', title: 'Bón urê lô T2 sau cắt', assignees: ['u-tung'], due: '2026-11-30', priority: 'tb', checklist: [], requirePhoto: true, status: 'moi', createdBy: 'u-huna', link: '/crop/plots/T2', area: 'bon_phan' },
  { id: 'V-09', title: 'Đối chiếu chấm công tháng 11', assignees: ['u-quang'], due: '2026-11-30', priority: 'tb', checklist: [], requirePhoto: false, status: 'moi', createdBy: 'u-huna', link: '/accounting/attendance' },
  { id: 'V-10', title: 'Nhắc 3 phiếu chi thiếu hóa đơn', assignees: ['u-quang'], due: '2026-11-29', priority: 'thap', checklist: [], requirePhoto: false, status: 'xong', createdBy: 'u-huna', doneAt: '2026-11-29T10:00', link: '/cash/book', doneBy: 'u-quang', doneNote: 'Đã nhắc, còn 1 phiếu chờ hoá đơn bản gốc.' },
  { id: 'V-11', title: 'Dọn rơm mốc ra khỏi kho, phơi lại phần còn dùng được', assignees: ['u-apu'], due: '2026-11-30', priority: 'tb', checklist: [], requirePhoto: true, status: 'xong', createdBy: 'u-chien', doneAt: '2026-11-30T09:40', doneBy: 'u-apu', doneNote: 'Đã dọn 2 cuộn mốc ra bãi phân, phơi 3 cuộn ẩm.', doneWorkers: ['A Pư', 'Bình'], donePhotos: ['Rơm ướt mốc'] },
  { id: 'V-12', title: 'Sửa máng uống khu 3 bị rò', assignees: ['u-apu'], due: '2026-12-02', priority: 'tb', checklist: [], requirePhoto: true, status: 'moi', createdBy: 'u-chien' },
];

/** Việc định kỳ (lặp lại theo ngày / tuần / tháng) — mỗi lần làm ghi một RoutineLog. */
export const ROUTINES_SEED: Routine[] = [
  { id: 'DK-01', title: 'Cho ăn sáng 3 khu — chụp ảnh máng', area: 'cho_an', assignees: ['u-chien'], freq: 'ngay', days: [], time: '06:00', checklist: [], requirePhoto: true, link: '/feed/today', active: true, createdBy: 'u-huna', at: '2026-11-01T08:00' },
  { id: 'DK-02', title: 'Cho ăn chiều 3 khu — chụp ảnh máng', area: 'cho_an', assignees: ['u-chien'], freq: 'ngay', days: [], time: '15:30', checklist: [], requirePhoto: true, link: '/feed/today', active: true, createdBy: 'u-huna', at: '2026-11-01T08:00' },
  { id: 'DK-03', title: 'Trộn mẻ TMR bò vỗ béo', area: 'phoi_tron', assignees: ['u-chien'], freq: 'ngay', days: [], time: '05:30', checklist: [], requirePhoto: false, link: '/feed/mix', active: true, createdBy: 'u-huna', at: '2026-11-01T08:00' },
  { id: 'DK-04', title: 'Đánh giá đàn sáng 3 khu', area: 'danh_gia', assignees: ['u-thuy'], freq: 'ngay', days: [], time: '06:00', checklist: [], requirePhoto: true, link: '/vet/round', active: true, createdBy: 'u-huna', at: '2026-11-01T08:00' },
  { id: 'DK-05', title: 'Vệ sinh máng uống 3 khu', assignees: ['u-apu'], freq: 'tuan', days: [1, 4], time: '07:00', checklist: ['Khu 1', 'Khu 2', 'Khu 3'], requirePhoto: true, active: true, createdBy: 'u-chien', at: '2026-11-01T08:00' },
  { id: 'DK-06', title: 'Đo mức bồn dầu cuối ngày', area: 'kiem_ke', assignees: ['u-tuan'], freq: 'ngay', days: [], time: '17:00', checklist: [], requirePhoto: true, link: '/warehouse/fuel', active: true, createdBy: 'u-huna', at: '2026-11-01T08:00' },
  { id: 'DK-07', title: 'Kiểm kê kho thức ăn', area: 'kiem_ke', assignees: ['u-tuan'], freq: 'tuan', days: [1], checklist: [], requirePhoto: false, link: '/warehouse/count', active: true, createdBy: 'u-huna', at: '2026-11-01T08:00' },
  { id: 'DK-08', title: 'Đi kiểm tra các lô trồng', area: 'kiem_tra_vung', assignees: ['u-tung'], freq: 'ngay', days: [], time: '06:30', checklist: [], requirePhoto: true, link: '/crop/inspect', active: true, createdBy: 'u-huna', at: '2026-11-01T08:00' },
  { id: 'DK-09', title: 'Chốt sổ thu chi tháng', assignees: ['u-quang'], freq: 'thang', days: [31], checklist: ['Đối chiếu tiền mặt', 'Kiểm hoá đơn', 'Khoá sổ'], requirePhoto: false, link: '/cash/book', active: true, createdBy: 'u-huna', at: '2026-11-01T08:00' },
];

export const ROUTINE_LOGS_SEED: RoutineLog[] = [
  { id: 'DK-01|2026-11-30', routineId: 'DK-01', date: '2026-11-30', by: 'u-chien', at: '2026-11-30T07:25', photos: ['Máng khu 1 sáng'], workers: ['A Pư', 'Bình'] },
  { id: 'DK-03|2026-11-30', routineId: 'DK-03', date: '2026-11-30', by: 'u-chien', at: '2026-11-30T05:50', photos: [], note: 'Mẻ 1.000 kg', review: { ok: true, by: 'u-huna', at: '2026-11-30T08:30' } },
  { id: 'DK-04|2026-11-30', routineId: 'DK-04', date: '2026-11-30', by: 'u-thuy', at: '2026-11-30T06:50', photos: ['Khu 1 sáng'] },
  { id: 'DK-08|2026-11-30', routineId: 'DK-08', date: '2026-11-30', by: 'u-tung', at: '2026-11-30T06:35', photos: ['Lô T1'] },
  { id: 'DK-01|2026-11-29', routineId: 'DK-01', date: '2026-11-29', by: 'u-chien', at: '2026-11-29T07:10', photos: [] },
  { id: 'DK-02|2026-11-29', routineId: 'DK-02', date: '2026-11-29', by: 'u-chien', at: '2026-11-29T16:30', photos: ['Khu 2 chiều'] },
  { id: 'DK-03|2026-11-29', routineId: 'DK-03', date: '2026-11-29', by: 'u-chien', at: '2026-11-29T05:45', photos: [] },
  { id: 'DK-04|2026-11-29', routineId: 'DK-04', date: '2026-11-29', by: 'u-thuy', at: '2026-11-29T06:40', photos: [] },
  { id: 'DK-06|2026-11-29', routineId: 'DK-06', date: '2026-11-29', by: 'u-tuan', at: '2026-11-29T17:05', photos: [] },
  { id: 'DK-08|2026-11-29', routineId: 'DK-08', date: '2026-11-29', by: 'u-tung', at: '2026-11-29T08:10', photos: ['Lô D1'] },
  { id: 'DK-01|2026-11-28', routineId: 'DK-01', date: '2026-11-28', by: 'u-chien', at: '2026-11-28T07:00', photos: [] },
  { id: 'DK-02|2026-11-28', routineId: 'DK-02', date: '2026-11-28', by: 'u-chien', at: '2026-11-28T16:10', photos: [] },
  { id: 'DK-04|2026-11-28', routineId: 'DK-04', date: '2026-11-28', by: 'u-thuy', at: '2026-11-28T06:45', photos: [] },
  { id: 'DK-06|2026-11-28', routineId: 'DK-06', date: '2026-11-28', by: 'u-tuan', at: '2026-11-28T17:10', photos: [] },
];

export interface ReportSchedule {
  id: string;
  reportKey: string;
  title: string;
  frequency: string;
  recipients: string[];
  format: 'pdf' | 'xlsx';
  active: boolean;
}
export const SCHEDULES_SEED: ReportSchedule[] = [
  { id: 'RS-1', reportKey: 'tom_tat_ngay', title: 'Tóm tắt ngày', frequency: 'Hằng ngày 18:00', recipients: ['u-huna'], format: 'pdf', active: true },
  { id: 'RS-2', reportKey: 'so_thu_chi', title: 'Sổ thu chi tháng', frequency: 'Ngày 1 hằng tháng', recipients: ['u-huna', 'u-quang'], format: 'xlsx', active: true },
  { id: 'RS-3', reportKey: 'kiem_ke_dau', title: 'Kiểm kê dầu tuần', frequency: 'Thứ 2 hằng tuần 07:00', recipients: ['u-huna', 'u-tuan'], format: 'pdf', active: true },
];
