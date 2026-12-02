import type { Trade } from '@/domain/trade';

// Dữ liệu mẫu sổ mua bán bò (chỉ nạp ở chế độ demo).
const T = (id: string, kind: Trade['kind'], at: string, tag: string, breed: string, weightKg: number, amountLAK: number, extra: Partial<Trade> = {}): Trade => ({
  id, kind, at, tag, breed, weightKg, amountLAK, by: 'u-huna', createdAt: at, ...extra,
});

export const TRADES_SEED: Trade[] = [
  T('MB-0815-01', 'mua', '2026-08-15T09:30', '1', 'Bò lai', 182, 9_800_000, { staff: 'Chiến Bò', party: 'Anh Somphon', phone: '020 5566 1122', address: 'Bản Nathong, Paksan', costs: [{ desc: 'Xe chở 2 con về trại (chia đôi)', amountLAK: 400_000 }] }),
  T('MB-0815-02', 'mua', '2026-08-15T09:45', '2', 'Bò lai', 175, 9_400_000, { staff: 'Chiến Bò', party: 'Anh Somphon', phone: '020 5566 1122', address: 'Bản Nathong, Paksan' }),
  T('MB-0902-01', 'mua', '2026-09-02T14:10', '3', 'Bò cỏ', 140, 7_200_000, { staff: 'Chiến Bò', party: 'Chợ bò Thakhek' }),
  T('MB-0902-02', 'mua', '2026-09-02T14:20', '4', 'Bò cỏ', 151, 7_600_000, { staff: 'Chiến Bò', party: 'Chợ bò Thakhek' }),
  T('MB-1010-01', 'mua', '2026-10-10T08:00', '5', 'Bò Thái', 210, 12_500_000, { party: 'Trại Vientiane Agro', phone: '021 412 889' }),
  T('BB-1120-01', 'ban', '2026-11-20T10:00', '1', 'Bò lai', 268, 15_400_000, { staff: 'Huna', party: 'Lò mổ Vientiane', phone: '020 9988 7766' }),
  T('BB-1120-02', 'ban', '2026-11-20T10:15', '2', 'Bò lai', 255, 14_600_000, { staff: 'Huna', party: 'Lò mổ Vientiane', phone: '020 9988 7766' }),
  T('BB-1128-01', 'ban', '2026-11-28T16:30', '3', 'Bò cỏ', 196, 9_900_000, { party: 'Anh Bounmy', note: 'Bán lẻ, trả tiền mặt' }),
];
