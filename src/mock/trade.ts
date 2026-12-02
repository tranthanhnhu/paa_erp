import type { Trade } from '@/domain/trade';

// Dữ liệu mẫu sổ mua bán bò (chỉ nạp ở chế độ demo).
const T = (id: string, kind: Trade['kind'], at: string, tag: string, breed: string, weightKg: number, amountLAK: number, extra: Partial<Trade> = {}): Trade => ({
  id, kind, at, tag, breed, weightKg, amountLAK, by: 'u-huna', createdAt: at, ...extra,
});

export const TRADES_SEED: Trade[] = [
  T('MB-0815-01', 'mua', '2026-08-15T09:30', 'M-01', 'Brahman lai', 182, 9_800_000, { party: 'Anh Somphon', phone: '020 5566 1122', address: 'Bản Nathong, Paksan' }),
  T('MB-0815-02', 'mua', '2026-08-15T09:45', 'M-02', 'Brahman lai', 175, 9_400_000, { party: 'Anh Somphon', phone: '020 5566 1122', address: 'Bản Nathong, Paksan' }),
  T('MB-0902-01', 'mua', '2026-09-02T14:10', 'M-03', 'Bò vàng Lào', 140, 7_200_000, { party: 'Chợ bò Thakhek' }),
  T('MB-0902-02', 'mua', '2026-09-02T14:20', 'M-04', 'Bò vàng Lào', 151, 7_600_000, { party: 'Chợ bò Thakhek' }),
  T('MB-1010-01', 'mua', '2026-10-10T08:00', 'M-05', 'Droughtmaster', 210, 12_500_000, { party: 'Trại Vientiane Agro', phone: '021 412 889' }),
  T('BB-1120-01', 'ban', '2026-11-20T10:00', 'M-01', 'Brahman lai', 268, 15_400_000, { party: 'Lò mổ Vientiane', phone: '020 9988 7766' }),
  T('BB-1120-02', 'ban', '2026-11-20T10:15', 'M-02', 'Brahman lai', 255, 14_600_000, { party: 'Lò mổ Vientiane', phone: '020 9988 7766' }),
  T('BB-1128-01', 'ban', '2026-11-28T16:30', 'M-03', 'Bò vàng Lào', 196, 9_900_000, { party: 'Anh Bounmy', note: 'Bán lẻ, trả tiền mặt' }),
];
