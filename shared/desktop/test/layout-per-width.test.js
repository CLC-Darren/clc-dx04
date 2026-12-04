/* 共用桌面回歸測試：每種視窗寬度各記一份排列（不要再壞掉）。
 * 規則（Henry 2026-11-30 定）：直立窄視窗、全螢幕寬視窗各自記住排列；在寬視窗調整不可以改到窄視窗的排列；
 * 沒調整過的寬度借最接近、比它窄的那份，位置照原樣（不可以照順序重排）。
 * 曾經壞過兩次：11/22 版依順序重排（看起來沒記住）→ 11/29 改成只存一份（寬視窗蓋掉直立）。改 shared/desktop/desktop.v1.js 一定要跑：
 *   node shared/desktop/test/layout-per-width.test.js      （需要 playwright；CI 會自動跑）
 *   沒網路時：GRIDSTACK_DIR=<gridstack 套件的 dist 資料夾> 改用本機 gridstack。
 */
const path = require('path'), fs = require('fs'), os = require('os');
const { chromium } = require('playwright');
const ENGINE = path.resolve(__dirname, '..', 'desktop.v1.js'), CSS = path.resolve(__dirname, '..', 'desktop.v1.css');
const html = `<!doctype html><html><head><link rel="stylesheet" href="file://${CSS}"><style>body{margin:0}.c{background:#ccc;height:100%}</style></head><body><div id="d"></div>
<script src="file://${ENGINE}"></script><script>
window.saved = [];
window.desk = clcDesktop(document.getElementById('d'), { cols: { desktop: 16, phone: 4 }, cell: { desktop: 104, phone: 88 }, ratio: 1.3, waitLayout: true,
  saveLayout: (m, map) => { saved.push({mode:m, map:JSON.parse(JSON.stringify(map))}); } });
for (let i = 0; i < 5; i++) { const e = document.createElement('div'); e.textContent = 'a' + i; desk.put('a' + i, e, { type: 'app' }); }
const c = document.createElement('div'); c.className = 'c'; c.textContent = 'CARD'; desk.put('card', c, { type: 'card', w: 4, h: 3 });
desk.setLayout('desktop', null); desk.setLayout('phone', null);
</script></body></html>`;

(async () => {
  const file = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'desk-')), 'index.html'); fs.writeFileSync(file, html);
  const b = await chromium.launch(), p = await b.newPage({ viewport: { width: 1060, height: 900 } });
  if (process.env.GRIDSTACK_DIR) await p.route('https://cdn.jsdelivr.net/**', r => r.fulfill({ path: path.join(process.env.GRIDSTACK_DIR, r.request().url().split('/dist/')[1]) }));
  const errs = []; p.on('pageerror', e => errs.push(e.message));
  await p.goto('file://' + file); await p.waitForFunction(() => document.querySelector('[gs-id=card]') && document.querySelector('[gs-id=card]').getAttribute('gs-x') != null, null, { timeout: 15000 });
  await p.waitForTimeout(500);
  const pos = () => p.evaluate(() => +desk.element('card').getAttribute('gs-x'));
  const size = async w => { await p.setViewportSize({ width: w, height: 900 }); await p.waitForTimeout(800); };
  async function drag(dx) {
    const bb = await (await p.$('[gs-id=card]')).boundingBox(), x = bb.x + bb.width / 2, y = bb.y + bb.height / 2;
    await p.mouse.move(x, y); await p.mouse.down();
    for (let i = 1; i <= 15; i++) { await p.mouse.move(x + dx * i / 15, y); await p.waitForTimeout(20); }
    await p.mouse.up(); await p.waitForTimeout(800);
  }
  const fails = [], check = (name, ok) => { console.log((ok ? 'PASS ' : 'FAIL ') + name); if (!ok) fails.push(name); };

  await drag(300); const narrow = await pos();                       // 窄（10 欄）排好
  await size(1900); check('寬視窗沒調整過：照窄視窗的位置顯示', await pos() === narrow);
  await drag(900); const wide = await pos();
  check('寬視窗可以另外排', wide > narrow);
  await size(1060); check('回到窄視窗：還是窄視窗自己的排列', await pos() === narrow);
  await size(1900); check('再到寬視窗：還是寬視窗自己的排列', await pos() === wide);
  await size(1500); check('中間寬度沒調整過：借比它窄的那份', await pos() === narrow);
  // Pending desktop writes must be flushed before crossing the phone breakpoint.
  await size(1060);
  await p.evaluate(() => { saved.length = 0; desk.compact(); });
  await p.setViewportSize({ width: 390, height: 900 });
  await p.waitForTimeout(800);
  const transition = await p.evaluate(() => saved);
  check('切換手機前，尚未存檔的電腦排列仍寫入 desktop', transition.length > 0 && transition[0].mode === 'desktop');
  check('手機模式存檔沒有超出手機欄數的座標', transition.filter(s=>s.mode==='phone').every(s=>Object.entries(s.map).filter(([k])=>!k.startsWith('__')).every(([,v])=>v.x+v.w<=4)));
  await size(1060);
  check('切回電腦模式', await p.evaluate(() => desk.mode()) === 'desktop');
  check('沒有程式錯誤', !errs.length); errs.forEach(e => console.log('  ' + e));
  await b.close();
  if (fails.length) { console.error(fails.length + ' 項失敗'); process.exit(1); }
  console.log('全部通過');
})().catch(e => { console.error(e); process.exit(1); });
