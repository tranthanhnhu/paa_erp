// Smoke test: crawl every route as each demo user, on mobile (390×844) and desktop (1280×800).
// Checks: JS errors, console errors, horizontal overflow, tiny tap targets. Saves screenshots.
// Usage: node tests/smoke.mjs <baseUrl> <outDir>
import { chromium } from 'playwright';
import fs from 'node:fs';

const BASE = process.argv[2] ?? 'http://localhost:4173';
const OUT = process.argv[3] ?? './test-results';
fs.mkdirSync(OUT, { recursive: true });

const ROUTES = [
  '/', '/todo', '/notifications', '/me', '/modules', '/hub/herd', '/d/bo', '/d/trong_trot', '/d/tai_chinh', '/d/cong_viec', '/d/dieu_hanh',
  '/farm', '/farm/norms', '/farm/approvals', '/farm/approvals/DX-1130-01', '/farm/approvals/DX-1129-02', '/farm/approvals/BC-0150', '/farm/approvals/MH-1129-01', '/farm/alerts',
  '/herd', '/herd/pens', '/herd/pens/K2', '/herd/animals', '/herd/animals/PAA-0380', '/herd/intake', '/herd/movement', '/herd/death', '/herd/sale', '/herd/qr', '/scan',
  '/vet', '/vet/round', '/vet/schedule', '/vet/cases', '/vet/case/new', '/vet/cases/BA-1124', '/vet/withdrawal',
  '/feed', '/feed/today',
  '/crop', '/crop/plots/T1', '/crop/inspect', '/crop/harvest', '/crop/fert', '/crop/plots/D3', '/crop/plan', '/crop/yield', '/crop/slip/TP-1130-01', '/feed/mix', '/feed/mix/new', '/feed/mix/MT-1130-01', '/feed/mix/recipes', '/purchase', '/purchase/new', '/purchase/MH-1129-01', '/purchase/MH-1126-01',
  '/warehouse', '/warehouse/TA', '/warehouse/MM', '/warehouse/NN', '/warehouse/TY', '/warehouse/item/TA-CAM', '/warehouse/txns', '/warehouse/txn/new?type=xuat', '/warehouse/txn/PX-TA-1130-01', '/warehouse/fuel', '/warehouse/count', '/warehouse/report', '/warehouse/lots', '/warehouse/loans', '/warehouse/purchase', '/warehouse/purchase/new', '/warehouse/qr', '/warehouse/lots', '/warehouse/tanks', '/warehouse/items', '/feed/rations/edit',
  '/accounting', '/accounting/attendance', '/accounting/assets', '/accounting/shared', '/accounting/costing', '/cash/new', '/cash/book',
  '/work', '/work/new', '/work/BC-1130-tuan', '/work/tasks', '/work/issues', '/work/routines', '/work/routines?tab=all', '/work/team', '/work/delegation', '/work/tasks/new',
  '/reports', '/reports/library', '/reports/view/so_thu_chi', '/reports/view/kiem_ke_dau',
  '/admin', '/admin/users/u-chien/perms', '/admin/catalog', '/admin/catalog?tab=tanks', '/admin/catalog?tab=rations', '/admin/catalog?tab=items',
];

const USERS = (process.env.USERS ?? 'huna,chien,tuan,quang,tung,thuy,apu,nhu').split(',');
const ALL_VP = { mobile: { width: 390, height: 844, isMobile: true, hasTouch: true, deviceScaleFactor: 2 }, desktop: { width: 1280, height: 800 } };
const VIEWPORTS = Object.fromEntries(Object.entries(ALL_VP).filter(([k]) => (process.env.VPS ?? 'mobile,desktop').split(',').includes(k)));
const SHOT = new Set((process.env.SHOT ?? '/,/herd/pens,/feed,/feed/today,/vet/round,/crop/harvest,/warehouse,/warehouse/fuel,/warehouse/TY').split(','));

const NAMES = { huna: 'Huna', chien: 'Chiến', tuan: 'Tuấn', quang: 'Quang', tung: 'Tùng', thuy: 'Thú y', apu: 'A Pư', nhu: 'Như' };
const issues = [];
const browser = await chromium.launch(process.env.CHROME_PATH ? { executablePath: process.env.CHROME_PATH } : {});
for (const [vpName, vp] of Object.entries(VIEWPORTS)) {
  for (const user of USERS) {
    const ctx = await browser.newContext({ viewport: { width: vp.width, height: vp.height }, isMobile: vp.isMobile, hasTouch: vp.hasTouch, deviceScaleFactor: vp.deviceScaleFactor ?? 1, locale: 'vi-VN' });
    const page = await ctx.newPage();
    let current = '';
    page.on('pageerror', (e) => issues.push({ vp: vpName, user, route: current, kind: 'pageerror', msg: e.message }));
    page.on('console', (m) => { if (m.type() === 'error') issues.push({ vp: vpName, user, route: current, kind: 'console', msg: m.text().slice(0, 300) }); });
    await page.goto(`${BASE}/#/login`);
    await page.evaluate(() => localStorage.clear());
    await page.goto(`${BASE}/#/login`);
    await page.waitForSelector('text=Đăng nhập nhanh');
    // show all demo avatars then click the user
    const more = page.locator('button', { hasText: 'tài khoản khác' });
    if (await more.count()) await more.click();
    await page.locator(`button[aria-label^="Đăng nhập nhanh: ${NAMES[user]}"]`).click();
    await page.waitForTimeout(400);
    for (const r of ROUTES) {
      current = r;
      await page.goto(`${BASE}/#${r}`);
      await page.waitForLoadState('networkidle').catch(() => {});
      await page.waitForTimeout(r === '/' ? 600 : 250);
      const m = await page.evaluate(() => {
        const vw = document.documentElement.clientWidth;
        const sw = document.documentElement.scrollWidth;
        const noAccess = !!document.body.innerText.match(/Bạn chưa được cấp quyền/);
        const notFound = !!document.body.innerText.match(/Không tìm thấy trang|không tồn tại/);
        // offending wide elements
        const wide = [];
        if (sw > vw + 1) {
          for (const el of document.querySelectorAll('body *')) {
            const rc = el.getBoundingClientRect();
            if (rc.right > vw + 1 && rc.width > 0 && getComputedStyle(el).position !== 'fixed') {
              let p = el.parentElement, clipped = false;
              while (p) { const o = getComputedStyle(p).overflowX; if (o === 'auto' || o === 'scroll' || o === 'hidden') { clipped = true; break; } p = p.parentElement; }
              if (!clipped) wide.push(`${el.tagName.toLowerCase()}.${String(el.className).slice(0, 60)} → ${Math.round(rc.right)}`);
            }
            if (wide.length > 3) break;
          }
        }
        // small tap targets (visible buttons/links)
        const small = [];
        for (const el of document.querySelectorAll('main button, main a, header button, header a, nav a, nav button')) {
          const rc = el.getBoundingClientRect();
          if (!rc.width || !rc.height) continue;
          const st = getComputedStyle(el);
          if (st.visibility === 'hidden' || st.display === 'none') continue;
          if ((rc.height < 40 || rc.width < 40) && (el.textContent ?? '').trim().length < 3 && !el.closest('table')) small.push(`${el.tagName.toLowerCase()}[${el.getAttribute('aria-label') ?? (el.textContent ?? '').trim()}] ${Math.round(rc.width)}×${Math.round(rc.height)}`);
        }
        const cut = [];
        for (const sp of document.querySelectorAll('button .truncate, button.truncate, [role=tab]')) {
          if (sp.scrollWidth > sp.clientWidth + 1 && sp.getBoundingClientRect().width > 0) cut.push(sp.textContent);
        }
        return { vw, sw, wide, noAccess, notFound, small: small.slice(0, 4), title: document.title, cut: cut.slice(0, 4) };
      });
      if (m.sw > m.vw + 1 && m.wide.length) issues.push({ vp: vpName, user, route: r, kind: 'overflow', msg: `${m.sw}>${m.vw} ${m.wide.join(' | ')}` });
      if (m.notFound) issues.push({ vp: vpName, user, route: r, kind: 'notfound', msg: m.title });
      if (m.cut.length) issues.push({ vp: vpName, user, route: r, kind: 'truncated', msg: m.cut.join(' | ') });
      if (m.small.length) issues.push({ vp: vpName, user, route: r, kind: 'small-target', msg: m.small.join(', ') });
      if (SHOT.has(r) && (user === 'huna' || r === '/')) await page.screenshot({ path: `${OUT}/${vpName}-${user}-${r.replace(/[/?=&]/g, '_') || 'home'}.png`, fullPage: false });
      if (r === '/' ) issues.push({ vp: vpName, user, route: r, kind: 'info', msg: `home title=${m.title}` });
      if (m.noAccess) issues.push({ vp: vpName, user, route: r, kind: 'noaccess', msg: '' });
    }
    await ctx.close();
  }
}
await browser.close();
fs.writeFileSync(`${OUT}/issues.json`, JSON.stringify(issues, null, 1));
const by = (k) => issues.filter((i) => i.kind === k);
console.log('pageerror', by('pageerror').length, 'console', by('console').length, 'overflow', by('overflow').length, 'notfound', by('notfound').length, 'small', by('small-target').length, 'truncated', by('truncated').length, 'noaccess', by('noaccess').length);
for (const k of ['pageerror', 'console', 'overflow', 'notfound', 'truncated']) {
  const seen = new Set();
  for (const i of by(k)) { const key = `${i.vp} ${i.route} ${i.msg}`.slice(0, 220); if (seen.has(key)) continue; seen.add(key); console.log(k, i.vp, i.user, i.route, '::', i.msg.slice(0, 220)); if (seen.size > 25) break; }
}
const seenS = new Set();
for (const i of by('small-target')) { const key = i.msg; if (seenS.has(key)) continue; seenS.add(key); console.log('small', i.vp, i.route, '::', i.msg); if (seenS.size > 20) break; }
