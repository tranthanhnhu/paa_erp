// Lệnh nghiệp vụ — chạy trên máy chủ trong một transaction (xem server/commands.ts).
// Trình duyệt chỉ import *kiểu* từ file này (import type) nên zod không vào bundle phía client.
//
// Mỗi lệnh khai báo:
//   input  — schema zod kiểm tra dữ liệu gửi lên
//   reads  — các bảng cần đọc (server nạp trong khóa ghi)
//   allow  — quyền: [module, mức] hoặc hàm tự kiểm
//   run    — trả về ChangeSet (bản ghi thêm/sửa/xóa) + kết quả (vd id phiếu mới)

import { z } from 'zod';
import { canDo, buildPermissionSet, ROLE_LABEL, type ModuleKey, type Level, type PermissionSet, type Role } from '@/lib/permissions';
import { PENS, PEN, STAGE, type Animal, type HerdMovement } from '@/mock/herd';
import { WH, baremLiters, FUEL_TANKS, tanksOf, type StockTxn, type Item, type StockLot, type WhCode, type FuelTank } from '@/mock/warehouse';
import { SETTING_KEYS, SETTING_SCHEMA, type SettingKey } from './settings';
import { DRUG_CATALOG } from '@/mock/vet';
import { DEST_LABEL, CROP_ISSUES, type HarvestLog, type Season } from '@/mock/crop';
import { ING, MIX_RECIPES, kgToUnit } from '@/mock/feed';
import { AREA, ownsArea, isActiveDelegation, mayAssign, mayReview, routineDoers, routineDueOn, routineLogId, type Routine } from './org';
import { RATES, CAT, type CashEntry } from '@/mock/finance';
import type { User } from '@/mock/users';
import type { Task, WorkReport } from '@/mock/work';
import type { Approval } from '@/mock/approvals';
import { stockOf, plotStock } from '@/lib/derive';
import { nextTag, tagKey } from './trade';
import { PHOTO_URL_RE, type Collections, type CollKey, type Notification, type ChangeSet } from './model';

// ===================== Hạ tầng =====================
export class CmdError extends Error {
  status: 400 | 403 | 404 | 409;
  constructor(status: 400 | 403 | 404 | 409, message: string) {
    super(message);
    this.status = status;
  }
}
const need = (cond: unknown, status: 400 | 403 | 404 | 409, msg: string): void => {
  if (!cond) throw new CmdError(status, msg);
};
function get<T extends { id: string }>(list: T[], id: string, what: string): T {
  const x = list.find((r) => r.id === id);
  if (!x) throw new CmdError(404, `Không tìm thấy ${what} ${id}`);
  return x;
}

export interface Ctx {
  user: User;
  perms: PermissionSet;
  /** Giờ địa phương trang trại (Asia/Vientiane) */
  now: string; // YYYY-MM-DDTHH:mm
  today: string; // YYYY-MM-DD
  time: string; // HH:mm
  id: (prefix: string) => string;
  /** Mật khẩu tạm cho tài khoản mới / đặt lại (server tự băm) */
  /** Đặt mật khẩu: có `password` → dùng đúng mật khẩu đó (không bắt đổi); không có → tạo mật khẩu tạm, bắt đổi lần đầu. */
  setPassword: (userId: string, password?: string) => string;
}

type St = Collections;
export interface Out {
  put?: ChangeSet['put'];
  del?: ChangeSet['del'];
  result?: Record<string, unknown>;
}

interface Def<S extends z.ZodTypeAny> {
  input: S;
  reads: CollKey[];
  allow: [ModuleKey, Level] | ((ctx: Ctx, input: z.infer<S>) => boolean);
  run: (st: St, input: z.infer<S>, ctx: Ctx) => Out;
}
const def = <S extends z.ZodTypeAny>(d: Def<S>) => d;

const photo = z.string().regex(PHOTO_URL_RE, 'Ảnh không hợp lệ');
const photos = (min = 0, max = 12) => z.array(photo).min(min, min ? `Cần ít nhất ${min} ảnh` : undefined).max(max);
const id = z.string().min(1).max(64);
const text = (max = 500) => z.string().trim().max(max);
const date = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Ngày không hợp lệ');
const qty = z.number().finite().positive('Số lượng phải > 0').max(1e9);

const isLockedOn = (a: Animal, today: string) => !!a.withdrawalUntil && a.withdrawalUntil >= today;
const isLive = (a: Animal) => a.status !== 'da_xuat' && a.status !== 'chet';
const notif = (ctx: Ctx, n: Omit<Notification, 'id' | 'at'>): Notification => ({ ...n, id: ctx.id('N'), at: ctx.now });
const addQty = (i: Item, field: 'inQty' | 'outQty', q: number): Item => ({ ...i, [field]: Math.round((i[field] + q) * 1000) / 1000 });
/** Xuất thuốc: trừ dần các lô, lô hết hạn sớm nhất trước (FEFO). Lô về 0 thì xoá. */
function consumeLots(lots: StockLot[], itemId: string, q: number): { put: StockLot[]; del: string[] } {
  const put: StockLot[] = [];
  const del: string[] = [];
  let left = q;
  for (const l of lots.filter((x) => x.itemId === itemId && x.qty > 0).sort((a, b) => a.expiry.localeCompare(b.expiry))) {
    if (left <= 1e-9) break;
    const take = Math.min(l.qty, left);
    left -= take;
    const rest = Math.round((l.qty - take) * 1000) / 1000;
    if (rest <= 0) del.push(l.id);
    else put.push({ ...l, qty: rest });
  }
  return { put, del };
}

// ===================== Đàn =====================
const herdMove = def({
  input: z.object({ ids: z.array(id).min(1).max(500), toStage: id }),
  reads: ['animals'],
  allow: ['herd', 'create'],
  run: (st, { ids, toStage }, ctx) => {
    need(STAGE[toStage], 400, 'Nhóm không hợp lệ');
    const toPen = PENS.find((p) => p.stages.includes(toStage))!.id;
    const list = ids.map((x) => get(st.animals, x, 'con'));
    need(list.every(isLive), 409, 'Có con đã xuất hoặc đã chết');
    const fromPen = list[0].penId;
    const moved = list.map((a): Animal => ({ ...a, stage: toStage, penId: toPen, status: toStage === 'CL' ? 'cach_ly' : a.status === 'cach_ly' ? 'khoe' : a.status }));
    const mv: HerdMovement = { id: ctx.id('MV'), date: ctx.today, time: ctx.time, type: toStage === 'CL' ? 'cach_ly' : 'chuyen_o', animalIds: ids, fromPenId: fromPen, toPenId: toPen, fromStage: list[0].stage, toStage, reason: `Chuyển sang ${STAGE[toStage].short} (${PEN[toPen].code})`, createdBy: ctx.user.id, status: 'da_duyet' };
    return { put: { animals: moved, movements: [mv] }, result: { toPen } };
  },
});

const herdIntake = def({
  input: z.object({
    supplier: text(120).min(1), date, stage: id, docs: photos(0),
    rows: z.array(z.object({ tag: z.string().regex(/^PAA-\d{4}$/, 'Thẻ tai dạng PAA-0000'), weight: z.number().min(20).max(1500), sex: z.enum(['duc', 'cai']) })).min(1).max(200),
  }),
  reads: ['animals'],
  allow: ['herd', 'create'],
  run: (st, inp, ctx) => {
    need(STAGE[inp.stage], 400, 'Nhóm không hợp lệ');
    const tags = inp.rows.map((r) => r.tag);
    need(new Set(tags).size === tags.length, 400, 'Trùng thẻ tai trong lô nhập');
    const dup = tags.find((t) => st.animals.some((a) => a.id === t));
    need(!dup, 409, `Thẻ tai ${dup} đã có trong đàn`);
    const pen = PENS.find((p) => p.stages.includes(inp.stage))!;
    const trau = inp.stage === 'TR';
    const animals = inp.rows.map((r): Animal => ({ id: r.tag, earTag: r.tag, species: trau ? 'trau' : 'bo', stage: inp.stage, penId: pen.id, sex: r.sex, breed: trau ? 'Trâu nội' : 'Lai Brahman', entryDate: inp.date, entryWeight: r.weight, prevWeight: r.weight, prevWeighDate: inp.date, currentWeight: r.weight, lastWeighDate: inp.date, status: inp.stage === 'CL' ? 'cach_ly' : 'khoe', purchaseBatchId: `LN-${inp.date.replace(/-/g, '')}`, purchaseCost: 0, ageMonths: 14 }));
    const mv: HerdMovement = { id: ctx.id('MV'), date: ctx.today, time: ctx.time, type: 'nhap', animalIds: tags, toPenId: pen.id, toStage: inp.stage, reason: `Nhập từ ${inp.supplier} (${inp.docs.length} ảnh chứng từ)`, createdBy: ctx.user.id, status: 'da_duyet' };
    return { put: { animals, movements: [mv] }, result: { penId: pen.id } };
  },
});

const herdReportDeath = def({
  input: z.object({ animalId: id, cause: text(80).min(1), photos: photos(0), note: text(1000).optional() }),
  reads: ['animals', 'approvals'],
  allow: ['herd', 'create'],
  run: (st, inp, ctx) => {
    const a = get(st.animals, inp.animalId, 'con');
    need(isLive(a), 409, `${a.earTag} không còn trong đàn`);
    need(!st.approvals.some((x) => x.kind === 'bo_chet' && x.status === 'cho_duyet' && x.animalIds?.includes(a.id)), 409, `${a.earTag} đã có phiếu báo chết chờ duyệt`);
    const aid = ctx.id(`BC-${a.earTag.slice(4)}`);
    const appr: Approval = { id: aid, kind: 'bo_chet', title: `Bò chết ${a.earTag} – ${PEN[a.penId].code}`, requestedBy: ctx.user.id, at: ctx.now, status: 'cho_duyet', animalIds: [a.id], cause: inp.cause, photos: inp.photos, note: inp.note || undefined, history: [{ at: ctx.now, by: ctx.user.id, text: `Báo bò chết (${inp.photos.length} ảnh)` }] };
    const task: Task = { id: ctx.id('V'), title: `Xác nhận nguyên nhân chết ${a.earTag}, xử lý xác & khử trùng`, assignees: ['u-thuy'], due: ctx.today, priority: 'cao', checklist: [], requirePhoto: true, status: 'moi', createdBy: ctx.user.id, link: `/farm/approvals/${aid}` };
    const n = notif(ctx, { title: `Báo bò chết ${a.earTag}`, body: `Nguyên nhân: ${inp.cause}. Chờ thú y xác nhận & Huna duyệt.`, kind: 'cho_duyet', level: 'cao', to: ['u-huna', 'u-thuy'], link: `/farm/approvals/${aid}`, linkLabel: 'Xem' });
    return { put: { approvals: [appr], tasks: [task], notifications: [n] }, result: { id: aid } };
  },
});

const herdRequestSale = def({
  input: z.object({ animalIds: z.array(id).min(1).max(300), pricePerKg: z.number().int().positive().max(10_000_000), buyer: text(120).min(1), photos: photos(0).optional() }),
  reads: ['animals', 'approvals'],
  allow: ['herd', 'create'],
  run: (st, inp, ctx) => {
    const list = inp.animalIds.map((x) => get(st.animals, x, 'con'));
    need(list.every(isLive), 409, 'Có con đã xuất hoặc đã chết');
    const locked = list.filter((a) => isLockedOn(a, ctx.today));
    need(!locked.length, 409, `Đang ngừng thuốc, chưa được bán: ${locked.map((a) => `${a.earTag} (đến ${a.withdrawalUntil})`).join(', ')}`);
    const pending = new Set(st.approvals.filter((a) => a.kind === 'xuat_ban' && a.status === 'cho_duyet').flatMap((a) => a.animalIds ?? []));
    const dup = list.filter((a) => pending.has(a.id));
    need(!dup.length, 409, `Đã nằm trong phiếu bán khác: ${dup.map((a) => a.earTag).join(', ')}`);
    const stage = list[0].stage;
    const aid = ctx.id('DX');
    const appr: Approval = { id: aid, kind: 'xuat_ban', title: `Xuất bán ${list.length} con – ${STAGE[stage]?.short ?? stage}`, requestedBy: ctx.user.id, at: ctx.now, status: 'cho_duyet', animalIds: inp.animalIds, pricePerKg: inp.pricePerKg, buyer: inp.buyer, photos: inp.photos ?? [], history: [{ at: ctx.now, by: ctx.user.id, text: 'Lập đề nghị xuất bán' }] };
    const n = notif(ctx, { title: `Đề nghị bán ${list.length} con chờ duyệt`, body: `${inp.buyer} · ${inp.pricePerKg.toLocaleString('vi-VN')} ₭/kg`, kind: 'cho_duyet', level: 'tb', to: ['u-huna'], link: `/farm/approvals/${aid}`, linkLabel: 'Duyệt' });
    return { put: { approvals: [appr], notifications: [n] }, result: { id: aid } };
  },
});

// ===================== Phê duyệt =====================
const approvalsDecide = def({
  input: z.object({ id, approve: z.boolean(), reason: text(500).optional() }),
  reads: ['approvals', 'animals'],
  allow: ['farm', 'approve'],
  run: (st, { id: aid, approve, reason }, ctx) => {
    const a = get(st.approvals, aid, 'phiếu');
    need(a.kind !== 'mua_hang', 400, 'Đề xuất mua xử lý ở mục Đề xuất mua');
    need(a.status === 'cho_duyet' || a.status === 'cho_xac_nhan', 409, 'Phiếu đã được xử lý');
    need(approve || reason?.trim(), 400, 'Nhập lý do từ chối');
    const put: ChangeSet['put'] = {};
    if (approve && (a.kind === 'xuat_ban' || a.kind === 'bo_chet') && a.animalIds?.length) {
      const list = a.animalIds.map((x) => get(st.animals, x, 'con'));
      need(list.every(isLive), 409, 'Có con trong phiếu đã không còn trong đàn');
      if (a.kind === 'xuat_ban') {
        const locked = list.filter((x) => isLockedOn(x, ctx.today));
        need(!locked.length, 409, `Không thể duyệt: ${locked.map((x) => x.earTag).join(', ')} đang ngừng thuốc`);
      }
      const status = a.kind === 'xuat_ban' ? 'da_xuat' : 'chet';
      put.animals = list.map((x) => ({ ...x, status }));
      put.movements = [{ id: ctx.id('MV'), date: ctx.today, time: ctx.time, type: a.kind === 'xuat_ban' ? 'xuat_ban' : 'chet', animalIds: a.animalIds, fromPenId: list[0].penId, reason: a.title, createdBy: a.requestedBy, status: 'da_duyet' }];
    }
    put.approvals = [{ ...a, status: approve ? 'da_duyet' : 'tu_choi', decidedBy: ctx.user.id, reason: approve ? undefined : reason, history: [...a.history, { at: ctx.now, by: ctx.user.id, text: approve ? 'Đã duyệt' : `Từ chối: ${reason}` }] }];
    put.notifications = [notif(ctx, { title: `${approve ? 'Đã duyệt' : 'Từ chối'}: ${a.title}`, body: approve ? `Phiếu đã được ${ctx.user.name} duyệt.` : `Lý do: ${reason}`, kind: 'cho_duyet', level: approve ? 'thap' : 'tb', to: [a.requestedBy], link: `/farm/approvals/${a.id}`, linkLabel: 'Xem' })];
    return { put };
  },
});

const itemsSetMinStock = def({
  input: z.object({ values: z.record(id, z.number().min(0).max(1e9)) }),
  reads: ['items'],
  allow: ['farm', 'edit'],
  run: (st, { values }) => ({ put: { items: Object.entries(values).map(([k, v]) => ({ ...get(st.items, k, 'mặt hàng'), minStock: v })) } }),
});

// ===================== Thức ăn =====================
const feedCheck = def({
  input: z.object({ khuId: id, shift: z.enum(['sang', 'chieu']), workers: z.array(text(60).min(1)).min(1, 'Chọn hoặc nhập tên người cho ăn').max(20), photos: photos(0), note: text(500).optional() }),
  reads: ['feedChecks'],
  allow: ['feed', 'create'],
  run: (st, inp, ctx) => {
    need(PEN[inp.khuId], 400, 'Khu không hợp lệ');
    const old = st.feedChecks.filter((f) => f.date === ctx.today && f.khuId === inp.khuId && f.shift === inp.shift).map((f) => f.id);
    return { put: { feedChecks: [{ id: ctx.id('CA'), date: ctx.today, khuId: inp.khuId, shift: inp.shift, at: ctx.now, by: ctx.user.id, workers: inp.workers, photos: inp.photos, note: inp.note || undefined }] }, del: { feedChecks: old } };
  },
});

const feedMix = def({
  input: z.object({
    recipeId: id, totalKg: qty.max(100_000),
    lines: z.array(z.object({ ing: id, actual: z.number().min(0).max(100_000), fromStock: z.boolean() })).min(1).max(20),
    penIds: z.array(id).max(10), workers: z.array(text(60).min(1)).min(1, 'Chọn hoặc nhập người trộn').max(20), photos: photos(0), note: text(500).optional(),
  }),
  reads: ['items'],
  allow: ['feed', 'create'],
  run: (st, inp, ctx) => {
    const r = MIX_RECIPES.find((x) => x.id === inp.recipeId);
    need(r, 404, 'Không tìm thấy công thức phối trộn');
    need(inp.penIds.every((k) => PEN[k]), 400, 'Khu không hợp lệ');
    need(new Set(inp.lines.map((l) => l.ing)).size === inp.lines.length, 400, 'Thành phần bị trùng');
    const base = r!.lines.reduce((a, l) => a + l.kg, 0);
    const scale = inp.totalKg / base;
    const lines = inp.lines.map((l) => {
      need(ING[l.ing], 400, 'Thành phần không hợp lệ');
      const plan = r!.lines.find((x) => x.ing === l.ing)?.kg ?? 0;
      return { ing: l.ing, plan: Math.round(plan * scale * 100) / 100, actual: l.actual, fromStock: l.fromStock && l.actual > 0 };
    });
    // Trừ kho thức ăn: một phiếu xuất (đã xác nhận) cho cả mẻ.
    const items: Item[] = [];
    const txLines: StockTxn['lines'] = [];
    for (const l of lines.filter((x) => x.fromStock)) {
      const ing = ING[l.ing];
      need(ing.itemId, 400, `${ing.name} không có trong kho — bỏ chọn "trừ kho"`);
      const item = get(st.items, ing.itemId!, 'mặt hàng');
      const q = kgToUnit(item, l.actual);
      need(q != null, 400, `Chưa có quy đổi 1 ${item.unit} ${item.name.toLowerCase()} = ? kg (Danh mục → Phối trộn)`);
      const qq = Math.round(q! * 1000) / 1000;
      need(qq <= stockOf(item) + 1e-9, 409, `Kho thức ăn không đủ ${item.name.toLowerCase()}: cần ${qq.toLocaleString('vi-VN')} ${item.unit}, còn ${stockOf(item).toLocaleString('vi-VN')} ${item.unit}`);
      items.push(addQty(item, 'outQty', qq));
      txLines.push({ itemId: item.id, qty: qq });
    }
    const mid = ctx.id('MT');
    const put: ChangeSet['put'] = {};
    let txnId: string | undefined;
    if (txLines.length) {
      txnId = ctx.id('PX-TA');
      put.txns = [{ id: txnId, type: 'xuat', wh: 'TA', date: ctx.today, time: ctx.time, lines: txLines, partner: ctx.user.name, target: `Phối trộn ${r!.name} · ${inp.totalKg.toLocaleString('vi-VN')} kg (${mid})`, status: 'da_xac_nhan', createdBy: ctx.user.id, photos: inp.photos }];
      put.items = items;
    }
    put.mixes = [{ id: mid, date: ctx.today, at: ctx.now, recipeId: r!.id, recipeName: r!.name, totalKg: inp.totalKg, lines, penIds: inp.penIds, workers: inp.workers, by: ctx.user.id, photos: inp.photos, note: inp.note || undefined, txnId }];
    return { put, result: { id: mid, txnId } };
  },
});

// ===================== Thú y =====================
const vetRound = def({
  input: z.object({
    khuId: id,
    groups: z.array(z.object({ stage: id, status: z.enum(['tot', 'theo_doi', 'benh']), note: text(300).optional() })).min(1),
    flagged: z.array(z.object({ tag: id, issue: text(200) })).max(100),
    photos: photos(0),
  }),
  reads: ['rounds'],
  allow: ['vet', 'create'],
  run: (st, inp, ctx) => {
    const khu = PEN[inp.khuId];
    need(khu, 400, 'Khu không hợp lệ');
    need(khu.stages.every((c) => inp.groups.some((g) => g.stage === c)), 400, 'Chưa đánh giá đủ các nhóm trong khu');
    const old = st.rounds.filter((r) => r.date === ctx.today && r.khuId === inp.khuId).map((r) => r.id);
    const put: ChangeSet['put'] = { rounds: [{ id: ctx.id('DG'), date: ctx.today, khuId: inp.khuId, at: ctx.now, by: ctx.user.id, groups: inp.groups.map((g) => ({ ...g, note: g.note || undefined })), flagged: inp.flagged, photos: inp.photos }] };
    if (inp.groups.some((g) => g.status === 'benh')) put.notifications = [notif(ctx, { title: `Thú y báo có bệnh ở ${khu.code}`, body: inp.flagged.map((f) => `${f.tag}: ${f.issue}`).join('; ') || 'Xem đánh giá sáng', kind: 'canh_bao', level: 'cao', to: ['u-huna', 'u-chien'], link: '/vet', linkLabel: 'Xem' })];
    return { put, del: { rounds: old } };
  },
});

const vetCase = def({
  input: z.object({
    animalId: id, symptoms: z.array(text(60)).min(1, 'Chọn triệu chứng'), temp: z.number().min(30).max(45), diagnosis: text(200).min(1, 'Nhập chẩn đoán'), contagious: z.boolean(),
    drug: text(120).min(1), dose: text(60), days: z.number().int().min(1).max(60), withdrawalDays: z.number().int().min(0).max(120), outcome: z.enum(['khoi', 'dang_dieu_tri', 'chet', 'loai_thai']), photos: photos(0).optional(),
    /** Lấy thuốc từ kho thú y: trừ tồn + lô, tạo phiếu xuất. */
    itemId: id.optional(), useQty: qty.optional(),
  }),
  reads: ['animals', 'items', 'lots'],
  allow: ['vet', 'create'],
  run: (st, inp, ctx) => {
    const a = get(st.animals, inp.animalId, 'con');
    need(isLive(a), 409, `${a.earTag} không còn trong đàn`);
    const lastDose = shiftDate(ctx.today, inp.days - 1);
    const unlock = shiftDate(lastDose, inp.withdrawalDays);
    const cid = ctx.id('BA');
    const wd = inp.withdrawalDays > 0;
    const keepLater = a.withdrawalUntil && a.withdrawalUntil > unlock;
    const animal: Animal = { ...a, status: inp.contagious ? 'cach_ly' : inp.outcome === 'dang_dieu_tri' ? 'dieu_tri' : a.status, stage: inp.contagious ? 'CL' : a.stage, penId: inp.contagious ? 'K3' : a.penId, withdrawalUntil: wd && !keepLater ? unlock : a.withdrawalUntil, withdrawalDrug: wd && !keepLater ? inp.drug : a.withdrawalDrug };
    const put: ChangeSet['put'] = {
      medical: [{ id: cid, animalId: a.id, date: ctx.today, symptoms: inp.symptoms, temp: inp.temp, diagnosis: inp.diagnosis, contagious: inp.contagious, treatments: [{ drug: inp.drug, dose: inp.dose, days: inp.days, itemId: inp.itemId, qty: inp.itemId ? inp.useQty : undefined }], withdrawalDays: inp.withdrawalDays, lastDoseDate: lastDose, outcome: inp.outcome, vet: ctx.user.id, photos: inp.photos?.length ? inp.photos : undefined }],
      animals: [animal],
    };
    const del: ChangeSet['del'] = {};
    if (inp.itemId) {
      need(inp.useQty, 400, 'Nhập lượng thuốc lấy từ kho');
      const item = get(st.items, inp.itemId, 'thuốc');
      need(item.wh === 'TY', 400, 'Mặt hàng không thuộc kho thú y');
      need(inp.useQty! <= stockOf(item) + 1e-9, 409, `Vượt tồn: ${item.name} chỉ còn ${stockOf(item).toLocaleString('vi-VN')} ${item.unit}`);
      const lots = consumeLots(st.lots, item.id, inp.useQty!);
      put.items = [addQty(item, 'outQty', inp.useQty!)];
      put.lots = lots.put;
      del.lots = lots.del;
      put.txns = [{ id: ctx.id('PX-TY'), type: 'xuat', wh: 'TY', date: ctx.today, time: ctx.time, lines: [{ itemId: item.id, qty: inp.useQty! }], partner: `Điều trị ${a.earTag}`, target: `Ca bệnh ${cid}`, status: 'da_xac_nhan', createdBy: ctx.user.id, photos: inp.photos ?? [] }];
    }
    if (inp.contagious) put.notifications = [notif(ctx, { title: `${a.earTag} nghi lây nhiễm — đã chuyển cách ly`, body: inp.diagnosis, kind: 'canh_bao', level: 'cao', to: ['u-huna', 'u-chien'], link: `/vet/cases/${cid}`, linkLabel: 'Xem' })];
    return { put, del, result: { id: cid, unlock: wd ? animal.withdrawalUntil : undefined } };
  },
});

const vetScheduleDone = def({
  /** itemId/useQty: vắc-xin/thuốc lấy từ kho thú y — trừ tồn, trừ lô, tạo phiếu xuất. */
  input: z.object({ id, itemId: id.optional(), useQty: qty.optional(), photos: photos(0, 6).optional() }),
  reads: ['vetSchedules', 'items', 'lots'],
  allow: ['vet', 'create'],
  run: (st, inp, ctx) => {
    const v = get(st.vetSchedules, inp.id, 'lịch tiêm');
    need(v.status !== 'hoan_thanh', 409, 'Lịch này đã đánh dấu tiêm xong');
    const put: ChangeSet['put'] = { vetSchedules: [{ ...v, status: 'hoan_thanh' }] };
    const del: ChangeSet['del'] = {};
    if (inp.itemId) {
      need(inp.useQty, 400, 'Nhập lượng lấy từ kho');
      const item = get(st.items, inp.itemId, 'vắc-xin');
      need(item.wh === 'TY', 400, 'Mặt hàng không thuộc kho thú y');
      need(inp.useQty! <= stockOf(item) + 1e-9, 409, `Vượt tồn: ${item.name} chỉ còn ${stockOf(item).toLocaleString('vi-VN')} ${item.unit}`);
      const lots = consumeLots(st.lots, item.id, inp.useQty!);
      put.items = [addQty(item, 'outQty', inp.useQty!)];
      put.lots = lots.put;
      del.lots = lots.del;
      put.txns = [{ id: ctx.id('PX-TY'), type: 'xuat', wh: 'TY', date: ctx.today, time: ctx.time, lines: [{ itemId: item.id, qty: inp.useQty! }], partner: `Tiêm phòng ${v.heads} con`, target: v.disease, status: 'da_xac_nhan', createdBy: ctx.user.id, photos: inp.photos ?? [] }];
    }
    return { put, del };
  },
});

// ===================== Vùng trồng =====================
const plotExists = (st: St, plotId: string) => get(st.plots, plotId, 'lô');

const cropInspect = def({
  input: z.object({
    plotId: id, note: text(1000).min(3, 'Ghi tình hình lô'), photos: photos(0), workers: z.number().int().min(0).max(200), work: text(60), workerPhotos: photos(0),
    growth: z.enum(['tot', 'binh_thuong', 'cham']).optional(), issues: z.array(z.enum(CROP_ISSUES)).max(10).optional(), heightCm: z.number().min(0).max(1000).optional(),
  }),
  reads: ['plots'],
  allow: ['crop', 'create'],
  run: (st, inp, ctx) => {
    const p = plotExists(st, inp.plotId);
    const put: ChangeSet['put'] = { inspections: [{ id: ctx.id('KT'), plotId: inp.plotId, date: ctx.today, at: ctx.now, by: ctx.user.id, note: inp.note, photos: inp.photos, workers: inp.workers, work: inp.workers ? inp.work : 'Không có người làm', workerPhotos: inp.workerPhotos, growth: inp.growth, issues: inp.issues?.length ? inp.issues : undefined, heightCm: inp.heightCm || undefined }] };
    if (inp.issues?.length || inp.growth === 'cham')
      put.notifications = [notif(ctx, { title: `Lô ${p.code}: ${[inp.growth === 'cham' ? 'phát triển chậm' : '', ...(inp.issues ?? []).map((x) => x.toLowerCase())].filter(Boolean).join(', ')}`, body: inp.note.slice(0, 200), kind: 'canh_bao', level: inp.issues?.includes('Sâu bệnh') ? 'tb' : 'thap', to: ['u-huna'], link: `/crop/plots/${p.id}`, linkLabel: 'Xem lô' })];
    return { put };
  },
});

/** Vụ đang trồng của lô (vào ngày d). */
export const seasonOf = (seasons: Season[], plotId: string, d: string) =>
  seasons.filter((x) => x.plotId === plotId && x.startDate <= d && (!x.endDate || x.endDate >= d)).sort((a, b) => b.startDate.localeCompare(a.startDate))[0];

/** Chuyển từ kho ảo của lô: cho ăn luôn / đi ủ / nhập kho (đi ủ, nhập kho → phiếu nhập kho thức ăn chờ Tuấn xác nhận). */
function moveOut(st: St, ctx: Ctx, plotId: string, kg: number, dest: 'kho' | 'u' | 'cho_an', khuId: string | undefined, product: HarvestLog['product'], seasonId: string | undefined, photosIn: string[]): ChangeSet['put'] {
  need(dest !== 'cho_an' || (khuId && PEN[khuId]), 400, 'Chọn khu cho ăn');
  const put: ChangeSet['put'] = { harvests: [{ id: ctx.id('KA'), plotId, seasonId, date: ctx.today, time: ctx.time, kind: 'chuyen', product, kg, dest, khuId: dest === 'cho_an' ? khuId : undefined, by: ctx.user.id, photos: photosIn }] };
  if (dest !== 'cho_an') {
    const itemId = dest === 'kho' ? 'TA-COTUOI' : 'TA-UCHUA';
    const item = get(st.items, itemId, 'mặt hàng');
    const q = item.unit === 'tấn' ? kg / 1000 : kg;
    put.items = [addQty(item, 'inQty', q)];
    const tid = ctx.id('PN-TA');
    put.txns = [{ id: tid, type: 'nhap', wh: 'TA', date: ctx.today, time: ctx.time, lines: [{ itemId, qty: q }], partner: `Vùng trồng · lô ${plotId}`, target: DEST_LABEL[dest], status: 'cho_xac_nhan', receiverId: 'u-tuan', createdBy: ctx.user.id, photos: photosIn }];
    put.notifications = [notif(ctx, { title: `${DEST_LABEL[dest]}: ${kg.toLocaleString('vi-VN')} kg từ lô ${plotId}`, body: 'Kiểm tra & xác nhận phiếu nhập kho thức ăn', kind: 'cho_duyet', level: 'thap', to: ['u-tuan'], link: `/warehouse/txn/${tid}`, linkLabel: 'Xác nhận' })];
  }
  return put;
}

/** Gộp nhiều ChangeSet['put'] (nối mảng cùng bảng). */
function mergePut(...xs: ChangeSet['put'][]): ChangeSet['put'] {
  const out: Record<string, unknown[]> = {};
  for (const x of xs) for (const [k, v] of Object.entries(x)) out[k] = [...(out[k] ?? []), ...((v as unknown[]) ?? [])];
  return out as ChangeSet['put'];
}

const cropCut = def({
  input: z.object({
    plotId: id, product: z.enum(['co_tuoi', 'ngo_cay']),
    /** Các lần cân (xe / bao). Bỏ trống thì dùng kg. */
    loads: z.array(qty.max(100_000)).max(200).optional(), kg: qty.max(500_000).optional(),
    /** Chia luôn khi thu hoạch; phần còn lại nằm ở kho ảo của lô. */
    alloc: z.array(z.object({ dest: z.enum(['kho', 'u', 'cho_an']), kg: qty.max(500_000), khuId: id.optional() })).max(6).optional(),
    photos: photos(0), note: text(300).optional(),
  }),
  reads: ['plots', 'items', 'seasons'],
  allow: ['crop', 'create'],
  run: (st, inp, ctx) => {
    plotExists(st, inp.plotId);
    const kg = inp.loads?.length ? Math.round(inp.loads.reduce((a, b) => a + b, 0) * 100) / 100 : inp.kg;
    need(kg, 400, 'Nhập khối lượng cân được');
    const alloc = inp.alloc ?? [];
    const allocKg = alloc.reduce((a, x) => a + x.kg, 0);
    need(allocKg <= kg! + 1e-6, 400, `Chia đi ${allocKg.toLocaleString('vi-VN')} kg nhiều hơn cân được ${kg!.toLocaleString('vi-VN')} kg`);
    const season = seasonOf(st.seasons, inp.plotId, ctx.today);
    const tp = ctx.id('TP');
    const slip: HarvestLog = { id: tp, plotId: inp.plotId, seasonId: season?.id, date: ctx.today, time: ctx.time, kind: 'cat', product: inp.product, kg: kg!, loads: inp.loads?.length ? inp.loads : undefined, by: ctx.user.id, photos: inp.photos, note: inp.note || undefined };
    // Nhiều dòng cùng đi kho/ủ → gộp vào một phiếu nhập cho mỗi nơi.
    let items = st.items;
    const parts = alloc.map((a) => {
      const p = moveOut({ ...st, items } as St, ctx, inp.plotId, a.kg, a.dest, a.khuId, inp.product, season?.id, []);
      if (p.items) items = items.map((i) => p.items!.find((x) => x.id === i.id) ?? i);
      return p;
    });
    // Mặt hàng kho được cộng dồn qua từng phần chia → chỉ ghi bản cuối cùng.
    const merged = mergePut({ harvests: [slip] }, ...parts.map((x) => Object.fromEntries(Object.entries(x).filter(([k]) => k !== 'items')) as ChangeSet['put']));
    const touched = new Set(parts.flatMap((p) => p.items?.map((i) => i.id) ?? []));
    if (touched.size) merged.items = items.filter((i) => touched.has(i.id));
    return { put: merged, result: { id: tp } };
  },
});

const cropMove = def({
  input: z.object({ plotId: id, kg: qty.max(500_000), dest: z.enum(['kho', 'u', 'cho_an']), khuId: id.optional(), photos: photos(0) }),
  reads: ['plots', 'harvests', 'items'],
  allow: ['crop', 'create'],
  run: (st, inp, ctx) => {
    plotExists(st, inp.plotId);
    const stock = plotStock(st.harvests, inp.plotId);
    need(inp.kg <= stock + 1e-6, 409, `Kho ảo lô ${inp.plotId} chỉ còn ${stock.toLocaleString('vi-VN')} kg`);
    const last = [...st.harvests].reverse().find((h) => h.plotId === inp.plotId && h.kind === 'cat');
    return { put: moveOut(st, ctx, inp.plotId, inp.kg, inp.dest, inp.khuId, last?.product ?? 'co_tuoi', last?.seasonId, inp.photos) };
  },
});

const cropFertAdd = def({
  input: z.object({ plotId: id, fertilizer: text(80).min(1), kg: qty.max(100_000), date }),
  reads: ['plots'],
  allow: ['crop', 'create'],
  run: (st, inp, ctx) => {
    plotExists(st, inp.plotId);
    return { put: { fert: [{ id: ctx.id('BP'), ...inp, status: 'ke_hoach' }] } };
  },
});

const cropFertDone = def({
  input: z.object({ id, photos: photos(0), costLAK: z.number().int().min(0).max(1e12).optional() }),
  reads: ['fert', 'seasons'],
  allow: ['crop', 'create'],
  run: (st, inp, ctx) => {
    const f = get(st.fert, inp.id, 'lịch bón');
    need(f.status === 'ke_hoach', 409, 'Lịch này đã ghi bón');
    const put: ChangeSet['put'] = { fert: [{ ...f, status: 'da_bon', date: ctx.today, by: ctx.user.name, photos: inp.photos }] };
    need(!inp.costLAK || canDo(ctx.perms, 'crop', 'edit'), 403, 'Chỉ người phụ trách trồng trọt ghi chi phí');
    if (inp.costLAK) put.plotCosts = [{ id: ctx.id('CP'), plotId: f.plotId, seasonId: seasonOf(st.seasons, f.plotId, ctx.today)?.id, date: ctx.today, kind: 'phan_bon', desc: `${f.fertilizer} ${f.kg.toLocaleString('vi-VN')} kg`, amountLAK: inp.costLAK, by: ctx.user.id, at: ctx.now }];
    return { put };
  },
});

const cropSeasonStart = def({
  input: z.object({ plotId: id, crop: z.enum(['ngo', 'co']), cropName: text(80).min(1), variety: text(60), startDate: date, expectedHarvest: date.optional(), note: text(300).optional() }),
  reads: ['plots', 'seasons'],
  allow: ['crop', 'edit'],
  run: (st, inp, ctx) => {
    const p = plotExists(st, inp.plotId);
    need(inp.startDate <= shiftDate(ctx.today, 60), 400, 'Ngày gieo trồng quá xa');
    need(!inp.expectedHarvest || inp.expectedHarvest > inp.startDate, 400, 'Ngày dự kiến thu hoạch phải sau ngày gieo');
    const open = st.seasons.filter((x) => x.plotId === p.id && x.status === 'dang_trong');
    const ended = open.map((x) => ({ ...x, status: 'ket_thuc' as const, endDate: x.endDate ?? (inp.startDate > x.startDate ? shiftDate(inp.startDate, -1) : x.startDate) }));
    const sid = ctx.id(`MV-${p.code}`);
    const season: Season = { id: sid, plotId: p.id, crop: inp.crop, cropName: inp.cropName, variety: inp.variety, startDate: inp.startDate, expectedHarvest: inp.expectedHarvest, status: 'dang_trong', note: inp.note || undefined };
    const plot = { ...p, crop: inp.crop, cropName: inp.cropName, variety: inp.variety || '—', plantDate: inp.startDate, stageKey: inp.startDate > ctx.today ? 'lam_dat' as const : inp.crop === 'ngo' ? 'gieo' as const : 'sinh_truong' as const, stage: inp.startDate > ctx.today ? `Gieo ngày ${inp.startDate.slice(8)}/${inp.startDate.slice(5, 7)}` : inp.crop === 'ngo' ? 'Mới gieo' : 'Mới trồng' };
    return { put: { seasons: [...ended, season], plots: [plot] }, result: { id: sid } };
  },
});

const cropSeasonEnd = def({
  input: z.object({ id, endDate: date.optional() }),
  reads: ['plots', 'seasons'],
  allow: ['crop', 'edit'],
  run: (st, inp, ctx) => {
    const x = get(st.seasons, inp.id, 'mùa vụ');
    need(x.status === 'dang_trong', 409, 'Vụ này đã kết thúc');
    const endDate = inp.endDate ?? ctx.today;
    need(endDate >= x.startDate && endDate <= ctx.today, 400, 'Ngày kết thúc không hợp lệ');
    const p = plotExists(st, x.plotId);
    return { put: { seasons: [{ ...x, status: 'ket_thuc', endDate }], plots: [{ ...p, stageKey: 'thu_hoach', stage: `Kết thúc vụ ${endDate.slice(8)}/${endDate.slice(5, 7)}` }] } };
  },
});

const cropSeasonUpdate = def({
  input: z.object({ id, variety: text(60).optional(), expectedHarvest: z.union([date, z.literal('')]).optional(), note: text(300).optional() }),
  reads: ['seasons'],
  allow: ['crop', 'edit'],
  run: (st, inp) => {
    const x = get(st.seasons, inp.id, 'mùa vụ');
    return { put: { seasons: [{ ...x, variety: inp.variety ?? x.variety, expectedHarvest: inp.expectedHarvest === undefined ? x.expectedHarvest : inp.expectedHarvest || undefined, note: inp.note === undefined ? x.note : inp.note || undefined }] } };
  },
});

const cropCostAdd = def({
  input: z.object({ plotId: id, date, kind: z.enum(['giong', 'phan_bon', 'thuoc', 'cong', 'may_dau', 'tuoi', 'khac']), desc: text(300).min(2, 'Ghi nội dung chi phí'), amount: qty.max(1e13), currency: z.enum(['LAK', 'THB', 'USD', 'VND']).default('LAK') }),
  reads: ['plots', 'seasons'],
  allow: ['crop', 'edit'],
  run: (st, inp, ctx) => {
    plotExists(st, inp.plotId);
    need(inp.date <= ctx.today, 400, 'Không ghi chi phí ngày tương lai');
    const cid = ctx.id('CP');
    return { put: { plotCosts: [{ id: cid, plotId: inp.plotId, seasonId: seasonOf(st.seasons, inp.plotId, inp.date)?.id, date: inp.date, kind: inp.kind, desc: inp.desc, amountLAK: Math.round(inp.amount * RATES[inp.currency]), by: ctx.user.id, at: ctx.now }] }, result: { id: cid } };
  },
});

const cropCostDelete = def({
  input: z.object({ id }),
  reads: ['plotCosts'],
  allow: ['crop', 'edit'],
  run: (st, inp) => {
    const c = get(st.plotCosts, inp.id, 'chi phí');
    return { del: { plotCosts: [c.id] } };
  },
});

const cropUpdatePlot = def({
  input: z.object({
    id, crop: z.enum(['ngo', 'co', 'trong']), cropName: text(80).min(1), variety: text(60), manager: text(60).min(1), plantDate: z.union([date, z.literal('')]),
    regrowthDays: z.number().int().min(0).max(365).optional(), stage: text(80), stageKey: z.enum(['lam_dat', 'gieo', 'sinh_truong', 'thu_hoach', 'tai_sinh', 'san_cat', 'bo_trong']), note: text(300).optional(),
    areaHa: z.number().positive('Diện tích phải > 0').max(10_000).optional(), irrigated: z.boolean().optional(),
  }),
  reads: ['plots'],
  allow: (ctx) => canDo(ctx.perms, 'crop', 'edit') || canDo(ctx.perms, 'admin', 'edit'),
  run: (st, inp) => ({ put: { plots: [{ ...get(st.plots, inp.id, 'lô'), ...inp, regrowthDays: inp.regrowthDays || undefined, note: inp.note || undefined }] } }),
});

// ===================== Kho =====================
const stockTxn = def({
  input: z.object({
    type: z.enum(['nhap', 'xuat']), wh: z.enum(['TA', 'MM', 'NN', 'TY']), itemId: id, qty,
    partner: text(80).optional(), receiverId: id.optional(), due: date.optional(), lotNo: text(40).optional(), expiry: date.optional(), note: text(300).optional(), photos: photos(0),
  }),
  reads: ['items', 'users', 'lots'],
  allow: ['warehouse', 'create'],
  run: (st, inp, ctx) => {
    const item = get(st.items, inp.itemId, 'mặt hàng');
    need(item.wh === inp.wh, 400, 'Mặt hàng không thuộc kho này');
    if (inp.type === 'xuat') {
      need(inp.qty <= stockOf(item) + 1e-9, 409, `Vượt tồn: ${item.name} chỉ còn ${stockOf(item).toLocaleString('vi-VN')} ${item.unit}`);
      need(inp.partner, 400, 'Chọn người nhận');
    }
    if (inp.type === 'nhap' && inp.wh === 'TY') need(inp.lotNo && inp.expiry, 400, 'Thuốc: nhập số lô và hạn dùng');
    const receiverId = inp.type === 'xuat' && inp.receiverId && st.users.some((u) => u.id === inp.receiverId) ? inp.receiverId : undefined;
    const status: StockTxn['status'] = inp.type === 'nhap' ? 'da_duyet' : receiverId && receiverId !== ctx.user.id ? 'cho_xac_nhan' : 'da_xac_nhan';
    const isTool = inp.wh === 'NN' || item.kind === 'tai_san';
    const tid = ctx.id(`${inp.type === 'nhap' ? 'PN' : 'PX'}-${inp.wh}`);
    const txn: StockTxn = { id: tid, type: inp.type, wh: inp.wh, date: ctx.today, time: ctx.time, lines: [{ itemId: item.id, qty: inp.qty, lotNo: inp.lotNo || undefined, expiry: inp.wh === 'TY' && inp.type === 'nhap' ? inp.expiry : undefined }], partner: inp.type === 'nhap' ? inp.partner || 'Nhà cung cấp' : inp.partner!, target: isTool && inp.type === 'xuat' && inp.due ? `Mượn đến ${inp.due.slice(8)}/${inp.due.slice(5, 7)}` : inp.note || undefined, receiverId, status, createdBy: ctx.user.id, photos: inp.photos };
    const put: ChangeSet['put'] = { txns: [txn] };
    if (status !== 'cho_xac_nhan') put.items = [addQty(item, inp.type === 'nhap' ? 'inQty' : 'outQty', inp.qty)];
    const del: ChangeSet['del'] = {};
    if (inp.type === 'nhap' && inp.wh === 'TY') put.lots = [{ id: ctx.id('L'), itemId: item.id, lotNo: inp.lotNo!, expiry: inp.expiry!, qty: inp.qty }];
    if (inp.type === 'xuat' && inp.wh === 'TY' && status !== 'cho_xac_nhan') ({ put: put.lots, del: del.lots } = consumeLots(st.lots, item.id, inp.qty));
    if (inp.type === 'xuat' && inp.wh === 'NN') put.loans = [{ id: ctx.id('TM'), itemId: item.id, holder: inp.partner!, issueDate: ctx.today, dueDate: inp.due ?? shiftDate(ctx.today, 7), qty: inp.qty }];
    if (status === 'cho_xac_nhan') put.notifications = [notif(ctx, { title: `Phiếu xuất ${inp.qty.toLocaleString('vi-VN')} ${item.unit} ${item.name.toLowerCase()} chờ bạn xác nhận`, body: WH[inp.wh].name, kind: 'cho_duyet', level: 'thap', to: [receiverId!], link: `/warehouse/txn/${tid}`, linkLabel: 'Xác nhận' })];
    return { put, del, result: { id: tid, status } };
  },
});

const stockConfirm = def({
  input: z.object({ id, ok: z.boolean(), reason: text(300).optional() }),
  reads: ['txns', 'items', 'lots'],
  allow: () => true, // kiểm tra trong run: người nhận hoặc thủ kho có quyền xác nhận
  run: (st, inp, ctx) => {
    const t = get(st.txns, inp.id, 'phiếu');
    need(t.status === 'cho_xac_nhan', 409, 'Phiếu đã được xử lý');
    need(t.receiverId === ctx.user.id || canDo(ctx.perms, 'warehouse', 'confirm'), 403, 'Bạn không phải người nhận của phiếu này');
    need(inp.ok || inp.reason?.trim(), 400, 'Nhập lý do từ chối');
    const put: ChangeSet['put'] = { txns: [{ ...t, status: inp.ok ? 'da_xac_nhan' : 'tu_choi', note: inp.reason || t.note }] };
    const del: ChangeSet['del'] = {};
    if (inp.ok && t.type === 'xuat') {
      const items: Item[] = [];
      for (const l of t.lines) {
        const it = get(st.items, l.itemId, 'mặt hàng');
        need(l.qty <= stockOf(it) + 1e-9, 409, `Vượt tồn: ${it.name} chỉ còn ${stockOf(it)} ${it.unit}`);
        items.push(addQty(it, 'outQty', l.qty));
        if (it.wh === 'TY') {
          const c = consumeLots(st.lots, it.id, l.qty);
          (put.lots ??= []).push(...c.put);
          (del.lots ??= []).push(...c.del);
        }
      }
      put.items = items;
    }
    if (!inp.ok && t.type === 'nhap') {
      // Phiếu nhập từ vùng trồng đã cộng tồn khi lập — từ chối thì trừ lại.
      put.items = t.lines.map((l) => addQty(get(st.items, l.itemId, 'mặt hàng'), 'inQty', -l.qty));
    }
    return { put, del };
  },
});

const stockAddDrug = def({
  input: z.object({ name: text(120).min(1), qty, lotNo: text(40).min(1, 'Nhập số lô'), expiry: date, photos: photos(0) }),
  reads: ['items'],
  allow: ['warehouse', 'create'],
  run: (st, inp, ctx) => {
    const d = DRUG_CATALOG.find((x) => x.name === inp.name);
    need(d, 400, 'Thuốc không có trong danh mục');
    const existing = st.items.find((i) => i.wh === 'TY' && i.name === d!.name);
    const item: Item = existing ? addQty(existing, 'inQty', inp.qty) : { id: ctx.id('TY'), wh: 'TY', name: d!.name, group: d!.group, unit: d!.unit, minStock: 0, opening: 0, inQty: inp.qty, outQty: 0, price: 0, location: 'Tủ thuốc', kind: 'vat_tu', photo: inp.photos[0] };
    const tid = ctx.id('PN-TY');
    return {
      put: {
        items: [item],
        lots: [{ id: ctx.id('L'), itemId: item.id, lotNo: inp.lotNo, expiry: inp.expiry, qty: inp.qty }],
        txns: [{ id: tid, type: 'nhap', wh: 'TY', date: ctx.today, time: ctx.time, lines: [{ itemId: item.id, qty: inp.qty, lotNo: inp.lotNo, expiry: inp.expiry }], partner: 'Nhà cung cấp thuốc', status: 'da_duyet', createdBy: ctx.user.id, photos: inp.photos }],
      },
      result: { id: tid, itemId: item.id },
    };
  },
});

const stockItemPhoto = def({
  input: z.object({ itemId: id, photo }),
  reads: ['items'],
  allow: ['warehouse', 'create'],
  run: (st, inp) => ({ put: { items: [{ ...get(st.items, inp.itemId, 'mặt hàng'), photo: inp.photo }] } }),
});

const stockCount = def({
  input: z.object({ wh: z.enum(['TA', 'MM', 'NN', 'TY']), lines: z.array(z.object({ itemId: id, actual: z.number().min(0).max(1e9), photos: photos(0, 6), note: text(300).optional() })).min(1), overview: photos(0) }),
  reads: ['items'],
  allow: ['warehouse', 'create'],
  run: (st, inp, ctx) => {
    const lines = inp.lines.map((l) => {
      const it = get(st.items, l.itemId, 'mặt hàng');
      need(it.wh === inp.wh, 400, `${it.name} không thuộc kho này`);
      const book = Math.round(stockOf(it) * 1000) / 1000;
      return { itemId: it.id, book, actual: l.actual, photos: l.photos, note: l.note || undefined };
    });
    const diffs = lines.filter((l) => l.actual !== l.book);
    const cid = ctx.id(`KK-${inp.wh}`);
    return {
      put: {
        counts: [{ id: cid, wh: inp.wh, date: ctx.today, by: ctx.user.id, lines, overviewPhotos: inp.overview, status: 'da_gui' }],
        items: diffs.map((l) => addQty(get(st.items, l.itemId, ''), 'outQty', l.book - l.actual)),
        notifications: [notif(ctx, { title: `Biên bản kiểm kê ${WH[inp.wh].name}`, body: `${diffs.length} mặt hàng chênh lệch · ${inp.overview.length} ảnh`, kind: 'he_thong', level: diffs.length ? 'tb' : 'thap', to: ['u-huna'], link: '/warehouse/report', linkLabel: 'Xem' })],
      },
      result: { id: cid },
    };
  },
});

const stockFuel = def({
  input: z.object({ kind: z.enum(['nhap', 'xuat']), itemId: id, liters: qty.max(100_000), supplier: text(80).optional(), person: text(60).optional(), machine: text(80).optional(), photos: photos(0) }),
  reads: ['items'],
  allow: ['warehouse', 'create'],
  run: (st, inp, ctx) => {
    const item = get(st.items, inp.itemId, 'mặt hàng');
    need(item.wh === 'MM' && (item.kind === 'nhien_lieu' || item.id === 'MM-NHOT'), 400, 'Không phải xăng dầu');
    if (inp.kind === 'xuat') {
      need(inp.machine && inp.person, 400, 'Chọn máy và người nhận');
      need(inp.liters <= stockOf(item) + 1e-9, 409, `Vượt tồn: còn ${stockOf(item).toLocaleString('vi-VN')} L`);
    }
    const tid = ctx.id(`${inp.kind === 'nhap' ? 'PN' : 'PX'}-MM`);
    return {
      put: {
        txns: [{ id: tid, type: inp.kind, wh: 'MM', date: ctx.today, time: ctx.time, lines: [{ itemId: item.id, qty: inp.liters }], partner: inp.kind === 'nhap' ? inp.supplier || 'Nhà cung cấp' : inp.person!, machine: inp.kind === 'xuat' ? inp.machine : undefined, status: inp.kind === 'nhap' ? 'da_duyet' : 'da_xac_nhan', createdBy: ctx.user.id, photos: inp.photos }],
        items: [addQty(item, inp.kind === 'nhap' ? 'inQty' : 'outQty', inp.liters)],
      },
      result: { id: tid },
    };
  },
});

const stockFuelCount = def({
  input: z.object({
    itemId: id, method: z.enum(['que_do', 'nhap_lit']), liters: z.number().min(0).max(1_000_000).optional(), photos: photos(0), note: text(300).optional(),
    /** Đo que: số cm từng bồn chứa loại dầu này. */
    readings: z.array(z.object({ tankId: id, cm: z.number().min(0).max(2000) })).max(20).optional(),
    cm: z.number().min(0).max(2000).optional(),
  }),
  reads: ['items'],
  allow: ['warehouse', 'create'],
  run: (st, inp, ctx) => {
    const item = get(st.items, inp.itemId, 'mặt hàng');
    need(item.kind === 'nhien_lieu' || item.id === 'MM-NHOT', 400, 'Không phải xăng dầu');
    let readings: { tankId: string; cm: number; liters: number }[] | undefined;
    let measured: number;
    if (inp.method === 'que_do') {
      const tanks = tanksOf(item.id);
      need(tanks.length, 400, `${item.name} chưa có bồn — thêm bồn ở Danh mục → Bồn dầu, hoặc chọn “Nhập mức lít”`);
      const raw = inp.readings ?? (inp.cm != null ? [{ tankId: tanks[0].id, cm: inp.cm }] : []);
      need(raw.length === tanks.length && tanks.every((t) => raw.some((r) => r.tankId === t.id)), 400, 'Nhập số cm que đo của từng bồn');
      readings = tanks.map((t) => {
        const cm = raw.find((r) => r.tankId === t.id)!.cm;
        need(cm <= t.diameterCm + 1e-9 || (t.barem?.length ?? 0) >= 2, 400, `${t.name}: que đo vượt đường kính bồn (${t.diameterCm} cm)`);
        return { tankId: t.id, cm, liters: baremLiters(cm, t) };
      });
      measured = readings.reduce((a, r) => a + r.liters, 0);
    } else {
      need(inp.liters != null, 400, 'Nhập số lít');
      measured = inp.liters!;
    }
    const book = Math.round(stockOf(item) * 10) / 10;
    const diff = Math.round((measured - book) * 10) / 10;
    return {
      put: {
        fuelCounts: [{ id: ctx.id('DM'), date: ctx.today, itemId: item.id, method: inp.method, cm: readings?.length === 1 ? readings[0].cm : undefined, readings: readings && readings.length > 1 ? readings : undefined, liters: measured, book, photos: inp.photos, by: ctx.user.id, note: inp.note || undefined }],
        items: diff !== 0 ? [addQty(item, 'outQty', -diff)] : [],
      },
      result: { measured, book, diff },
    };
  },
});

const stockReturnLoan = def({
  input: z.object({ id, cond: z.enum(['tot', 'hong_nhe', 'hong', 'mat']) }),
  reads: ['loans'],
  allow: ['warehouse', 'create'],
  run: (st, inp, ctx) => {
    const l = get(st.loans, inp.id, 'phiếu mượn');
    need(!l.returnDate, 409, 'Đã ghi trả');
    return { put: { loans: [{ ...l, returnDate: ctx.today, returnCondition: inp.cond }] } };
  },
});

// ===================== Đề xuất mua → kế toán =====================
/** Người xử lý đề xuất mua: có quyền "Duyệt" kế toán (kể cả người đang được ủy quyền mảng mua hàng). */
function purchaseHandlers(st: St, today: string, except: string): string[] {
  const out = new Set(st.perms.filter((p) => canDo(p, 'accounting', 'approve')).map((p) => p.userId));
  for (const d of st.delegations) if (d.area === 'mua_hang' && isActiveDelegation(d, today)) out.add(d.to);
  const live = new Set(st.users.filter((u) => u.active && !u.deleted).map((u) => u.id));
  return [...out].filter((x) => x !== except && live.has(x));
}
const mayHandlePurchase = (ctx: Ctx) => canDo(ctx.perms, 'accounting', 'approve') || canDo(ctx.perms, 'farm', 'approve');

const purchaseRequest = def({
  input: z.object({
    lines: z.array(z.object({ itemId: id.optional(), name: text(120).min(1, 'Nhập tên hàng'), qty, unit: text(16).min(1, 'Nhập đơn vị'), price: z.number().min(0).max(1e12) })).min(1, 'Thêm ít nhất 1 mặt hàng').max(50),
    note: text(1000).optional(), urgent: z.boolean().default(false), photos: photos(0, 8),
  }),
  reads: ['items', 'perms', 'users', 'delegations'],
  allow: ['work', 'create'],
  run: (st, inp, ctx) => {
    const lines = inp.lines.map((l) => {
      if (!l.itemId) return { name: l.name, qty: l.qty, unit: l.unit, price: l.price };
      const it = get(st.items, l.itemId, 'mặt hàng');
      return { name: it.name, qty: l.qty, unit: it.unit, price: l.price, itemId: it.id };
    });
    const aid = ctx.id('MH');
    const title = lines.length === 1 ? `Mua ${lines[0].qty.toLocaleString('vi-VN')} ${lines[0].unit} ${lines[0].name.toLowerCase()}` : `Mua ${lines.length} mặt hàng: ${lines.slice(0, 2).map((l) => l.name.toLowerCase()).join(', ')}${lines.length > 2 ? '…' : ''}`;
    const total = lines.reduce((a, l) => a + l.qty * l.price, 0);
    const to = purchaseHandlers(st, ctx.today, ctx.user.id);
    return {
      put: {
        approvals: [{ id: aid, kind: 'mua_hang', title, requestedBy: ctx.user.id, at: ctx.now, status: 'cho_duyet', items: lines, note: inp.note || undefined, urgent: inp.urgent || undefined, photos: inp.photos, history: [{ at: ctx.now, by: ctx.user.id, text: 'Gửi đề xuất mua cho kế toán' }] }],
        notifications: to.length ? [notif(ctx, { title: `${inp.urgent ? 'GẤP · ' : ''}Đề xuất mua: ${title}`, body: `${ctx.user.name} gửi${total ? ` · ước ${Math.round(total).toLocaleString('vi-VN')} ₭` : ''}`, kind: 'cho_duyet', level: inp.urgent ? 'cao' : 'tb', to, link: `/purchase/${aid}`, linkLabel: 'Xử lý' })] : [],
      },
      result: { id: aid },
    };
  },
});

const purchaseDecide = def({
  input: z.object({ id, approve: z.boolean(), reason: text(500).optional() }),
  reads: ['approvals'],
  allow: (ctx) => mayHandlePurchase(ctx),
  run: (st, inp, ctx) => {
    const a = get(st.approvals, inp.id, 'đề xuất');
    need(a.kind === 'mua_hang', 400, 'Không phải đề xuất mua');
    need(a.status === 'cho_duyet', 409, 'Đề xuất đã được xử lý');
    need(inp.approve || inp.reason?.trim(), 400, 'Nhập lý do từ chối');
    const text_ = inp.approve ? 'Kế toán duyệt — sẽ mua' : `Từ chối: ${inp.reason}`;
    return {
      put: {
        approvals: [{ ...a, status: inp.approve ? 'da_duyet' : 'tu_choi', decidedBy: ctx.user.id, reason: inp.approve ? undefined : inp.reason, history: [...a.history, { at: ctx.now, by: ctx.user.id, text: text_ }] }],
        notifications: [notif(ctx, { title: `${inp.approve ? 'Đã duyệt mua' : 'Từ chối mua'}: ${a.title}`, body: inp.approve ? `${ctx.user.name} sẽ mua.` : `Lý do: ${inp.reason}`, kind: 'cho_duyet', level: inp.approve ? 'thap' : 'tb', to: [a.requestedBy], link: `/purchase/${a.id}`, linkLabel: 'Xem' })],
      },
    };
  },
});

const purchaseBought = def({
  input: z.object({
    id, amount: z.number().min(0).max(1e13), currency: z.enum(['LAK', 'THB', 'USD', 'VND']), date, note: text(300).optional(),
    /** Ghi luôn phiếu chi vào sổ thu chi (chỉ người được ghi thu chi). */
    cash: z.object({ category: z.string().min(1).max(30), zone: z.enum(['trang_trai', 'ngo', 'co', 'chung']), method: z.enum(['tien_mat', 'chuyen_khoan']), counterparty: text(120).optional(), attachments: photos(0, 8) }).optional(),
  }),
  reads: ['approvals', 'cashLocks'],
  allow: (ctx) => mayHandlePurchase(ctx),
  run: (st, inp, ctx) => {
    const a = get(st.approvals, inp.id, 'đề xuất');
    need(a.kind === 'mua_hang', 400, 'Không phải đề xuất mua');
    need(a.status === 'da_duyet' || a.status === 'cho_duyet', 409, a.status === 'da_mua' ? 'Đã ghi mua rồi' : 'Đề xuất đã bị từ chối');
    need(inp.date <= ctx.today, 400, 'Không ghi ngày tương lai');
    const paidLAK = Math.round(inp.amount * RATES[inp.currency]);
    const put: ChangeSet['put'] = {};
    let cashId: string | undefined;
    if (inp.cash && paidLAK > 0) {
      need(canDo(ctx.perms, 'cash', 'create'), 403, 'Bạn không có quyền ghi thu chi — bỏ chọn "ghi phiếu chi"');
      need(!st.cashLocks.some((l) => l.id === inp.date.slice(0, 7)), 409, `Sổ tháng ${inp.date.slice(5, 7)}/${inp.date.slice(0, 4)} đã khóa`);
      need(Object.prototype.hasOwnProperty.call(CAT, inp.cash.category), 400, 'Hạng mục không hợp lệ');
      cashId = ctx.id('PC');
      const entry: CashEntry = { id: cashId, type: 'chi', amount: inp.amount, currency: inp.currency, amountLAK: paidLAK, note: `${a.title}${inp.note ? ` — ${inp.note}` : ''}`.slice(0, 300), category: inp.cash.category as CashEntry['category'], zone: inp.cash.zone, method: inp.cash.method, counterparty: inp.cash.counterparty || undefined, date: inp.date, time: ctx.time, attachments: inp.cash.attachments, status: 'da_ghi', createdBy: ctx.user.id, link: a.id };
      put.cash = [entry];
    }
    const stocked = (a.items ?? []).some((l) => l.itemId);
    put.approvals = [{ ...a, status: 'da_mua', decidedBy: a.decidedBy ?? ctx.user.id, paidLAK, cashId, history: [...a.history, { at: ctx.now, by: ctx.user.id, text: `Đã mua · ${paidLAK.toLocaleString('vi-VN')} ₭${cashId ? ` (phiếu chi ${cashId})` : ''}${inp.note ? ` · ${inp.note}` : ''}` }] }];
    put.notifications = [notif(ctx, { title: `Đã mua: ${a.title}`, body: stocked ? 'Hàng về thì lập phiếu nhập kho.' : `${ctx.user.name} đã mua.`, kind: 'he_thong', level: 'thap', to: [...new Set([a.requestedBy, ...(stocked ? ['u-tuan'] : [])])].filter((x) => x !== ctx.user.id), link: `/purchase/${a.id}`, linkLabel: 'Xem' })];
    return { put, result: { cashId } };
  },
});

// ===================== Thu chi (chỉ kế toán / chủ) =====================
const cashAdd = def({
  input: z.object({
    type: z.enum(['thu', 'chi']), amount: qty.max(1e13), currency: z.enum(['LAK', 'THB', 'USD', 'VND']), note: text(300).min(3, 'Ghi nội dung'),
    category: z.string().min(1).max(30), zone: z.enum(['trang_trai', 'ngo', 'co', 'chung']), method: z.enum(['tien_mat', 'chuyen_khoan']), date,
    counterparty: text(120).optional(), link: text(60).optional(), attachments: photos(0, 8),
  }),
  reads: ['cashLocks'],
  allow: ['cash', 'create'],
  run: (st, inp, ctx) => {
    need(!st.cashLocks.some((l) => l.id === inp.date.slice(0, 7)), 409, `Sổ tháng ${inp.date.slice(5, 7)}/${inp.date.slice(0, 4)} đã khóa`);
    need(inp.date <= ctx.today, 400, 'Không ghi trước ngày tương lai');
    need(Object.prototype.hasOwnProperty.call(CAT, inp.category), 400, 'Hạng mục không hợp lệ');
    const amountLAK = Math.round(inp.amount * RATES[inp.currency]);
    const cid = ctx.id(inp.type === 'thu' ? 'PT' : 'PC');
    const entry = { id: cid, type: inp.type, amount: inp.amount, currency: inp.currency, amountLAK, note: inp.note, category: inp.category as Collections['cash'][number]['category'], zone: inp.zone, method: inp.method, counterparty: inp.counterparty || undefined, date: inp.date, time: ctx.time, attachments: inp.attachments, status: 'da_ghi', createdBy: ctx.user.id, link: inp.link || undefined } as const;
    const put: ChangeSet['put'] = { cash: [entry] };
    return { put, result: { id: cid, status: entry.status } };
  },
});

const cashCheck = def({
  input: z.object({ id }),
  reads: ['cash', 'cashLocks'],
  allow: ['cash', 'confirm'],
  run: (st, inp) => {
    const c = get(st.cash, inp.id, 'phiếu');
    need(!st.cashLocks.some((l) => l.id === c.date.slice(0, 7)), 409, 'Sổ tháng này đã khóa');
    need(c.status === 'da_ghi' || c.status === 'da_kiem', 409, 'Phiếu đang chờ duyệt');
    return { put: { cash: [{ ...c, status: c.status === 'da_kiem' ? 'da_ghi' : 'da_kiem' }] } };
  },
});

const cashLockMonth = def({
  input: z.object({ month: z.string().regex(/^\d{4}-\d{2}$/) }),
  reads: ['cashLocks'],
  allow: ['cash', 'confirm'],
  run: (st, inp, ctx) => {
    need(!st.cashLocks.some((l) => l.id === inp.month), 409, 'Tháng đã khóa');
    return { put: { cashLocks: [{ id: inp.month, by: ctx.user.id, at: ctx.now }] } };
  },
});

// ===================== Báo cáo công việc & giao việc =====================
const workReport = def({
  input: z.object({
    text: text(4000), autoSummary: z.array(text(300)).max(30), photos: photos(0), sendTo: id,
    issue: z.object({ level: z.enum(['thap', 'can_xu_ly', 'khan_cap']), type: text(30), desc: text(1000).min(3, 'Mô tả vấn đề') }).optional(),
  }),
  reads: ['users'],
  allow: ['work', 'create'],
  run: (st, inp, ctx) => {
    need(inp.text.trim() || inp.autoSummary.length || inp.photos.length, 400, 'Báo cáo trống');
    need(st.users.some((u) => u.id === inp.sendTo), 400, 'Người nhận không hợp lệ');
    const rid = ctx.id(`BC-${ctx.user.username}`);
    const r: WorkReport = { id: rid, userId: ctx.user.id, date: ctx.today, at: ctx.now, text: inp.text.trim(), autoSummary: inp.autoSummary, photos: inp.photos, issue: inp.issue ? { ...inp.issue, type: inp.issue.type as NonNullable<WorkReport['issue']>['type'], status: 'moi' } : undefined, sentTo: [inp.sendTo], seenBy: [], comments: [] };
    const put: ChangeSet['put'] = { reports: [r] };
    if (inp.issue?.level === 'khan_cap') {
      const extra = inp.issue.type === 'Bò' ? ['u-thuy', 'u-chien'] : inp.issue.type === 'Máy' ? ['u-tuan'] : [];
      put.notifications = [notif(ctx, { title: `KHẨN CẤP từ ${ctx.user.name}: ${inp.issue.type}`, body: inp.issue.desc, kind: 'canh_bao', level: 'cao', to: [...new Set([inp.sendTo, ...extra])], link: `/work/${rid}`, linkLabel: 'Xem ngay' })];
    }
    return { put, result: { id: rid } };
  },
});

const canSeeReport = (ctx: Ctx, r: WorkReport) => r.userId === ctx.user.id || r.sentTo.includes(ctx.user.id) || canDo(ctx.perms, 'work', 'approve');

const workComment = def({
  input: z.object({ reportId: id, text: text(1000), photos: photos(0, 6).optional() }),
  reads: ['reports'],
  allow: ['work', 'view'],
  run: (st, inp, ctx) => {
    const r = get(st.reports, inp.reportId, 'báo cáo');
    need(canSeeReport(ctx, r), 403, 'Không có quyền với báo cáo này');
    need(inp.text || inp.photos?.length, 400, 'Nhập bình luận hoặc gửi ảnh');
    const put: ChangeSet['put'] = { reports: [{ ...r, comments: [...r.comments, { id: ctx.id('cm'), userId: ctx.user.id, text: inp.text, at: ctx.now, photos: inp.photos?.length ? inp.photos : undefined }] }] };
    if (r.userId !== ctx.user.id) put.notifications = [notif(ctx, { title: `${ctx.user.name} trả lời báo cáo của bạn`, body: (inp.text || `${inp.photos?.length} ảnh`).slice(0, 120), kind: 'he_thong', level: 'thap', to: [r.userId], link: `/work/${r.id}`, linkLabel: 'Xem' })];
    return { put };
  },
});

const workSeen = def({
  input: z.object({ reportId: id, seen: z.boolean().default(true) }),
  reads: ['reports'],
  allow: ['work', 'view'],
  run: (st, inp, ctx) => {
    const r = get(st.reports, inp.reportId, 'báo cáo');
    need(canSeeReport(ctx, r), 403, 'Không có quyền với báo cáo này');
    const me = ctx.user.id;
    need(r.userId !== me, 400, 'Đây là báo cáo của bạn');
    const has = r.seenBy.includes(me);
    if (has === inp.seen) return { put: {} };
    return { put: { reports: [{ ...r, seenBy: inp.seen ? [...r.seenBy, me] : r.seenBy.filter((x) => x !== me) }] } };
  },
});

const workIssue = def({
  input: z.object({ reportId: id, status: z.enum(['moi', 'dang_xu_ly', 'da_xong']).optional(), assigneeId: z.string().max(64).optional(), due: z.union([date, z.literal('')]).optional() }),
  reads: ['reports'],
  allow: ['work', 'view'],
  run: (st, inp, ctx) => {
    const r = get(st.reports, inp.reportId, 'báo cáo');
    need(r.issue, 404, 'Báo cáo không có vấn đề');
    const manager = canDo(ctx.perms, 'work', 'approve');
    need(manager || (r.issue!.assigneeId === ctx.user.id && inp.assigneeId === undefined && inp.due === undefined), 403, 'Chỉ người quản lý hoặc người được giao mới cập nhật được');
    const issue = { ...r.issue!, ...(inp.status ? { status: inp.status } : {}), ...(inp.assigneeId !== undefined ? { assigneeId: inp.assigneeId || undefined } : {}), ...(inp.due !== undefined ? { due: inp.due || undefined } : {}) };
    return { put: { reports: [{ ...r, issue }] } };
  },
});

const workRemind = def({
  input: z.object({ userId: id }),
  reads: ['users'],
  allow: ['work', 'approve'],
  run: (st, inp, ctx) => {
    need(st.users.some((u) => u.id === inp.userId), 404, 'Không tìm thấy người dùng');
    return { put: { notifications: [notif(ctx, { title: 'Nhắc gửi báo cáo hôm nay', body: `${ctx.user.name} nhắc bạn gửi báo cáo công việc.`, kind: 'he_thong', level: 'tb', to: [inp.userId], link: '/work/new', linkLabel: 'Viết báo cáo' })] } };
  },
});

const tasksAdd = def({
  input: z.object({
    title: text(200).min(3), assignees: z.array(id).min(1).max(20), due: date, priority: z.enum(['thap', 'tb', 'cao']), checklist: z.array(text(200).min(1)).max(30),
    requirePhoto: z.boolean(), fromReportId: id.optional(), area: z.string().max(30).optional(), link: text(120).optional(),
  }),
  reads: ['users', 'reports'],
  allow: ['work', 'view'],
  run: (st, inp, ctx) => {
    need(inp.assignees.every((a) => st.users.some((u) => u.id === a && u.active && !u.deleted)), 400, 'Người nhận việc không hợp lệ');
    need(mayAssign(ctx.perms, st.users, ctx.user.id, inp.assignees), 403, 'Bạn chỉ giao việc được cho người trong đội của mình');
    need(!inp.area || AREA[inp.area], 400, 'Mảng việc không hợp lệ');
    need(!inp.link || inp.link.startsWith('/'), 400, 'Liên kết không hợp lệ');
    const t: Task = { id: ctx.id('V'), title: inp.title, assignees: inp.assignees, due: inp.due, priority: inp.priority, checklist: inp.checklist.map((x) => ({ text: x, done: false })), requirePhoto: inp.requirePhoto, status: 'moi', fromReportId: inp.fromReportId, createdBy: ctx.user.id, area: inp.area || undefined, link: inp.link || (inp.area ? AREA[inp.area].to : undefined) };
    const put: ChangeSet['put'] = { tasks: [t], notifications: [notif(ctx, { title: `Việc mới: ${inp.title}`, body: `Hạn ${inp.due.slice(8)}/${inp.due.slice(5, 7)} · ${ctx.user.name} giao`, kind: 'he_thong', level: inp.priority === 'cao' ? 'tb' : 'thap', to: inp.assignees, link: '/todo', linkLabel: 'Xem' })] };
    const from = inp.fromReportId ? st.reports.find((r) => r.id === inp.fromReportId) : undefined;
    if (from?.issue) put.reports = [{ ...from, issue: { ...from.issue, status: 'dang_xu_ly', assigneeId: inp.assignees[0], due: inp.due } }];
    return { put, result: { id: t.id } };
  },
});

const mayTouchTask = (ctx: Ctx, t: Task) => t.assignees.includes(ctx.user.id) || t.createdBy === ctx.user.id || canDo(ctx.perms, 'work', 'approve');

const tasksStatus = def({
  input: z.object({ id, status: z.enum(['moi', 'dang_lam', 'xong']), photos: photos(0).optional(), note: text(1000).optional(), workers: z.array(text(60).min(1)).max(30).optional() }),
  reads: ['tasks'],
  allow: ['work', 'view'],
  run: (st, inp, ctx) => {
    const t = get(st.tasks, inp.id, 'việc');
    need(mayTouchTask(ctx, t), 403, 'Việc này không giao cho bạn');
    const done = inp.status === 'xong';
    return { put: { tasks: [{ ...t, status: inp.status, doneAt: done ? ctx.now : undefined, donePhotos: done ? inp.photos ?? [] : t.donePhotos, doneNote: done ? inp.note || undefined : t.doneNote, doneBy: done ? ctx.user.id : t.doneBy, doneWorkers: done ? (inp.workers?.length ? inp.workers : undefined) : t.doneWorkers, review: done ? undefined : t.review }], ...(inp.status === 'xong' && t.createdBy !== ctx.user.id ? { notifications: [notif(ctx, { title: `${ctx.user.name} đã xong: ${t.title}`, body: inp.note || (inp.photos?.length ? `${inp.photos.length} ảnh kết quả` : 'Đã hoàn thành'), kind: 'he_thong', level: 'thap', to: [t.createdBy], link: `/work/tasks?id=${t.id}`, linkLabel: 'Xem' })] } : {}) } };
  },
});

const tasksChecklist = def({
  input: z.object({ id, index: z.number().int().min(0) }),
  reads: ['tasks'],
  allow: ['work', 'view'],
  run: (st, inp, ctx) => {
    const t = get(st.tasks, inp.id, 'việc');
    need(mayTouchTask(ctx, t), 403, 'Việc này không giao cho bạn');
    need(inp.index < t.checklist.length, 400, 'Mục không tồn tại');
    return { put: { tasks: [{ ...t, status: t.status === 'moi' ? 'dang_lam' : t.status, checklist: t.checklist.map((c, j) => (j === inp.index ? { ...c, done: !c.done } : c)) }] } };
  },
});

const tasksReview = def({
  input: z.object({ id, ok: z.boolean(), note: text(500).optional() }),
  reads: ['tasks', 'users'],
  allow: ['work', 'view'],
  run: (st, inp, ctx) => {
    const t = get(st.tasks, inp.id, 'việc');
    need(t.status === 'xong', 409, 'Việc chưa báo xong');
    need(mayReview(ctx.perms, st.users, ctx.user.id, t.createdBy, t.doneBy), 403, 'Chỉ người giao việc hoặc cấp trên của người làm được kiểm tra');
    need(inp.ok || inp.note?.trim(), 400, 'Ghi lý do chưa đạt để người làm sửa');
    const review = { ok: inp.ok, note: inp.note || undefined, by: ctx.user.id, at: ctx.now };
    const next: Task = inp.ok ? { ...t, review } : { ...t, review, status: 'dang_lam', doneAt: undefined };
    return { put: { tasks: [next], notifications: [notif(ctx, { title: inp.ok ? `Đạt: ${t.title}` : `Chưa đạt, làm lại: ${t.title}`, body: inp.note || `${ctx.user.name} đã kiểm tra.`, kind: 'he_thong', level: inp.ok ? 'thap' : 'tb', to: t.assignees.filter((a) => a !== ctx.user.id), link: `/work/tasks?id=${t.id}`, linkLabel: 'Xem' })] } };
  },
});

// ===================== Việc định kỳ =====================
const routineInput = z.object({
  id: id.optional(), title: text(200).min(3, 'Tên việc ít nhất 3 ký tự'), area: z.string().max(30).optional(), assignees: z.array(id).min(1, 'Chọn người làm').max(20),
  freq: z.enum(['ngay', 'tuan', 'thang']), days: z.array(z.number().int().min(1).max(31)).max(31), time: z.union([z.string().regex(/^\d{2}:\d{2}$/), z.literal('')]).optional(),
  checklist: z.array(text(200).min(1)).max(30), requirePhoto: z.boolean(), link: text(120).optional(), note: text(500).optional(), active: z.boolean().default(true),
});
const mayEditRoutine = (ctx: Ctx, r: Routine) => r.createdBy === ctx.user.id || canDo(ctx.perms, 'work', 'approve');

const routinesSave = def({
  input: routineInput,
  reads: ['users', 'routines'],
  allow: ['work', 'view'],
  run: (st, inp, ctx) => {
    need(inp.assignees.every((a) => st.users.some((u) => u.id === a && u.active && !u.deleted)), 400, 'Người làm không hợp lệ');
    const self = inp.assignees.length === 1 && inp.assignees[0] === ctx.user.id;
    need(self || mayAssign(ctx.perms, st.users, ctx.user.id, inp.assignees), 403, 'Bạn chỉ giao việc định kỳ cho mình hoặc người trong đội');
    need(!inp.area || AREA[inp.area], 400, 'Mảng việc không hợp lệ');
    need(inp.freq === 'ngay' || inp.days.length > 0, 400, inp.freq === 'tuan' ? 'Chọn thứ trong tuần' : 'Chọn ngày trong tháng');
    need(inp.freq !== 'tuan' || inp.days.every((d) => d <= 7), 400, 'Thứ không hợp lệ');
    need(!inp.link || inp.link.startsWith('/'), 400, 'Liên kết không hợp lệ');
    const old = inp.id ? get(st.routines, inp.id, 'việc định kỳ') : undefined;
    if (old) need(mayEditRoutine(ctx, old), 403, 'Chỉ người tạo hoặc quản lý được sửa');
    const r: Routine = {
      id: old?.id ?? ctx.id('DK'), title: inp.title, area: inp.area || undefined, assignees: inp.assignees, freq: inp.freq, days: inp.freq === 'ngay' ? [] : [...new Set(inp.days)].sort((a, b) => a - b),
      time: inp.time || undefined, checklist: inp.checklist, requirePhoto: inp.requirePhoto, link: inp.link || (inp.area ? AREA[inp.area].to : undefined), note: inp.note || undefined, active: inp.active,
      createdBy: old?.createdBy ?? ctx.user.id, at: old?.at ?? ctx.now,
    };
    const fresh = inp.assignees.filter((a) => a !== ctx.user.id && !old?.assignees.includes(a));
    return { put: { routines: [r], notifications: fresh.length ? [notif(ctx, { title: `Việc định kỳ mới: ${r.title}`, body: `${ctx.user.name} giao`, kind: 'he_thong', level: 'thap', to: fresh, link: '/work/routines', linkLabel: 'Xem' })] : [] }, result: { id: r.id } };
  },
});

const routinesDelete = def({
  input: z.object({ id }),
  reads: ['routines', 'routineLogs'],
  allow: ['work', 'view'],
  run: (st, inp, ctx) => {
    const r = get(st.routines, inp.id, 'việc định kỳ');
    need(mayEditRoutine(ctx, r), 403, 'Chỉ người tạo hoặc quản lý được xoá');
    return { del: { routines: [r.id], routineLogs: st.routineLogs.filter((l) => l.routineId === r.id).map((l) => l.id) } };
  },
});

const routinesDone = def({
  input: z.object({ routineId: id, note: text(1000).optional(), photos: photos(0), workers: z.array(text(60).min(1)).max(30).optional() }),
  reads: ['routines', 'delegations', 'users', 'routineLogs'],
  allow: ['work', 'view'],
  run: (st, inp, ctx) => {
    const r = get(st.routines, inp.routineId, 'việc định kỳ');
    const doers = routineDoers(r, st.delegations, ctx.today);
    need(doers.includes(ctx.user.id) || mayAssign(ctx.perms, st.users, ctx.user.id, r.assignees), 403, 'Việc này không giao cho bạn');
    need(routineDueOn(r, ctx.today), 409, 'Hôm nay không có lịch làm việc này');
    const lid = routineLogId(r.id, ctx.today);
    const prev = st.routineLogs.find((l) => l.id === lid);
    need(!prev?.review?.ok, 409, 'Lần làm hôm nay đã được kiểm tra đạt');
    return { put: { routineLogs: [{ id: lid, routineId: r.id, date: ctx.today, by: ctx.user.id, at: ctx.now, note: inp.note || undefined, photos: inp.photos, workers: inp.workers?.length ? inp.workers : undefined }] } };
  },
});

const routinesUndo = def({
  input: z.object({ routineId: id }),
  reads: ['routineLogs'],
  allow: ['work', 'view'],
  run: (st, inp, ctx) => {
    const l = st.routineLogs.find((x) => x.id === routineLogId(inp.routineId, ctx.today));
    need(l, 404, 'Hôm nay chưa ghi xong việc này');
    need(l!.by === ctx.user.id, 403, 'Chỉ người ghi được bỏ');
    need(!l!.review, 409, 'Đã được kiểm tra — không bỏ được');
    return { del: { routineLogs: [l!.id] } };
  },
});

const routinesReview = def({
  input: z.object({ logId: z.string().min(1).max(80), ok: z.boolean(), note: text(500).optional() }),
  reads: ['routines', 'routineLogs', 'users'],
  allow: ['work', 'view'],
  run: (st, inp, ctx) => {
    const l = get(st.routineLogs, inp.logId, 'lần làm');
    const r = get(st.routines, l.routineId, 'việc định kỳ');
    need(mayReview(ctx.perms, st.users, ctx.user.id, r.createdBy, l.by), 403, 'Chỉ người giao việc hoặc cấp trên của người làm được kiểm tra');
    need(inp.ok || inp.note?.trim(), 400, 'Ghi lý do chưa đạt để người làm sửa');
    return { put: { routineLogs: [{ ...l, review: { ok: inp.ok, note: inp.note || undefined, by: ctx.user.id, at: ctx.now } }], notifications: [notif(ctx, { title: inp.ok ? `Đạt: ${r.title}` : `Chưa đạt: ${r.title} (${l.date.slice(8)}/${l.date.slice(5, 7)})`, body: inp.note || `${ctx.user.name} đã kiểm tra.`, kind: 'he_thong', level: inp.ok ? 'thap' : 'tb', to: [l.by], link: '/work/routines', linkLabel: 'Xem' })] } };
  },
});

// ===================== Ủy quyền mảng việc =====================
const delegationAdd = def({
  input: z.object({ area: z.string().min(1).max(30), to: id, until: date.optional(), note: text(300).optional() }),
  reads: ['users', 'perms', 'delegations'],
  allow: ['work', 'view'],
  run: (st, inp, ctx) => {
    const a = AREA[inp.area];
    need(a, 400, 'Mảng việc không hợp lệ');
    // Chỉ người phụ trách mảng (theo quyền gốc, không tính quyền được ủy quyền) mới giao lại được.
    const base = st.perms.find((p) => p.userId === ctx.user.id);
    need(ownsArea(base, a), 403, `Bạn không phụ trách mảng “${a.label}”`);
    const to = get(st.users, inp.to, 'người nhận');
    need(to.id !== ctx.user.id, 400, 'Chọn người khác');
    need(to.active && !to.deleted, 409, 'Tài khoản người nhận đang khoá');
    need(!inp.until || inp.until >= ctx.today, 400, 'Ngày kết thúc phải từ hôm nay trở đi');
    need(!st.delegations.some((d) => d.area === a.key && d.from === ctx.user.id && d.to === to.id && isActiveDelegation(d, ctx.today)), 409, `${to.name} đang làm thay mảng này rồi`);
    const did = ctx.id('UQ');
    return {
      put: {
        delegations: [{ id: did, area: a.key, from: ctx.user.id, to: to.id, since: ctx.today, until: inp.until, note: inp.note || undefined, status: 'active', at: ctx.now }],
        notifications: [notif(ctx, { title: `${ctx.user.name} giao bạn làm thay: ${a.label}`, body: `${inp.until ? `Đến hết ${inp.until.slice(8)}/${inp.until.slice(5, 7)}` : 'Đến khi thu hồi'}${inp.note ? ` · ${inp.note}` : ''}`, kind: 'he_thong', level: 'tb', to: [to.id], link: a.to, linkLabel: 'Mở' })],
      },
      result: { id: did },
    };
  },
});

const delegationRevoke = def({
  input: z.object({ id }),
  reads: ['delegations'],
  allow: ['work', 'view'],
  run: (st, inp, ctx) => {
    const d = get(st.delegations, inp.id, 'ủy quyền');
    need(d.status === 'active', 409, 'Đã thu hồi');
    need(d.from === ctx.user.id || d.to === ctx.user.id || canDo(ctx.perms, 'work', 'approve'), 403, 'Không có quyền thu hồi');
    const other = d.from === ctx.user.id ? d.to : d.from;
    return { put: { delegations: [{ ...d, status: 'revoked', revokedAt: ctx.now, revokedBy: ctx.user.id }], notifications: [notif(ctx, { title: `Kết thúc làm thay: ${AREA[d.area]?.label ?? d.area}`, body: `${ctx.user.name} đã ${d.to === ctx.user.id ? 'trả lại' : 'thu hồi'}.`, kind: 'he_thong', level: 'thap', to: [other], link: '/work/delegation', linkLabel: 'Xem' })] } };
  },
});

const schedulesAdd = def({
  input: z.object({ reportKey: id, title: text(120).min(1), frequency: text(60).min(1), recipients: z.array(id).min(1), format: z.enum(['pdf', 'xlsx']) }),
  reads: [],
  allow: ['reports', 'create'],
  run: (_st, inp, ctx) => ({ put: { schedules: [{ id: ctx.id('RS'), ...inp, active: true }] } }),
});

const schedulesToggle = def({
  input: z.object({ id, active: z.boolean() }),
  reads: ['schedules'],
  allow: ['reports', 'create'],
  run: (st, inp) => ({ put: { schedules: [{ ...get(st.schedules, inp.id, 'lịch gửi'), active: inp.active }] } }),
});

// ===================== Quản trị =====================
const ROLES = Object.keys(ROLE_LABEL) as [Role, ...Role[]];
const admin: [ModuleKey, Level] = ['admin', 'edit'];
const trade: [ModuleKey, Level] = ['trade', 'create'];
/** Chủ trại hoặc IT — được thao tác cả tài khoản chủ trại. */
const isTop = (u: { roles: readonly string[] }) => u.roles.includes('OWNER') || u.roles.includes('ADMIN');

const adminAddUser = def({
  input: z.object({ username: z.string().trim().toLowerCase().regex(/^[a-z0-9._-]{3,30}$/, 'Tên đăng nhập 3–30 ký tự a-z, 0-9'), name: text(60).min(2), phone: text(20), role: z.enum(ROLES), title: text(60).optional(), managerId: id.optional() }),
  reads: ['users'],
  allow: admin,
  run: (st, inp, ctx) => {
    need(!st.users.some((u) => u.username === inp.username), 409, 'Tên đăng nhập đã tồn tại');
    need(!inp.managerId || st.users.some((u) => u.id === inp.managerId && !u.deleted), 400, 'Cấp trên không hợp lệ');
    need(inp.role !== 'OWNER' || isTop(ctx.user), 403, 'Chỉ chủ trại / IT tạo được tài khoản chủ');
    const uidv = `u-${inp.username.replace(/[^a-z0-9]/g, '')}`;
    need(!st.users.some((u) => u.id === uidv), 409, 'Tên đăng nhập đã tồn tại');
    const colors = ['#2563EB', '#16A34A', '#9333EA', '#EA580C', '#0891B2', '#DB2777', '#CA8A04'];
    const u: User = { id: uidv, username: inp.username, name: inp.name, roles: [inp.role], phone: inp.phone, color: colors[st.users.length % colors.length], active: true, lastLogin: '', primaryDemo: false, title: inp.title || ROLE_LABEL[inp.role], managerId: inp.managerId };
    const password = ctx.setPassword(u.id);
    return {
      put: { users: [u], perms: [buildPermissionSet(u.id, [inp.role])], permLog: [{ id: ctx.id('pl'), at: ctx.now, by: ctx.user.id, userId: u.id, text: `Tạo tài khoản (${ROLE_LABEL[inp.role]})` }] },
      result: { id: u.id, password },
    };
  },
});

const adminSavePerms = def({
  input: z.object({ userId: id, perms: z.object({ templateRoles: z.array(z.enum(ROLES)), modules: z.record(z.string(), z.object({ view: z.boolean(), create: z.boolean(), edit: z.boolean(), confirm: z.boolean(), approve: z.boolean() })), moneyLimitLAK: z.number().min(0), dataScope: z.string().max(30), canExport: z.boolean() }), changes: z.array(text(200)).max(100) }),
  reads: ['users', 'perms'],
  allow: admin,
  run: (st, inp, ctx) => {
    const u = get(st.users, inp.userId, 'người dùng');
    need(!u.roles.includes('OWNER') || isTop(ctx.user), 403, 'Không sửa được quyền của chủ trại');
    const p = { ...inp.perms, userId: u.id } as PermissionSet;
    return { put: { perms: [p], permLog: inp.changes.map((t) => ({ id: ctx.id('pl'), at: ctx.now, by: ctx.user.id, userId: u.id, text: t })) } };
  },
});

const adminSetActive = def({
  input: z.object({ userId: id, active: z.boolean() }),
  reads: ['users'],
  allow: admin,
  run: (st, inp, ctx) => {
    const u = get(st.users, inp.userId, 'người dùng');
    need(u.id !== ctx.user.id, 409, 'Không tự khóa tài khoản của mình');
    need(!u.roles.includes('OWNER') || isTop(ctx.user), 403, 'Không khóa được chủ trại');
    return { put: { users: [{ ...u, active: inp.active }], permLog: [{ id: ctx.id('pl'), at: ctx.now, by: ctx.user.id, userId: u.id, text: inp.active ? 'Mở khóa tài khoản' : 'Khóa tài khoản' }] } };
  },
});


const username = z.string().trim().toLowerCase().regex(/^[a-z0-9._-]{3,30}$/, 'Tên đăng nhập 3–30 ký tự a-z, 0-9');
const color = z.string().regex(/^#[0-9a-fA-F]{6}$/, 'Màu không hợp lệ');

const adminUpdateUser = def({
  input: z.object({ userId: id, name: text(60).min(2, 'Tên ít nhất 2 ký tự'), username, phone: text(30), title: text(80), color, avatar: z.union([photo, z.literal('')]), managerId: z.union([id, z.literal('')]).optional() }),
  reads: ['users'],
  allow: admin,
  run: (st, inp, ctx) => {
    const u = get(st.users, inp.userId, 'người dùng');
    need(!u.deleted, 409, 'Tài khoản đã xoá');
    need(!u.roles.includes('OWNER') || isTop(ctx.user), 403, 'Không sửa được tài khoản chủ trại');
    need(!st.users.some((x) => x.id !== u.id && x.username === inp.username), 409, 'Tên đăng nhập đã có người dùng');
    const managerId = inp.managerId === undefined ? u.managerId : inp.managerId || undefined;
    if (managerId) {
      need(managerId !== u.id, 400, 'Không chọn chính mình làm cấp trên');
      const m = get(st.users, managerId, 'cấp trên');
      need(!m.deleted, 409, 'Cấp trên đã bị xoá');
      // Không cho tạo vòng: A dưới B, B dưới A.
      for (let x: string | undefined = managerId, n = 0; x && n < 50; x = st.users.find((y) => y.id === x)?.managerId, n++) need(x !== u.id, 400, 'Chọn cấp trên tạo thành vòng lặp');
    }
    const next = { ...u, name: inp.name, username: inp.username, phone: inp.phone, title: inp.title, color: inp.color, avatar: inp.avatar || undefined, managerId };
    const mName = (x?: string) => st.users.find((y) => y.id === x)?.name ?? 'không có';
    const what = [u.name !== inp.name && `tên → ${inp.name}`, u.username !== inp.username && `tên đăng nhập → ${inp.username}`, u.phone !== inp.phone && 'số điện thoại', (u.avatar ?? '') !== inp.avatar && 'ảnh đại diện', u.title !== inp.title && 'chức danh', u.color !== inp.color && 'màu', u.managerId !== managerId && `cấp trên → ${mName(managerId)}`].filter(Boolean);
    return { put: { users: [next], permLog: what.length ? [{ id: ctx.id('pl'), at: ctx.now, by: ctx.user.id, userId: u.id, text: `Sửa thông tin: ${what.join(', ')}` }] : [] } };
  },
});

const adminDeleteUser = def({
  input: z.object({ userId: id }),
  reads: ['users'],
  allow: admin,
  run: (st, inp, ctx) => {
    const u = get(st.users, inp.userId, 'người dùng');
    need(u.id !== ctx.user.id, 409, 'Không tự xoá tài khoản của mình');
    need(!u.roles.includes('OWNER'), 403, 'Không xoá được tài khoản chủ trại');
    // Xoá mềm: ẩn khỏi danh sách, khoá đăng nhập; báo cáo / phiếu cũ vẫn hiện tên người này.
    return { put: { users: [{ ...u, deleted: true, active: false }], permLog: [{ id: ctx.id('pl'), at: ctx.now, by: ctx.user.id, userId: u.id, text: 'Xoá tài khoản' }] } };
  },
});

const profileUpdate = def({
  input: z.object({ name: text(60).min(2, 'Tên ít nhất 2 ký tự'), phone: text(30), color, avatar: z.union([photo, z.literal('')]) }),
  reads: ['users'],
  allow: () => true,
  run: (st, inp, ctx) => {
    const u = get(st.users, ctx.user.id, 'người dùng');
    return { put: { users: [{ ...u, name: inp.name, phone: inp.phone, color: inp.color, avatar: inp.avatar || undefined }] } };
  },
});

const adminResetPassword = def({
  // Quản trị nhập thẳng mật khẩu mới cho người dùng; họ dùng luôn, thích thì tự đổi ở "Tôi".
  input: z.object({ userId: id, password: z.string().min(6, 'Mật khẩu ít nhất 6 ký tự').max(100) }),
  reads: ['users'],
  allow: admin,
  run: (st, inp, ctx) => {
    const u = get(st.users, inp.userId, 'người dùng');
    need(!u.roles.includes('OWNER') || isTop(ctx.user), 403, 'Không đổi được mật khẩu chủ trại');
    ctx.setPassword(u.id, inp.password);
    return { put: { permLog: [{ id: ctx.id('pl'), at: ctx.now, by: ctx.user.id, userId: u.id, text: 'Đổi mật khẩu' }] }, result: { ok: true } };
  },
});

const notificationsRead = def({
  input: z.object({ ids: z.array(id).min(1).max(500) }),
  reads: ['notifReads'],
  allow: () => true,
  run: (st, inp, ctx) => {
    const have = new Set(st.notifReads.filter((r) => r.userId === ctx.user.id).map((r) => r.notifId));
    return { put: { notifReads: inp.ids.filter((n) => !have.has(n)).map((n) => ({ id: `${ctx.user.id}|${n}`, userId: ctx.user.id, notifId: n })) } };
  },
});

// ===================== Chấm công =====================
const attendanceCheckin = def({
  input: z.object({ action: z.enum(['in', 'out']).default('in'), photos: photos(0, 1) }),
  reads: ['attendance'],
  allow: () => true,
  run: (st, inp, ctx) => {
    const row = st.attendance.find((a) => a.userId === ctx.user.id) ?? { id: ctx.user.id, person: ctx.user.name, userId: ctx.user.id, days: {}, zone: 'chung' as const };
    const shift = row.shifts?.[ctx.today] ?? {};
    let next: typeof shift;
    if (inp.action === 'in') {
      need(!shift.in, 409, `Hôm nay bạn đã vào ca lúc ${shift.in}`);
      next = { in: ctx.time, photo: inp.photos[0] };
    } else {
      need(shift.in, 409, 'Bạn chưa vào ca hôm nay');
      need(!shift.out, 409, `Hôm nay bạn đã ra ca lúc ${shift.out}`);
      next = { ...shift, out: ctx.time, outPhoto: inp.photos[0] };
    }
    // Vào ca = đủ công, trừ khi kế toán đã ghi nửa công / phép cho ngày này.
    const day = row.days[ctx.today] || 'x';
    return { put: { attendance: [{ ...row, days: { ...row.days, [ctx.today]: day }, shifts: { ...row.shifts, [ctx.today]: next } }] }, result: { time: ctx.time } };
  },
});

const attendanceSet = def({
  input: z.object({ id, date, value: z.enum(['x', 'h', 'p', '']) }),
  reads: ['attendance'],
  allow: ['accounting', 'edit'],
  run: (st, inp, ctx) => {
    need(inp.date <= ctx.today, 400, 'Không chấm công trước cho ngày tương lai');
    const row = get(st.attendance, inp.id, 'người');
    return { put: { attendance: [{ ...row, days: { ...row.days, [inp.date]: inp.value } }] } };
  },
});


// ===================== Danh mục: mặt hàng, lô thuốc, cấu hình trại =====================
const isAdmin = (ctx: Ctx) => canDo(ctx.perms, 'admin', 'edit');
const canCatalog = (ctx: Ctx) => canDo(ctx.perms, 'warehouse', 'edit') || isAdmin(ctx);
const slug = (v: string) => v.normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/đ/gi, 'd').toUpperCase().replace(/[^A-Z0-9]+/g, '').slice(0, 10) || 'MH';

const itemsSave = def({
  input: z.object({
    id: id.optional(), wh: z.enum(['TA', 'MM', 'NN', 'TY']), name: text(120).min(1, 'Nhập tên mặt hàng'), group: text(60), unit: text(20).min(1, 'Nhập đơn vị'),
    minStock: z.number().min(0).max(1e9), location: text(80), price: z.number().min(0).max(1e13), kind: z.enum(['vat_tu', 'tai_san', 'nhien_lieu']), holder: text(60).optional(),
  }),
  reads: ['items'],
  allow: canCatalog,
  run: (st, inp) => {
    need(!st.items.some((i) => i.wh === inp.wh && i.id !== inp.id && i.name.toLowerCase() === inp.name.toLowerCase()), 409, `Kho đã có mặt hàng “${inp.name}”`);
    const fields = { name: inp.name, group: inp.group, unit: inp.unit, minStock: inp.minStock, location: inp.location, price: inp.price, kind: inp.kind, holder: inp.holder || undefined };
    if (inp.id) {
      const it = get(st.items, inp.id, 'mặt hàng');
      need(it.unit === inp.unit || Math.abs(stockOf(it)) < 1e-9, 409, 'Còn tồn kho — không đổi đơn vị được (kiểm kê về 0 trước)');
      return { put: { items: [{ ...it, ...fields }] }, result: { id: it.id } };
    }
    const base = `${inp.wh}-${slug(inp.name)}`;
    let nid = base;
    for (let n = 2; st.items.some((i) => i.id === nid); n++) nid = `${base}${n}`;
    return { put: { items: [{ id: nid, wh: inp.wh, opening: 0, inQty: 0, outQty: 0, ...fields }] }, result: { id: nid } };
  },
});

const itemsDelete = def({
  input: z.object({ id }),
  reads: ['items', 'txns', 'lots', 'loans'],
  allow: canCatalog,
  run: (st, inp) => {
    const it = get(st.items, inp.id, 'mặt hàng');
    need(Math.abs(stockOf(it)) < 1e-9, 409, `Còn tồn ${stockOf(it).toLocaleString('vi-VN')} ${it.unit} — xuất hoặc kiểm kê về 0 trước khi xoá`);
    need(!st.txns.some((t) => t.lines.some((l) => l.itemId === it.id)), 409, 'Mặt hàng đã có phiếu nhập/xuất — giữ lại để không mất lịch sử (có thể đổi tên)');
    need(!st.loans.some((l) => l.itemId === it.id), 409, 'Mặt hàng đang có người mượn');
    need(!FUEL_TANKS.some((t) => t.itemId === it.id), 409, 'Mặt hàng đang gắn với bồn dầu — đổi bồn trước');
    return { put: {}, del: { items: [it.id], lots: st.lots.filter((l) => l.itemId === it.id).map((l) => l.id) } };
  },
});

const stockLotEdit = def({
  input: z.object({ id, lotNo: text(40).min(1, 'Nhập số lô'), expiry: date }),
  reads: ['lots'],
  allow: (ctx) => canDo(ctx.perms, 'warehouse', 'create') || canDo(ctx.perms, 'vet', 'create') || isAdmin(ctx),
  run: (st, inp) => ({ put: { lots: [{ ...get(st.lots, inp.id, 'lô thuốc'), lotNo: inp.lotNo, expiry: inp.expiry }] } }),
});

const settingAllowed = (ctx: Ctx, key: SettingKey) =>
  isAdmin(ctx) || ((key === 'rations' || key === 'mixes' || key === 'unitKg') && canDo(ctx.perms, 'feed', 'edit')) || ((key === 'tanks' || key === 'machines') && canDo(ctx.perms, 'warehouse', 'edit')) ||
  ((key === 'assets' || key === 'sharedSplit') && canDo(ctx.perms, 'accounting', 'edit')) ||
  (key === 'trade' && canDo(ctx.perms, 'trade', 'edit'));

const settingsSave = def({
  input: z.object({ key: z.enum(SETTING_KEYS as [SettingKey, ...SettingKey[]]), value: z.unknown() }),
  reads: ['items', 'attendance'],
  allow: (ctx, inp) => settingAllowed(ctx, inp.key),
  run: (st, inp, ctx) => {
    const parsed = SETTING_SCHEMA[inp.key].safeParse(inp.value);
    if (!parsed.success) {
      const i = parsed.error.issues[0];
      throw new CmdError(400, `${i.message}${i.path.length ? ` (${i.path.join('.')})` : ''}`);
    }
    const value = parsed.data;
    const put: ChangeSet['put'] = { settings: [{ id: inp.key, value }] };
    if (inp.key === 'tanks') {
      for (const t of value as FuelTank[]) {
        const it = st.items.find((i) => i.id === t.itemId);
        need(it && it.wh === 'MM' && (it.kind === 'nhien_lieu' || it.id === 'MM-NHOT'), 400, `Bồn “${t.name}”: chọn loại dầu trong kho máy móc`);
      }
    }
    if (inp.key === 'staff') {
      // Người mới thêm → có dòng chấm công.
      const have = new Set(st.attendance.map((a) => a.person));
      put.attendance = (value as string[]).filter((n) => !have.has(n)).map((n) => ({ id: ctx.id('staff'), person: n, days: {}, zone: 'chung' as const }));
    }
    return { put, result: { key: inp.key } };
  },
});

const settingsReset = def({
  input: z.object({ key: z.enum(SETTING_KEYS as [SettingKey, ...SettingKey[]]) }),
  reads: [],
  allow: (ctx, inp) => settingAllowed(ctx, inp.key),
  run: (_st, inp) => ({ put: {}, del: { settings: [inp.key] } }),
});

// ===================== Danh sách lệnh =====================
// ===================== Sổ mua bán bò =====================
const tradeSave = def({
  input: z.object({
    id: id.optional(),
    kind: z.enum(['mua', 'ban']),
    at: z.string().regex(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/, 'Ngày giờ không hợp lệ'),
    tag: text(40).min(1, 'Nhập mã con (số tai / STT)'),
    breed: text(60).min(1, 'Nhập giống bò'),
    sex: z.enum(['duc', 'cai']).optional(),
    species: z.enum(['bo', 'trau']).optional(),
    priceMode: z.enum(['can', 'cash', 'lo']).optional(),
    pricePerKg: z.number().finite().positive().max(1e10).optional(),
    orderNo: text(40).optional(),
    cccd: text(20).optional(),
    partyPhotos: photos(0, 6).optional(),
    location: text(300).optional(),
    weightKg: z.number().finite().min(0).max(3000),
    amountLAK: z.number().finite().positive('Nhập số tiền').max(1e13),
    party: text(120).optional(),
    phone: text(30).optional(),
    address: text(200).optional(),
    note: text(300).optional(),
    staff: text(80).optional(),
    photos: photos(0, 8).optional(),
    costs: z.array(z.object({ desc: text(120).min(1, 'Ghi nội dung chi phí'), amountLAK: z.number().finite().positive('Chi phí phải > 0').max(1e12) })).max(20).optional(),
  }),
  reads: ['trades'],
  allow: trade,
  run: (st, inp, ctx) => {
    const old = inp.id ? get(st.trades, inp.id, 'dòng') : undefined;
    const key = tagKey(inp.tag);
    // Mỗi con chỉ một dòng mua và một dòng bán — tránh ghép nhầm lãi lỗ.
    const dup = st.trades.find((t) => t.id !== old?.id && t.kind === inp.kind && tagKey(t.tag) === key);
    need(!dup, 409, `Con ${inp.tag} đã có dòng ${inp.kind === 'mua' ? 'mua' : 'bán'} (${dup?.at.replace('T', ' ')}) — sửa dòng đó thay vì thêm mới`);
    need(old || inp.kind !== 'mua' || (inp.photos?.length ?? 0) > 0, 400, 'Chụp ảnh con mua vào (bắt buộc)');
    need(old || inp.kind !== 'mua' || !!inp.sex, 400, 'Chọn giới tính');
    checkPrice(inp);
    const opt = (v?: string) => v || undefined;
    const row = {
      id: old?.id ?? ctx.id(inp.kind === 'mua' ? 'MB' : 'BB'), kind: inp.kind, at: inp.at, tag: inp.tag, breed: inp.breed, sex: inp.sex,
      species: inp.species ?? 'bo', priceMode: inp.priceMode ?? 'cash', pricePerKg: inp.priceMode === 'can' ? inp.pricePerKg : undefined, orderNo: opt(inp.orderNo), weighs: old?.weighs,
      cccd: inp.cccd !== undefined ? opt(inp.cccd) : old?.cccd, partyPhotos: inp.partyPhotos ?? old?.partyPhotos, location: inp.location !== undefined ? opt(inp.location) : old?.location, weightKg: inp.weightKg, amountLAK: Math.round(inp.amountLAK),
      party: opt(inp.party), phone: opt(inp.phone), address: opt(inp.address), note: opt(inp.note), staff: opt(inp.staff), photos: inp.photos ?? [], costs: (inp.costs ?? []).map((x) => ({ desc: x.desc, amountLAK: Math.round(x.amountLAK) })), by: old?.by ?? ctx.user.id, createdAt: old?.createdAt ?? ctx.now,
    };
    // Dòng mua thuộc đơn: thông tin người bán dùng chung → cập nhật cho mọi con cùng mã đơn.
    const mates = row.kind === 'mua' && row.orderNo ? st.trades.filter((t) => t.id !== row.id && t.kind === 'mua' && t.orderNo === row.orderNo)
      .map((t) => ({ ...t, party: row.party, phone: row.phone, address: row.address, cccd: row.cccd, location: row.location, partyPhotos: row.partyPhotos, staff: row.staff })) : [];
    return { put: { trades: [row, ...mates] }, result: { id: row.id } };
  },
});

/** Mua cân: tiền phải đúng = cân × giá/kg (làm tròn), tránh nhập lệch. */
function checkPrice(x: { priceMode?: 'can' | 'cash' | 'lo'; pricePerKg?: number; weightKg: number; amountLAK: number }) {
  if (x.priceMode !== 'can') return;
  need(x.weightKg > 0 && (x.pricePerKg ?? 0) > 0, 400, 'Mua cân: nhập số cân và giá mỗi kg');
  need(Math.abs(Math.round(x.weightKg * x.pricePerKg!) - Math.round(x.amountLAK)) <= 1, 400, 'Mua cân: số tiền phải bằng cân × giá/kg');
}

/** Đơn hàng: một lần đi mua ở một nhà được nhiều con — chung mã đơn, ngày giờ, người bán, chi phí (chia đều). Mỗi con bắt buộc có ảnh. */
const tradeOrder = def({
  input: z.object({
    orderNo: text(40).min(1, 'Thiếu mã đơn'),
    at: z.string().regex(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/, 'Ngày giờ không hợp lệ'),
    species: z.enum(['bo', 'trau']),
    priceMode: z.enum(['can', 'cash']),
    cccd: text(20).optional(),
    partyPhotos: photos(0, 6).optional(),
    location: text(300).optional(),
    party: text(120).optional(),
    phone: text(30).optional(),
    address: text(200).optional(),
    staff: text(80).optional(),
    note: text(300).optional(),
    costs: z.array(z.object({ desc: text(120).min(1, 'Ghi nội dung chi phí'), amountLAK: z.number().finite().positive('Chi phí phải > 0').max(1e12) })).max(20).optional(),
    animals: z.array(z.object({
      breed: text(60).min(1, 'Chọn loại'),
      sex: z.enum(['duc', 'cai'], { error: 'Chọn giới tính' }),
      weightKg: z.number().finite().min(0).max(3000),
      pricePerKg: z.number().finite().positive().max(1e10).optional(),
      amountLAK: z.number().finite().positive('Nhập số tiền từng con').max(1e13),
      photos: photos(1, 8),
      note: text(300).optional(),
    })).min(1, 'Thêm ít nhất 1 con').max(100),
  }),
  reads: ['trades'],
  allow: trade,
  run: (st, inp, ctx) => {
    need(!st.trades.some((t) => t.orderNo === inp.orderNo), 409, `Mã đơn ${inp.orderNo} đã có — mở đơn đó để sửa`);
    // Mua hàng: trả giá từng con, tổng đơn = cộng các con.
    need(inp.orderNo.startsWith(inp.animals.length > 1 ? 'DH-' : 'ML-'), 400, 'Mã đơn: 1 con dùng ML-, từ 2 con dùng DH-');
    inp.animals.forEach((a, i) => {
      try { checkPrice({ ...a, priceMode: inp.priceMode }); } catch (e) { throw new CmdError(400, `Con thứ ${i + 1}: ${(e as Error).message}`); }
    });
    // Chi phí cả chuyến chia đều cho từng con (con cuối nhận phần lẻ) để lãi lỗ từng con vẫn đúng tổng.
    const n = inp.animals.length;
    const costs = (inp.costs ?? []).map((c) => ({ desc: c.desc, amountLAK: Math.round(c.amountLAK) }));
    const share = (i: number) => costs.map((c) => {
      const part = Math.floor(c.amountLAK / n);
      return { desc: n > 1 ? `${c.desc} (chia ${n} con)` : c.desc, amountLAK: i === n - 1 ? c.amountLAK - part * (n - 1) : part };
    }).filter((c) => c.amountLAK > 0);
    const opt = (v?: string) => v || undefined;
    let tag = Number(nextTag(st.trades));
    const rows = inp.animals.map((a, i) => ({
      id: ctx.id('MB'), kind: 'mua' as const, at: inp.at, tag: String(tag++), breed: a.breed, sex: a.sex, species: inp.species, priceMode: inp.priceMode,
      pricePerKg: inp.priceMode === 'can' ? a.pricePerKg : undefined, orderNo: inp.orderNo, weightKg: a.weightKg, amountLAK: Math.round(a.amountLAK),
      cccd: opt(inp.cccd), partyPhotos: inp.partyPhotos ?? [], location: opt(inp.location),
      party: opt(inp.party), phone: opt(inp.phone), address: opt(inp.address), staff: opt(inp.staff), note: opt(a.note) ?? opt(inp.note),
      photos: a.photos, costs: share(i), by: ctx.user.id, createdAt: ctx.now,
    }));
    return { put: { trades: rows }, result: { ids: rows.map((r) => r.id), tags: rows.map((r) => r.tag) } };
  },
});

/** Cân lại con đang nuôi — để theo dõi nuôi bao nhiêu ngày tăng bao nhiêu kg. */
const tradeWeigh = def({
  input: z.object({ id, at: z.string().regex(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/, 'Ngày giờ không hợp lệ'), kg: z.number().finite().positive('Nhập số cân').max(3000) }),
  reads: ['trades'],
  allow: trade,
  run: (st, inp) => {
    const t = get(st.trades, inp.id, 'dòng');
    need(t.kind === 'mua', 400, 'Chỉ cân lại con đã mua');
    need(inp.at.slice(0, 10) >= t.at.slice(0, 10), 400, 'Ngày cân phải sau ngày mua');
    const weighs = [...(t.weighs ?? []), { at: inp.at, kg: inp.kg }].sort((a, b) => (a.at < b.at ? -1 : 1)).slice(-200);
    return { put: { trades: [{ ...t, weighs }] } };
  },
});

const tradeDelete = def({
  input: z.object({ id }),
  reads: ['trades'],
  allow: trade,
  run: (st, inp) => ({ del: { trades: [get(st.trades, inp.id, 'dòng').id] } }),
});

export const COMMANDS = {
  'trade.save': tradeSave,
  'trade.delete': tradeDelete,
  'trade.order': tradeOrder,
  'trade.weigh': tradeWeigh,
  'herd.move': herdMove,
  'herd.intake': herdIntake,
  'herd.reportDeath': herdReportDeath,
  'herd.requestSale': herdRequestSale,
  'approvals.decide': approvalsDecide,
  'items.setMinStock': itemsSetMinStock,
  'feed.check': feedCheck,
  'feed.mix': feedMix,
  'vet.round': vetRound,
  'vet.case': vetCase,
  'vet.scheduleDone': vetScheduleDone,
  'crop.inspect': cropInspect,
  'crop.cut': cropCut,
  'crop.move': cropMove,
  'crop.fertAdd': cropFertAdd,
  'crop.fertDone': cropFertDone,
  'crop.updatePlot': cropUpdatePlot,
  'crop.seasonStart': cropSeasonStart,
  'crop.seasonEnd': cropSeasonEnd,
  'crop.seasonUpdate': cropSeasonUpdate,
  'crop.costAdd': cropCostAdd,
  'crop.costDelete': cropCostDelete,
  'stock.txn': stockTxn,
  'stock.confirm': stockConfirm,
  'stock.addDrug': stockAddDrug,
  'stock.itemPhoto': stockItemPhoto,
  'stock.count': stockCount,
  'stock.fuel': stockFuel,
  'stock.fuelCount': stockFuelCount,
  'stock.returnLoan': stockReturnLoan,
  'purchase.request': purchaseRequest,
  'purchase.decide': purchaseDecide,
  'purchase.bought': purchaseBought,
  'cash.add': cashAdd,
  'cash.check': cashCheck,
  'cash.lockMonth': cashLockMonth,
  'work.report': workReport,
  'work.comment': workComment,
  'work.seen': workSeen,
  'work.issue': workIssue,
  'work.remind': workRemind,
  'tasks.add': tasksAdd,
  'tasks.status': tasksStatus,
  'tasks.checklist': tasksChecklist,
  'tasks.review': tasksReview,
  'routines.save': routinesSave,
  'routines.delete': routinesDelete,
  'routines.done': routinesDone,
  'routines.undo': routinesUndo,
  'routines.review': routinesReview,
  'delegation.add': delegationAdd,
  'delegation.revoke': delegationRevoke,
  'schedules.add': schedulesAdd,
  'schedules.toggle': schedulesToggle,
  'admin.addUser': adminAddUser,
  'admin.savePerms': adminSavePerms,
  'admin.setActive': adminSetActive,
  'admin.resetPassword': adminResetPassword,
  'notifications.read': notificationsRead,
  'attendance.checkin': attendanceCheckin,
  'attendance.set': attendanceSet,
  'items.save': itemsSave,
  'items.delete': itemsDelete,
  'stock.lotEdit': stockLotEdit,
  'settings.save': settingsSave,
  'settings.reset': settingsReset,
  'admin.updateUser': adminUpdateUser,
  'admin.deleteUser': adminDeleteUser,
  'profile.update': profileUpdate,
} as const;

export type CommandName = keyof typeof COMMANDS;
export type CommandInput<N extends CommandName> = z.input<(typeof COMMANDS)[N]['input']>;
export type AnyCommand = Def<z.ZodTypeAny>;

/** YYYY-MM-DD + n ngày (không phụ thuộc múi giờ máy). */
export function shiftDate(d: string, n: number): string {
  const t = new Date(`${d}T00:00:00Z`);
  t.setUTCDate(t.getUTCDate() + n);
  return t.toISOString().slice(0, 10);
}

export type { WhCode };
