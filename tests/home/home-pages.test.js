// YA、SR 首頁回歸檢查：兩站首頁 App 格子（shared/home/home-apps.v1.js）都畫得出來、名稱用大字；後台外框（shared/admin-shell）載得到。
// 用法：clc-dx04、clc-ya-portal、clc-sr-portal 放同一層（或用 YA_DIR、SR_DIR 指定），node tests/home/home-pages.test.js
// 不用連網：clc-dx04.pages.dev 導到本機 DX repo，各站網域導到本機站台 repo，其他網址（Firebase、CDN）擋掉 → 用預設清單畫。
const { chromium, devices } = require('playwright'); const fs = require('fs'), path = require('path');
const DX = path.resolve(__dirname, '../..');
const SITES = {
  ya: { dir: path.resolve(process.env.YA_DIR || path.join(DX, '../clc-ya-portal')), host: 'clc-ya-portal.pages.dev', admin: 'admin-venues.html' },
  sr: { dir: path.resolve(process.env.SR_DIR || path.join(DX, '../clc-sr-portal')), host: 'clc-sr-portal.pages.dev', admin: 'admin-members.html' },
};
const types = { '.js': 'application/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.html': 'text/html; charset=utf-8', '.json': 'application/json' };
const roots = { 'clc-dx04.pages.dev': DX, [SITES.ya.host]: SITES.ya.dir, [SITES.sr.host]: SITES.sr.dir };
async function route(ctx) {
  await ctx.route('**/*', r => {
    const u = new URL(r.request().url()), root = roots[u.hostname];
    if (!root) return r.abort();
    const f = path.join(root, u.pathname.endsWith('/') ? u.pathname + 'index.html' : u.pathname);
    if (fs.existsSync(f) && fs.statSync(f).isFile()) return r.fulfill({ contentType: types[path.extname(f)] || 'application/octet-stream', body: fs.readFileSync(f) });
    r.fulfill({ status: 404, body: '' });
  });
}
(async () => {
  const b = await chromium.launch(); let fail = 0;
  const ok = (cond, msg) => { console.log((cond ? '  ✓ ' : '  ✗ ') + msg); if (!cond) fail++; };
  for (const [label, dev] of [['電腦', { viewport: { width: 1200, height: 900 } }], ['手機', devices['iPhone 13']]]) {
    const ctx = await b.newContext(dev); await route(ctx);
    for (const [site, s] of Object.entries(SITES)) {
      const p = await ctx.newPage(); const errs = [];
      p.on('pageerror', e => errs.push(e.message));
      await p.goto(`https://${s.host}/index.html`, { waitUntil: 'domcontentloaded' });
      await p.waitForSelector('#homeApps .ha-tile', { timeout: 8000 }).catch(() => {});
      const r = await p.evaluate(() => {
        const tiles = [...document.querySelectorAll('#homeApps .ha-tile')];
        const name = document.querySelector('#homeApps .ha-name');
        return { n: tiles.length, names: tiles.map(t => t.textContent.trim()).filter(Boolean).length, font: name ? parseFloat(getComputedStyle(name).fontSize) : 0 };
      });
      console.log(`${label} ${site.toUpperCase()} 首頁`);
      ok(r.n > 0 && r.names === r.n, `App 格子畫出來（${r.n} 個，有名稱 ${r.names}）`);
      ok(r.font >= 20, `App 名稱大字（${r.font}px，SR 規格 20.25／21.87）`);
      ok(!errs.some(m => /home-apps|ha-|homeApps/.test(m)), '沒有 App 格子的錯誤' + (errs.length ? `（其他錯誤 ${errs.length}：${errs[0].slice(0, 80)}）` : ''));
      await p.close();
      const a = await ctx.newPage();
      await a.goto(`https://${s.host}/${s.admin}`, { waitUntil: 'domcontentloaded' });
      await a.waitForFunction(() => !!window.AdminShell, null, { timeout: 8000 }).catch(() => {});
      const shell = await a.evaluate(() => ({ js: !!window.AdminShell, css: [...document.styleSheets].some(x => /admin-shell\.v1\.css/.test(x.href || '')) }));
      ok(shell.js && shell.css, `${s.admin} 後台外框載入（js ${shell.js}、css ${shell.css}）`);
      await a.close();
    }
    await ctx.close();
  }
  await b.close();
  console.log(fail ? `失敗 ${fail} 項` : '全部通過'); process.exit(fail ? 1 : 0);
})();
