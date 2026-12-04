// Kiểm thử API trên máy chủ thật (cần server chạy với DEMO_MODE=1).
// Chạy: API=http://localhost:3000 node --test tests/api.test.mjs
// Mỗi lần chạy đặt lại dữ liệu mẫu trước.
import { test, before } from 'node:test';
import assert from 'node:assert/strict';

const API = process.env.API ?? 'http://localhost:3000';

class Client {
  cookie = '';
  async req(method, path, body, { raw } = {}) {
    const headers = { Accept: 'application/json' };
    if (this.cookie) headers.Cookie = this.cookie;
    let payload;
    if (raw) payload = raw;
    else if (body !== undefined) {
      headers['Content-Type'] = 'application/json';
      payload = JSON.stringify(body);
    }
    const res = await fetch(API + path, { method, headers, body: payload });
    const set = res.headers.get('set-cookie');
    if (set) this.cookie = set.split(';')[0];
    const data = await res.json().catch(() => ({}));
    return { status: res.status, data };
  }
  get = (p) => this.req('GET', p);
  post = (p, b) => this.req('POST', p, b);
  cmd = (name, input) => this.post(`/api/cmd/${name}`, input);
  async login(username, password = 'demo') {
    const r = await this.post('/api/auth/login', { username, password });
    assert.equal(r.status, 200, `đăng nhập ${username}: ${JSON.stringify(r.data)}`);
    return this;
  }
  async upload(bytes, name = 'a.jpg') {
    const fd = new FormData();
    fd.append('file', new Blob([bytes]), name);
    const res = await fetch(API + '/api/photos', { method: 'POST', body: fd, headers: { Cookie: this.cookie } });
    return { status: res.status, data: await res.json().catch(() => ({})) };
  }
}
const as = (u) => new Client().login(u);

// JPEG 1×1 hợp lệ
const JPG = Buffer.from('/9j/4AAQSkZJRgABAQEASABIAAD/2wBDAP//////////////////////////////////////////////////////////////////////////////////////wAALCAABAAEBAREA/8QAFAABAAAAAAAAAAAAAAAAAAAACf/EABQQAQAAAAAAAAAAAAAAAAAAAAD/2gAIAQEAAD8AKp//2Q==', 'base64');

let huna;
let photo;
before(async () => {
  huna = await as('huna');
  const r = await huna.post('/api/admin/reset-demo', {});
  assert.equal(r.status, 200, JSON.stringify(r.data));
  const up = await huna.upload(JPG);
  assert.equal(up.status, 201, JSON.stringify(up.data));
  photo = up.data.url;
});

test('đăng nhập: sai mật khẩu → 401; chưa đăng nhập → 401 ở API dữ liệu', async () => {
  const c = new Client();
  assert.equal((await c.post('/api/auth/login', { username: 'chien', password: 'sai' })).status, 401);
  assert.equal((await c.get('/api/bootstrap')).status, 401);
  assert.equal((await c.cmd('feed.check', {})).status, 401);
  const me = await c.get('/api/auth/me');
  assert.equal(me.status, 200);
  assert.equal(me.data.user, null);
});

test('bootstrap không bao giờ chứa mật khẩu; Chiến không thấy sổ thu chi', async () => {
  const chien = await as('chien');
  const { data } = await chien.get('/api/bootstrap');
  assert.ok(data.data.animals.length >= 400);
  assert.equal(data.data.cash.length, 0);
  assert.ok(!JSON.stringify(data).includes('passwordHash'));
  assert.ok(!JSON.stringify(data).includes('$2a$'));
  const q = await (await as('quang')).get('/api/bootstrap');
  assert.ok(q.data.data.cash.length > 0);
});

test('phân quyền: chỉ Quang/Huna ghi thu chi', async () => {
  const entry = { type: 'chi', amount: 150000, currency: 'LAK', note: 'Mua muối', category: 'thuc_an', zone: 'trang_trai', method: 'tien_mat', date: (await huna.get('/api/config')).data.today, attachments: [photo] };
  assert.equal((await (await as('chien')).cmd('cash.add', entry)).status, 403);
  assert.equal((await (await as('tuan')).cmd('cash.add', entry)).status, 403);
  const ok = await (await as('quang')).cmd('cash.add', entry);
  assert.equal(ok.status, 200, JSON.stringify(ok.data));
  assert.equal(ok.data.put.cash[0].attachments[0], photo);
});

test('xuất bán: chặn con đang ngừng thuốc (409), duyệt xong đàn giảm', async () => {
  const chien = await as('chien');
  const locked = await chien.cmd('herd.requestSale', { animalIds: ['PAA-0380', 'PAA-0384'], pricePerKg: 40000, buyer: 'X' });
  assert.equal(locked.status, 409);
  assert.match(locked.data.error, /PAA-0380/);
  const ok = await chien.cmd('herd.requestSale', { animalIds: ['PAA-0384', 'PAA-0385'], pricePerKg: 40000, buyer: 'Lò mổ' });
  assert.equal(ok.status, 200, JSON.stringify(ok.data));
  const id = ok.data.result.id;
  // Chiến không duyệt được
  assert.equal((await chien.cmd('approvals.decide', { id, approve: true })).status, 403);
  const before = (await huna.get('/api/bootstrap')).data.data.animals.filter((a) => a.status !== 'da_xuat' && a.status !== 'chet').length;
  const dec = await huna.cmd('approvals.decide', { id, approve: true });
  assert.equal(dec.status, 200, JSON.stringify(dec.data));
  const after = (await huna.get('/api/bootstrap')).data.data.animals.filter((a) => a.status !== 'da_xuat' && a.status !== 'chet').length;
  assert.equal(after, before - 2);
  // duyệt lần 2 → 409
  assert.equal((await huna.cmd('approvals.decide', { id, approve: true })).status, 409);
});

test('kho: xuất vượt tồn → 409; không ảnh vẫn lưu được; ảnh giả mạo → 400', async () => {
  const tuan = await as('tuan');
  const base = { type: 'xuat', wh: 'TA', itemId: 'TA-CAM', partner: 'Chiến', receiverId: 'u-chien', photos: [photo] };
  assert.equal((await tuan.cmd('stock.txn', { ...base, qty: 999999 })).status, 409);
  const noPhoto = await tuan.cmd('stock.txn', { ...base, qty: 1, photos: [] });
  assert.equal(noPhoto.status, 200, JSON.stringify(noPhoto.data));
  assert.equal((await tuan.cmd('stock.txn', { ...base, qty: 10, photos: ['/uploads/00000000-0000-0000-0000-000000000000.jpg'] })).status, 400);
  const ok = await tuan.cmd('stock.txn', { ...base, qty: 10 });
  assert.equal(ok.status, 200, JSON.stringify(ok.data));
  assert.equal(ok.data.result.status, 'cho_xac_nhan');
  // Chiến thấy phiếu chờ xác nhận và thông báo của mình
  const chien = await as('chien');
  const bs = (await chien.get('/api/bootstrap')).data.data;
  assert.ok(bs.txns.some((t) => t.id === ok.data.result.id && t.status === 'cho_xac_nhan'));
  assert.ok(bs.notifications.some((n) => n.link === `/warehouse/txn/${ok.data.result.id}`));
  const item0 = bs.items.find((i) => i.id === 'TA-CAM');
  const conf = await chien.cmd('stock.confirm', { id: ok.data.result.id, ok: true });
  assert.equal(conf.status, 200, JSON.stringify(conf.data));
  assert.equal(conf.data.put.items[0].outQty, item0.outQty + 10);
  // Tùng không phải người nhận → 403
  const t2 = await tuan.cmd('stock.txn', { ...base, qty: 5 });
  assert.equal((await (await as('tung')).cmd('stock.confirm', { id: t2.data.result.id, ok: true })).status, 403);
});

test('dầu: đo que tính lít theo barem và điều chỉnh sổ', async () => {
  const tuan = await as('tuan');
  const r = await tuan.cmd('stock.fuelCount', { itemId: 'MM-DO', method: 'que_do', cm: 35.6, photos: [photo] });
  assert.equal(r.status, 200, JSON.stringify(r.data));
  assert.equal(r.data.result.measured, 420);
  const item = r.data.put.items[0] ?? (await tuan.get('/api/bootstrap')).data.data.items.find((i) => i.id === 'MM-DO');
  assert.equal(Math.round(item.opening + item.inQty - item.outQty), 420);
});

test('vùng trồng: chuyển quá kho ảo → 409; cắt rồi chuyển đi ủ tạo phiếu nhập kho', async () => {
  const tung = await as('tung');
  assert.equal((await tung.cmd('crop.move', { plotId: 'T1', kg: 400000, dest: 'kho', photos: [photo] })).status, 409);
  assert.equal((await tung.cmd('crop.cut', { plotId: 'T1', product: 'co_tuoi', kg: 1000, photos: [photo] })).status, 200);
  const mv = await tung.cmd('crop.move', { plotId: 'T1', kg: 2000, dest: 'u', photos: [photo] });
  assert.equal(mv.status, 200, JSON.stringify(mv.data));
  assert.equal(mv.data.put.txns[0].lines[0].itemId, 'TA-UCHUA');
  assert.equal(mv.data.put.txns[0].lines[0].qty, 2);
  // Tùng sửa lô; Chiến không sửa được
  const plot = { id: 'D2', crop: 'co', cropName: 'Cỏ voi', variety: 'VA06', manager: 'Tùng', plantDate: '', stage: 'Mới trồng', stageKey: 'gieo' };
  assert.equal((await tung.cmd('crop.updatePlot', plot)).status, 200);
  assert.equal((await (await as('chien')).cmd('crop.updatePlot', plot)).status, 403);
});

test('dữ liệu sai kiểu → 400, lệnh lạ → 404', async () => {
  const chien = await as('chien');
  assert.equal((await chien.cmd('feed.check', { khuId: 'K1', shift: 'trua', workers: ['A'], photos: [photo] })).status, 400);
  assert.equal((await chien.cmd('khong.co', {})).status, 404);
});

test('tải ảnh: sai loại file → 415, file rỗng → 400', async () => {
  const r = await huna.upload(Buffer.from('<script>alert(1)</script>'), 'x.jpg');
  assert.equal(r.status, 415);
  const e = await huna.upload(Buffer.alloc(0));
  assert.equal(e.status, 400);
  // ảnh cần đăng nhập mới xem được
  const anon = await fetch(API + photo);
  assert.equal(anon.status, 401);
  const ok = await fetch(API + photo, { headers: { Cookie: huna.cookie } });
  assert.equal(ok.status, 200);
  assert.equal(ok.headers.get('content-type'), 'image/jpeg');
});

test('quản trị: tạo tài khoản → mật khẩu tạm → bắt đổi mật khẩu; khóa tài khoản đá phiên', async () => {
  const nhu = await as('nhu');
  const u = `test${Date.now().toString(36)}`;
  const r = await nhu.cmd('admin.addUser', { username: u, name: 'Thử', phone: '020', role: 'WORKER' });
  assert.equal(r.status, 200, JSON.stringify(r.data));
  const pw = r.data.result.password;
  const c = new Client();
  const li = await c.post('/api/auth/login', { username: u, password: pw });
  assert.equal(li.status, 200);
  assert.equal(li.data.mustChangePassword, true);
  assert.equal((await c.post('/api/auth/password', { current: pw, next: 'matkhau-moi' })).status, 200);
  assert.equal((await c.get('/api/auth/me')).data.mustChangePassword, false);
  assert.equal((await nhu.cmd('admin.setActive', { userId: r.data.result.id, active: false })).status, 200);
  assert.equal((await c.get('/api/bootstrap')).status, 401);
  // Chiến không tạo được tài khoản
  assert.equal((await (await as('chien')).cmd('admin.addUser', { username: `${u}x`, name: 'X', phone: '', role: 'WORKER' })).status, 403);
});

test('chống POST từ trang khác (Origin lạ) → 403', async () => {
  const res = await fetch(API + '/api/auth/login', { method: 'POST', headers: { 'Content-Type': 'application/json', Origin: 'https://evil.example' }, body: JSON.stringify({ username: 'huna', password: 'demo' }) });
  assert.equal(res.status, 403);
});

test('đồng thời: 2 phiếu xuất cùng lúc không làm tồn âm (khóa ghi)', async () => {
  const tuan = await as('tuan');
  const item = (await tuan.get('/api/bootstrap')).data.data.items.find((i) => i.id === 'TA-ROM');
  const stock = item.opening + item.inQty - item.outQty;
  const qty = Math.floor(stock * 0.6);
  assert.ok(qty > 0);
  const send = () => tuan.cmd('stock.txn', { type: 'xuat', wh: 'TA', itemId: 'TA-ROM', qty, partner: 'Khăm', photos: [photo] });
  const rs = await Promise.all([send(), send(), send()]);
  assert.deepEqual(rs.map((r) => r.status).sort(), [200, 409, 409]);
  const after = (await tuan.get('/api/bootstrap')).data.data.items.find((i) => i.id === 'TA-ROM');
  assert.ok(after.opening + after.inQty - after.outQty >= 0);
});

const boot = async (c) => (await c.get('/api/bootstrap')).data.data;
const stock = (i) => i.opening + i.inQty - i.outQty;

test('thú y: ca bệnh lấy thuốc từ kho → trừ tồn, trừ lô hết hạn sớm trước, lưu ảnh', async () => {
  const thuy = await as('thuy');
  const before = await boot(thuy);
  const oxy = before.items.find((i) => i.id === 'TY-OXY');
  const lotsBefore = before.lots.filter((l) => l.itemId === 'TY-OXY').sort((a, b) => a.expiry.localeCompare(b.expiry));
  assert.ok(lotsBefore.length >= 2);
  const base = { animalId: 'PAA-0052', symptoms: ['Sốt'], temp: 40, diagnosis: 'Sốt', contagious: false, drug: oxy.name, dose: '15 ml', days: 3, withdrawalDays: 7, outcome: 'dang_dieu_tri', photos: [photo] };
  assert.equal((await thuy.cmd('vet.case', { ...base, itemId: oxy.id, useQty: stock(oxy) + 1 })).status, 409);
  const use = lotsBefore[0].qty + 1; // hết lô đầu, lấy 1 từ lô sau
  const r = await thuy.cmd('vet.case', { ...base, itemId: oxy.id, useQty: use });
  assert.equal(r.status, 200, JSON.stringify(r.data));
  const after = await boot(thuy);
  assert.equal(stock(after.items.find((i) => i.id === 'TY-OXY')), stock(oxy) - use);
  assert.ok(!after.lots.some((l) => l.id === lotsBefore[0].id), 'lô hết hạn sớm nhất đã dùng hết → xoá');
  assert.equal(after.lots.find((l) => l.id === lotsBefore[1].id).qty, lotsBefore[1].qty - 1);
  const mc = after.medical.find((m) => m.id === r.data.result.id);
  assert.deepEqual(mc.photos, [photo]);
  assert.equal(mc.treatments[0].qty, use);
  assert.ok(after.txns.some((t) => t.type === 'xuat' && t.wh === 'TY' && t.target === `Ca bệnh ${mc.id}`));
});

test('thú y: tiêm phòng xong trừ vắc-xin trong kho; không đánh dấu 2 lần', async () => {
  const thuy = await as('thuy');
  const b = await boot(thuy);
  const vs = b.vetSchedules.find((v) => v.status !== 'hoan_thanh');
  const vac = b.items.find((i) => i.id === 'TY-LMLM');
  const r = await thuy.cmd('vet.scheduleDone', { id: vs.id, itemId: vac.id, useQty: 10 });
  assert.equal(r.status, 200, JSON.stringify(r.data));
  const a = await boot(thuy);
  assert.equal(stock(a.items.find((i) => i.id === 'TY-LMLM')), stock(vac) - 10);
  assert.equal((await thuy.cmd('vet.scheduleDone', { id: vs.id })).status, 409);
});

test('chấm công: vào ca → ra ca ghi giờ + selfie; không vào ca 2 lần, không ra ca khi chưa vào', async () => {
  const apu = await as('apu');
  assert.equal((await apu.cmd('attendance.checkin', { action: 'out', photos: [] })).status, 409);
  const r = await apu.cmd('attendance.checkin', { action: 'in', photos: [photo] });
  assert.equal(r.status, 200, JSON.stringify(r.data));
  assert.match(r.data.result.time, /^\d{2}:\d{2}$/);
  assert.equal((await apu.cmd('attendance.checkin', { action: 'in', photos: [] })).status, 409);
  assert.equal((await apu.cmd('attendance.checkin', { action: 'out', photos: [] })).status, 200);
  const me = (await boot(apu)).attendance.find((x) => x.userId === 'u-apu');
  const day = Object.keys(me.shifts).sort().at(-1);
  assert.equal(me.days[day], 'x');
  assert.equal(me.shifts[day].photo, photo);
  assert.ok(me.shifts[day].out);
});


test('cấu hình: Tuấn sửa bồn dầu + bảng barem → đo que tính theo barem mới; Chiến không sửa được bồn', async () => {
  const tuan = await as('tuan');
  const chien = await as('chien');
  const tanks = [
    { id: 'BON', name: 'Bồn tổng', itemId: 'MM-DO', capacityL: 3000, diameterCm: 180, barem: [{ cm: 0, liters: 0 }, { cm: 100, liters: 1000 }, { cm: 180, liters: 3000 }] },
    { id: 'BON2', name: 'Bồn phụ', itemId: 'MM-DO', capacityL: 1000, diameterCm: 120 },
  ];
  assert.equal((await chien.cmd('settings.save', { key: 'tanks', value: tanks })).status, 403);
  assert.equal((await tuan.cmd('settings.save', { key: 'tanks', value: [{ ...tanks[0], itemId: 'TA-CAM' }] })).status, 400);
  const r = await tuan.cmd('settings.save', { key: 'tanks', value: tanks });
  assert.equal(r.status, 200, JSON.stringify(r.data));
  // Đo que 2 bồn: 50 cm ở bồn tổng → 500 L (nội suy barem) + bồn phụ đầy 120 cm → 1000 L
  assert.equal((await tuan.cmd('stock.fuelCount', { itemId: 'MM-DO', method: 'que_do', readings: [{ tankId: 'BON', cm: 50 }], photos: [] })).status, 400);
  const c = await tuan.cmd('stock.fuelCount', { itemId: 'MM-DO', method: 'que_do', readings: [{ tankId: 'BON', cm: 50 }, { tankId: 'BON2', cm: 120 }], photos: [] });
  assert.equal(c.status, 200, JSON.stringify(c.data));
  assert.equal(c.data.result.measured, 1500);
  // Mọi người thấy cấu hình mới qua bootstrap
  const bs = await boot(chien);
  assert.equal(bs.settings.find((x) => x.id === 'tanks').value.length, 2);
  assert.equal((await tuan.cmd('settings.reset', { key: 'tanks' })).status, 200);
});

test('cấu hình: chỉ quản trị sửa thông tin trại; dữ liệu sai bị chặn', async () => {
  const huna = await as('huna');
  assert.equal((await (await as('tuan')).cmd('settings.save', { key: 'farm', value: { name: 'X', totalHa: 30, forestHa: 5, pondHa: 1 } })).status, 403);
  assert.equal((await huna.cmd('settings.save', { key: 'farm', value: { name: 'PAA Farm', totalHa: -1, forestHa: 5, pondHa: 1 } })).status, 400);
  assert.equal((await huna.cmd('settings.save', { key: 'farm', value: { name: 'PAA Farm', totalHa: 30, forestHa: 5.3, pondHa: 0.6 } })).status, 200);
  assert.equal((await huna.cmd('settings.save', { key: 'assets', value: [{ id: 'A1', name: 'Máy', category: 'Máy', cost: 1000, renovation: 0, startDate: '2026-01-01', lifeMonths: 10, allocation: [{ zone: 'co', pct: 60 }] }] })).status, 400);
  const quang = await as('quang');
  const a = await quang.cmd('settings.save', { key: 'assets', value: [{ id: 'A1', name: 'Máy', category: 'Máy', cost: 1000, renovation: 0, startDate: '2026-01-01', lifeMonths: 10, allocation: [{ zone: 'co', pct: 60 }, { zone: 'ngo', pct: 40 }] }] });
  assert.equal(a.status, 200, JSON.stringify(a.data));
});

test('quản trị: Như sửa thông tin + ảnh đại diện, xoá tài khoản → không đăng nhập được; không xoá được chủ trại', async () => {
  const nhu = await as('nhu');
  const created = await nhu.cmd('admin.addUser', { username: 'phong', name: 'Phong', phone: '020 1', role: 'WORKER' });
  assert.equal(created.status, 200, JSON.stringify(created.data));
  const uid = created.data.result.id;
  const upd = await nhu.cmd('admin.updateUser', { userId: uid, name: 'Phong Lào', username: 'phong2', phone: '020 99', title: 'Công nhân', color: '#2563EB', avatar: photo });
  assert.equal(upd.status, 200, JSON.stringify(upd.data));
  assert.equal(upd.data.put.users[0].avatar, photo);
  assert.equal((await nhu.cmd('admin.updateUser', { userId: uid, name: 'Phong', username: 'huna', phone: '', title: '', color: '#2563EB', avatar: '' })).status, 409);
  const fresh = new Client();
  assert.equal((await fresh.post('/api/auth/login', { username: 'phong2', password: created.data.result.password })).status, 200);
  assert.equal((await nhu.cmd('admin.deleteUser', { userId: 'u-huna' })).status, 403);
  assert.equal((await nhu.cmd('admin.deleteUser', { userId: uid })).status, 200);
  assert.equal((await fresh.get('/api/bootstrap')).status, 401, 'phiên cũ hết hiệu lực');
  assert.notEqual((await new Client().post('/api/auth/login', { username: 'phong2', password: created.data.result.password })).status, 200);
});

test('hồ sơ: tự đổi tên, ảnh đại diện', async () => {
  const apu = await as('apu');
  const r = await apu.cmd('profile.update', { name: 'A Pư', phone: '020 7', color: '#16A34A', avatar: photo });
  assert.equal(r.status, 200, JSON.stringify(r.data));
  assert.equal((await boot(apu)).users.find((u) => u.id === 'u-apu').avatar, photo);
});

test('danh mục kho: thêm / sửa / xoá mặt hàng; sửa hạn dùng lô thuốc', async () => {
  const tuan = await as('tuan');
  const add = await tuan.cmd('items.save', { wh: 'TA', name: 'Bột ngô', group: 'Tinh', unit: 'kg', minStock: 50, location: 'Kệ D1', price: 4000, kind: 'vat_tu' });
  assert.equal(add.status, 200, JSON.stringify(add.data));
  const id = add.data.result.id;
  assert.equal((await tuan.cmd('items.save', { wh: 'TA', name: 'Cám hỗn hợp', group: '', unit: 'kg', minStock: 0, location: '', price: 0, kind: 'vat_tu' })).status, 409);
  assert.equal((await tuan.cmd('items.save', { id, wh: 'TA', name: 'Bột ngô vàng', group: 'Tinh', unit: 'bao', minStock: 5, location: 'Kệ D1', price: 4000, kind: 'vat_tu' })).status, 200);
  assert.equal((await tuan.cmd('items.delete', { id: 'TA-CAM' })).status, 409, 'có tồn / có phiếu → không xoá');
  assert.equal((await tuan.cmd('items.delete', { id })).status, 200);
  const lot = (await boot(tuan)).lots[0];
  const e = await tuan.cmd('stock.lotEdit', { id: lot.id, lotNo: 'SUA-01', expiry: '2029-01-31' });
  assert.equal(e.status, 200, JSON.stringify(e.data));
  assert.equal(e.data.put.lots[0].expiry, '2029-01-31');
});

test('kiểm kê: gửi một phần, không cần ảnh; lệch thì sổ điều chỉnh theo số đếm', async () => {
  const tuan = await as('tuan');
  const before = (await boot(tuan)).items.find((i) => i.id === 'TA-MUOI');
  const r = await tuan.cmd('stock.count', { wh: 'TA', lines: [{ itemId: 'TA-MUOI', actual: stock(before) - 3, photos: [] }], overview: [] });
  assert.equal(r.status, 200, JSON.stringify(r.data));
  assert.equal(stock((await boot(tuan)).items.find((i) => i.id === 'TA-MUOI')), stock(before) - 3);
});

test('giao việc: người làm báo xong kèm trả lời → người giao nhận thông báo; đã xem không bị bật/tắt nhầm', async () => {
  const huna = await as('huna');
  const t = await huna.cmd('tasks.add', { title: 'Sửa máng K2', assignees: ['u-apu'], due: '2030-01-01', priority: 'tb', checklist: [], requirePhoto: true });
  assert.equal(t.status, 200, JSON.stringify(t.data));
  const apu = await as('apu');
  const done = await apu.cmd('tasks.status', { id: t.data.result.id, status: 'xong', photos: [], note: 'Đã thay 2 tấm tôn' });
  assert.equal(done.status, 200, JSON.stringify(done.data));
  assert.equal(done.data.put.tasks[0].doneNote, 'Đã thay 2 tấm tôn');
  assert.ok((await boot(huna)).notifications.some((n) => n.body === 'Đã thay 2 tấm tôn'));
  const rep = (await boot(huna)).reports.find((r) => r.userId !== 'u-huna' && !r.seenBy.includes('u-huna'));
  for (let i = 0; i < 2; i++) assert.equal((await huna.cmd('work.seen', { reportId: rep.id, seen: true })).status, 200);
  assert.ok((await boot(huna)).reports.find((r) => r.id === rep.id).seenBy.includes('u-huna'), 'bấm 2 lần vẫn là đã xem');
});

test('cấu hình tài chính (tài sản, phân bổ) không gửi cho công nhân', async () => {
  const apu = await as('apu');
  assert.ok(!(await boot(apu)).settings.some((r) => r.id === 'assets'));
  assert.ok((await boot(await as('quang'))).settings.some((r) => r.id === 'assets'));
});

test('đề xuất mua: mọi bộ phận gửi thẳng kế toán; kế toán duyệt → đã mua → phiếu chi vào sổ', async () => {
  const tung = await as('tung');
  const r = await tung.cmd('purchase.request', { lines: [{ name: 'Giống ngô CP888', qty: 40, unit: 'kg', price: 165000 }, { itemId: 'TA-CAM', name: 'x', qty: 500, unit: 'x', price: 9000 }], note: 'Gieo D4', urgent: true, photos: [] });
  assert.equal(r.status, 200, JSON.stringify(r.data));
  const id = r.data.result.id;
  const a = r.data.put.approvals[0];
  assert.equal(a.items[1].name, 'Cám hỗn hợp', 'hàng trong kho lấy tên & đơn vị từ danh mục');
  assert.equal(a.items[1].unit, 'kg');
  assert.ok((await boot(await as('quang'))).notifications.some((n) => n.link === `/purchase/${id}`), 'kế toán nhận thông báo');
  const chien = await as('chien');
  assert.equal((await chien.cmd('purchase.decide', { id, approve: true })).status, 403);
  assert.equal((await huna.cmd('approvals.decide', { id, approve: true })).status, 400, 'không duyệt mua qua hộp phê duyệt bò');
  const quang = await as('quang');
  assert.equal((await quang.cmd('purchase.decide', { id, approve: false })).status, 400, 'từ chối phải có lý do');
  assert.equal((await quang.cmd('purchase.decide', { id, approve: true })).status, 200);
  assert.equal((await quang.cmd('purchase.decide', { id, approve: true })).status, 409);
  const b = await quang.cmd('purchase.bought', { id, amount: 11000000, currency: 'LAK', date: '2026-01-01', cash: { category: 'vat_tu', zone: 'ngo', method: 'chuyen_khoan', attachments: [] } });
  assert.equal(b.status, 200, JSON.stringify(b.data));
  assert.equal(b.data.put.approvals[0].status, 'da_mua');
  assert.equal(b.data.put.cash[0].amountLAK, 11000000);
  assert.equal(b.data.put.cash[0].link, id);
  assert.equal((await quang.cmd('purchase.bought', { id, amount: 1, currency: 'LAK', date: '2026-01-01' })).status, 409);
});

test('phối trộn: trừ kho theo cân thực tế (rơm quy đổi cuộn → kg); thiếu kho → 409; chỉ người có quyền ghi thức ăn', async () => {
  const chien = await as('chien');
  const before = await boot(chien);
  const cam0 = stock(before.items.find((i) => i.id === 'TA-CAM'));
  const rom0 = stock(before.items.find((i) => i.id === 'TA-ROM'));
  const lines = [{ ing: 'co_tuoi', actual: 210, fromStock: false }, { ing: 'cam', actual: 70, fromStock: true }, { ing: 'rom', actual: 30, fromStock: true }];
  const r = await chien.cmd('feed.mix', { recipeId: 'TMR-VB', totalKg: 500, lines, penIds: ['K2'], workers: ['A Pư', 'Người ngoài'], photos: [] });
  assert.equal(r.status, 200, JSON.stringify(r.data));
  const m = r.data.put.mixes[0];
  assert.equal(m.lines.find((l) => l.ing === 'cam').plan, 69.81, 'lượng theo công thức nhân tỉ lệ mẻ');
  assert.ok(r.data.result.txnId, 'tạo phiếu xuất kho');
  const after = await boot(chien);
  assert.equal(stock(after.items.find((i) => i.id === 'TA-CAM')), cam0 - 70);
  assert.equal(stock(after.items.find((i) => i.id === 'TA-ROM')), rom0 - 2, '30 kg rơm = 2 cuộn (15 kg/cuộn)');
  assert.equal((await chien.cmd('feed.mix', { recipeId: 'TMR-VB', totalKg: 500, lines: [{ ing: 'cam', actual: 90000, fromStock: true }], penIds: [], workers: ['A Pư'], photos: [] })).status, 409);
  assert.equal((await chien.cmd('feed.mix', { recipeId: 'KHONG-CO', totalKg: 500, lines, penIds: [], workers: ['A Pư'], photos: [] })).status, 404);
  assert.equal((await (await as('tung')).cmd('feed.mix', { recipeId: 'TMR-VB', totalKg: 500, lines, penIds: [], workers: ['x'], photos: [] })).status, 403);
});

test('trồng trọt: phiếu thành phẩm nhiều lần cân + chia ngay; chi phí gắn vụ; vụ mới kết thúc vụ cũ', async () => {
  const tung = await as('tung');
  const bad = await tung.cmd('crop.cut', { plotId: 'T3', product: 'co_tuoi', loads: [500, 600], alloc: [{ dest: 'cho_an', kg: 2000, khuId: 'K1' }], photos: [] });
  assert.equal(bad.status, 400, 'chia nhiều hơn số cân');
  const r = await tung.cmd('crop.cut', { plotId: 'T3', product: 'co_tuoi', loads: [500, 600, 400], alloc: [{ dest: 'cho_an', kg: 800, khuId: 'K1' }, { dest: 'u', kg: 500 }], photos: [], note: 'lứa mới' });
  assert.equal(r.status, 200, JSON.stringify(r.data));
  const slip = r.data.put.harvests.find((h) => h.kind === 'cat');
  assert.equal(slip.kg, 1500);
  assert.equal(slip.seasonId, 'MV-T3-2506');
  assert.equal(r.data.put.harvests.filter((h) => h.kind === 'chuyen').length, 2);
  assert.equal(r.data.put.txns.length, 1, 'đi ủ → phiếu nhập kho chờ Tuấn');
  assert.ok(r.data.result.id.startsWith('TP'));
  const c = await tung.cmd('crop.costAdd', { plotId: 'T3', date: '2026-01-02', kind: 'cong', desc: 'Công cắt', amount: 300000 });
  assert.equal(c.status, 200, JSON.stringify(c.data));
  assert.equal((await (await as('chien')).cmd('crop.costAdd', { plotId: 'T3', date: '2026-01-02', kind: 'cong', desc: 'x', amount: 1 })).status, 403);
  assert.equal((await boot(await as('apu'))).plotCosts.length, 0, 'công nhân không thấy chi phí lô');
  const ns = await tung.cmd('crop.seasonStart', { plotId: 'D3', crop: 'ngo', cropName: 'Ngô ủ chua', variety: 'CP888', startDate: '2026-01-05', expectedHarvest: '2026-04-05' });
  assert.equal(ns.status, 200, JSON.stringify(ns.data));
  assert.equal(ns.data.put.plots[0].variety, 'CP888');
  const ins = await tung.cmd('crop.inspect', { plotId: 'D6', note: 'Lá vàng, sâu', photos: [], workers: 0, work: '', workerPhotos: [], growth: 'cham', issues: ['Sâu bệnh'], heightCm: 30 });
  assert.equal(ins.status, 200);
  assert.ok((await boot(huna)).notifications.some((n) => n.link === '/crop/plots/D6'), 'báo sếp khi lô có vấn đề');
});

test('phân tầng: quản lý bộ phận giao việc cho cấp dưới, kiểm tra Chưa đạt → làm lại; không giao cho người ngoài đội', async () => {
  const chien = await as('chien');
  assert.equal((await chien.cmd('tasks.add', { title: 'Việc cho Tuấn', assignees: ['u-tuan'], due: '2030-01-01', priority: 'tb', checklist: [], requirePhoto: false })).status, 403);
  const t = await chien.cmd('tasks.add', { title: 'Rửa máng khu 1', assignees: ['u-apu'], due: '2030-01-01', priority: 'tb', checklist: [], requirePhoto: false, area: 'cho_an' });
  assert.equal(t.status, 200, JSON.stringify(t.data));
  const id = t.data.result.id;
  const apu = await as('apu');
  assert.equal((await apu.cmd('tasks.status', { id, status: 'xong', workers: ['A Pư', 'Bình'] })).status, 200);
  assert.equal((await (await as('tuan')).cmd('tasks.review', { id, ok: true })).status, 403, 'người ngoài không kiểm tra');
  assert.equal((await apu.cmd('tasks.review', { id, ok: true })).status, 403, 'không tự kiểm tra việc của mình');
  assert.equal((await chien.cmd('tasks.review', { id, ok: false })).status, 400, 'chưa đạt phải ghi lý do');
  const rv = await chien.cmd('tasks.review', { id, ok: false, note: 'Còn bẩn' });
  assert.equal(rv.status, 200);
  assert.equal(rv.data.put.tasks[0].status, 'dang_lam');
  assert.ok((await boot(apu)).notifications.some((n) => n.title.startsWith('Chưa đạt') && n.body === 'Còn bẩn'));
});

test('việc định kỳ: lịch theo thứ, ghi xong theo ngày, kiểm tra xong không bỏ được', async () => {
  const chien = await as('chien');
  assert.equal((await chien.cmd('routines.save', { title: 'Việc tuần', assignees: ['u-apu'], freq: 'tuan', days: [], checklist: [], requirePhoto: false })).status, 400, 'hằng tuần phải chọn thứ');
  const r = await chien.cmd('routines.save', { title: 'Quét chuồng khu 2', assignees: ['u-apu'], freq: 'ngay', days: [], checklist: ['Quét', 'Rắc vôi'], requirePhoto: false });
  assert.equal(r.status, 200, JSON.stringify(r.data));
  const rid = r.data.result.id;
  assert.equal((await (await as('tuan')).cmd('routines.done', { routineId: rid, photos: [] })).status, 403);
  const apu = await as('apu');
  const d = await apu.cmd('routines.done', { routineId: rid, photos: [], workers: ['Sơn'] });
  assert.equal(d.status, 200, JSON.stringify(d.data));
  const logId = d.data.put.routineLogs[0].id;
  assert.equal((await chien.cmd('routines.review', { logId, ok: true })).status, 200);
  assert.equal((await apu.cmd('routines.undo', { routineId: rid })).status, 409);
  assert.equal((await chien.cmd('routines.delete', { id: rid })).status, 200);
});

test('ủy quyền: người phụ trách giao lại mảng → người nhận có quyền tạm; thu hồi → mất quyền', async () => {
  const chien = await as('chien');
  assert.equal((await (await as('tuan')).cmd('delegation.add', { area: 'phoi_tron', to: 'u-tung' })).status, 403, 'không phụ trách thì không giao được');
  const lines = [{ ing: 'cam', actual: 1, fromStock: false }];
  const mix = (c) => c.cmd('feed.mix', { recipeId: 'CAM-MEN', totalKg: 1, lines, penIds: [], workers: ['Tùng'], photos: [] });
  assert.equal((await mix(await as('tung'))).status, 403);
  const d = await chien.cmd('delegation.add', { area: 'phoi_tron', to: 'u-tung', until: '2099-01-01', note: 'Đi Paksan' });
  assert.equal(d.status, 200, JSON.stringify(d.data));
  assert.equal((await chien.cmd('delegation.add', { area: 'phoi_tron', to: 'u-tung' })).status, 409);
  assert.equal((await mix(await as('tung'))).status, 200, 'đăng nhập lại → có quyền phối trộn');
  assert.equal((await chien.cmd('delegation.revoke', { id: d.data.result.id })).status, 200);
  assert.equal((await mix(await as('tung'))).status, 403);
});

test('quản trị: đặt cấp trên, chặn vòng lặp', async () => {
  const nhu = await as('nhu');
  const u = (await boot(nhu)).users.find((x) => x.id === 'u-chien');
  const base = { userId: 'u-chien', name: u.name, username: u.username, phone: u.phone, title: u.title, color: u.color, avatar: '' };
  assert.equal((await nhu.cmd('admin.updateUser', { ...base, managerId: 'u-apu' })).status, 400, 'A Pư đang dưới Chiến');
  assert.equal((await nhu.cmd('admin.updateUser', { ...base, managerId: 'u-chien' })).status, 400);
  const ok = await nhu.cmd('admin.updateUser', { ...base, managerId: 'u-huna' });
  assert.equal(ok.status, 200);
});

test('sổ mua bán bò: chỉ quản trị thấy & ghi; mỗi con một dòng mua / một dòng bán', async () => {
  const huna = await as('huna');
  const chien = await as('chien');
  assert.equal((await boot(chien)).trades.length, 0, 'người ngoài quản trị không nhận dữ liệu sổ');
  const row = { kind: 'mua', at: '2026-11-01T08:00', tag: 'T-API-1', breed: 'Brahman', sex: 'duc', weightKg: 200, amountLAK: 10_000_000, photos: [photo] };
  assert.equal((await chien.cmd('trade.save', row)).status, 403);
  assert.equal((await huna.cmd('trade.save', { ...row, photos: [] })).status, 400, 'mua vào bắt buộc ảnh');
  assert.equal((await huna.cmd('trade.save', { ...row, priceMode: 'can', pricePerKg: 60_000 })).status, 400, 'mua cân: tiền phải = cân × giá/kg');
  const buy = await huna.cmd('trade.save', row);
  assert.equal(buy.status, 200, JSON.stringify(buy.data));
  assert.equal((await huna.cmd('trade.save', { ...row, tag: ' t-api-1 ' })).status, 409, 'trùng dòng mua cùng mã (không phân biệt hoa thường)');
  const sell = await huna.cmd('trade.save', { ...row, kind: 'ban', at: '2026-11-30T09:00', weightKg: 260, amountLAK: 13_500_000 });
  assert.equal(sell.status, 200);
  const t = (await boot(huna)).trades.filter((x) => x.tag === 'T-API-1');
  assert.deepEqual(t.map((x) => x.kind).sort(), ['ban', 'mua']);
  assert.equal((await huna.cmd('trade.delete', { id: buy.data.result.id })).status, 200);
  // Đơn hàng: 1 chuyến 2 con, mua cân, chi phí chia đều, mỗi con bắt buộc ảnh
  const ord = { orderNo: 'DH-API-01', at: '2026-11-02T08:00', species: 'trau', priceMode: 'can', party: 'Nhà A', staff: 'Chiến Bò', costs: [{ desc: 'Xe chở', amountLAK: 1_000_001 }],
    animals: [{ breed: 'Trâu nội', sex: 'duc', weightKg: 300, pricePerKg: 40_000, amountLAK: 12_000_000, photos: [photo] }, { breed: 'Trâu nội', sex: 'cai', weightKg: 410, pricePerKg: 40_000, amountLAK: 16_400_000, photos: [photo] }] };
  assert.equal((await huna.cmd('trade.order', { ...ord, animals: [{ ...ord.animals[0], photos: [] }] })).status, 400, 'con thiếu ảnh');
  const o = await huna.cmd('trade.order', ord);
  assert.equal(o.status, 200, JSON.stringify(o.data));
  assert.equal((await huna.cmd('trade.order', ord)).status, 409, 'trùng mã đơn');
  const rows = (await boot(huna)).trades.filter((x) => x.orderNo === 'DH-API-01');
  assert.equal(rows.length, 2);
  assert.ok(rows.every((x) => x.species === 'trau' && x.party === 'Nhà A' && x.at === ord.at));
  assert.equal(rows.reduce((a, x) => a + x.costs.reduce((b, c) => b + c.amountLAK, 0), 0), 1_000_001, 'chi phí chia đủ tổng');
  const w = await huna.cmd('trade.weigh', { id: rows[0].id, at: '2026-11-20T07:00', kg: 330 });
  assert.equal(w.status, 200, JSON.stringify(w.data));
  assert.deepEqual((await boot(huna)).trades.find((x) => x.id === rows[0].id).weighs, [{ at: '2026-11-20T07:00', kg: 330 }]);
  for (const x of rows) await huna.cmd('trade.delete', { id: x.id });
  assert.equal((await huna.cmd('trade.save', { ...row, tag: 'T-NOSEX', sex: undefined })).status, 400, 'mua mới bắt buộc giới tính');
  // Cả lô: 3 con 65.000.001 ₭ → chia theo cân, cộng đúng tổng
  const lo = await huna.cmd('trade.order', { ...ord, orderNo: 'DH-API-LO', priceMode: 'cash', lot: true, lotLAK: 65_000_001, costs: [],
    animals: [100, 200, 300].map((kg) => ({ breed: 'Trâu nội', sex: 'duc', weightKg: kg, photos: [photo] })) });
  assert.equal(lo.status, 200, JSON.stringify(lo.data));
  const lr = (await boot(huna)).trades.filter((x) => x.orderNo === 'DH-API-LO').sort((a, b) => a.weightKg - b.weightKg);
  assert.deepEqual(lr.map((x) => x.amountLAK), [10_833_333, 21_666_667, 32_500_001]);
  assert.ok(lr.every((x) => x.priceMode === 'lo'));
  assert.equal((await huna.cmd('trade.order', { ...ord, orderNo: 'DH-API-LO2', lot: true, animals: [ord.animals[0], { ...ord.animals[1], pricePerKg: 45_000, amountLAK: 18_450_000 }] })).status, 400, 'cân cả lô: giá/kg phải chung');
  for (const x of lr) await huna.cmd('trade.delete', { id: x.id });
  // Sếp gán quyền "Sổ mua bán bò" cho Chiến → Chiến xem & ghi được
  const me = (await chien.get('/api/auth/me')).data.perms;
  const on = { view: true, create: true, edit: true, confirm: false, approve: false };
  assert.equal((await huna.cmd('admin.savePerms', { userId: 'u-chien', perms: { ...me, modules: { ...me.modules, trade: on } }, changes: ['Bật sổ mua bán'] })).status, 200);
  assert.ok((await boot(chien)).trades.length > 0, 'được gán quyền → thấy sổ');
  const r2 = await chien.cmd('trade.save', { ...row, tag: 'T-API-2' });
  assert.equal(r2.status, 200, JSON.stringify(r2.data));
  await huna.cmd('trade.delete', { id: r2.data.result.id });
  await huna.cmd('admin.savePerms', { userId: 'u-chien', perms: me, changes: ['Tắt sổ mua bán'] });
});

test('IT toàn quyền; quản trị đổi thẳng mật khẩu, người dùng đăng nhập luôn không bị bắt đổi', async () => {
  const nhu = await as('nhu');
  assert.equal((await nhu.cmd('trade.save', { kind: 'mua', at: '2026-11-01T08:00', tag: 'IT-1', breed: 'Bò lai', sex: 'cai', weightKg: 200, amountLAK: 1000000, photos: [photo] })).status, 200, 'IT ghi được sổ mua bán');
  const me = await nhu.get('/api/auth/me');
  assert.ok(Object.values(me.data.perms.modules).every((m) => m.view && m.create && m.edit && m.confirm && m.approve), 'IT có đủ mọi quyền');
  assert.equal((await nhu.cmd('admin.resetPassword', { userId: 'u-chien', password: '123' })).status, 400, 'mật khẩu quá ngắn');
  assert.equal((await nhu.cmd('admin.resetPassword', { userId: 'u-chien', password: 'chien2026' })).status, 200);
  const c = new Client();
  const r = await c.post('/api/auth/login', { username: 'chien', password: 'chien2026' });
  assert.equal(r.status, 200);
  assert.equal(r.data.mustChangePassword, false, 'không bắt đổi mật khẩu');
  assert.equal((await new Client().post('/api/auth/login', { username: 'chien', password: 'demo' })).status, 401, 'mật khẩu cũ hết hiệu lực');
  assert.equal((await huna.post('/api/admin/reset-demo', {})).status, 200, 'trả lại mật khẩu demo cho các test khác');
});
