import { useMemo, useState, type ReactNode } from 'react';
import { Link, useParams } from 'react-router-dom';
import {
  FileDown, FileText, FileSpreadsheet, Beef, Stethoscope, Wheat, Sprout, Warehouse, Wallet, MessageSquareText, Pin, PinOff,
  CalendarClock, Plus, Lock, ChevronUp, ChevronDown, Download, Printer, type LucideIcon,
} from 'lucide-react';
import { useApp, usePerms, type AppState } from '@/store/app';
import { STAGE, PENS } from '@/mock/herd';
import { WH } from '@/mock/warehouse';
import { PLOTS, DEST_LABEL } from '@/mock/crop';
import { HEALTH_LABEL } from '@/mock/vet';
import { ASSETS, CAT, ZONE_LABEL, ZONES, deprecInMonth } from '@/mock/finance';
import { userName } from '@/mock/users';
import { canDo, type ModuleKey } from '@/lib/permissions';
import { liveAnimals, penStats, stageStats, isLocked, isLow, stockOf, lotStatus, cashMonth, computeAlerts, fuelStatus, feedStatusToday, plotStock, expensesFromCash, zoneCosts, PROD_ZONES } from '@/lib/derive';
import { TODAY, TODAY_ISO, THIS_MONTH, addDays, fmtDate, fmtDM, fmtLongDate, num, lak, fmtDateTime, fmtTime } from '@/lib/format';
import { cn, sum } from '@/lib/utils';
import { buildExcelXml, download, slug, shareFile, type ReportTable } from '@/lib/exporters';
import { Page } from '@/components/shell';
import { Logo } from '@/components/blocks';
import { Button, Callout, Card, Checkbox, ChipGroup, EmptyState, Field, ListCard, ListItem, MultiChips, ModuleIcon, Section, Segmented, Select, Toggle } from '@/components/ui';
import { Sheet } from '@/components/overlay';
import { toast } from '@/store/toast';

interface ReportDef {
  key: string;
  title: string;
  group: string;
  mod: ModuleKey;
  build: (s: AppState) => ReportTable;
  period?: string;
}

const REPORTS: ReportDef[] = [
  {
    key: 'bien_dong_dan', title: 'Biến động đàn theo khu', group: 'Đàn', mod: 'herd',
    build: (s) => {
      const today = s.movements.filter((m) => m.date === TODAY_ISO);
      const rows = penStats(s.animals).map((x) => {
        const n = sum(today.filter((m) => m.type === 'nhap' && m.toPenId === x.pen.id), (m) => m.animalIds.length);
        const xb = sum(today.filter((m) => m.type === 'xuat_ban' && m.fromPenId === x.pen.id), (m) => m.animalIds.length);
        const c = sum(today.filter((m) => m.type === 'chet' && m.fromPenId === x.pen.id), (m) => m.animalIds.length);
        return { khu: x.pen.code, dau: x.count - n + xb + c, nhap: n, ban: xb, chet: c, cuoi: x.count };
      });
      return { columns: [{ key: 'khu', label: 'Khu' }, { key: 'dau', label: 'Đầu ngày', numeric: true }, { key: 'nhap', label: '+Nhập', numeric: true }, { key: 'ban', label: '−Bán', numeric: true }, { key: 'chet', label: '−Chết', numeric: true }, { key: 'cuoi', label: 'Cuối ngày', numeric: true }], rows, summary: [['Tổng đàn', sum(rows, (r) => r.cuoi)]] };
    },
  },
  {
    key: 'co_cau_dan', title: 'Cơ cấu đàn theo nhóm', group: 'Đàn', mod: 'herd',
    build: (s) => ({ columns: [{ key: 'g', label: 'Nhóm' }, { key: 'c', label: 'Số con', numeric: true }, { key: 'w', label: 'Cân TB (kg)', numeric: true }], rows: stageStats(s.animals).map((x) => ({ g: x.stage.name, c: x.count, w: Math.round(x.avgWeight) })), summary: [['Tổng', liveAnimals(s.animals).length], ['Khóa xuất bán', liveAnimals(s.animals).filter(isLocked).length]] }),
  },
  {
    key: 'xuat_ban_chet', title: 'Xuất bán & chết (nguyên nhân)', group: 'Đàn', mod: 'herd',
    build: (s) => {
      const rows = s.approvals.filter((a) => a.kind !== 'mua_hang').map((a) => ({ ma: a.id, loai: a.kind === 'xuat_ban' ? 'Xuất bán' : 'Chết', nd: a.title, con: a.animalIds?.length ?? 0, ly_do: a.cause ?? a.buyer ?? '', tt: a.status }));
      return { columns: [{ key: 'ma', label: 'Mã phiếu' }, { key: 'loai', label: 'Loại' }, { key: 'nd', label: 'Nội dung' }, { key: 'con', label: 'Số con', numeric: true }, { key: 'ly_do', label: 'Nguyên nhân / người mua' }, { key: 'tt', label: 'Trạng thái' }], rows, summary: [['Số phiếu', rows.length]] };
    },
  },
  {
    key: 'cho_an', title: 'Nhật ký cho ăn (có ảnh)', group: 'Thức ăn', mod: 'feed',
    build: (s) => ({ columns: [{ key: 'd', label: 'Ngày' }, { key: 'b', label: 'Bữa' }, { key: 'k', label: 'Khu' }, { key: 'w', label: 'Người làm' }, { key: 'p', label: 'Số ảnh', numeric: true }, { key: 'u', label: 'Ghi bởi' }], rows: s.feedChecks.slice().sort((a, b) => (a.at < b.at ? 1 : -1)).map((f) => ({ d: fmtDate(f.date), b: f.shift === 'sang' ? 'Sáng' : 'Chiều', k: PENS.find((x) => x.id === f.khuId)?.code ?? '', w: f.workers.join(', '), p: f.photos.length, u: userName(f.by) })), summary: [['Hôm nay', `${feedStatusToday(s).filter((x) => x.sang).length}/3 sáng · ${feedStatusToday(s).filter((x) => x.chieu).length}/3 chiều`]] }),
  },
  {
    key: 'danh_gia_dan', title: 'Đánh giá đàn buổi sáng', group: 'Thú y', mod: 'vet',
    build: (s) => ({ columns: [{ key: 'd', label: 'Ngày' }, { key: 'k', label: 'Khu' }, { key: 'g', label: 'Kết quả theo nhóm' }, { key: 'f', label: 'Con cần theo dõi' }, { key: 'u', label: 'Thú y' }], rows: s.rounds.map((r) => ({ d: `${fmtDate(r.date)} ${fmtTime(r.at)}`, k: PENS.find((x) => x.id === r.khuId)?.code ?? '', g: r.groups.map((g) => `${STAGE[g.stage].short}: ${HEALTH_LABEL[g.status]}`).join('; '), f: r.flagged.map((f) => `${f.tag} ${f.issue}`).join('; '), u: userName(r.by) })), summary: [['Số lượt', s.rounds.length]] }),
  },
  {
    key: 'benh_an', title: 'Ca bệnh', group: 'Thú y', mod: 'vet',
    build: (s) => ({ columns: [{ key: 'id', label: 'Mã' }, { key: 'a', label: 'Thẻ tai' }, { key: 'd', label: 'Ngày' }, { key: 'c', label: 'Chẩn đoán' }, { key: 'w', label: 'Ngừng thuốc (ngày)', numeric: true }], rows: s.medical.map((m) => ({ id: m.id, a: m.animalId, d: fmtDate(m.date), c: m.diagnosis, w: m.withdrawalDays })), summary: [['Số ca', s.medical.length]] }),
  },
  {
    key: 'vung_trong', title: 'Vùng trồng: kiểm tra & bón phân', group: 'Vùng trồng', mod: 'crop',
    build: (s) => ({ columns: [{ key: 'd', label: 'Ngày' }, { key: 'l', label: 'Lô' }, { key: 'v', label: 'Việc' }, { key: 'n', label: 'Nhân công', numeric: true }, { key: 'g', label: 'Ghi chú' }], rows: [...s.inspections.map((i) => ({ d: fmtDate(i.date), l: i.plotId, v: `Kiểm tra · ${i.work}`, n: i.workers, g: i.note })), ...s.fert.filter((f) => f.status === 'da_bon').map((f) => ({ d: fmtDate(f.date), l: f.plotId, v: `Bón ${f.fertilizer} ${f.kg} kg`, n: 0, g: f.by ?? '' }))], summary: [['Lượt kiểm tra', s.inspections.length]] }),
  },
  {
    key: 'kho_ao', title: 'Kho ảo vùng trồng (cắt & chuyển)', group: 'Vùng trồng', mod: 'crop',
    build: (s) => ({ columns: [{ key: 'd', label: 'Ngày' }, { key: 'l', label: 'Lô' }, { key: 'k', label: 'Loại' }, { key: 'kg', label: 'kg', numeric: true }, { key: 'dest', label: 'Đi đâu' }], rows: s.harvests.map((h) => ({ d: `${fmtDate(h.date)} ${h.time}`, l: h.plotId, k: h.kind === 'cat' ? 'Cắt & cân' : 'Chuyển', kg: h.kind === 'cat' ? h.kg : -h.kg, dest: h.dest ? DEST_LABEL[h.dest] : '' })), summary: PLOTS.map((p) => [`Tồn kho ảo ${p.code}`, plotStock(s.harvests, p.id)] as [string, number]).filter(([, v]) => v) }),
  },
  {
    key: 'nxt_kho', title: 'Nhập – xuất – tồn 4 kho', group: 'Kho', mod: 'warehouse',
    build: (s) => ({ columns: [{ key: 'k', label: 'Kho' }, { key: 'n', label: 'Mặt hàng' }, { key: 'u', label: 'ĐVT' }, { key: 'o', label: 'Đầu kỳ', numeric: true }, { key: 'i', label: 'Nhập', numeric: true }, { key: 'x', label: 'Xuất', numeric: true }, { key: 'c', label: 'Cuối kỳ', numeric: true }], rows: s.items.filter((i) => i.kind !== 'tai_san').map((i) => ({ k: WH[i.wh].short, n: i.name, u: i.unit, o: i.opening, i: i.inQty, x: i.outQty, c: stockOf(i) })), summary: [['Mặt hàng dưới ngưỡng', s.items.filter(isLow).length]] }),
  },
  {
    key: 'bien_ban_kiem_ke', title: 'Biên bản kiểm kê (kèm ảnh)', group: 'Kho', mod: 'warehouse',
    build: (s) => {
      const c = s.counts[0];
      const lines = c ? c.lines : s.items.filter((i) => i.wh === 'TA').map((i) => ({ itemId: i.id, book: stockOf(i) + (i.id === 'TA-ROM' ? 2 : 0), actual: stockOf(i), photos: 0, note: i.id === 'TA-ROM' ? '2 cuộn ướt mốc' : '' }));
      const rows = lines.map((l) => { const it = s.items.find((i) => i.id === l.itemId)!; return { n: it.name, u: it.unit, b: l.book, a: l.actual, d: l.actual - l.book, g: l.note ?? '' }; });
      return { columns: [{ key: 'n', label: 'Mặt hàng' }, { key: 'u', label: 'ĐVT' }, { key: 'b', label: 'Sổ sách', numeric: true }, { key: 'a', label: 'Thực tế', numeric: true }, { key: 'd', label: 'Chênh lệch', numeric: true }, { key: 'g', label: 'Ghi chú' }], rows, summary: [['Kho', c ? WH[c.wh].name : 'Kho thức ăn'], ['Người kiểm', userName(c?.by ?? 'u-tuan')], ['Mặt hàng lệch', rows.filter((r) => r.d).length]] };
    },
  },
  {
    key: 'kiem_ke_dau', title: 'Xăng dầu: nhập, xuất, đo mức', group: 'Kho', mod: 'warehouse',
    build: (s) => {
      const fs = fuelStatus(s);
      const rows = [
        ...s.txns.filter((t) => t.wh === 'MM' && ['MM-DO', 'MM-XANG'].includes(t.lines[0].itemId)).map((t) => ({ d: `${fmtDate(t.date)} ${t.time ?? ''}`, k: t.type === 'nhap' ? 'Nhập' : 'Xuất', h: s.items.find((i) => i.id === t.lines[0].itemId)?.name ?? '', l: t.type === 'nhap' ? t.lines[0].qty : -t.lines[0].qty, g: t.machine ? `${t.machine} · ${t.partner}` : t.partner })),
        ...s.fuelCounts.map((c) => ({ d: fmtDate(c.date), k: 'Đo mức', h: s.items.find((i) => i.id === c.itemId)?.name ?? '', l: c.liters, g: `Sổ ${c.book} L · chênh ${c.liters - c.book} L${c.cm ? ` · que ${c.cm} cm` : ''}` })),
      ];
      return { columns: [{ key: 'd', label: 'Thời gian' }, { key: 'k', label: 'Loại' }, { key: 'h', label: 'Mặt hàng' }, { key: 'l', label: 'Lít', numeric: true }, { key: 'g', label: 'Chi tiết' }], rows, summary: [['Dầu DO tồn sổ (L)', fs.book], ['Đo gần nhất (L)', fs.measured], ['Chênh (L)', fs.diff]] };
    },
  },
  {
    key: 'muon_tra', title: 'Mượn/trả dụng cụ', group: 'Kho', mod: 'warehouse',
    build: (s) => ({ columns: [{ key: 'n', label: 'Dụng cụ' }, { key: 'h', label: 'Người giữ' }, { key: 'g', label: 'Ngày giao' }, { key: 't', label: 'Hẹn trả' }, { key: 'r', label: 'Đã trả' }], rows: s.loans.map((l) => ({ n: s.items.find((i) => i.id === l.itemId)?.name ?? '', h: l.holder, g: fmtDate(l.issueDate), t: fmtDate(l.dueDate), r: l.returnDate ? fmtDate(l.returnDate) : '' })), summary: [['Đang mượn', s.loans.filter((l) => !l.returnDate).length]] }),
  },
  {
    key: 'so_thu_chi', title: 'Sổ thu chi', group: 'Tiền', mod: 'cash',
    build: (s) => {
      const c = cashMonth(s.cash, THIS_MONTH);
      const rows = c.entries.slice().sort((a, b) => (a.date < b.date ? -1 : 1)).map((e) => ({ ngay: fmtDate(e.date), loai: e.type === 'thu' ? 'Thu' : 'Chi', ghi_chu: e.note, hang_muc: CAT[e.category].label, vung: ZONE_LABEL[e.zone], so_tien: e.type === 'thu' ? e.amountLAK : -e.amountLAK, hoa_don: e.attachments ? `${e.attachments} ảnh` : 'Thiếu' }));
      return { columns: [{ key: 'ngay', label: 'Ngày' }, { key: 'loai', label: 'Loại' }, { key: 'ghi_chu', label: 'Ghi chú' }, { key: 'hang_muc', label: 'Hạng mục' }, { key: 'vung', label: 'Vùng' }, { key: 'so_tien', label: 'Số tiền (₭)', numeric: true }, { key: 'hoa_don', label: 'Hoá đơn' }], rows, summary: [['Thu (₭)', c.thu], ['Chi (₭)', c.chi], ['Còn lại (₭)', c.con], ['Phiếu thiếu hoá đơn', c.missing]] };
    },
  },
  {
    key: 'chi_theo_vung', title: 'Chi theo hạng mục/vùng', group: 'Tiền', mod: 'accounting',
    build: (s) => {
      const nov = expensesFromCash(s.cash).filter((e) => e.month === THIS_MONTH);
      const rows = Array.from(new Set(nov.map((e) => e.category))).map((c) => ({ hm: c, ...Object.fromEntries(ZONES.map((z) => [z.key, sum(nov.filter((e) => e.category === c && e.zone === z.key), (e) => e.amount)])) }));
      return { columns: [{ key: 'hm', label: 'Hạng mục' }, ...ZONES.map((z) => ({ key: z.key, label: z.label, numeric: true }))], rows, summary: ZONES.map((z) => [z.label, sum(nov.filter((e) => e.zone === z.key), (e) => e.amount)] as [string, number]) };
    },
  },
  {
    key: 'khau_hao', title: 'Khấu hao TSCĐ', group: 'Tiền', mod: 'accounting',
    build: () => ({ columns: [{ key: 'n', label: 'Tài sản' }, { key: 'c', label: 'Nguyên giá (₭)', numeric: true }, { key: 'k', label: 'KH tháng (₭)', numeric: true }], rows: ASSETS.map((a) => ({ n: a.name, c: a.cost + a.renovation, k: Math.round(deprecInMonth(a, THIS_MONTH)) })), summary: [['Tổng KH tháng (₭)', Math.round(sum(ASSETS, (a) => deprecInMonth(a, THIS_MONTH)))]] }),
  },
  {
    key: 'gia_thanh', title: 'Giá thành tháng này', group: 'Tiền', mod: 'accounting',
    build: (s) => {
      const md = new Date(Number(THIS_MONTH.slice(0, 4)), Number(THIS_MONTH.slice(5)), 0).getDate();
      const c = zoneCosts(s.cash, THIS_MONTH, Number(TODAY_ISO.slice(8)) / md);
      const rows = PROD_ZONES.map((z) => ({ v: ZONE_LABEL[z], d: Math.round(c[z].direct), sh: Math.round(c[z].shared), k: Math.round(c[z].dep), t: Math.round(c[z].direct + c[z].shared + c[z].dep) }));
      const heads = liveAnimals(s.animals).length;
      const tt = rows[0].t;
      return { columns: [{ key: 'v', label: 'Vùng' }, { key: 'd', label: 'Chi trực tiếp (₭)', numeric: true }, { key: 'sh', label: 'Chi chung phân bổ (₭)', numeric: true }, { key: 'k', label: 'Khấu hao (₭)', numeric: true }, { key: 't', label: 'Tổng (₭)', numeric: true }], rows, summary: [['Chi phí trại (₭)', tt], ['Số con', heads], ['Chi phí / con / tháng (₭)', heads ? Math.round(tt / heads) : 0]] };
    },
  },
  {
    key: 'bao_cao_cong_viec', title: 'Báo cáo công việc theo người/ngày', group: 'Công việc', mod: 'work',
    build: (s) => ({ columns: [{ key: 'd', label: 'Ngày' }, { key: 'u', label: 'Người' }, { key: 't', label: 'Nội dung' }, { key: 'p', label: 'Số ảnh', numeric: true }, { key: 'i', label: 'Vấn đề' }], rows: s.reports.map((r) => ({ d: fmtDate(r.date), u: userName(r.userId), t: r.text, p: r.photos.length, i: r.issue ? `${r.issue.type}: ${r.issue.desc}` : '' })), summary: [['Số báo cáo', s.reports.length]] }),
  },
  {
    key: 'cham_cong', title: 'Chấm công', group: 'Công việc', mod: 'accounting',
    build: (s) => ({ columns: [{ key: 'p', label: 'Người' }, { key: 'c', label: 'Công', numeric: true }, { key: 'z', label: 'Vùng' }], rows: s.attendance.map((a) => ({ p: a.person, c: sum(Object.values(a.days), (v) => (v === 'x' ? 1 : v === 'h' ? 0.5 : 0)), z: ZONE_LABEL[a.zone] })), summary: [['Số người', s.attendance.length]] }),
  },
  {
    key: 'tom_tat_ngay', title: 'Tóm tắt ngày (điều hành)', group: 'Công việc', mod: 'farm',
    build: (s) => {
      const c = cashMonth(s.cash, THIS_MONTH);
      const feed = feedStatusToday(s);
      const rows = [
        { k: 'Tổng đàn', v: liveAnimals(s.animals).length },
        { k: 'Bò xuất chờ bán', v: liveAnimals(s.animals).filter((a) => a.stage === 'BX').length },
        { k: 'Bò khóa xuất bán', v: liveAnimals(s.animals).filter(isLocked).length },
        { k: 'Khu đã cho ăn sáng (có ảnh)', v: feed.filter((f) => f.sang).length },
        { k: 'Khu đã đánh giá đàn sáng', v: s.rounds.filter((r) => r.date === TODAY_ISO).length },
        { k: 'Cỏ cắt hôm nay (kg)', v: sum(s.harvests.filter((h) => h.date === TODAY_ISO && h.kind === 'cat'), (h) => h.kg) },
        { k: 'Mặt hàng dưới ngưỡng', v: s.items.filter(isLow).length },
        { k: 'Dầu DO tồn sổ (L)', v: fuelStatus(s).book },
        { k: 'Thu tháng (₭)', v: c.thu },
        { k: 'Chi tháng (₭)', v: c.chi },
        { k: 'Cảnh báo đang mở', v: computeAlerts(s).length },
      ];
      return { columns: [{ key: 'k', label: 'Chỉ tiêu' }, { key: 'v', label: 'Giá trị', numeric: true }], rows, summary: [['Ngày', fmtDate(TODAY)]] };
    },
  },
];
const REPORT = Object.fromEntries(REPORTS.map((r) => [r.key, r]));

const GROUP_ICON: Record<string, [LucideIcon, string]> = {
  Đàn: [Beef, '#92400E'], 'Thú y': [Stethoscope, '#DC2626'], 'Thức ăn': [Wheat, '#D97706'], 'Vùng trồng': [Sprout, '#65A30D'],
  Kho: [Warehouse, '#2563EB'], Tiền: [Wallet, '#BE123C'], 'Công việc': [MessageSquareText, '#7C3AED'],
};

// ===================== L01 — Dashboard điều hành =====================
type BlockKey = 'today' | 'herd' | 'feed' | 'stock' | 'money';
const BLOCK_TITLE: Record<BlockKey, string> = { today: 'Hôm nay', herd: 'Đàn', feed: 'Thức ăn & vùng trồng', stock: 'Kho & xăng dầu', money: 'Tiền' };

export function ExecDashboard() {
  const s = useApp();
  const [range, setRange] = useState<'today' | '7d' | 'month'>('today');
  const [order, setOrder] = useState<BlockKey[]>(['today', 'herd', 'feed', 'stock', 'money']);
  const [pinned, setPinned] = useState<BlockKey[]>(['today']);
  const move = (k: BlockKey, d: -1 | 1) => { const i = order.indexOf(k); const j = i + d; if (j < 0 || j >= order.length) return; const o = [...order]; [o[i], o[j]] = [o[j], o[i]]; setOrder(o); };
  const live = liveAnimals(s.animals);
  const c = cashMonth(s.cash, THIS_MONTH);
  const fs = fuelStatus(s);
  const feed = feedStatusToday(s);
  const kv = (k: string, v: ReactNode, to: string, tone?: 'ok' | 'warn' | 'bad') => (
    <Link key={k} to={to} className="flex min-h-12 items-center justify-between gap-3 border-b border-line py-2 last:border-0 hover:bg-surface-2">
      <span className="text-[15px] text-muted">{k}</span>
      <span className={cn('num text-right text-[17px] font-bold', tone === 'bad' ? 'text-danger' : tone === 'warn' ? 'text-amber-600' : tone === 'ok' ? 'text-success' : 'text-ink')}>{v}</span>
    </Link>
  );
  const blocks: Record<BlockKey, ReactNode> = {
    today: <>{kv('Tổng đàn', `${live.length} con`, '/herd')}{kv('Cho ăn sáng có ảnh', `${feed.filter((f) => f.sang).length}/3 khu`, '/feed/today', feed.every((f) => f.sang) ? 'ok' : 'warn')}{kv('Đánh giá đàn sáng', `${s.rounds.filter((r) => r.date === TODAY_ISO).length}/3 khu`, '/vet/round')}{kv('Báo cáo đã gửi', new Set(s.reports.filter((r) => r.date === TODAY_ISO).map((r) => r.userId)).size, '/work')}{kv('Vấn đề mở', s.reports.filter((r) => r.issue && r.issue.status !== 'da_xong').length, '/work/issues', 'warn')}</>,
    herd: <>{stageStats(s.animals).map((x) => kv(x.stage.name, `${x.count} con`, `/herd/animals?stage=${x.stage.code}`))}{kv('Khóa xuất bán', `${live.filter(isLocked).length} con`, '/vet/withdrawal', 'bad')}</>,
    feed: <>{kv('Cỏ cắt hôm nay', `${num(sum(s.harvests.filter((h) => h.date === TODAY_ISO && h.kind === 'cat'), (h) => h.kg))} kg`, '/crop/harvest')}{kv('Tồn kho ảo các lô', `${num(sum(PLOTS, (p) => plotStock(s.harvests, p.id)))} kg`, '/crop/harvest')}{kv('Lịch bón đến hạn', s.fert.filter((f) => f.status === 'ke_hoach' && f.date <= TODAY_ISO).length, '/crop/fert')}</>,
    stock: <>{kv('Mặt hàng dưới ngưỡng', s.items.filter(isLow).length, '/warehouse', 'warn')}{kv('Dầu DO tồn sổ', `${num(fs.book)} L`, '/warehouse/fuel', fs.book < 500 ? 'warn' : undefined)}{kv('Đo mức gần nhất', fs.last ? `${num(fs.measured)} L (${fmtDM(fs.last.date)})` : '—', '/warehouse/fuel')}{kv('Thuốc sắp hết hạn', s.lots.filter((l) => l.qty && lotStatus(l) !== 'con_han').length, '/warehouse/lots')}</>,
    money: <>{kv('Thu tháng', lak(c.thu), '/cash/book', 'ok')}{kv('Chi tháng', lak(c.chi), '/cash/book', 'bad')}{kv('Còn lại', lak(c.con), '/cash/book')}{kv('Phiếu thiếu hoá đơn', c.missing, '/cash/book?f=missing', 'warn')}</>,
  };
  const sorted = [...order].sort((a, b) => Number(pinned.includes(b)) - Number(pinned.includes(a)));
  return (
    <Page title="Dashboard điều hành" subtitle={fmtLongDate(TODAY)} back id="L01" wide actions={<Link to="/reports/library"><Button size="sm" variant="secondary" icon={FileDown}>Báo cáo</Button></Link>}>
      <Segmented value={range} onChange={setRange} options={[{ value: 'today', label: 'Hôm nay' }, { value: '7d', label: '7 ngày' }, { value: 'month', label: 'Tháng này' }]} />
      <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
        {sorted.map((k) => (
          <Card key={k} className="p-4">
            <div className="mb-1 flex items-center gap-1">
              <h3 className="flex-1 text-h2">{BLOCK_TITLE[k]}</h3>
              <button type="button" className="grid size-10 place-items-center rounded-lg text-muted hover:bg-surface-2" onClick={() => move(k, -1)} aria-label={`Đưa khối ${BLOCK_TITLE[k]} lên`}><ChevronUp className="size-5" /></button>
              <button type="button" className="grid size-10 place-items-center rounded-lg text-muted hover:bg-surface-2" onClick={() => move(k, 1)} aria-label={`Đưa khối ${BLOCK_TITLE[k]} xuống`}><ChevronDown className="size-5" /></button>
              <button type="button" className={cn('grid size-10 place-items-center rounded-lg hover:bg-surface-2', pinned.includes(k) ? 'text-brand-600' : 'text-muted')} onClick={() => setPinned(pinned.includes(k) ? pinned.filter((x) => x !== k) : [...pinned, k])} aria-label={pinned.includes(k) ? 'Bỏ ghim' : 'Ghim'}>{pinned.includes(k) ? <Pin className="size-5" /> : <PinOff className="size-5" />}</button>
            </div>
            {blocks[k]}
          </Card>
        ))}
      </div>
    </Page>
  );
}

// ===================== L02 — Thư viện báo cáo =====================
export function Library() {
  const p = usePerms();
  const visible = REPORTS.filter((r) => canDo(p, r.mod, 'view') || canDo(p, r.mod, 'create'));
  const groups = Array.from(new Set(visible.map((r) => r.group)));
  return (
    <Page title="Thư viện báo cáo" subtitle={`${visible.length} báo cáo theo quyền của bạn`} back id="L02" wide>
      {!p?.canExport && <Callout tone="info" icon={Lock}>Tài khoản chỉ được <b>xem</b> báo cáo trên app, không xuất file.</Callout>}
      <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
        {groups.map((g) => {
          const [I, color] = GROUP_ICON[g];
          return (
            <Section key={g} title={<span className="flex items-center gap-2"><ModuleIcon icon={I} color={color} size={32} />{g}</span>}>
              <ListCard>{visible.filter((r) => r.group === g).map((r) => <ListItem key={r.key} to={`/reports/view/${r.key}`} icon={FileText} iconColor={color} title={r.title} />)}</ListCard>
            </Section>
          );
        })}
      </div>
      <Link to="/reports/schedules"><Button variant="outline" block icon={CalendarClock}>Báo cáo định kỳ tự gửi (L04)</Button></Link>
    </Page>
  );
}

// ===================== L03 — Xem trước & xuất file =====================
export function ReportView() {
  const { key } = useParams();
  const s = useApp();
  const p = usePerms();
  const def = key ? REPORT[key] : undefined;
  const [period, setPeriod] = useState('month');
  const [zone, setZone] = useState('all');
  const [format, setFormat] = useState<'pdf' | 'xlsx'>('pdf');
  const [photos, setPhotos] = useState(true);
  const data = useMemo(() => (def ? def.build(s) : null), [def, s]);
  if (!def || !data) return <Page title="Không tìm thấy báo cáo" back><EmptyState icon={FileText} title="Báo cáo không tồn tại" /></Page>;
  const canExport = p?.canExport;
  const by = userName(s.viewAsId ?? s.userId ?? undefined);
  const at = fmtDateTime(new Date());
  const periodText = def.period ?? (period === 'month' ? `Tháng ${Number(THIS_MONTH.slice(5))}/${THIS_MONTH.slice(0, 4)} · 01/${THIS_MONTH.slice(5)} – ${fmtDate(TODAY)}` : period === 'week' ? `7 ngày · ${fmtDate(addDays(TODAY, -6))} – ${fmtDate(TODAY)}` : `Hôm nay · ${fmtDate(TODAY)}`);
  const fname = `PAA-${slug(def.title)}-${TODAY_ISO}`;
  const xml = () => buildExcelXml(def.title, periodText, data, { by, at });
  const doDownload = () => {
    if (format === 'xlsx') { download(`${fname}.xls`, xml(), 'application/vnd.ms-excel'); toast.success('Đã tải Excel (2 sheet: Tổng hợp + Dữ liệu) ✓'); }
    else { toast.info('Chọn “Lưu thành PDF” trong hộp thoại in'); setTimeout(() => window.print(), 300); }
  };
  const doShare = async () => {
    const ok = await shareFile(`${fname}.xls`, xml(), 'application/vnd.ms-excel', def.title);
    if (!ok) { download(`${fname}.xls`, xml(), 'application/vnd.ms-excel'); toast.info('Thiết bị không hỗ trợ chia sẻ — đã tải file về'); }
  };
  const fmtCell = (v: string | number | undefined, numeric?: boolean) => (numeric && typeof v === 'number' ? num(v, Number.isInteger(v) ? 0 : 2) : String(v ?? ''));
  return (
    <Page title={def.title} back id="L03" wide bar={canExport ? (
      <>
        <Button size="lg" className="flex-[2]" icon={format === 'pdf' ? Printer : Download} onClick={doDownload}>Tải về {format === 'pdf' ? 'PDF' : 'Excel'}</Button>
        <Button size="lg" variant="outline" className="flex-1 px-3" onClick={doShare}>Chia sẻ</Button>
      </>
    ) : undefined}>
      <div className="grid gap-3 sm:grid-cols-2">
        <Field label="Kỳ"><Select value={period} onChange={setPeriod} options={[{ value: 'today', label: 'Hôm nay' }, { value: 'week', label: 'Tuần này' }, { value: 'month', label: 'Tháng này' }]} /></Field>
        <Field label="Lọc vùng"><Select value={zone} onChange={setZone} options={[{ value: 'all', label: 'Tất cả' }, ...ZONES.map((z) => ({ value: z.key, label: z.label }))]} /></Field>
      </div>
      {canExport ? (
        <Card className="space-y-2 p-4">
          <p className="text-[15px] font-semibold text-ink-2">Định dạng</p>
          <div className="grid grid-cols-2 gap-2">
            <Button variant={format === 'pdf' ? 'primary' : 'outline'} icon={FileText} onClick={() => setFormat('pdf')}>PDF</Button>
            <Button variant={format === 'xlsx' ? 'primary' : 'outline'} icon={FileSpreadsheet} onClick={() => setFormat('xlsx')}>Excel</Button>
          </div>
          <Checkbox checked={photos} onChange={setPhotos} label="Kèm ảnh hóa đơn / ảnh hiện trường (phụ lục)" />
        </Card>
      ) : <Callout tone="info" icon={Lock}>Bạn chỉ có quyền xem báo cáo trên app.</Callout>}
      <p className="text-[15px] font-semibold text-ink-2">Xem trước báo cáo</p>
      <div className="overflow-x-auto rounded-[16px] bg-surface-2 p-2 sm:p-6">
        <article id="print-area" className="mx-auto min-w-[560px] max-w-[794px] bg-white p-8 text-[#111827] shadow-lg">
          <header className="flex items-start justify-between border-b-2 border-[#14532d] pb-4">
            <div className="flex items-center gap-3"><Logo full className="h-12 w-auto" /><div><p className="text-[11px] uppercase tracking-wider text-[#6b7280]">PAA Farm · Hệ thống quản lý trang trại</p></div></div>
            <div className="text-right text-[11px] text-[#6b7280]"><p>Người xuất: <b className="text-[#111827]">{by}</b></p><p>Xuất lúc: {at}</p></div>
          </header>
          <h1 className="mt-5 text-[22px] font-extrabold uppercase">{def.title}</h1>
          <p className="text-[13px] text-[#6b7280]">Kỳ: {periodText}{zone !== 'all' ? ` · Vùng: ${ZONE_LABEL[zone as keyof typeof ZONE_LABEL]}` : ''}</p>
          <dl className="mt-4 grid grid-cols-2 gap-x-6 gap-y-1 rounded-lg bg-[#f0fdf4] p-3 text-[13px]">
            {data.summary.map(([k, v]) => <div key={k} className="flex justify-between gap-2"><dt className="text-[#374151]">{k}</dt><dd className="num font-bold">{typeof v === 'number' ? num(v, Number.isInteger(v) ? 0 : 2) : v}</dd></div>)}
          </dl>
          <table className="mt-4 w-full border-collapse text-[12px]">
            <thead><tr>{data.columns.map((c) => <th key={c.key} className={cn('border-b-2 border-[#d1d5db] bg-[#f9fafb] px-2 py-1.5 font-semibold', c.numeric ? 'text-right' : 'text-left')}>{c.label}</th>)}</tr></thead>
            <tbody>{data.rows.map((r, i) => <tr key={i} className="border-b border-[#e5e7eb]">{data.columns.map((c) => <td key={c.key} className={cn('num px-2 py-1.5', c.numeric && 'text-right', typeof r[c.key] === 'number' && (r[c.key] as number) < 0 && 'text-[#dc2626]')}>{fmtCell(r[c.key], c.numeric)}</td>)}</tr>)}</tbody>
          </table>
          {photos && <p className="mt-4 text-[11px] text-[#6b7280]">Phụ lục ảnh: đính kèm ở trang cuối khi xuất PDF.</p>}
          <footer className="mt-8 flex justify-between text-[11px] text-[#6b7280]"><span>paa.holdings · PAA Farm</span><span>Ký xác nhận: ____________________</span></footer>
        </article>
      </div>
      <p className="text-caption text-muted">PDF: A4, logo PAA, tên báo cáo, kỳ, người xuất, giờ xuất, số trang. Excel: 1 sheet dữ liệu thô + 1 sheet tổng hợp, số tiền dạng số.</p>
    </Page>
  );
}

// ===================== L04 — Báo cáo định kỳ tự gửi =====================
export function Schedules() {
  const s = useApp();
  const p = usePerms();
  const [open, setOpen] = useState(false);
  const [rk, setRk] = useState('tom_tat_ngay');
  const [freq, setFreq] = useState('Hằng ngày 18:00');
  const [to, setTo] = useState<string[]>(['u-huna']);
  const [fmt, setFmt] = useState<'pdf' | 'xlsx'>('pdf');
  const create = canDo(p, 'reports', 'create');
  const save = () => {
    void s.run('schedules.add', { reportKey: rk, title: REPORT[rk].title, frequency: freq, recipients: to, format: fmt }, { toast: 'Đã tạo lịch gửi tự động ✓' }).then((r) => r && setOpen(false));
  };
  return (
    <Page title="Báo cáo định kỳ tự gửi" back id="L04" actions={create ? <Button size="sm" variant="secondary" icon={Plus} onClick={() => setOpen(true)}>Thêm</Button> : undefined}>
      <ListCard>
        {s.schedules.map((r) => (
          <ListItem key={r.id} icon={CalendarClock} iconColor="#0369A1" title={r.title} subtitle={`${r.frequency} · ${r.format.toUpperCase()} → ${r.recipients.map((x) => userName(x)).join(', ')}`} chevron={false}
            right={<Toggle checked={r.active} disabled={!create} label={`Bật lịch ${r.title}`} onChange={(v) => void s.run('schedules.toggle', { id: r.id, active: v }, { toast: v ? 'Đã bật' : 'Đã tắt', kind: 'info' })} />} />
        ))}
      </ListCard>
      <Sheet open={open} onClose={() => setOpen(false)} title="Lịch gửi mới" footer={<Button block size="lg" disabled={!to.length} onClick={save}>LƯU</Button>}>
        <div className="space-y-4 pt-2">
          <Field label="Báo cáo"><Select value={rk} onChange={setRk} options={REPORTS.map((r) => ({ value: r.key, label: `${r.group} · ${r.title}` }))} /></Field>
          <Field label="Tần suất"><ChipGroup value={freq} onChange={setFreq} options={['Hằng ngày 18:00', 'Thứ 2 hằng tuần', 'Ngày 1 hằng tháng'].map((x) => ({ value: x, label: x }))} /></Field>
          <Field label="Người nhận"><MultiChips value={to} onChange={setTo} options={s.users.filter((u) => !u.deleted && u.active).map((u) => ({ value: u.id, label: u.name }))} /></Field>
          <Field label="Định dạng"><Segmented value={fmt} onChange={setFmt} options={[{ value: 'pdf', label: 'PDF' }, { value: 'xlsx', label: 'Excel' }]} /></Field>
        </div>
      </Sheet>
    </Page>
  );
}
