// Formatting helpers — spec §9: dd/mm/yyyy, decimal comma "0,82", thousand dot "1.250.000 ₭".

/** Ngày hôm nay theo đồng hồ thiết bị (lấy lúc mở app; tải lại trang sau nửa đêm để sang ngày mới). */
export const TODAY = new Date();
const pad2 = (n: number) => String(n).padStart(2, '0');
export const TODAY_ISO = `${TODAY.getFullYear()}-${pad2(TODAY.getMonth() + 1)}-${pad2(TODAY.getDate())}`;
/** Tháng hiện tại 'YYYY-MM' */
export const THIS_MONTH = TODAY_ISO.slice(0, 7);
/** Nhãn ngắn tháng: '2026-11' → 'T11'. */
export const monthLabel = (m: string) => `T${Number(m.slice(5, 7))}`;

const nfCache = new Map<string, Intl.NumberFormat>();
function nf(min: number, max: number) {
  const k = `${min}-${max}`;
  let f = nfCache.get(k);
  if (!f) {
    f = new Intl.NumberFormat('vi-VN', { minimumFractionDigits: min, maximumFractionDigits: max });
    nfCache.set(k, f);
  }
  return f;
}

/** 1234.5 → "1.234,5" */
export function num(v: number | null | undefined, digits = 0, minDigits = 0): string {
  if (v == null || Number.isNaN(v)) return '—';
  return nf(Math.min(minDigits, digits), digits).format(v);
}

/** Fixed decimals: dec(0.8, 2) → "0,80" */
export function dec(v: number | null | undefined, digits = 1): string {
  return num(v, digits, digits);
}

export function lak(v: number | null | undefined): string {
  if (v == null) return '—';
  return `${num(Math.round(v))} ₭`;
}

/** Compact LAK: 14.200.000 → "14,2 tr ₭" */
export function lakShort(v: number): string {
  const a = Math.abs(v);
  if (a >= 1e9) return `${num(v / 1e9, 2)} tỷ ₭`;
  if (a >= 1e6) return `${num(v / 1e6, 1)} tr ₭`;
  if (a >= 1e3) return `${num(v / 1e3, 0)} k ₭`;
  return lak(v);
}

export function pct(v: number, digits = 0): string {
  return `${num(v * 100, digits)}%`;
}

export function signed(v: number, digits = 0): string {
  const s = num(Math.abs(v), digits);
  return v > 0 ? `+${s}` : v < 0 ? `−${s}` : s;
}

export function toDate(d: string | Date): Date {
  if (d instanceof Date) return d;
  // Accept "YYYY-MM-DD" or ISO with time; parse date-only as local time.
  if (/^\d{4}-\d{2}-\d{2}$/.test(d)) {
    const [y, m, dd] = d.split('-').map(Number);
    return new Date(y, m - 1, dd);
  }
  return new Date(d);
}

const pad = (n: number) => String(n).padStart(2, '0');

export function fmtDate(d: string | Date): string {
  const x = toDate(d);
  return `${pad(x.getDate())}/${pad(x.getMonth() + 1)}/${x.getFullYear()}`;
}
export function fmtDM(d: string | Date): string {
  const x = toDate(d);
  return `${pad(x.getDate())}/${pad(x.getMonth() + 1)}`;
}
export function fmtTime(d: string | Date): string {
  const x = toDate(d);
  return `${pad(x.getHours())}:${pad(x.getMinutes())}`;
}
export function fmtDateTime(d: string | Date): string {
  return `${fmtTime(d)} · ${fmtDM(d)}`;
}

const WEEKDAYS = ['Chủ nhật', 'Thứ hai', 'Thứ ba', 'Thứ tư', 'Thứ năm', 'Thứ sáu', 'Thứ bảy'];
export function weekday(d: string | Date): string {
  return WEEKDAYS[toDate(d).getDay()];
}
export function fmtLongDate(d: string | Date): string {
  return `${weekday(d)}, ${fmtDate(d)}`;
}

export function isoDate(d: Date): string {
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}
export function addDays(d: string | Date, n: number): Date {
  const x = new Date(toDate(d));
  x.setDate(x.getDate() + n);
  return x;
}
export function daysBetween(a: string | Date, b: string | Date): number {
  const A = toDate(a), B = toDate(b);
  const ua = Date.UTC(A.getFullYear(), A.getMonth(), A.getDate());
  const ub = Date.UTC(B.getFullYear(), B.getMonth(), B.getDate());
  return Math.round((ub - ua) / 86400000);
}

/** "5 phút trước", "2 giờ trước", "hôm qua". */
export function ago(d: string | Date, now: Date = new Date()): string {
  const diff = (now.getTime() - toDate(d).getTime()) / 60000;
  if (diff < 1) return 'vừa xong';
  if (diff < 60) return `${Math.round(diff)} phút trước`;
  if (diff < 60 * 24) return `${Math.round(diff / 60)} giờ trước`;
  const days = Math.round(diff / 1440);
  if (days === 1) return 'hôm qua';
  return `${days} ngày trước`;
}

export function duration(ms: number): string {
  const s = Math.max(0, Math.floor(ms / 1000));
  return `${pad(Math.floor(s / 3600))}:${pad(Math.floor((s % 3600) / 60))}:${pad(s % 60)}`;
}
export function hoursText(h: number): string {
  const hh = Math.floor(h);
  const mm = Math.round((h - hh) * 60);
  return mm ? `${hh} giờ ${mm} ph` : `${hh} giờ`;
}

/** Parse a Vietnamese-formatted number typed by the user: "1.250.000" or "12,5". */
export function parseNum(s: string): number {
  const t = s.replace(/\s/g, '').replace(/\./g, '').replace(',', '.');
  const v = Number(t);
  return Number.isFinite(v) ? v : 0;
}

/** Giờ hiện tại (thiết bị). */
export function nowMock(): Date {
  return new Date();
}
export function nowIso(): string {
  const d = nowMock();
  return `${isoDate(d)}T${fmtTime(d)}`;
}
