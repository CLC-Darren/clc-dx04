// 固定檢查（docs/login-architecture.md 5）：在 LF 登入後，DX、YA、SR 都要有登入。
// 用正式的 shared/auth/vault.v1.js 與 clc-sso.js 在 Chromium 跑；只有 Firebase SDK 和網路是假的，不連外。
const fs = require('fs'), path = require('path'), assert = require('assert/strict');
const { chromium } = require('playwright');
const root = path.join(__dirname, '../..');
const LF = 'https://linfamily.pages.dev';
const KEYS = {
  dx: 'AIzaSyDbLv-XgOD7Q3J_wl81eXOuK9rqNAdzxM8',
  ya: 'AIzaSyDAEOzDZQ4afNc4dWl2XuF9a-1x9Z1LeUA',
  sr: 'AIzaSyDq4QVCPxV9RHC0ciWSJgrZ9QnOsKK4B9w'
};
const key = k => `firebase:authUser:${KEYS[k]}:[DEFAULT]`;
const OWNERS = ['darren710404@gmail.com', 'darren.lin@twclc.org', 'henrylin710404@gmail.com'];

const fakeApp = `export const getApps=()=>[];export const initializeApp=o=>({name:'[DEFAULT]',options:o});export const deleteApp=async()=>{};`;
const fakeAuth = `export const browserSessionPersistence={},indexedDBLocalPersistence={};
export const initializeAuth=app=>({app});export const getAuth=app=>({app});
export const GoogleAuthProvider={credential:t=>t};
export const signInWithCredential=async(auth,t)=>{const email=JSON.parse(atob(t.split('.')[1])).email;
  sessionStorage.setItem('firebase:authUser:'+auth.app.options.apiKey+':[DEFAULT]',JSON.stringify({email}));};`;

async function serve(context) {
  await context.route('**/*', route => {
    const u = new URL(route.request().url());
    const send = (body, contentType) => route.fulfill({ body, contentType, headers: { 'Access-Control-Allow-Origin': '*' } });
    const js = body => send(body, 'application/javascript');
    if (u.pathname.endsWith('/firebase-app.js')) return js(fakeApp);
    if (u.pathname.endsWith('/firebase-auth.js')) return js(fakeAuth);
    if (u.origin !== LF) return send('{}', 'application/json');
    if (u.pathname === '/') return send('<!doctype html><script src="/dx/shared/auth/vault.v1.js"></script><script src="/dx/clc-sso.js" data-clc-site="lf"></script><body>LF</body>', 'text/html');
    if (u.pathname === '/dx/') return send('<!doctype html><script src="/dx/shared/auth/vault.v1.js"></script><body>DX</body>', 'text/html');
    if (u.pathname === '/dx/shared/auth/vault.v1.js') return js(fs.readFileSync(path.join(root, 'shared/auth/vault.v1.js'), 'utf8'));
    if (u.pathname === '/dx/clc-sso.js') return js(fs.readFileSync(path.join(root, 'clc-sso.js'), 'utf8'));
    const site = u.pathname.match(/^\/dx\/(ya|sr)\/clc-site\.json$/);
    if (site) return send(JSON.stringify({ name: site[1], firebase: { apiKey: KEYS[site[1]] } }), 'application/json');
    return js('');
  });
}

// 舊版或 App 留在 IndexedDB 的同帳號紀錄（2026-12-25 Henry 進 DX 只看到歡迎頁）
const seedStale = (page, email) => page.evaluate(({ keys, email }) => new Promise((done, fail) => {
  const q = indexedDB.open('firebaseLocalStorageDb');
  q.onupgradeneeded = () => q.result.createObjectStore('firebaseLocalStorage', { keyPath: 'fbase_key' });
  q.onerror = () => fail(q.error);
  q.onsuccess = () => {
    const tx = q.result.transaction('firebaseLocalStorage', 'readwrite');
    keys.forEach(k => tx.objectStore('firebaseLocalStorage').put({ fbase_key: k, value: { email } }));
    tx.oncomplete = () => { q.result.close(); done(); };
  };
}), { keys: Object.keys(KEYS).map(key), email });

(async () => {
  const browser = await chromium.launch();
  let failed = 0;
  for (const email of OWNERS) for (const stale of [false, true]) {
    const name = `${email}${stale ? '，IndexedDB 有舊紀錄' : ''}`;
    const context = await browser.newContext({ serviceWorkers: 'block' });
    try {
      await serve(context);
      const page = await context.newPage();
      const errors = [];
      page.on('pageerror', e => errors.push(e.message));
      await page.goto(LF + '/');
      if (stale) await seedStale(page, email);
      await page.evaluate(async email => {
        const token = 'x.' + btoa(JSON.stringify({ email, exp: Math.floor(Date.now() / 1000) + 3600 })) + '.x';
        await window.CLCSSO.shareLogin(token);
      }, email);
      // 另開 DX 頁：保管箱要把三站的登入放回這個分頁
      const dx = await context.newPage();
      await dx.goto(LF + '/dx/');
      const got = await dx.evaluate(keys => keys.map(k => JSON.parse(sessionStorage.getItem(k) || 'null')?.email || null), ['dx', 'ya', 'sr'].map(key));
      assert.deepEqual(got, [email, email, email], 'DX、YA、SR 的登入');
      assert.deepEqual(errors, []);
      console.log('✓', name);
    } catch (e) {
      failed++;
      console.log('✗', name, '\n ', e.message.replace(/\s+/g, ' ').slice(0, 300));
    } finally {
      await context.close();
    }
  }
  await browser.close();
  console.log(failed ? `失敗 ${failed} 項` : '全部通過');
  process.exitCode = failed ? 1 : 0;
})();
