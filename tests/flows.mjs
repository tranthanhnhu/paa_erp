// Luồng nghiệp vụ theo yêu cầu 30/11 (4 kho, 3 khu, cho ăn có ảnh, đánh giá đàn sáng, kho ảo, xăng dầu, thu chi chỉ Quang).
// Chạy trên máy chủ thật (DEMO_MODE=1): dữ liệu mẫu được đặt lại ở đầu mỗi lần chạy, ảnh tải lên thật.
// Usage: CHROME_PATH=... [VP=desktop] node tests/flows.mjs http://localhost:3000 <outDir>
import { chromium } from 'playwright';
import fs from 'node:fs';
import assert from 'node:assert/strict';

const BASE = process.argv[2] ?? 'http://localhost:4173';
const OUT = process.argv[3] ?? './test-results';
fs.mkdirSync(OUT, { recursive: true });
const browser = await chromium.launch(process.env.CHROME_PATH ? { executablePath: process.env.CHROME_PATH } : {});
const VP = process.env.VP === 'desktop' ? { viewport: { width: 1280, height: 800 } } : { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true };
const ctx = await browser.newContext({ ...VP, locale: 'vi-VN', acceptDownloads: true });
const page = await ctx.newPage();
const errors = [];
page.on('pageerror', (e) => errors.push(e.message));
const results = [];
const step = async (name, fn) => {
  try { await fn(); results.push(['PASS', name]); console.log('PASS', name); }
  catch (e) { results.push(['FAIL', name, e.message]); console.log('FAIL', name, '—', e.message.split('\n')[0]); await page.screenshot({ path: `${OUT}/fail-${name.replace(/\W+/g, '_').slice(0, 60)}.png` }); }
};
// Đợi mọi request /api đang chạy xong (lệnh ghi phải tới máy chủ trước khi chuyển màn).
let pending = 0;
page.on('request', (r) => { if (r.url().includes('/api/')) pending++; });
const done = (r) => { if (r.url().includes('/api/')) pending--; };
page.on('requestfinished', done);
page.on('requestfailed', done);
const idle = async () => {
  for (let i = 0; i < 100 && pending > 0; i++) await page.waitForTimeout(50);
  await page.waitForTimeout(80);
};
const go = async (r) => { await idle(); await page.goto(`${BASE}/#${r}`); await page.waitForTimeout(250); await idle(); };
const loginAs = async (name) => {
  await idle();
  await page.evaluate(() => fetch('/api/auth/logout', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: '{}' }));
  await page.goto(`${BASE}/#/login`);
  await page.reload();
  await page.locator(`button[aria-label^="Đăng nhập nhanh: ${name}"]`).click();
  await page.waitForFunction(() => !location.hash.includes('login'));
  await idle();
};
// Ảnh JPEG 1×1 thật — tải lên máy chủ như khi chụp.
const JPG = Buffer.from('/9j/4AAQSkZJRgABAQEASABIAAD/2wBDAP//////////////////////////////////////////////////////////////////////////////////////wAALCAABAAEBAREA/8QAFAABAAAAAAAAAAAAAAAAAAAACf/EABQQAQAAAAAAAAAAAAAAAAAAAAD/2gAIAQEAAD8AKp//2Q==', 'base64');
const addPhoto = async (scope, idx = 0) => {
  const before = await scope.locator('button[aria-label^="Xem ảnh"]').count();
  await scope.locator('input[data-photo-input="library"]').nth(idx).setInputFiles({ name: 'anh.jpg', mimeType: 'image/jpeg', buffer: JPG });
  for (let i = 0; i < 100 && (await scope.locator('button[aria-label^="Xem ảnh"]').count()) <= before; i++) await page.waitForTimeout(50);
  assert.ok((await scope.locator('button[aria-label^="Xem ảnh"]').count()) > before, 'ảnh chưa tải lên');
};
const text = async () => {
  await page.waitForFunction(() => !document.querySelector('[role=status][aria-label="Đang tải"]'), null, { timeout: 15000 }).catch(() => {});
  return page.evaluate(() => document.body.innerText);
};
const sheet = () => page.locator('[role=dialog]');

await page.goto(`${BASE}/#/login`);
await page.evaluate(() => localStorage.clear());
{
  // Đặt lại dữ liệu mẫu trên máy chủ để các luồng chạy lặp lại được.
  await page.locator('button[aria-label^="Đăng nhập nhanh: Huna"]').click();
  await page.waitForFunction(() => !location.hash.includes('login'));
  const r = await page.evaluate(() => fetch('/api/admin/reset-demo', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: '{}' }).then((x) => x.status));
  assert.equal(r, 200, 'reset-demo');
}

await step('Huna: tổng đàn 400 = tổng 3 khu; 5 nhóm + 12 trâu', async () => {
  await loginAs('Huna');
  assert.match(await text(), /400\s*con/);
  await go('/herd/pens');
  assert.match(await text(), /400 con · 3 khu/);
  await go('/herd');
  const t = await text();
  for (const g of ['Bò sinh sản', 'Bò vỗ béo', 'Bê con', 'Bò xuất', 'Bò cách ly', 'Trâu']) assert.match(t, new RegExp(g));
  assert.match(t, /Trâu[\s\S]*12/);
});

await step('Bán bò có con ngừng thuốc → nút Duyệt bị khóa', async () => {
  await go('/farm/approvals/DX-1129-02');
  assert.match(await text(), /đang ngừng thuốc — không thể duyệt/);
  assert.equal(await page.locator('button', { hasText: /^Duyệt$/ }).last().isDisabled(), true);
});

await step('Huna duyệt bán 12 con bò xuất → đàn còn 388', async () => {
  await go('/farm/approvals/DX-1130-01');
  await page.locator('button', { hasText: /^Duyệt$/ }).last().click();
  await sheet().locator('button', { hasText: 'Duyệt' }).click();
  await page.waitForTimeout(300);
  await go('/herd/pens');
  assert.match(await text(), /388 con/);
});

await step('Báo chết PAA-0150 → Huna duyệt → còn 387', async () => {
  await go('/farm/approvals/BC-0150');
  await page.locator('button', { hasText: /^Duyệt$/ }).last().click();
  await sheet().locator('button', { hasText: 'Duyệt' }).click();
  await page.waitForTimeout(300);
  await go('/herd/pens');
  assert.match(await text(), /387 con/);
});

await step('Chiến xem chế độ ăn bò vỗ béo (mật rỉ, men rượu) + giao người làm', async () => {
  await loginAs('Chiến');
  await go('/feed?stage=VB');
  const t = await text();
  assert.match(t, /Mật rỉ đường/);
  assert.match(t, /Men rượu/);
  await page.locator('button', { hasText: 'Giao việc' }).click();
  assert.match(await sheet().innerText(), /BỮA SÁNG[\s\S]*BỮA CHIỀU/);
  await sheet().locator('button[aria-label="Đóng"]').click();
});

await step('Chiến cho ăn chiều Khu 1: tự gõ tên người làm khác, ảnh tuỳ chọn', async () => {
  await go('/feed/today');
  assert.match(await text(), /0\/3 khu bữa chiều/);
  await page.locator('button', { hasText: 'Ghi đã cho ăn' }).first().click();
  await sheet().locator('input[aria-label="Tên người khác"]').fill('Phong');
  await sheet().locator('button', { hasText: /^Thêm$/ }).click();
  await addPhoto(sheet());
  await sheet().locator('button', { hasText: 'LƯU ĐÃ CHO ĂN' }).click();
  await idle();
  assert.match(await text(), /1\/3 khu bữa chiều/);
  assert.match(await text(), /Người làm: A Pư, Phong/);
});

await step('Chiến chuyển 1 con vỗ béo sang Bò xuất', async () => {
  await go('/herd/animals/PAA-0300');
  await page.locator('button', { hasText: 'Chuyển nhóm' }).first().click();
  await sheet().locator('button', { hasText: 'Bò xuất' }).click();
  await sheet().locator('button', { hasText: /Chuyển 1 con/ }).click();
  await page.waitForTimeout(300);
  assert.match(await text(), /Bò xuất/);
});

await step('Chiến chọn bò đang khóa để bán → bị chặn', async () => {
  await go('/herd/sale');
  await page.locator('button', { hasText: 'Vỗ béo' }).first().click();
  await page.locator('label', { hasText: 'PAA-0200' }).locator('input').check();
  assert.match(await text(), /hệ thống chặn/);
});

await step('Chiến không vào được Thu/chi (chỉ Quang)', async () => {
  await go('/cash/new');
  assert.match(await text(), /Bạn chưa được cấp quyền/);
});

await step('Thú y đánh giá đàn sáng Khu 2: chấm nhóm + gắn thẻ tai + ảnh', async () => {
  await loginAs('Thú y');
  await go('/vet/round?khu=K2');
  const save = page.locator('button', { hasText: /CHẤM ĐỦ|CẦN ÍT NHẤT|LƯU ĐÁNH GIÁ/ });
  assert.equal(await save.isDisabled(), true);
  const tot = page.locator('button', { hasText: /^Tốt$/ });
  await tot.nth(0).click();
  await page.locator('button', { hasText: /^Theo dõi$/ }).nth(1).click();
  await page.fill('input[placeholder="Thẻ tai"]', '0200');
  await page.fill('input[placeholder^="Vấn đề"]', 'Còn què nhẹ');
  await page.locator('button[aria-label="Thêm con"]').click();
  await addPhoto(page, 0);
  await page.locator('button', { hasText: /LƯU ĐÁNH GIÁ KHU 2/ }).click();
  await page.waitForTimeout(300);
  await go('/vet');
  assert.match(await text(), /2\/3/);
});

await step('Tùng kiểm tra vùng: ghi tình hình + nhân công (ảnh không bắt buộc)', async () => {
  await loginAs('Tùng');
  await go('/crop/inspect?plot=T2');
  await page.fill('textarea', 'Cỏ tái sinh đều sau cắt');
  await addPhoto(page, 0);
  await page.locator('button[aria-label="Tăng Số nhân công"]').click();
  await page.locator('button[aria-label="Tăng Số nhân công"]').click();
  const save = page.locator('button', { hasText: 'LƯU KIỂM TRA' });
  assert.equal(await save.isDisabled(), false);
  await save.click();
  await page.waitForTimeout(300);
  assert.match(await text(), /Đã lưu kiểm tra lô T2/);
});

await step('Tùng: thu hoạch cân 2 xe → phiếu thành phẩm (chia cho ăn luôn) → chuyển kho ảo đi nhập kho', async () => {
  await go('/crop/harvest?plot=T1');
  assert.match(await text(), /Còn 1\.200\s*kg/);
  await page.locator('button', { hasText: 'THU HOẠCH & CÂN' }).click();
  const sh = sheet();
  await sh.getByLabel('Khối lượng lần cân').fill('600');
  await sh.locator('button', { hasText: 'Thêm lần cân' }).click();
  await sh.getByLabel('Khối lượng lần cân').fill('400');
  await sh.getByLabel('Cho ăn luôn').fill('300');
  await sh.locator('button', { hasText: 'LẬP PHIẾU THÀNH PHẨM' }).click();
  await idle();
  const t = await text();
  assert.match(t, /Phiếu thành phẩm TP-/);
  assert.match(t, /1\.000\s*kg/);
  assert.match(t, /Cho ăn luôn[\s\S]*300\s*kg/);
  await go('/crop/harvest?plot=T1');
  assert.match(await text(), /Còn 1\.900\s*kg/);
  await page.locator('button', { hasText: 'Chuyển kho ảo' }).click();
  await sheet().locator('button', { hasText: 'Nhập kho thức ăn' }).click();
  await sheet().locator('button', { hasText: 'LƯU CHUYỂN' }).click();
  await idle();
  assert.doesNotMatch(await text(), /trong kho ảo của lô/);
});

await step('Tùng: lô có vấn đề hiện ở chi tiết lô; kế hoạch thu hoạch & năng suất mùa vụ có số liệu', async () => {
  await go('/crop/plots/D1');
  assert.match(await text(), /Sâu bệnh/);
  await go('/crop/plan');
  const t = await text();
  assert.match(t, /Đàn cần cỏ tươi/);
  assert.match(t, /Kho ủ chua đủ/);
  await go('/crop/yield');
  assert.match(await text(), /D3[\s\S]*Ngô ủ chua/);
});

await step('Tuấn: 4 kho, kho thú y có lô & hạn dùng → nhập thêm thuốc từ danh sách gợi ý', async () => {
  await loginAs('Tuấn');
  const t = await text();
  for (const k of ['Kho thức ăn', 'Kho vật dụng máy móc', 'Kho nông nghiệp', 'Kho thú y']) assert.match(t, new RegExp(k));
  await go('/warehouse/TY');
  assert.match(await text(), /Oxytetracycline LA/);
  await page.locator('button:visible', { hasText: 'Thêm thuốc' }).first().click();
  await sheet().locator('button', { hasText: 'Ivermectin 1% (tẩy KST)' }).click();
  await sheet().locator('input[placeholder="vd AF2612"]').fill('IV2611');
  await addPhoto(sheet());
  await sheet().locator('button', { hasText: 'NHẬP KHO' }).click();
  await idle();
  assert.match(await text(), /Đã nhập .*Ivermectin 1%/);
  await go('/warehouse/lots');
  assert.match(await text(), /IV2611/);
});

await step('Tuấn xuất kho nông nghiệp: chọn người nhận → tạo thẻ mượn (không cần ảnh)', async () => {
  await go('/warehouse/txn/new?type=xuat&wh=NN');
  await page.locator('button', { hasText: 'Cuốc' }).first().click();
  await page.locator('button', { hasText: /^A Pư$/ }).click();
  await page.locator('button', { hasText: 'LƯU PHIẾU XUẤT' }).click();
  await page.waitForTimeout(300);
  await go('/warehouse/loans');
  assert.match(await text(), /Cuốc[\s\S]*A Pư/);
});

await step('Xăng dầu: đo que 35,6 cm = 420 L, sổ 442 L → chênh −22 L', async () => {
  await go('/warehouse/fuel');
  const t = await text();
  assert.match(t, /442 L/);
  assert.match(t, /420 L/);
  await page.locator('button', { hasText: 'Đo mức' }).last().click();
  assert.match(await sheet().innerText(), /−22 L/);
  await addPhoto(sheet());
  await sheet().locator('button', { hasText: /^LƯU$/ }).click();
  await page.waitForTimeout(300);
  assert.match(await text(), /Tồn sổ sách\s*420 L/);
});

await step('Xăng dầu: xuất 100 L cho máy cày, người nhận Hùng', async () => {
  await page.locator('button', { hasText: /^Xuất$/ }).last().click();
  await sheet().locator('button', { hasText: 'Máy cày MC-01' }).click();
  await sheet().locator('button', { hasText: /^Hùng$/ }).click();
  await addPhoto(sheet());
  await sheet().locator('button', { hasText: /^LƯU$/ }).click();
  await page.waitForTimeout(300);
  assert.match(await text(), /Tồn sổ sách\s*320 L/);
  assert.match(await text(), /Xuất 100 L Dầu DO/);
});

await step('Tuấn không vào được Thu/chi', async () => {
  await go('/cash/book');
  assert.match(await text(), /Bạn chưa được cấp quyền/);
});

await step('Quang (kế toán) ghi phiếu chi kèm hoá đơn → ghi sổ ngay', async () => {
  await loginAs('Quang');
  await go('/cash/new');
  await page.fill('#amount', '2600000');
  await page.fill('textarea', 'Mua thuốc tẩy giun cho bò');
  await addPhoto(page, 0);
  await page.locator('button', { hasText: 'LƯU PHIẾU' }).click();
  await page.waitForTimeout(300);
  assert.match(await text(), /Đã lưu ✓/);
});

await step('Quang xuất Excel sổ thu chi (file thật, 2 sheet)', async () => {
  await go('/reports/view/so_thu_chi');
  await page.locator('button', { hasText: 'Excel' }).first().click();
  const [dl] = await Promise.all([page.waitForEvent('download'), page.locator('button', { hasText: 'Tải về Excel' }).click()]);
  const p = `${OUT}/${dl.suggestedFilename()}`;
  await dl.saveAs(p);
  const x = fs.readFileSync(p, 'utf8');
  assert.match(x, /Worksheet ss:Name="Tổng hợp"/);
  assert.match(x, /Worksheet ss:Name="Dữ liệu"/);
});

await step('A Pư: thấy chế độ ăn & cho ăn, không thấy Kho/Thu chi', async () => {
  await loginAs('A Pư');
  await go('/modules');
  const t = await text();
  assert.match(t, /Bò & thức ăn/);
  assert.doesNotMatch(t, /\nKho\n/);
  await go('/cash/book');
  assert.match(await text(), /chưa được cấp quyền/);
});

await step('Huna toàn quyền; Như (IT) vào phân quyền', async () => {
  await loginAs('Huna');
  for (const r of ['/cash/new', '/vet/round', '/crop/harvest', '/warehouse/fuel', '/admin/users/u-chien/perms']) { await go(r); assert.doesNotMatch(await text(), /Bạn chưa được cấp quyền/, r); }
  await loginAs('Như');
  await go('/');
  assert.match(await text(), /Tài khoản & phân quyền/);
});

await step('2 máy cùng lúc: Tuấn xuất rơm cho Chiến → máy Chiến tự hiện phiếu chờ xác nhận', async () => {
  const ctx2 = await browser.newContext({ ...VP, locale: 'vi-VN' });
  const p2 = await ctx2.newPage();
  p2.on('pageerror', (e) => errors.push(`[máy 2] ${e.message}`));
  await p2.goto(`${BASE}/#/login`);
  await p2.locator('button[aria-label^="Đăng nhập nhanh: Chiến"]').click();
  await p2.waitForFunction(() => !location.hash.includes('login'));
  await p2.goto(`${BASE}/#/notifications`);
  await p2.waitForTimeout(600);
  assert.doesNotMatch(await p2.evaluate(() => document.body.innerText), /Phiếu xuất 7 cuộn/);
  // Máy 1: Tuấn lập phiếu qua giao diện
  await loginAs('Tuấn');
  await go('/warehouse/txn/new?type=xuat&wh=TA&item=TA-ROM');
  const qty = page.locator('input[inputmode="decimal"], input[inputmode="numeric"]').first();
  await qty.fill('7');
  await qty.blur();
  await addPhoto(page, 0);
  await page.locator('button', { hasText: 'LƯU PHIẾU XUẤT' }).click();
  await page.waitForFunction(() => /#\/warehouse\/txn\/PX-/.test(location.hash), null, { timeout: 10000 });
  // Máy 2: quay lại app (focus) → tự tải dữ liệu mới, không cần F5
  await p2.evaluate(() => window.dispatchEvent(new Event('focus')));
  await p2.waitForFunction(() => /Phiếu xuất 7 cuộn/.test(document.body.innerText), null, { timeout: 10000 });
  await ctx2.close();
});

await step('A Pư vào ca → ra ca trên trang chủ (giờ thật, lưu máy chủ)', async () => {
  await loginAs('A Pư');
  await go('/');
  await page.locator('button:visible', { hasText: /^Vào ca$/ }).click();
  await page.waitForFunction(() => /Đang trong ca/.test(document.body.innerText), null, { timeout: 8000 });
  await page.locator('button:visible', { hasText: /^Ra ca$/ }).click();
  await page.waitForFunction(() => /Đã xong ca/.test(document.body.innerText), null, { timeout: 8000 });
  await page.reload();
  await page.waitForFunction(() => /Đã xong ca/.test(document.body.innerText), null, { timeout: 8000 });
});

await step('Thú y ghi ca bệnh dùng thuốc trong kho → kho tự trừ; xem ảnh toàn màn hình', async () => {
  await loginAs('Thú y');
  await go('/vet/case/new?a=0052');
  await page.locator('button', { hasText: /^Sốt$/ }).first().click();
  await page.locator('input[placeholder="vd Tiêu chảy"]').fill('Sốt nhẹ');
  const sel = page.locator('select').first();
  const opt = await sel.locator('option', { hasText: 'Analgin (hạ sốt) — kho còn' }).getAttribute('value');
  await sel.selectOption(opt);
  assert.match(await text(), /Lấy từ kho thú y/);
  await addPhoto(page, 0);
  await page.locator('button', { hasText: 'LƯU CA BỆNH' }).click();
  await page.waitForFunction(() => /#\/vet\/cases\/BA-/.test(location.hash), null, { timeout: 10000 });
  assert.match(await text(), /lấy kho 1/);
  await page.locator('button[aria-label^="Xem ảnh"]').first().click();
  const lb = page.locator('[role=dialog][aria-label="Xem ảnh"]');
  await lb.waitFor();
  assert.equal(await lb.locator('img').count() > 0, true);
  await page.keyboard.press('Escape');
  await lb.waitFor({ state: 'detached' });
  assert.match(page.url(), /vet\/cases\/BA-/);
  await go('/warehouse/TY');
  assert.match(await text(), /Analgin/);
});

await step('Quét: nhập tay số thẻ mở hồ sơ con bò; trang in tem QR có mã', async () => {
  await loginAs('Chiến');
  await go('/scan');
  await page.locator('button', { hasText: 'Nhập tay số thẻ' }).click();
  await page.locator('input[aria-label="Số thẻ tai hoặc mã"]').fill('380');
  await page.locator('button[type=submit]', { hasText: 'Mở' }).click();
  await page.waitForFunction(() => /PAA-0380/.test(document.body.innerText) && /Đang khóa xuất bán/.test(document.body.innerText));
  await go('/herd/qr');
  await page.waitForFunction(() => document.querySelectorAll('#print-area svg').length === 3, null, { timeout: 8000 });
  assert.match(await text(), /Khu 1[\s\S]*Khu 2[\s\S]*Khu 3/);
});

await step('Kiểm kê: “Khớp sổ sách” rõ ràng; nhập số đếm (không tự khớp khi bấm +/−), gửi một phần', async () => {
  await loginAs('Tuấn');
  await go('/warehouse/count?wh=TA');
  const cards = page.locator('main .space-y-2\\.5 > div');
  await cards.nth(0).locator('button', { hasText: 'Khớp sổ sách' }).click();
  await cards.nth(1).locator('button', { hasText: 'Nhập số đếm' }).click();
  const inp = cards.nth(1).locator('input[inputmode="decimal"]');
  assert.equal(await inp.inputValue(), '', 'ô số đếm để trống, không tự lấy số sổ sách');
  await inp.fill('1');
  assert.match(await cards.nth(1).innerText(), /Thiếu −/);
  assert.match(await text(), /GỬI BIÊN BẢN · 2\//);
  await page.locator('button', { hasText: /GỬI BIÊN BẢN/ }).click();
  await sheet().locator('button', { hasText: 'Gửi phần đã kiểm' }).click();
  await page.waitForFunction(() => location.hash.includes('/warehouse/report'), null, { timeout: 10000 });
});

await step('Tuấn sửa bồn dầu: thêm bồn 2 + bảng barem → màn đo que có 2 bồn', async () => {
  await go('/warehouse/tanks');
  await page.locator('button', { hasText: 'Thêm bồn' }).click();
  await page.locator('button', { hasText: /^Lưu$/ }).click();
  await idle();
  await go('/warehouse/fuel');
  await page.locator('button', { hasText: 'Đo mức' }).last().click();
  assert.match(await sheet().innerText(), /Que đo · Bồn tổng[\s\S]*Que đo · Bồn 2/);
  await page.keyboard.press('Escape');
});

await step('Như (IT) sửa tài khoản: đổi tên + ảnh đại diện; Danh mục sửa diện tích trại 30 ha', async () => {
  await loginAs('Như');
  await go('/admin/users/u-chien/perms');
  await page.locator('button', { hasText: 'Sửa thông tin' }).click();
  await sheet().locator('input[data-photo-input="avatar"]').setInputFiles({ name: 'a.jpg', mimeType: 'image/jpeg', buffer: JPG });
  await sheet().locator('img').first().waitFor();
  const nameInput = sheet().locator('input:not([type=file])').first();
  await nameInput.fill('Chiến Bò');
  await sheet().locator('button', { hasText: 'LƯU' }).click();
  await idle();
  assert.match(await text(), /Chiến Bò/);
  await go('/admin/catalog?tab=farm');
  assert.match(await page.locator('input[aria-label="Tổng diện tích"]').inputValue(), /^30$/);
  await go('/admin/catalog?tab=rates');
  const usd = page.locator('input[aria-label="Tỉ giá USD"]');
  await usd.fill('22000');
  await page.locator('button', { hasText: /^Lưu$/ }).click();
  await idle();
  await page.reload();
  await idle();
  assert.equal(await page.locator('input[aria-label="Tỉ giá USD"]').inputValue(), '22000');
});

await step('Giao việc: A Pư báo xong kèm trả lời → Huna thấy câu trả lời; nút Đã xem báo cáo', async () => {
  await loginAs('A Pư');
  await go('/work/tasks');
  await page.locator('button', { hasText: 'Báo xong' }).first().click();
  await sheet().locator('textarea').fill('Xong rồi, còn thiếu 1 bao muối');
  await sheet().locator('button', { hasText: 'GỬI BÁO XONG' }).click();
  await idle();
  await loginAs('Huna');
  await go('/work/tasks');
  await page.locator('[role=tab]', { hasText: 'Xong' }).click();
  assert.match(await text(), /Xong rồi, còn thiếu 1 bao muối/);
  await go('/work');
  const btn = page.locator('button', { hasText: 'Đánh dấu đã xem' }).first();
  await btn.click();
  await idle();
  assert.ok(await page.locator('button[aria-pressed="true"]', { hasText: 'Đã xem' }).count() >= 1);
});

await step('Chiến sửa chế độ ăn: Enter thêm bước mới, lưu xong mở lại vẫn còn', async () => {
  await loginAs('Chiến');
  await go('/feed/rations/edit?stage=VB');
  const ta = page.locator('textarea').first();
  await ta.click();
  await ta.evaluate((el) => { el.selectionStart = el.selectionEnd = el.value.length; });
  await page.keyboard.press('Enter');
  await page.keyboard.type('Kiểm tra máng nước cuối ngày');
  assert.match(await ta.inputValue(), /\nKiểm tra máng nước cuối ngày$/);
  await page.locator('button', { hasText: /^Lưu$/ }).click();
  await idle();
  await go('/feed?stage=VB');
  assert.match(await text(), /Kiểm tra máng nước cuối ngày/);
});

await step('Chiến trộn mẻ TMR 500 kg → tự trừ kho thức ăn, có phiếu trộn', async () => {
  await loginAs('Chiến');
  await go('/feed/mix/new?recipe=TMR-VB');
  await page.getByLabel('Cân thực tế Cám hỗn hợp').fill('140');
  await page.locator('button', { hasText: /^LƯU MẺ/ }).click();
  await idle();
  const t = await text();
  assert.match(t, /Phiếu xuất kho/);
  assert.match(t, /Cám hỗn hợp[\s\S]*140\s*kg/);
});

await step('Chiến: menu chia bộ phận; giao lại mảng cho ăn cho Tùng; kiểm tra kết quả của A Pư', async () => {
  await go('/modules');
  await page.locator('a:visible', { hasText: 'Bò & thức ăn' }).first().click();
  await idle();
  assert.match(await text(), /Mảng việc[\s\S]*Phối trộn thức ăn/);
  await go('/work/delegation');
  await page.locator('button', { hasText: 'Giao lại' }).first().click();
  await sheet().locator('button', { hasText: /^Tùng$/ }).click();
  await sheet().locator('button', { hasText: 'GIAO LẠI' }).click();
  await idle();
  assert.match(await text(), /Tùng đến/);
  await go('/work/team');
  assert.match(await text(), /A Pư/);
  await page.locator('button', { hasText: /^Đạt$/ }).first().click();
  await sheet().locator('button', { hasText: 'XÁC NHẬN ĐẠT' }).click();
  await idle();
});

await step('Tùng gửi đề xuất mua hàng mới → Quang duyệt, ghi đã mua kèm phiếu chi', async () => {
  await loginAs('Tùng');
  await go('/purchase/new');
  await page.getByLabel('Tên hàng').first().fill('Bạt phủ hố ủ');
  await page.locator('button', { hasText: /^Thêm$/ }).click();
  await page.locator('button', { hasText: 'GỬI KẾ TOÁN' }).click();
  await idle();
  assert.match(await text(), /Bạt phủ hố ủ/);
  const url = page.url();
  await loginAs('Quang');
  await page.goto(url);
  await idle();
  await page.locator('button', { hasText: 'Duyệt mua' }).click();
  await sheet().locator('button', { hasText: 'Duyệt mua' }).click();
  await idle();
  await page.locator('button', { hasText: 'ĐÃ MUA' }).click();
  await sheet().getByLabel('Số tiền thực chi').fill('250000');
  await sheet().locator('button', { hasText: /^LƯU$/ }).click();
  await idle();
  assert.match(await text(), /Đã mua · 250\.000 ₭/);
});

await step('Sổ mua bán bò: mua có ảnh + người đi mua (mã con tự tăng) → bán con đó, hiện lãi', async () => {
  await loginAs('Huna');
  await go('/admin/trades');
  await page.locator('[data-testid=trade-chart] svg').first().waitFor();
  await page.locator('[role=tab]', { hasText: 'Tiền' }).click();
  await page.locator('[data-testid=trade-chart] svg').first().waitFor();
  await page.locator('[data-testid=toggle-chart]').click();
  assert.equal(await page.locator('[data-testid=trade-chart]').count(), 0, 'ẩn được biểu đồ');
  await page.locator('[data-testid=toggle-chart]').click();
  await page.locator('[data-testid=trade-chart] svg').first().waitFor();
  await page.getByLabel('Khoảng ngày').selectOption('month');
  await page.locator('[data-testid=trade-summary]').waitFor();
  await page.getByLabel('Khoảng ngày').selectOption('all');
  await page.locator('button', { hasText: 'Mua vào' }).first().click();
  // Đơn hàng 2 con, mua cân: tiền tự = cân × giá/kg; mỗi con bắt buộc ảnh
  await sheet().getByLabel('Tên chủ bò').fill('Anh Flow Test');
  await sheet().getByLabel('CCCD').fill('012345678901');
  await sheet().getByLabel('Người đi').selectOption({ index: 2 });
  await sheet().getByLabel('Loại con 1', { exact: true }).selectOption('Bò Wagyu');
  await sheet().getByRole('tab', { name: 'Cái' }).first().click();
  // giới tính con 2 bắt buộc — chọn sau khi thêm con
  await sheet().getByLabel('Cân con 1').fill('300');
  await sheet().getByLabel('Giá mỗi kg con 1').fill('66666');
  assert.equal(await sheet().locator('button', { hasText: /^LƯU \(/ }).isDisabled(), true, 'chưa có ảnh thì không lưu được');
  await addPhoto(sheet(), 1); // ô 0 là ảnh người bán
  await sheet().locator('button', { hasText: 'Thêm con bò' }).click();
  await sheet().getByRole('tab', { name: 'Đực' }).nth(1).click();
  await sheet().getByLabel('Cân con 2').fill('400');
  await addPhoto(sheet(), 2);
  assert.match(await sheet().locator('[data-testid=seller-count]').innerText(), /Mua 2 con/, 'tự đếm số con');
  assert.match(await sheet().locator('[data-testid=order-total]').innerText(), /46\.666\.200[\s\S]*2 con · 1 đực · 1 cái/);
  assert.equal(await sheet().locator('button', { hasText: /^LƯU \(/ }).isEnabled(), true);
  // Sheet dài trên điện thoại: playwright cuộn trang nền làm nút "trôi" giữa các lần thử → bấm thẳng.
  await sheet().locator('button', { hasText: /^LƯU \(/ }).click({ force: true });
  await idle();
  await page.locator('button', { hasText: 'Đơn hàng' }).click();
  assert.match(await page.locator('[data-testid=order-card]').first().innerText(), /Anh Flow Test[\s\S]*2 con · 1 đực · 1 cái/);
  await page.locator('[data-testid=order-card]').first().click();
  assert.match(await sheet().locator('[data-testid=order-detail]').innerText(), /Mua cân[\s\S]*012345678901[\s\S]*Bò Wagyu · Cái[\s\S]*Bò Wagyu · Đực/, 'chi tiết đơn');
  await sheet().getByLabel('Đóng').click();
  await page.locator('button', { hasText: /^Nuôi \(/ }).click();
  await page.locator('[data-testid=feed-board]').waitFor();
  const tag = /#(\d+)/.exec(await page.locator('[data-testid=feed-row]', { hasText: 'Bò Wagyu' }).first().innerText())?.[1];
  assert.ok(tag, 'con 300 kg (< 350) vào tab Nuôi');
  const wBtn = page.locator('[data-testid=feed-row]', { hasText: `#${tag}` }).getByRole('button', { name: 'Cân lại' });
  await wBtn.dispatchEvent('click'); // thanh điều hướng dưới đáy che hàng cuối khi playwright cuộn sát mép
  await sheet().getByLabel('Cân hiện tại').fill('320');
  await sheet().locator('button', { hasText: /^LƯU$/ }).click();
  await idle();
  assert.match(await page.locator('[data-testid=feed-row]', { hasText: `#${tag}` }).innerText(), /\+20 kg/);
  await page.locator('button', { hasText: 'Sổ ghi' }).click();
  await page.locator('button', { hasText: 'Bán ra' }).first().click();
  await sheet().locator('[data-testid=pick-lot]', { hasText: `#${tag} ·` }).click();
  await sheet().getByRole('tab', { name: 'Bán cap' }).click();
  await sheet().getByLabel('Số tiền', { exact: true }).fill('26000000');
  assert.match(await sheet().locator('[data-testid=profit-preview]').innerText(), /lãi \+6\.000\.200/);
  await sheet().locator('button', { hasText: '+ Thêm chi phí' }).click();
  await sheet().getByLabel('Loại chi phí 1').selectOption('Xăng dầu');
  await sheet().getByLabel('Tiền chi phí 1').fill('500000');
  assert.match(await sheet().locator('[data-testid=profit-preview]').innerText(), /lãi \+5\.500\.200/, 'lãi trừ chi phí');
  await sheet().locator('button', { hasText: /^LƯU$/ }).click();
  await idle();
  await page.locator('button', { hasText: /^Lãi lỗ$/ }).click();
  assert.match(await page.locator('[data-testid=lot-row]', { hasText: new RegExp(`^#${tag}(?!\\d)`) }).innerText(), /\+5\.500\.200/);
  assert.match(await page.locator("[data-testid=lot-row]", { hasText: new RegExp(`^#${tag}(?!\\d)`) }).innerText(), /Bò Wagyu\s+Cái/, "có giới tính");
  // Xoá dòng nhập sai ngay trên bảng
  await page.locator('button', { hasText: 'Sổ ghi' }).click();
  const n = await page.locator('[data-testid=trade-row]').count();
  await page.locator('[data-testid=trade-row]').last().locator('button[aria-label^="Xoá dòng"]').click();
  await sheet().locator('button', { hasText: /^Xoá$/ }).click();
  await idle();
  assert.equal(await page.locator('[data-testid=trade-row]').count(), n - 1);
});

await step('Không có lỗi JavaScript trong suốt các luồng', async () => {
  assert.deepEqual(errors, []);
});

await browser.close();
fs.writeFileSync(`${OUT}/flows.json`, JSON.stringify(results, null, 1));
const fail = results.filter((r) => r[0] === 'FAIL').length;
console.log(`\n${results.length - fail}/${results.length} passed`);
process.exit(fail ? 1 : 0);
