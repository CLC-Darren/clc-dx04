// 防線：登入保管箱（shared/auth/vault.v1.js，2026-12-02 Henry 定案：入口＝App 沙盒）
// 執行：node tests/assist/vault.test.js（不用連網，用假的 Firebase 寫 sessionStorage）
const { chromium } = require('playwright');
const fs = require('fs'), path = require('path');
const VAULT = fs.readFileSync(path.join(__dirname, '..', '..', 'shared', 'auth', 'vault.v1.js'), 'utf8');
const O = 'https://clc-dx04.pages.dev';
const K = 'firebase:authUser:AIzaSyDbLv-XgOD7Q3J_wl81eXOuK9rqNAdzxM8:[DEFAULT]', KS = 'firebase:authUser:AIzaSyDq4QVCPxV9RHC0ciWSJgrZ9QnOsKK4B9w:[DEFAULT]';
const fail = [];
const ok = (c, m) => { if (!c) fail.push(m); };

(async () => {
  const b = await chromium.launch();
  const ctx = await b.newContext();
  await ctx.route(O + '/**', r => {
    const u = new URL(r.request().url());
    if (u.pathname.startsWith('/shared/auth/vault.v1.js')) return r.fulfill({ contentType: 'text/javascript', body: VAULT });
    r.fulfill({ contentType: 'text/html', body: '<!doctype html><head><script src="/shared/auth/vault.v1.js?v=1"></script></head><body>' + u.pathname + '</body>' });
  });
  const open = async url => { const p = await ctx.newPage(); await p.goto(O + url); return p; };
  const st = p => p.evaluate(([K, KS]) => ({ entry: CLCVault.entry, dx: sessionStorage.getItem(K), sr: sessionStorage.getItem(KS) }), [K, KS]);
  const login = (p, k, v) => p.evaluate(([k, v]) => sessionStorage.setItem(k, v), [k, v]); // Firebase 登入時就是這樣寫
  const logout = async (p, k) => { await p.evaluate(k => sessionStorage.removeItem(k), k).catch(() => {}); await p.waitForTimeout(400); }; // Firebase signOut（之後本頁會重新整理）

  // 1. 入口：直接開 DX＝dx；LF 帶進來（lfhome）＝lf；直接開 SR＝sr
  const dx1 = await open('/');
  const lf1 = await open('/sr/index.html?lfhome=' + encodeURIComponent(O + '/lf/'));
  const sr1 = await open('/sr/');
  ok((await st(dx1)).entry === 'dx', '直接開 DX 入口應是 dx');
  ok((await st(lf1)).entry === 'lf', '從 LF 帶進來入口應是 lf');
  ok((await st(sr1)).entry === 'sr', '直接開 SR 入口應是 sr');

  // 2. 同一分頁往下走沿用入口；走到不在底下的站＝另一個 App
  await lf1.goto(O + '/ya/'); ok((await st(lf1)).entry === 'lf', 'LF 入口的分頁進 YA 應仍是 lf');
  await sr1.goto(O + '/ya/'); ok((await st(sr1)).entry === 'ya', 'SR 入口的分頁進 YA 應變成 ya（不同 App）');
  await sr1.goto(O + '/sr/'); ok((await st(sr1)).entry === 'sr', '回 SR 應是 sr');
  await sr1.goto(O + '/sites/?site=sr'); ok((await st(sr1)).entry === 'dx', '/sites/ 是 DX 軌道，不能把顯示站台當入口');
  const coldTrack = await open('/sites/?site=sr'); ok((await st(coldTrack)).entry === 'dx', '無 session 的 SR 恢復網址仍是 DX 入口');
  await coldTrack.close();

  // 3. 登入存進自己入口的保管箱；新開同入口分頁自動帶入；別的入口沒有
  await dx1.evaluate(() => CLCVault.beginEntryLogin());
  await login(dx1, K, '{"email":"a"}');
  ok(await dx1.evaluate(() => CLCVault.finishEntryLogin()), 'DX 入口登入應建立 Vault');
  ok(await dx1.evaluate(k => !!JSON.parse(localStorage.getItem('clc_vault_dx'))[k], K), '登入沒寫進 DX 保管箱');
  const dx2 = await open('/');
  ok((await st(dx2)).dx === '{"email":"a"}', '同入口新分頁應帶入登入');
  const sr2 = await open('/sr/');
  ok((await st(sr2)).dx === null, 'SR 入口不應拿到 DX 入口的登入');
  await login(lf1, K, '{"email":"lf"}'); await login(lf1, KS, '{"email":"lf"}');

  // 4. 在 DX 入口登出 → 同入口分頁一起登出；LF 入口不受影響
  let reloaded = dx2.waitForEvent('load', { timeout: 3000 }).then(() => true, () => false);
  await logout(dx1, K);
  ok(await dx1.evaluate(() => localStorage.getItem('clc_vault_dx')) === null, '登出沒清 DX 保管箱');
  ok(await reloaded, '同入口的其他分頁沒跟著登出（重新整理）');
  ok((await st(dx2)).dx === null, '同入口的其他分頁還留著登入');
  const lfNow = await st(lf1);
  ok(lfNow.dx === '{"email":"lf"}' && lfNow.sr === '{"email":"lf"}', 'DX 入口登出不應影響 LF 入口');

  // DX logout generation: no background station may recreate the DX entry, even after a fresh login.
  const oldDX = await open('/');
  ok(await oldDX.evaluate(() => CLCVault.dxLocked() && !CLCVault.entrySession()), 'DX 登出後 Welcome 必須鎖住');
  await oldDX.evaluate(([K, KS]) => { sessionStorage.setItem(K, '{"uid":"old"}'); sessionStorage.setItem(KS, '{"email":"stale"}'); }, [K, KS]);
  ok(await oldDX.evaluate(() => !CLCVault.entrySession() && !localStorage.getItem('clc_vault_dx')), '未明確登入不能復活 DX Vault');
  await oldDX.evaluate(() => CLCVault.beginEntryLogin());
  await login(oldDX, K, '{"uid":"new","email":"new"}');
  ok(await oldDX.evaluate(() => !CLCVault.finishEntryLogin('other') && CLCVault.finishEntryLogin('new') && CLCVault.entrySession()), '只有正確 UID 的入口登入可解除鎖');
  await oldDX.close();

  // 5. LF 入口在 SR 頁登出 → LF 入口全部登出（DX、SR 都清）
  const lf2 = await open('/?lfhome=' + encodeURIComponent(O + '/lf/'));
  ok((await st(lf2)).sr === '{"email":"lf"}', 'LF 入口新分頁應帶入 SR 登入');
  await lf1.goto(O + '/sr/'); await logout(lf1, KS);
  await lf2.waitForTimeout(300);
  ok((await st(lf2)).dx === null && (await st(lf2)).sr === null, 'LF 入口在 SR 登出，同入口其他分頁應全部登出');
  ok(await lf1.evaluate(() => localStorage.getItem('clc_vault_lf')) === null, 'LF 保管箱沒清');

  // 6. 移除本來就沒有的登入（Firebase 初始化時常見）不算登出
  await login(sr2, KS, '{"email":"s"}');
  await sr2.evaluate(k => sessionStorage.removeItem(k), K);
  ok(await sr2.evaluate(() => !!localStorage.getItem('clc_vault_sr')), '移除不存在的登入被當成登出');

  // 7. Hymn System（/hymn/，App）：屬於打開它的入口（同一個分頁裡的 iframe 共用 sessionStorage）；直接開才當 DX
  const hostSR = await open('/sr/');
  const inner = await hostSR.evaluate(async () => {
    const f = document.createElement('iframe'); f.src = '/hymn/hymn-lyrics.html'; document.body.append(f);
    await new Promise(r => f.addEventListener('load', r));
    return f.contentWindow.CLCVault.entry;
  });
  ok(inner === 'sr', '從 SR 打開的 Hymn（/hymn/）入口應是 sr，實際是 ' + inner);
  const hymnDirect = await open('/hymn/hymn-lyrics.html');
  ok((await st(hymnDirect)).entry === 'dx', '直接開 /hymn/ 入口應是 dx');

  await b.close();
  if (fail.length) { console.error('✗ ' + fail.join('\n✗ ')); process.exit(1); }
  console.log('✓ 登入保管箱：入口判斷、同入口共用、不同入口互不影響、登出只清自己的入口');
})();
