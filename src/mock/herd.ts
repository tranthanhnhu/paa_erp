import { seeded, round } from '@/lib/utils';
import { addDays, isoDate, TODAY } from '@/lib/format';

// ===== Nhóm đàn (yêu cầu 30/11): 5 nhóm bò + trâu =====
export interface StageGroup {
  code: string;
  name: string;
  short: string;
  species: 'bo' | 'trau';
  category: 'sinh_san' | 'vo_beo' | 'be' | 'xuat' | 'cach_ly' | 'trau';
  desc: string;
  /** Kept for weight/ADG colouring on the animal profile (kg/ngày). */
  targetADG: number | null;
  color: string;
  tint: string;
}

export const STAGES: StageGroup[] = [
  { code: 'SS', name: 'Bò sinh sản', short: 'Sinh sản', species: 'bo', category: 'sinh_san', desc: 'Bò cái chờ phối, mang thai, nuôi con', targetADG: null, color: '#BE185D', tint: '#FCE7F3' },
  { code: 'VB', name: 'Bò vỗ béo', short: 'Vỗ béo', species: 'bo', category: 'vo_beo', desc: 'Bò thịt đang nuôi lớn / vỗ béo', targetADG: 0.9, color: '#C2410C', tint: '#FFEDD5' },
  { code: 'BE', name: 'Bê con', short: 'Bê con', species: 'bo', category: 'be', desc: 'Bê theo mẹ và bê mới cai sữa', targetADG: 0.6, color: '#0F766E', tint: '#CCFBF1' },
  { code: 'BX', name: 'Bò xuất (chờ bán)', short: 'Bò xuất', species: 'bo', category: 'xuat', desc: 'Đủ cân, đang chờ bán', targetADG: 1.0, color: '#92400E', tint: '#FDE68A' },
  { code: 'CL', name: 'Bò cách ly', short: 'Cách ly', species: 'bo', category: 'cach_ly', desc: 'Bò mới nhập hoặc nghi bệnh lây', targetADG: null, color: '#7C3AED', tint: '#EDE9FE' },
  { code: 'TR', name: 'Trâu', short: 'Trâu', species: 'trau', category: 'trau', desc: 'Trâu nuôi chung một loại', targetADG: null, color: '#334155', tint: '#DBE4EE' },
];
export const STAGE = Object.fromEntries(STAGES.map((s) => [s.code, s])) as Record<string, StageGroup>;

// ===== Sơ đồ chuồng tạm: 3 khu =====
export interface Pen {
  id: string;
  code: string;
  zone: string;
  zoneName: string;
  type: string;
  capacity: number;
  stages: string[];
  avgEntryWeight: number;
}

export const PENS: Pen[] = [
  { id: 'K1', code: 'Khu 1', zone: 'K1', zoneName: 'Khu 1 — Sinh sản & bê con', type: 'Sinh sản + bê', capacity: 90, stages: ['SS', 'BE'], avgEntryWeight: 290 },
  { id: 'K2', code: 'Khu 2', zone: 'K2', zoneName: 'Khu 2 — Vỗ béo & bò xuất', type: 'Vỗ béo', capacity: 330, stages: ['VB', 'BX'], avgEntryWeight: 230 },
  { id: 'K3', code: 'Khu 3', zone: 'K3', zoneName: 'Khu 3 — Cách ly & trâu', type: 'Cách ly + trâu', capacity: 30, stages: ['CL', 'TR'], avgEntryWeight: 260 },
];
export const PEN = Object.fromEntries(PENS.map((p) => [p.id, p])) as Record<string, Pen>;

// ===== Cá thể =====
export type AnimalStatus = 'khoe' | 'dieu_tri' | 'cach_ly' | 'da_xuat' | 'chet';

export interface Animal {
  id: string;
  earTag: string;
  species: 'bo' | 'trau';
  stage: string;
  penId: string;
  sex: 'duc' | 'cai';
  breed: string;
  entryDate: string;
  entryWeight: number;
  prevWeight: number;
  prevWeighDate: string;
  currentWeight: number;
  lastWeighDate: string;
  status: AnimalStatus;
  withdrawalUntil?: string;
  withdrawalDrug?: string;
  purchaseBatchId: string;
  purchaseCost: number;
  ageMonths: number;
}

/** [khu, nhóm, số con, khoảng cân nặng, giới] — tổng 400 con. */
const ALLOC: [string, string, number, [number, number], 'duc' | 'cai' | 'mix'][] = [
  ['K1', 'SS', 44, [300, 380], 'cai'],
  ['K1', 'BE', 31, [40, 180], 'mix'],
  ['K2', 'VB', 290, [190, 410], 'duc'],
  ['K2', 'BX', 21, [415, 480], 'duc'],
  ['K3', 'CL', 2, [228, 244], 'duc'],
  ['K3', 'TR', 12, [260, 420], 'mix'],
];

const BREEDS_BO = ['Lai Brahman', 'Lai Sind', 'Brahman', 'Bò vàng Lào', 'Lai Charolais'];
const BATCHES = ['LN-2604', 'LN-2607', 'LN-2609'];

function genAnimals(): Animal[] {
  const rnd = seeded(20261130);
  const out: Animal[] = [];
  let n = 0;
  for (const [penId, stage, count, [lo, hi], sexRule] of ALLOC) {
    const st = STAGE[stage];
    for (let i = 0; i < count; i++) {
      n += 1;
      const tag = `PAA-${String(n).padStart(4, '0')}`;
      const w = round(lo + (hi - lo) * ((i + rnd()) / count), 0);
      const target = st.targetADG ?? 0.3;
      const adg = Math.max(0.05, target * (0.82 + rnd() * 0.34));
      const daysIn = stage === 'CL' ? 8 : st.category === 'be' ? Math.round(30 + rnd() * 150) : Math.round(60 + rnd() * 320);
      const sex = sexRule === 'mix' ? (rnd() < 0.5 ? 'duc' : 'cai') : sexRule;
      const entryWeight = stage === 'CL' ? w - 2 : st.category === 'be' ? round(25 + rnd() * 10, 0) : round(Math.max(120, w - daysIn * target * 0.9), 0);
      out.push({
        id: tag,
        earTag: tag,
        species: st.species,
        stage,
        penId,
        sex,
        breed: st.species === 'trau' ? 'Trâu nội' : BREEDS_BO[Math.floor(rnd() * BREEDS_BO.length)],
        entryDate: isoDate(addDays(TODAY, -daysIn)),
        entryWeight,
        prevWeight: round(w - adg * 30, 0),
        prevWeighDate: '2026-10-28',
        currentWeight: w,
        lastWeighDate: '2026-11-27',
        status: stage === 'CL' ? 'cach_ly' : 'khoe',
        purchaseBatchId: st.category === 'be' ? 'SINH-TAI-TRAI' : stage === 'CL' ? 'LN-2611' : BATCHES[Math.floor(rnd() * BATCHES.length)],
        purchaseCost: st.category === 'be' ? 0 : round(entryWeight * (st.species === 'trau' ? 52000 : 58000), -3),
        ageMonths: st.category === 'be' ? Math.round(daysIn / 30) : Math.round(12 + daysIn / 30 + rnd() * 6),
      });
    }
  }
  const set = (tag: string, patch: Partial<Animal>) => {
    const a = out.find((x) => x.earTag === tag);
    if (a) Object.assign(a, patch);
  };
  // PAA-0380 (bò xuất) đang ngừng thuốc → chặn bán; PAA-0200 (vỗ béo) ngừng thuốc; PAA-0150 bệnh nặng (báo chết)
  set('PAA-0380', { status: 'dieu_tri', withdrawalUntil: '2026-12-03', withdrawalDrug: 'Oxytetracycline LA' });
  set('PAA-0200', { status: 'dieu_tri', withdrawalUntil: '2026-12-10', withdrawalDrug: 'Penicillin–Streptomycin' });
  set('PAA-0010', { status: 'dieu_tri' });
  set('PAA-0150', { status: 'dieu_tri' });
  return out;
}

export const ANIMALS_SEED: Animal[] = genAnimals();

export interface PurchaseBatch {
  id: string;
  supplier: string;
  date: string;
  headCount: number;
  totalWeight: number;
  purchaseCost: number;
  transportCost: number;
  quarantineCost: number;
  initialVaccineCost: number;
}
export const PURCHASE_BATCHES: PurchaseBatch[] = [
  { id: 'LN-2604', supplier: 'HTX chăn nuôi Xaysetha', date: '2026-04-12', headCount: 120, totalWeight: 24360, purchaseCost: 1_412_880_000, transportCost: 18_000_000, quarantineCost: 6_000_000, initialVaccineCost: 9_600_000 },
  { id: 'LN-2607', supplier: 'Trang trại Phonhong', date: '2026-07-03', headCount: 140, totalWeight: 30100, purchaseCost: 1_745_800_000, transportCost: 21_000_000, quarantineCost: 7_000_000, initialVaccineCost: 11_200_000 },
  { id: 'LN-2609', supplier: 'Chợ gia súc Paksan', date: '2026-09-18', headCount: 98, totalWeight: 21070, purchaseCost: 1_222_060_000, transportCost: 14_700_000, quarantineCost: 4_900_000, initialVaccineCost: 7_840_000 },
  { id: 'LN-2611', supplier: 'HTX chăn nuôi Xaysetha', date: '2026-11-22', headCount: 2, totalWeight: 470, purchaseCost: 27_260_000, transportCost: 1_200_000, quarantineCost: 300_000, initialVaccineCost: 160_000 },
];

export interface HerdMovement {
  id: string;
  date: string;
  time: string;
  type: 'nhap' | 'chuyen_o' | 'cach_ly' | 'xuat_ban' | 'chet';
  animalIds: string[];
  fromPenId?: string;
  toPenId?: string;
  fromStage?: string;
  toStage?: string;
  reason?: string;
  createdBy: string;
  status: 'da_duyet' | 'cho_duyet' | 'nhap';
}
export const MOVEMENTS_SEED: HerdMovement[] = [
  { id: 'MV-1130-01', date: '2026-11-30', time: '07:20', type: 'chuyen_o', animalIds: ['PAA-0381', 'PAA-0382', 'PAA-0383', 'PAA-0384', 'PAA-0385', 'PAA-0386'], fromPenId: 'K2', toPenId: 'K2', fromStage: 'VB', toStage: 'BX', reason: 'Đủ cân xuất — chuyển nhóm Bò xuất', createdBy: 'u-chien', status: 'da_duyet' },
  { id: 'MV-1129-01', date: '2026-11-29', time: '15:40', type: 'nhap', animalIds: ['PAA-0387', 'PAA-0388'], toPenId: 'K3', toStage: 'CL', reason: 'Lô nhập LN-2611 — vào khu cách ly', createdBy: 'u-chien', status: 'da_duyet' },
];
