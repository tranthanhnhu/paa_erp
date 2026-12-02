// Kiểm tra nút quay lại (góc trên trái) về đúng trang cha: node tests/back-nav.mjs (VP=desktop cho PC)
import { chromium } from 'playwright';
const b = await chromium.launch({ executablePath: process.env.CHROME_PATH });
const vp = process.env.VP === 'desktop' ? { width: 1280, height: 800 } : { width: 428, height: 926 };
const p = await (await b.newContext({ viewport: vp })).newPage();
await p.request.post('http://localhost:3000/api/auth/demo', { data: { userId: 'u-huna' } });
const cases = [['/warehouse/MM', '/warehouse'], ['/herd/intake', '/d/bo'], ['/crop/harvest', '/d/trong_trot'], ['/work', '/d/cong_viec'], ['/d/kho', '/modules'], ['/work/tasks/new', '/work/tasks'], ['/feed/mix/new', '/feed/mix'], ['/purchase', '/d/tai_chinh'], ['/cash/new', '/cash/book'], ['/admin/catalog', '/d/quan_tri']];
let bad = 0;
for (const [from, to] of cases) {
  await p.goto('http://localhost:3000/#/'); await p.waitForTimeout(300);
  await p.goto('http://localhost:3000/#' + from); await p.waitForTimeout(700);
  const btn = p.locator('button[aria-label="Quay lại"]').filter({ visible: true }).first();
  if (!(await btn.count())) { console.log('NO BACK', from); bad++; continue; }
  await btn.click(); await p.waitForTimeout(500);
  const got = new URL(p.url()).hash.slice(1);
  if (got !== to) { bad++; console.log('✗', from, '→', got, 'expected', to); }
}
// mặt hàng → kho của nó
const item = await p.request.get('http://localhost:3000/api/bootstrap').then((r) => r.json()).then((j) => (j.items ?? j.data?.items ?? []).find((i) => i.wh === 'MM'));
if (item) { await p.goto(`http://localhost:3000/#/warehouse/item/${item.id}`); await p.waitForTimeout(700); await p.locator('button[aria-label="Quay lại"]').filter({ visible: true }).first().click(); await p.waitForTimeout(400); const got = new URL(p.url()).hash.slice(1); if (got !== '/warehouse/MM') { bad++; console.log('✗ item →', got); } } else console.log('no item found');
console.log(bad ? `${bad} sai` : 'tất cả đúng');
await b.close();
