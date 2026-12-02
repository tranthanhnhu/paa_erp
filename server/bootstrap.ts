// GET /api/bootstrap — toàn bộ dữ liệu người dùng được phép xem (trại nhỏ: vài trăm KB).
import { canDo } from '../src/lib/permissions';
import type { Collections } from '../src/domain/model';
import { db } from './db/client';
import { loadAll } from './db/repo';
import type { Session } from './commands';

export async function bootstrapFor(s: Session): Promise<Collections> {
  const all = await loadAll(db);
  return filterFor(all, s);
}

/** Lọc dữ liệu theo quyền. Dùng chung cho bootstrap và kết quả lệnh. */
export function filterFor<T extends Partial<Collections>>(data: T, { user, perms }: Session): T {
  const me = user.id;
  const out = { ...data };
  const canCash = canDo(perms, 'cash', 'view');
  const isAdmin = canDo(perms, 'admin', 'view');
  const workMgr = canDo(perms, 'work', 'approve');
  // Công nhân có quyền "xem" kế toán chỉ để tự chấm công — dữ liệu công & tài chính của người khác cần quyền sửa kế toán hoặc xem thu chi.
  const acc = canDo(perms, 'accounting', 'edit') || canCash;
  if (out.cash) out.cash = canCash ? out.cash : [];
  if (out.cashLocks) out.cashLocks = canCash ? out.cashLocks : [];
  if (out.perms) out.perms = isAdmin || user.roles.includes('OWNER') ? out.perms : out.perms.filter((p) => p.userId === me);
  if (out.permLog) out.permLog = isAdmin ? out.permLog : [];
  if (out.notifications) out.notifications = out.notifications.filter((n) => n.to.includes('*') || n.to.includes(me));
  if (out.notifReads) out.notifReads = out.notifReads.filter((r) => r.userId === me);
  if (out.reports) out.reports = workMgr ? out.reports : out.reports.filter((r) => r.userId === me || r.sentTo.includes(me));
  if (out.attendance) out.attendance = acc ? out.attendance : out.attendance.filter((a) => a.userId === me);
  // Giá trị tài sản & tỉ lệ phân bổ chi phí: chỉ người xem được kế toán / thu chi.
  if (out.settings && !acc) out.settings = out.settings.filter((r) => r.id !== 'assets' && r.id !== 'sharedSplit');
  // Chi phí từng lô: người phụ trách trồng trọt (sửa / xác nhận), kế toán, chủ trại — không gửi cho công nhân.
  if (out.plotCosts && !(canDo(perms, 'crop', 'edit') || canDo(perms, 'crop', 'confirm') || acc || canDo(perms, 'farm', 'approve'))) out.plotCosts = [];
  // Sổ mua bán bò: chỉ quản trị / chủ trại.
  if (out.trades && !(isAdmin || user.roles.includes('OWNER'))) out.trades = [];
  return out;
}
