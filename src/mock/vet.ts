// Thú y — đánh giá đàn buổi sáng, ca bệnh, lịch tiêm

export type HealthStatus = 'tot' | 'theo_doi' | 'benh';
export const HEALTH_LABEL: Record<HealthStatus, string> = { tot: 'Tốt', theo_doi: 'Theo dõi', benh: 'Có bệnh' };

/** Một lượt đánh giá buổi sáng cho một khu. */
export interface MorningRound {
  id: string;
  date: string;
  khuId: string;
  at: string;
  by: string;
  groups: { stage: string; status: HealthStatus; note?: string }[];
  flagged: { tag: string; issue: string }[];
  photos: string[];
}

export const ROUNDS_SEED: MorningRound[] = [
  { id: 'DG-1130-K1', date: '2026-11-30', khuId: 'K1', at: '2026-11-30T06:15', by: 'u-thuy', groups: [{ stage: 'SS', status: 'tot' }, { stage: 'BE', status: 'theo_doi', note: '2 bê đi phân lỏng' }], flagged: [{ tag: 'PAA-0052', issue: 'Tiêu chảy nhẹ' }], photos: ['Khu 1 sáng', 'Bê PAA-0052'] },
  { id: 'DG-1129-K1', date: '2026-11-29', khuId: 'K1', at: '2026-11-29T06:20', by: 'u-thuy', groups: [{ stage: 'SS', status: 'tot' }, { stage: 'BE', status: 'tot' }], flagged: [], photos: ['Khu 1'] },
  { id: 'DG-1129-K2', date: '2026-11-29', khuId: 'K2', at: '2026-11-29T06:45', by: 'u-thuy', groups: [{ stage: 'VB', status: 'theo_doi', note: '1 con bỏ ăn' }, { stage: 'BX', status: 'tot' }], flagged: [{ tag: 'PAA-0150', issue: 'Bỏ ăn, sốt 40,8 °C' }], photos: ['Khu 2'] },
  { id: 'DG-1129-K3', date: '2026-11-29', khuId: 'K3', at: '2026-11-29T07:05', by: 'u-thuy', groups: [{ stage: 'CL', status: 'theo_doi', note: 'Ngày 7 cách ly' }, { stage: 'TR', status: 'tot' }], flagged: [], photos: ['Khu 3'] },
];

export const ROUND_CHECKS = ['Ăn uống bình thường', 'Đi lại, đứng nằm bình thường', 'Mắt, mũi, miệng sạch', 'Phân bình thường', 'Không ho, không thở gấp'];

export interface VetSchedule {
  id: string;
  disease: string;
  vaccine: string;
  pens: string[];
  stages: string[];
  heads: number;
  date: string;
  status: 'sap_toi' | 'hoan_thanh' | 'qua_han';
}

export const VET_SCHEDULES_SEED: VetSchedule[] = [
  { id: 'VS-01', disease: 'Lở mồm long móng (LMLM)', vaccine: 'Aftovax 3 type', pens: ['K2'], stages: ['VB'], heads: 290, date: '2026-11-27', status: 'qua_han' },
  { id: 'VS-02', disease: 'Tụ huyết trùng', vaccine: 'Pasteurella vaccine', pens: ['K1'], stages: ['SS'], heads: 44, date: '2026-12-01', status: 'sap_toi' },
  { id: 'VS-03', disease: 'Viêm da nổi cục', vaccine: 'Lumpyvax', pens: ['K3'], stages: ['TR'], heads: 12, date: '2026-12-03', status: 'sap_toi' },
  { id: 'VS-04', disease: 'Tẩy ký sinh trùng', vaccine: 'Ivermectin 1%', pens: ['K3'], stages: ['CL'], heads: 2, date: '2026-11-24', status: 'hoan_thanh' },
  { id: 'VS-05', disease: 'Lở mồm long móng (LMLM)', vaccine: 'Aftovax 3 type', pens: ['K2'], stages: ['BX'], heads: 21, date: '2026-11-12', status: 'hoan_thanh' },
];

export interface MedicalCase {
  id: string;
  animalId: string;
  date: string;
  symptoms: string[];
  temp: number;
  diagnosis: string;
  contagious: boolean;
  /** itemId/qty: thuốc lấy từ kho thú y (đã trừ tồn). */
  treatments: { drug: string; dose: string; days: number; itemId?: string; qty?: number }[];
  withdrawalDays: number;
  lastDoseDate: string;
  outcome: 'khoi' | 'dang_dieu_tri' | 'chet' | 'loai_thai';
  vet: string;
  photos?: string[];
}

export const MEDICAL_SEED: MedicalCase[] = [
  { id: 'BA-1124', animalId: 'PAA-0380', date: '2026-11-24', symptoms: ['Ho', 'Chảy nước mũi', 'Sốt'], temp: 40.2, diagnosis: 'Viêm phổi', contagious: false, treatments: [{ drug: 'Oxytetracycline LA', dose: '20 ml', days: 3 }], withdrawalDays: 7, lastDoseDate: '2026-11-26', outcome: 'dang_dieu_tri', vet: 'u-thuy' },
  { id: 'BA-1126', animalId: 'PAA-0200', date: '2026-11-26', symptoms: ['Què chân', 'Sưng móng'], temp: 39.4, diagnosis: 'Viêm móng', contagious: false, treatments: [{ drug: 'Penicillin–Streptomycin', dose: '15 ml', days: 5 }], withdrawalDays: 10, lastDoseDate: '2026-11-30', outcome: 'dang_dieu_tri', vet: 'u-thuy' },
  { id: 'BA-1128', animalId: 'PAA-0010', date: '2026-11-28', symptoms: ['Bỏ ăn'], temp: 39.6, diagnosis: 'Rối loạn tiêu hóa sau đẻ', contagious: false, treatments: [{ drug: 'Điện giải + vitamin', dose: '50 g', days: 3 }], withdrawalDays: 0, lastDoseDate: '2026-11-30', outcome: 'dang_dieu_tri', vet: 'u-thuy' },
  { id: 'BA-1129', animalId: 'PAA-0150', date: '2026-11-29', symptoms: ['Bỏ ăn', 'Sốt', 'Chướng hơi'], temp: 40.8, diagnosis: 'Chướng hơi dạ cỏ cấp', contagious: false, treatments: [{ drug: 'Thuốc chống chướng hơi', dose: '100 ml', days: 1 }], withdrawalDays: 0, lastDoseDate: '2026-11-29', outcome: 'chet', vet: 'u-thuy' },
];

export const SYMPTOMS = ['Sốt', 'Bỏ ăn', 'Ho', 'Chảy nước mũi', 'Tiêu chảy', 'Chướng hơi', 'Què chân', 'Sưng móng', 'Nổi cục da', 'Chảy dãi', 'Ve, rận', 'Gầy yếu'];

/** Danh sách thuốc gợi ý cho bò (kho thú y đang trống — chọn nhanh khi nhập). */
export const DRUG_CATALOG: { name: string; unit: string; group: string }[] = [
  { name: 'Vắc-xin LMLM Aftovax', unit: 'liều', group: 'Vắc-xin' },
  { name: 'Vắc-xin Tụ huyết trùng', unit: 'liều', group: 'Vắc-xin' },
  { name: 'Vắc-xin Viêm da nổi cục', unit: 'liều', group: 'Vắc-xin' },
  { name: 'Ivermectin 1% (tẩy KST)', unit: 'chai 100ml', group: 'Ký sinh trùng' },
  { name: 'Oxytetracycline LA', unit: 'chai 100ml', group: 'Kháng sinh' },
  { name: 'Penicillin–Streptomycin', unit: 'lọ', group: 'Kháng sinh' },
  { name: 'Analgin (hạ sốt)', unit: 'chai 100ml', group: 'Hạ sốt' },
  { name: 'Vitamin ADE', unit: 'chai 100ml', group: 'Bổ trợ' },
  { name: 'Điện giải + vitamin C', unit: 'gói', group: 'Bổ trợ' },
  { name: 'Thuốc chống chướng hơi', unit: 'chai', group: 'Tiêu hóa' },
  { name: 'Thuốc sát trùng Benkocid', unit: 'lít', group: 'Sát trùng' },
];
