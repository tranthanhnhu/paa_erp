// Schema MySQL / MariaDB (Drizzle ORM).
// - Tên thuộc tính trùng tên trường trong src/domain/model.ts → đọc/ghi bản ghi không cần ánh xạ tay.
// - JSON lưu dạng LONGTEXT (tương thích MySQL 8 và MariaDB 10.x trên Hostinger).
// - Ngày: 'YYYY-MM-DD', thời điểm: 'YYYY-MM-DDTHH:mm' theo giờ trang trại (Asia/Vientiane).
// - sort_pos: thứ tự hiển thị ổn định (bản mới đầu hoặc cuối tuỳ collection).

import { mysqlTable, varchar, int, double, boolean, bigint, longtext, customType, index, uniqueIndex, serial } from 'drizzle-orm/mysql-core';
import type { Role, ModulePerms } from '../../src/lib/permissions';

const json = <T>(name: string) =>
  customType<{ data: T; driverData: string }>({
    dataType: () => 'longtext',
    toDriver: (v) => JSON.stringify(v),
    fromDriver: (v) => (v == null ? (v as unknown as T) : (JSON.parse(v) as T)),
  })(name);

const id = () => varchar('id', { length: 64 }).primaryKey();
const sortPos = () => bigint('sort_pos', { mode: 'number' }).notNull().default(0);
const s = (name: string, length = 64) => varchar(name, { length });
const day = (name: string) => varchar(name, { length: 10 });
const at = (name: string) => varchar(name, { length: 19 });
const money = (name: string) => bigint(name, { mode: 'number' });

export const users = mysqlTable('users', {
  id: id(),
  username: s('username', 40).notNull(),
  name: s('name', 80).notNull(),
  roles: json<Role[]>('roles').notNull(),
  phone: s('phone', 30).notNull().default(''),
  color: s('color', 16).notNull().default('#2563EB'),
  active: boolean('active').notNull().default(true),
  lastLogin: at('last_login').notNull().default(''),
  primaryDemo: boolean('primary_demo').notNull().default(false),
  title: s('title', 80).notNull().default(''),
  /** Ảnh đại diện (/uploads/…). */
  avatar: s('avatar', 120),
  /** Đã xoá khỏi danh sách (giữ lại để lịch sử vẫn hiện tên). */
  deleted: boolean('deleted').notNull().default(false),
  /** Cấp trên trực tiếp. */
  managerId: s('manager_id'),
  // Chỉ dùng phía máy chủ — không bao giờ gửi về trình duyệt
  passwordHash: s('password_hash', 100).notNull().default(''),
  tokenVersion: int('token_version').notNull().default(0),
  mustChangePassword: boolean('must_change_password').notNull().default(false),
  sortPos: sortPos(),
}, (t) => ({ users_username_uq: uniqueIndex('users_username_uq').on(t.username) }));

export const perms = mysqlTable('permission_sets', {
  userId: varchar('user_id', { length: 64 }).primaryKey(),
  templateRoles: json<Role[]>('template_roles').notNull(),
  modules: json<ModulePerms>('modules').notNull(),
  moneyLimitLAK: money('money_limit_lak').notNull().default(0),
  dataScope: s('data_scope', 30).notNull(),
  canExport: boolean('can_export').notNull().default(false),
  sortPos: sortPos(),
});

export const permLog = mysqlTable('permission_log', {
  id: id(), at: at('at').notNull(), by: s('by_user').notNull(), userId: s('user_id').notNull(), text: s('text', 300).notNull(), sortPos: sortPos(),
});

export const animals = mysqlTable('animals', {
  id: id(),
  earTag: s('ear_tag', 20).notNull(),
  species: s('species', 10).notNull(),
  stage: s('stage', 10).notNull(),
  penId: s('pen_id', 10).notNull(),
  sex: s('sex', 6).notNull(),
  breed: s('breed', 60).notNull(),
  entryDate: day('entry_date').notNull(),
  entryWeight: double('entry_weight').notNull(),
  prevWeight: double('prev_weight').notNull(),
  prevWeighDate: day('prev_weigh_date').notNull(),
  currentWeight: double('current_weight').notNull(),
  lastWeighDate: day('last_weigh_date').notNull(),
  status: s('status', 12).notNull(),
  withdrawalUntil: day('withdrawal_until'),
  withdrawalDrug: s('withdrawal_drug', 120),
  purchaseBatchId: s('purchase_batch_id', 40).notNull(),
  purchaseCost: money('purchase_cost').notNull().default(0),
  ageMonths: int('age_months').notNull().default(0),
  sortPos: sortPos(),
}, (t) => ({ animals_tag_uq: uniqueIndex('animals_tag_uq').on(t.earTag), animals_status_idx: index('animals_status_idx').on(t.status, t.penId) }));

export const movements = mysqlTable('herd_movements', {
  id: id(), date: day('date').notNull(), time: s('time', 5).notNull(), type: s('type', 12).notNull(), animalIds: json<string[]>('animal_ids').notNull(),
  fromPenId: s('from_pen_id', 10), toPenId: s('to_pen_id', 10), fromStage: s('from_stage', 10), toStage: s('to_stage', 10), reason: s('reason', 300),
  createdBy: s('created_by').notNull(), status: s('status', 12).notNull(), sortPos: sortPos(),
}, (t) => ({ mv_date_idx: index('mv_date_idx').on(t.date) }));

export const feedChecks = mysqlTable('feed_checks', {
  id: id(), date: day('date').notNull(), khuId: s('khu_id', 10).notNull(), shift: s('shift', 6).notNull(), at: at('at').notNull(), by: s('by_user').notNull(),
  workers: json<string[]>('workers').notNull(), photos: json<string[]>('photos').notNull(), note: s('note', 500), sortPos: sortPos(),
}, (t) => ({ fc_date_idx: index('fc_date_idx').on(t.date, t.khuId) }));

export const rounds = mysqlTable('vet_rounds', {
  id: id(), date: day('date').notNull(), khuId: s('khu_id', 10).notNull(), at: at('at').notNull(), by: s('by_user').notNull(),
  groups: json<{ stage: string; status: string; note?: string }[]>('groups_json').notNull(), flagged: json<{ tag: string; issue: string }[]>('flagged').notNull(),
  photos: json<string[]>('photos').notNull(), sortPos: sortPos(),
}, (t) => ({ vr_date_idx: index('vr_date_idx').on(t.date) }));

export const vetSchedules = mysqlTable('vet_schedules', {
  id: id(), disease: s('disease', 120).notNull(), vaccine: s('vaccine', 120).notNull(), pens: json<string[]>('pens').notNull(), stages: json<string[]>('stages').notNull(),
  heads: int('heads').notNull(), date: day('date').notNull(), status: s('status', 12).notNull(), sortPos: sortPos(),
});

export const medical = mysqlTable('medical_cases', {
  id: id(), animalId: s('animal_id').notNull(), date: day('date').notNull(), symptoms: json<string[]>('symptoms').notNull(), temp: double('temp').notNull(),
  diagnosis: s('diagnosis', 200).notNull(), contagious: boolean('contagious').notNull(), treatments: json<{ drug: string; dose: string; days: number; itemId?: string; qty?: number }[]>('treatments').notNull(),
  withdrawalDays: int('withdrawal_days').notNull(), lastDoseDate: day('last_dose_date').notNull(), outcome: s('outcome', 16).notNull(), vet: s('vet').notNull(),
  photos: json<string[]>('photos'), sortPos: sortPos(),
}, (t) => ({ mc_animal_idx: index('mc_animal_idx').on(t.animalId) }));

export const plots = mysqlTable('plots', {
  id: id(), code: s('code', 20).notNull(), crop: s('crop', 10).notNull(), cropName: s('crop_name', 80).notNull(), areaHa: double('area_ha').notNull(),
  polygon: json<[number, number][]>('polygon').notNull(), variety: s('variety', 60).notNull(), manager: s('manager', 60).notNull(), plantDate: s('plant_date', 10).notNull(),
  regrowthDays: int('regrowth_days'), stage: s('stage', 80).notNull(), stageKey: s('stage_key', 16).notNull(), irrigated: boolean('irrigated').notNull(), note: s('note', 300), sortPos: sortPos(),
});

export const fert = mysqlTable('fertilizings', {
  id: id(), plotId: s('plot_id').notNull(), date: day('date').notNull(), fertilizer: s('fertilizer', 80).notNull(), kg: double('kg').notNull(), status: s('status', 12).notNull(),
  by: s('by_user', 80), photos: json<string[]>('photos'), sortPos: sortPos(),
});

export const inspections = mysqlTable('inspections', {
  id: id(), plotId: s('plot_id').notNull(), date: day('date').notNull(), at: at('at').notNull(), by: s('by_user').notNull(), note: longtext('note').notNull(),
  photos: json<string[]>('photos').notNull(), workers: int('workers').notNull(), work: s('work', 60).notNull(), workerPhotos: json<string[]>('worker_photos').notNull(),
  growth: s('growth', 12), issues: json<string[]>('issues'), heightCm: double('height_cm'), sortPos: sortPos(),
});

export const harvests = mysqlTable('harvest_logs', {
  id: id(), plotId: s('plot_id').notNull(), date: day('date').notNull(), time: s('time', 5).notNull(), kind: s('kind', 8).notNull(), product: s('product', 12).notNull(),
  kg: double('kg').notNull(), dest: s('dest', 8), khuId: s('khu_id', 10), by: s('by_user').notNull(), photos: json<string[]>('photos').notNull(),
  seasonId: s('season_id'), loads: json<number[]>('loads'), note: s('note', 300), sortPos: sortPos(),
}, (t) => ({ hl_plot_idx: index('hl_plot_idx').on(t.plotId) }));

export const items = mysqlTable('items', {
  id: id(), wh: s('wh', 4).notNull(), name: s('name', 120).notNull(), group: s('item_group', 60).notNull(), unit: s('unit', 16).notNull(),
  minStock: double('min_stock').notNull().default(0), opening: double('opening').notNull().default(0), inQty: double('in_qty').notNull().default(0), outQty: double('out_qty').notNull().default(0),
  price: money('price').notNull().default(0), location: s('location', 80).notNull().default(''), kind: s('kind', 12).notNull(), holder: s('holder', 60), photo: s('photo', 255), sortPos: sortPos(),
});

export const lots = mysqlTable('stock_lots', {
  id: id(), itemId: s('item_id').notNull(), lotNo: s('lot_no', 40).notNull(), expiry: day('expiry').notNull(), qty: double('qty').notNull(), sortPos: sortPos(),
});

export const loans = mysqlTable('tool_loans', {
  id: id(), itemId: s('item_id').notNull(), holder: s('holder', 60).notNull(), issueDate: day('issue_date').notNull(), dueDate: day('due_date').notNull(),
  returnDate: day('return_date'), returnCondition: s('return_condition', 10), qty: double('qty').notNull(), sortPos: sortPos(),
});

export const txns = mysqlTable('stock_txns', {
  id: id(), type: s('type', 6).notNull(), wh: s('wh', 4).notNull(), date: day('date').notNull(), time: s('time', 5),
  lines: json<{ itemId: string; qty: number; lotNo?: string; expiry?: string }[]>('lines_json').notNull(), partner: s('partner', 120).notNull(), target: s('target', 200),
  machine: s('machine', 80), receiverId: s('receiver_id'), note: s('note', 300), status: s('status', 14).notNull(), createdBy: s('created_by').notNull(),
  photos: json<string[]>('photos').notNull(), sortPos: sortPos(),
}, (t) => ({ tx_date_idx: index('tx_date_idx').on(t.date), tx_receiver_idx: index('tx_receiver_idx').on(t.receiverId, t.status) }));

export const counts = mysqlTable('stock_counts', {
  id: id(), wh: s('wh', 4).notNull(), date: day('date').notNull(), by: s('by_user').notNull(),
  lines: json<{ itemId: string; book: number; actual: number; photos: string[]; note?: string }[]>('lines_json').notNull(),
  overviewPhotos: json<string[]>('overview_photos').notNull(), status: s('status', 10).notNull(), sortPos: sortPos(),
});

export const fuelCounts = mysqlTable('fuel_counts', {
  id: id(), date: day('date').notNull(), itemId: s('item_id').notNull(), method: s('method', 10).notNull(), cm: double('cm'), readings: json<{ tankId: string; cm: number; liters: number }[]>('readings'), liters: double('liters').notNull(),
  book: double('book').notNull(), photos: json<string[]>('photos').notNull(), by: s('by_user').notNull(), note: s('note', 300), sortPos: sortPos(),
});

export const cash = mysqlTable('cash_entries', {
  id: id(), type: s('type', 4).notNull(), amount: double('amount').notNull(), currency: s('currency', 4).notNull(), amountLAK: money('amount_lak').notNull(),
  note: s('note', 300).notNull(), category: s('category', 30).notNull(), zone: s('zone', 12).notNull(), method: s('method', 14).notNull(), counterparty: s('counterparty', 120),
  date: day('date').notNull(), time: s('time', 5).notNull(), attachments: json<string[]>('attachments').notNull(), status: s('status', 10).notNull(),
  createdBy: s('created_by').notNull(), link: s('link', 60), sortPos: sortPos(),
}, (t) => ({ cash_date_idx: index('cash_date_idx').on(t.date) }));

export const cashLocks = mysqlTable('cash_locks', { id: varchar('month', { length: 7 }).primaryKey(), by: s('by_user').notNull(), at: at('at').notNull(), sortPos: sortPos() });

export const attendance = mysqlTable('attendance', {
  id: id(), person: s('person', 60).notNull(), userId: s('user_id'), days: json<Record<string, 'x' | 'h' | 'p' | ''>>('days').notNull(), zone: s('zone', 12).notNull(),
  shifts: json<Record<string, { in?: string; out?: string; photo?: string; outPhoto?: string }>>('shifts'), sortPos: sortPos(),
});

export const reports = mysqlTable('work_reports', {
  id: id(), userId: s('user_id').notNull(), date: day('date').notNull(), at: at('at').notNull(), text: longtext('text').notNull(),
  autoSummary: json<string[]>('auto_summary').notNull(), photos: json<string[]>('photos').notNull(), issue: json<unknown>('issue'), links: json<unknown>('links'),
  sentTo: json<string[]>('sent_to').notNull(), seenBy: json<string[]>('seen_by').notNull(), comments: json<unknown[]>('comments').notNull(), sortPos: sortPos(),
}, (t) => ({ wr_date_idx: index('wr_date_idx').on(t.date, t.userId) }));

export const tasks = mysqlTable('tasks', {
  id: id(), title: s('title', 200).notNull(), assignees: json<string[]>('assignees').notNull(), due: day('due').notNull(), priority: s('priority', 4).notNull(),
  checklist: json<{ text: string; done: boolean }[]>('checklist').notNull(), requirePhoto: boolean('require_photo').notNull(), recurrence: s('recurrence', 40),
  status: s('status', 10).notNull(), fromReportId: s('from_report_id'), createdBy: s('created_by').notNull(), doneAt: at('done_at'), link: s('link', 120),
  donePhotos: json<string[]>('done_photos'), doneNote: s('done_note', 1000), doneBy: s('done_by'),
  doneWorkers: json<string[]>('done_workers'), area: s('area', 30), review: json<{ ok: boolean; note?: string; by: string; at: string }>('review'), sortPos: sortPos(),
});

export const schedules = mysqlTable('report_schedules', {
  id: id(), reportKey: s('report_key', 40).notNull(), title: s('title', 120).notNull(), frequency: s('frequency', 60).notNull(), recipients: json<string[]>('recipients').notNull(),
  format: s('format', 6).notNull(), active: boolean('active').notNull(), sortPos: sortPos(),
});

export const approvals = mysqlTable('approvals', {
  id: id(), kind: s('kind', 12).notNull(), title: s('title', 200).notNull(), requestedBy: s('requested_by').notNull(), at: at('at').notNull(), status: s('status', 14).notNull(),
  animalIds: json<string[]>('animal_ids'), pricePerKg: money('price_per_kg'), buyer: s('buyer', 120), cause: s('cause', 80), photos: json<string[]>('photos'),
  items: json<{ name: string; qty: number; unit: string; price: number; itemId?: string }[]>('items_json'), refId: s('ref_id'), note: longtext('note'),
  urgent: boolean('urgent'), paidLAK: money('paid_lak'), cashId: s('cash_id'),
  history: json<{ at: string; by: string; text: string }[]>('history').notNull(), decidedBy: s('decided_by'), reason: s('reason', 500), sortPos: sortPos(),
}, (t) => ({ ap_status_idx: index('ap_status_idx').on(t.status) }));

export const notifications = mysqlTable('notifications', {
  id: id(), at: at('at').notNull(), title: s('title', 200).notNull(), body: s('body', 500).notNull(), kind: s('kind', 12).notNull(), level: s('level', 6).notNull(),
  to: json<string[]>('recipients').notNull(), link: s('link', 200), linkLabel: s('link_label', 40), sortPos: sortPos(),
});

export const notifReads = mysqlTable('notification_reads', {
  id: varchar('id', { length: 140 }).primaryKey(), userId: s('user_id').notNull(), notifId: s('notif_id').notNull(), sortPos: sortPos(),
}, (t) => ({ nr_user_idx: index('nr_user_idx').on(t.userId) }));

// ——— Bảng hệ thống (không phải collection nghiệp vụ) ———
export const photos = mysqlTable('photos', {
  id: varchar('id', { length: 36 }).primaryKey(),
  url: s('url', 255).notNull(),
  mime: s('mime', 40).notNull(),
  size: int('size').notNull(),
  uploadedBy: s('uploaded_by').notNull(),
  at: at('at').notNull(),
});

export const auditLog = mysqlTable('audit_log', {
  id: serial('id').primaryKey(),
  at: at('at').notNull(),
  userId: s('user_id').notNull(),
  command: s('command', 40).notNull(),
  input: longtext('input'),
  ok: boolean('ok').notNull(),
  error: s('error', 300),
}, (t) => ({ audit_at_idx: index('audit_at_idx').on(t.at) }));

/** Collection nghiệp vụ → bảng */
/** Cấu hình trại: mỗi khoá một dòng (xem src/domain/settings.ts). */
export const settings = mysqlTable('settings', { id: varchar('id', { length: 40 }).primaryKey(), value: json<unknown>('value').notNull(), sortPos: sortPos() });

const review = () => json<{ ok: boolean; note?: string; by: string; at: string }>('review');

export const delegations = mysqlTable('delegations', {
  id: id(), area: s('area', 30).notNull(), from: s('from_user').notNull(), to: s('to_user').notNull(), since: day('since').notNull(), until: day('until'),
  note: s('note', 300), status: s('status', 10).notNull(), at: at('at').notNull(), revokedAt: at('revoked_at'), revokedBy: s('revoked_by'), sortPos: sortPos(),
}, (t) => ({ dl_to_idx: index('dl_to_idx').on(t.to, t.status) }));

export const routines = mysqlTable('routines', {
  id: id(), title: s('title', 200).notNull(), area: s('area', 30), assignees: json<string[]>('assignees').notNull(), freq: s('freq', 6).notNull(), days: json<number[]>('days').notNull(),
  time: s('time', 5), checklist: json<string[]>('checklist').notNull(), requirePhoto: boolean('require_photo').notNull(), link: s('link', 120), note: s('note', 500),
  active: boolean('active').notNull(), createdBy: s('created_by').notNull(), at: at('at').notNull(), sortPos: sortPos(),
});

export const routineLogs = mysqlTable('routine_logs', {
  id: varchar('id', { length: 80 }).primaryKey(), routineId: s('routine_id').notNull(), date: day('date').notNull(), by: s('by_user').notNull(), at: at('at').notNull(),
  note: s('note', 1000), photos: json<string[]>('photos').notNull(), workers: json<string[]>('workers'), review: review(), sortPos: sortPos(),
}, (t) => ({ rl_date_idx: index('rl_date_idx').on(t.date) }));

export const mixes = mysqlTable('mix_batches', {
  id: id(), date: day('date').notNull(), at: at('at').notNull(), recipeId: s('recipe_id', 40).notNull(), recipeName: s('recipe_name', 120).notNull(), totalKg: double('total_kg').notNull(),
  lines: json<{ ing: string; plan: number; actual: number; fromStock: boolean }[]>('lines_json').notNull(), penIds: json<string[]>('pen_ids').notNull(), workers: json<string[]>('workers').notNull(),
  by: s('by_user').notNull(), photos: json<string[]>('photos').notNull(), note: s('note', 500), txnId: s('txn_id'), sortPos: sortPos(),
}, (t) => ({ mx_date_idx: index('mx_date_idx').on(t.date) }));

export const seasons = mysqlTable('seasons', {
  id: id(), plotId: s('plot_id').notNull(), crop: s('crop', 6).notNull(), cropName: s('crop_name', 80).notNull(), variety: s('variety', 60).notNull(), startDate: day('start_date').notNull(),
  expectedHarvest: day('expected_harvest'), endDate: day('end_date'), status: s('status', 12).notNull(), note: s('note', 300), sortPos: sortPos(),
}, (t) => ({ ss_plot_idx: index('ss_plot_idx').on(t.plotId) }));

export const plotCosts = mysqlTable('plot_costs', {
  id: id(), plotId: s('plot_id').notNull(), seasonId: s('season_id'), date: day('date').notNull(), kind: s('kind', 12).notNull(), desc: s('description', 300).notNull(),
  amountLAK: money('amount_lak').notNull(), by: s('by_user').notNull(), at: at('at').notNull(), sortPos: sortPos(),
}, (t) => ({ pc_plot_idx: index('pc_plot_idx').on(t.plotId) }));

export const trades = mysqlTable('trades', {
  id: id(), kind: s('kind', 4).notNull(), at: at('at').notNull(), tag: s('tag', 40).notNull(), breed: s('breed', 60).notNull(), sex: s('sex', 4).$type<'duc' | 'cai'>(),
  species: s('species', 6).$type<'bo' | 'trau'>(), priceMode: s('price_mode', 4).$type<'can' | 'cash' | 'lo'>(), pricePerKg: double('price_per_kg'), orderNo: s('order_no', 40), cccd: s('cccd', 20), partyPhotos: json<string[]>('party_photos'), location: s('location', 300), weighs: json<{ at: string; kg: number }[]>('weighs'),
  weightKg: double('weight_kg').notNull(), amountLAK: money('amount_lak').notNull(), party: s('party', 120), phone: s('phone', 30),
  address: s('address', 200), note: s('note', 300), staff: s('staff', 80), photos: json<string[]>('photos'), costs: json<{ desc: string; amountLAK: number }[]>('costs'), by: s('by_user').notNull(), createdAt: at('created_at').notNull(), sortPos: sortPos(),
}, (t) => ({ tr_tag_idx: index('tr_tag_idx').on(t.tag), tr_at_idx: index('tr_at_idx').on(t.at), tr_order_idx: index('tr_order_idx').on(t.orderNo) }));

export const TABLES = {
  users, perms, permLog, animals, movements, feedChecks, rounds, vetSchedules, medical, plots, fert, inspections, harvests, items, lots, loans, txns, counts,
  fuelCounts, cash, cashLocks, attendance, reports, tasks, schedules, approvals, notifications, notifReads, settings, delegations, routines, routineLogs, mixes, seasons, plotCosts, trades,
} as const;
