/*
  CLC DX04 單一登入（SSO）
  - 在 DX04 用 Google 登入時，保存 Google 發的身分憑證（1 小時有效）。
  - 經 DX04 轉送的分站頁面（/ya/、/sr/…）會由 DX04 Worker 自動插入本檔：
      分站尚未登入且憑證有效 → 用分站自己的 Firebase 設定（分站根目錄的 clc-site.json）自動登入。
      分站登出 → 所有站一起登出。
  - 只在 clc-dx04.pages.dev 同網域下運作；單獨開分站原網址時不會載入本檔。
  - 分站需在自己的 Firebase：已授權網域加上 clc-dx04.pages.dev，Google 登入白名單加上 DX04 的用戶端 ID。
*/
(function () {
  'use strict';
  // 共用細捲軸：不預留空白邊條，App／全螢幕隱藏外觀但仍可捲動。
  if (!window.CLC_SCROLLBARS_INSTALLED && !document.getElementById('clc-scrollbar-loader')) {
    const scrollbarScript = document.createElement('script');
    scrollbarScript.id = 'clc-scrollbar-loader';
    scrollbarScript.src = 'https://linfamily.pages.dev/js/scrollbars.js?v=20261118-1';
    (document.head || document.documentElement).appendChild(scrollbarScript);
  }
  if (window.CLCSSO) return;

  const TOKEN_KEY = 'clc_sso_google';
  const AUTH_PREFIX = 'firebase:authUser:';
  const DB_NAME = 'firebaseLocalStorageDb';
  const STORE = 'firebaseLocalStorage';
  const FB = 'https://www.gstatic.com/firebasejs/10.8.0/';
  const DX04_API_KEY = 'AIzaSyDbLv-XgOD7Q3J_wl81eXOuK9rqNAdzxM8'; // 判斷 DX04 是否已登入（公開值）
  const script = document.currentScript;
  const siteKey = script && script.dataset ? (script.dataset.clcSite || '') : '';
  // 登入沿子樹向下同步。休眠與登出後的目的地由分頁入口決定。
  const SITES = {
    lf: { label: 'LinFamily', home: '/lf/', project: 'linfamily-31cb6',
      security: 'linfamily_settings/security', apiKey: 'AIzaSyBPcURIjgwtEVi_nTaZT569e_nwJb4IsUs' },
    dx: { label: 'DX', parent: 'lf', home: '/', project: 'clc-dx04',
      security: 'dx04_settings/security', apiKey: DX04_API_KEY },
    ya: { label: 'YA', parent: 'dx', home: '/ya/' },
    sr: { label: 'SR', parent: 'dx', home: '/sr/' }
  };
  const me = siteKey || 'dx';
  // LF 網域掛載（/dx/）：路徑判斷一律用「虛擬路徑」，與 DX 網域相同；DX 網域上為原值（shared/auth/vault.v1.js 的 CLCPath）
  const CP = window.CLCPath || { v: p => p, r: p => p };
  const vpath = () => CP.v(location.pathname);
  const trackPage = /^\/sites(?:\/(?:index\.html)?)?$/.test(vpath());
  function readEntry() {
    // LF mount 使用當前 origin 的根，不沿用其他 origin 的舊 lfHome（含預覽）。
    if (CP.mount) return { key: 'lf', home: SITES.lf.home };
    if (me === 'lf') return { key: 'lf', home: SITES.lf.home };
    const url = new URL(location.href);
    const stored = key => { try { return sessionStorage.getItem(key); } catch (_) { return null; } };
    function lfHome(value) {
      if (!value) return '';
      try {
        const home = new URL(value);
        const proxyLF = home.origin === url.origin && /^\/lf(?:\/(?:index(?:\.html)?)?)?$/.test(home.pathname);
        const standaloneLF = home.origin === 'https://linfamily.pages.dev' && /^\/(?:index(?:\.html)?)?$/.test(home.pathname);
        if (proxyLF || standaloneLF) return home.origin + (proxyLF ? SITES.lf.home : '/');
      } catch (_) {}
      return '';
    }
    const home = lfHome(url.searchParams.get('lfhome')) || lfHome(stored('lfHome'));
    const prior = stored('clc_entry_site');
    // 入口＝App 沙盒（shared/auth/vault.v1.js 決定，2026-12-02）；沒載保管箱時照舊
    const key = window.CLCVault ? window.CLCVault.entry : home ? 'lf' : Object.hasOwn(SITES, prior) ? prior : me;
    return { key, home: (key === 'lf' && home) || SITES[key].home };
  }
  // 被別的頁面嵌入？開在 LinFamily 外殼（#lfShell）框裡的不算，那就是使用者眼前的整頁
  function framed() {
    try { if (window.top === window) return false; const f = window.frameElement; return !(f && f.parentElement && (f.parentElement.id === 'lfShell' || inTrack())); } catch (_) { return true; }
  }
  // 在換站軌道（clc-site-track.js，瀏覽器原生橫向捲動）裡：左右滑交給軌道，這一頁不裝自己的滑動
  function inTrack() {
    try { const f = window.frameElement; return !!(f && f.closest && f.closest('#clcTrack')); } catch (_) { return false; }
  }
  // 軌道裡：待辦項目原本只允許上下（pan-y），左右滑會被擋住、帶不動軌道；加上左右
  if (inTrack()) { const st = document.createElement('style'); st.textContent = '.todo-row{touch-action:pan-x pan-y!important}'; (document.head || document.documentElement).appendChild(st); }
  const entry = readEntry();
  if (window.top === window) {
    try { sessionStorage.setItem('clc_entry_site', entry.key); } catch (_) {}
  }
  // 入口 Sandbox 的導覽只能由外層管理。只接受同網域、同入口的主站框，普通嵌入 App 不在此列。
  function sandboxOwner() {
    if (window.top === window || framed()) return null;
    try {
      const owner = window.top;
      const p = CP.v(owner.location.pathname);
      if (!/^\/(?:sites\/?|lf(?:\/|$))/.test(p)) return null;
      const ownerEntry = owner.CLCVault?.entry || owner.sessionStorage.getItem('clc_entry_site');
      return ownerEntry === entry.key ? owner : null;
    } catch (_) { return null; }
  }
  const entryURL = new URL(CP.r(entry.home), location.href);
  const homeURL = entryURL.origin === location.origin ? entryURL.pathname : entryURL.href;
  const loginURL = entry.key === 'dx' ? CP.r('/?welcome=1') : homeURL;
  // 真正的主站登入由入口發起；獨立 YA/SR 與普通 iframe App 不受此限制。
  function requireEntryLogin() {
    if (entry.key === me || framed()) return false;
    returnToLogin();
    return true;
  }
  function withEntry(href) {
    const url = new URL(href, location.href);
    if (entry.key === 'lf' && url.origin === location.origin && !/^\/lf(\/|$)/.test(CP.v(url.pathname))) {
      url.searchParams.set('lfhome', entryURL.href);
    }
    return url.href;
  }
  // 留在網址裡，使手機重建頁面時仍能還原入口。舊分頁可從 sessionStorage 補回。
  if (window.top === window && me !== 'lf' && entry.key === 'lf') {
    try { history.replaceState(history.state, '', withEntry(location.href)); } catch (_) {}
  }
  // 已登入的小黃點不顯示（登入後圖示已經變成皇冠，黃點沒有其他意義）。四站都會載入這個檔，所以 DX、YA、SR 一起生效。
  try {
    const st = document.createElement('style');
    st.textContent = '#adminActiveDot { display:none !important; }';
    (document.head || document.documentElement).appendChild(st);
  } catch (_) {}
  // 安裝鈕依層級：同一個分頁「最先進入」的站才顯示安裝鈕。
  // 例：從 LF 進 DX、YA、SR → 只有 LF 有；直接開 DX 再進 YA、SR → 只有 DX 有；直接開 YA 或 SR → 它們自己有。
  try {
    if (entry.key !== me) {
      const st = document.createElement('style');
      st.textContent = '#installAppBtn, #lfInstallBtn { display:none !important; }';
      (document.head || document.documentElement).appendChild(st);
    }
  } catch (_) {}
  const ancestors = [];
  // 只算同一個入口裡的上層：從 SR 單獨進來，DX、LF 不算（登入不往上帶，2026-12-02）
  for (let key = SITES[me].parent; key && me !== entry.key; key = SITES[key].parent) { ancestors.push(key); if (key === entry.key) break; }
  if (ancestors.length && ancestors[ancestors.length - 1] !== entry.key) ancestors.length = 0;
  async function ancestorLoggedIn() {
    for (const key of ancestors) {
      const apiKey = SITES[key].apiKey || (await siteConfig(key))?.firebase?.apiKey;
      if (apiKey && await hasAuthUser(apiKey)) return true;
    }
    return false;
  }

  function decodeJwt(token) {
    const part = String(token || '').split('.')[1] || '';
    const b = atob(part.replace(/-/g, '+').replace(/_/g, '/').padEnd(Math.ceil(part.length / 4) * 4, '='));
    return JSON.parse(new TextDecoder().decode(Uint8Array.from(b, c => c.charCodeAt(0))));
  }

  function saveGoogleIdToken(idToken) {
    try {
      const p = decodeJwt(idToken);
      localStorage.setItem(TOKEN_KEY, JSON.stringify({ t: idToken, exp: p.exp * 1000, email: p.email || '', src: me })); // src：在哪一站登入的
    } catch (e) { console.warn('[CLC SSO] 無法保存登入憑證', e); }
  }

  // 跨站登入只給 Superuser：其他權限（Admin、Viewer、User）登入時呼叫，下層站不自動登入、也不跳提示。
  function blockShare() {
    try { localStorage.setItem(TOKEN_KEY, JSON.stringify({ noshare: true, src: me })); } catch (_) {}
  }
  function shareBlocked() {
    try { const o = JSON.parse(localStorage.getItem(TOKEN_KEY) || 'null'); return !!(o && o.noshare); } catch (_) { return false; }
  }

  function readToken() {
    try {
      const o = JSON.parse(localStorage.getItem(TOKEN_KEY) || 'null');
      if (!(o && o.t && o.exp > Date.now() + 60000)) return null;
      if (entry.key === 'dx' && window.CLCVault?.entrySession) {
        const user = JSON.parse(sessionStorage.getItem(AUTH_PREFIX + DX04_API_KEY + ':[DEFAULT]') || 'null');
        if (!window.CLCVault.entrySession() || o.src !== 'dx' || !user?.email || String(user.email).toLowerCase() !== String(o.email || '').toLowerCase()) return null;
      }
      return o; // 剩不到 1 分鐘視為過期；DX 不使用其他入口／帳號的憑證
    } catch (_) { return null; }
  }

  // 讀寫 Firebase 存放登入狀態的 IndexedDB（同網域各站共用同一個資料庫，以 apiKey 區分）。
  function withStore(mode, work) {
    return new Promise(resolve => {
      let req;
      try { req = indexedDB.open(DB_NAME); } catch (_) { resolve(null); return; }
      req.onupgradeneeded = () => { try { req.transaction.abort(); } catch (_) {} }; // 資料庫不存在時不要建立
      req.onerror = () => resolve(null);
      req.onsuccess = () => {
        const db = req.result;
        if (!db.objectStoreNames.contains(STORE)) { db.close(); resolve(null); return; }
        try {
          const tx = db.transaction(STORE, mode);
          const out = work(tx.objectStore(STORE));
          tx.oncomplete = () => { db.close(); resolve({ result: out ? out.result : undefined }); };
          tx.onerror = tx.onabort = () => { db.close(); resolve(null); };
        } catch (_) { db.close(); resolve(null); }
      };
    });
  }

  async function hasAuthUser(apiKey) {
    const key = AUTH_PREFIX + apiKey + ':[DEFAULT]';
    try { if (sessionStorage.getItem(key)) return true; } catch (_) {} // 保管箱模式：這個分頁的登入
    if (window.CLCVault && apiKey !== SITES.lf.apiKey) return false; // 保管箱模式：站台只認這個分頁的登入，IndexedDB 舊紀錄不算
    const r = await withStore('readonly', s => s.getKey(key));
    if (r && r.result !== undefined) return true;
    try { return !!localStorage.getItem(key); } catch (_) { return false; }
  }

  // 登出這個入口（保管箱模式）。skipVault：保管箱已經清過（由 vault.v1.js 通知）
  async function logoutAll(skipVault) {
    try { localStorage.removeItem('clc_track_ok'); } catch (_) {}
    if (window.CLCVault) {
      if (skipVault !== true) window.CLCVault.logoutEntry({ stay: true });
      try { const o = JSON.parse(localStorage.getItem(TOKEN_KEY) || 'null'); if (o && SITES[o.src] && window.CLCVault.within(o.src, entry.key)) localStorage.removeItem(TOKEN_KEY); } catch (_) {}
      ['dx', 'ya', 'sr'].forEach(k => { if (window.CLCVault.within(k, entry.key)) try { localStorage.removeItem('clc_card_' + k); } catch (_) {} });
      return;
    }
    try { localStorage.removeItem(TOKEN_KEY); } catch (_) {}
    ['dx', 'ya', 'sr'].forEach(k => { try { localStorage.removeItem('clc_card_' + k); } catch (_) {} }); // 站卡有個人畫面的影子：登出就清掉
    for (const st of [localStorage, sessionStorage]) {
      try {
        Object.keys(st).filter(k => k.indexOf(AUTH_PREFIX) === 0).forEach(k => st.removeItem(k));
      } catch (_) {}
    }
    await withStore('readwrite', s => {
      const req = s.openCursor();
      req.onsuccess = () => {
        const c = req.result;
        if (!c) return;
        if (String(c.key).indexOf(AUTH_PREFIX) === 0) c.delete();
        c.continue();
      };
    });
  }

  // 用 DX04 的 Google 憑證登入分站的 Firebase（另一份獨立的 SDK，不會干擾分站自己的 Firebase）。
  // 登入結果寫進瀏覽器後，分站自己的 Firebase 會自動讀到。
  async function signInSiteNow(config, tok) {
    const appMod = await import(FB + 'firebase-app.js');
    const authMod = await import(FB + 'firebase-auth.js');
    const existing = appMod.getApps().find(a => a.name === '[DEFAULT]');
    const app = existing || appMod.initializeApp(config);
    let auth;
    const persistence = window.CLCVault ? authMod.browserSessionPersistence : authMod.indexedDBLocalPersistence; // 保管箱模式：存進這個入口
    try { auth = existing ? authMod.getAuth(app) : authMod.initializeAuth(app, { persistence }); }
    catch (_) { auth = authMod.getAuth(app); }
    try {
      await authMod.signInWithCredential(auth, authMod.GoogleAuthProvider.credential(tok.t));
      return '';
    } catch (e) {
      console.warn('[CLC SSO] 自動登入失敗：', e && (e.code || e.message));
      return (e && (e.code || e.message)) || 'unknown';
    } finally {
      if (!existing) { try { await appMod.deleteApp(app); } catch (_) {} }
    }
  }

  // 同一頁面同時只跑一個登入（Firebase 的 [DEFAULT] App 一次只能有一個），其餘排隊。
  let signChain = Promise.resolve();
  function signInSite(config, tok) {
    const p = signChain.then(() => signInSiteNow(config, tok));
    signChain = p.catch(() => {});
    return p;
  }

  // ---------- 登入當下一次把下層各站登好 ----------
  //   在 LF 登入 → DX、YA、SR 一起登入；在 DX 登入 → YA、SR 一起登入。
  //   下層站已經是同一個帳號就跳過；是別的帳號就換成這次登入的帳號。
  //   同步期間整個畫面暫停操作（顯示「登入中」），完成才放行，避免同步到一半就切站造成錯亂。
  const DX_CONFIG = { // DX04 的 Firebase 設定（公開值，與 header.js 相同），LF 頁面替 DX 登入時使用
    apiKey: DX04_API_KEY, authDomain: 'clc-dx04.firebaseapp.com', projectId: 'clc-dx04',
    storageBucket: 'clc-dx04.firebasestorage.app', messagingSenderId: '333844280279',
    appId: '1:333844280279:web:84e6f122ae00bf010dd192'
  };
  const BUSY_KEY = 'clc_sso_busy'; // 同步中的記號（其他分頁打開下層站時先等同步完成）
  const sleep = ms => new Promise(r => setTimeout(r, ms));
  function descendantsOf(k) {
    const out = [];
    (function walk(p) { Object.keys(SITES).forEach(c => { if (SITES[c].parent === p) { out.push(c); walk(c); } }); })(k);
    return out;
  }
  async function siteConfig(k) {
    if (k === 'dx') return { name: 'DX04', firebase: (!siteKey && window.firebaseConfig) || DX_CONFIG };
    try {
      const res = await fetch(CP.r('/' + k + '/clc-site.json'), { cache: 'no-store' });
      return res.ok ? await res.json() : null;
    } catch (_) { return null; }
  }
  // 某站目前登入的 Email（沒登入回傳空字串）
  async function authEmail(apiKey) {
    const key = AUTH_PREFIX + apiKey + ':[DEFAULT]';
    let v = null;
    try { v = JSON.parse(sessionStorage.getItem(key) || 'null'); } catch (_) {}
    if (window.CLCVault && apiKey !== SITES.lf.apiKey) return v ? String(v.email || '').toLowerCase() : ''; // 同上：否則會誤判「已經是同一個帳號」而沒把登入帶下去
    const r = v ? null : await withStore('readonly', s => s.get(key));
    if (!v) v = r && r.result ? r.result.value : null;
    if (!v) { try { v = JSON.parse(localStorage.getItem(key) || 'null'); } catch (_) {} }
    return v ? String(v.email || '?').toLowerCase() : '';
  }
  function setBusy(on) {
    try { on ? localStorage.setItem(BUSY_KEY, String(Date.now() + 20000)) : localStorage.removeItem(BUSY_KEY); } catch (_) {}
  }
  async function waitIdle() { // 最多等 20 秒（記號本身 20 秒後也會自動失效）
    for (;;) {
      let until = 0;
      try { until = Number(localStorage.getItem(BUSY_KEY)) || 0; } catch (_) {}
      if (until <= Date.now()) return;
      await sleep(200);
    }
  }
  function withTimeout(p, ms) { return Promise.race([p, sleep(ms).then(() => 'timeout')]); }

  function blockScreen() {
    const evs = ['click', 'dblclick', 'auxclick', 'contextmenu', 'pointerdown', 'pointerup', 'mousedown', 'mouseup', 'touchstart', 'touchend', 'keydown', 'keyup', 'submit'];
    const stop = e => { e.stopImmediatePropagation(); if (e.cancelable) e.preventDefault(); };
    evs.forEach(t => window.addEventListener(t, stop, { capture: true, passive: false }));
    let done, released = false;
    (window.clcVerseWait ? Promise.resolve() : import(CP.r('/verse-wait.js?v=20261209-entry2'))).then(() => {
      if (!released) done = window.clcVerseWait?.({ timeout: 0 });
    }).catch(() => {});
    return () => {
      released = true;
      done?.();
      evs.forEach(t => window.removeEventListener(t, stop, { capture: true }));
    };
  }

  let syncing = null;
  function syncDown() {
    if (syncing) return syncing;
    syncing = (async () => {
      if (framed()) return;
      const tok = readToken();
      if (!tok || shareBlocked()) return;
      if (tok.src !== me && !ancestors.includes(tok.src || 'dx')) return; // 只用自己或上層站發的憑證（登入只往下帶）
      const targets = descendantsOf(me);
      if (!targets.length) return;
      const release = blockScreen();
      setBusy(true);
      const failed = [];
      try {
        const want = String(tok.email || '').toLowerCase();
        const sdk = Promise.all([import(FB + 'firebase-app.js'), import(FB + 'firebase-auth.js')]).catch(() => null); // 先下載，和下面同時進行
        const configs = Promise.all(targets.map(async k => {
          const site = await siteConfig(k);
          const config = site && site.firebase;
          if (!config || !config.apiKey) return { k, bad: true };
          return { k, config, same: !!want && (await authEmail(config.apiKey)) === want };
        }));
        // LF must release the input lock even if config fetch or IndexedDB never settles.
        const list = me === 'lf' ? await withTimeout(configs, 8000) : await configs;
        if (list === 'timeout') { notice('跨站同步逾時，請稍後再開啟其他站台。'); return; }
        await withTimeout(sdk, 8000);
        for (const it of list) {
          if (me === 'lf' && readToken()?.t !== tok.t) return;
          if (it.bad) { failed.push(SITES[it.k].label); continue; }
          if (it.same) continue; // 已經是同一個帳號
          const err = await withTimeout(signInSite(it.config, tok), 8000);
          if (err) failed.push(SITES[it.k].label);
        }
      } catch (e) {
        console.warn('[CLC SSO] 同步登入失敗', e);
      } finally {
        setBusy(false);
        await release();
      }
      if (failed.length) notice(`${failed.join('、')} 沒有自動登入成功，打開時請按右上角 🔐 登入。`);
    })().finally(() => { syncing = null; });
    return syncing;
  }
  // 登入成功後呼叫：保存憑證並立刻同步下層各站。
  function shareLogin(idToken) {
    saveGoogleIdToken(idToken);
    return syncDown();
  }

  // 畫面下方的簡短提示，點一下或 10 秒後消失。
  function notice(text) {
    const show = () => {
      const el = document.createElement('div');
      el.setAttribute('role', 'status');
      el.textContent = text;
      el.style.cssText = 'position:fixed;left:50%;bottom:calc(16px + env(safe-area-inset-bottom));transform:translateX(-50%);z-index:2147483000;max-width:min(92vw,420px);box-sizing:border-box;padding:12px 16px;border-radius:12px;background:#161924;color:#f1f5f9;border:1px solid rgba(255,255,255,.15);box-shadow:0 12px 40px rgba(0,0,0,.45);font:13.5px/1.6 Arial,"Microsoft JhengHei",sans-serif;cursor:pointer;';
      el.addEventListener('click', () => el.remove());
      document.body.appendChild(el);
      setTimeout(() => el.remove(), 10000);
    };
    if (document.body) show(); else document.addEventListener('DOMContentLoaded', show);
  }

  let returningToLogin = false;
  async function returnToLogin(skipVault) {
    if (returningToLogin) return;
    returningToLogin = true;
    try { document.documentElement.classList.add('clc-entry-ending'); } catch (_) {}
    if (trackPage) { const t = document.getElementById('clcTrack'); if (t) t.style.visibility = 'hidden'; }
    const owner = sandboxOwner();
    if (owner && owner.CLCSSO?.returnToLogin) return owner.CLCSSO.returnToLogin(skipVault === true);
    // Vault 已被下一個世代取代時只退出舊頁，不可清掉新登入。
    if (!(window.CLCVault?.stale?.() && !window.CLCVault?.dxLocked?.())) await logoutAll(skipVault === true);
    try { indexedDB.deleteDatabase('clc_site_snap'); } catch (_) {} // 換站用的畫面也一起清掉
    if (entry.key === 'lf') {
      try { sessionStorage.removeItem('linfamily_entered'); } catch (_) {}
    }
    // 先停止軌道與目前頁面的操作；返回的是入口而不是最後一個 visitor 頁面。
    (owner || window).location.replace(loginURL);
  }

  // Worker 插入的是 defer script，分站原本的 header.js 已完成載入。
  // 沿用分站既有確認與 signOut；只有真正登出成功才清除共用登入並返回。
  if (siteKey && typeof window.handleAdminLogout === 'function') {
    const originalLogout = window.handleAdminLogout;
    window.handleAdminLogout = async function (...args) {
      const wasSignedIn = !!window.auth?.currentUser;
      await originalLogout.apply(this, args);
      if (wasSignedIn && !window.auth?.currentUser) await returnToLogin();
    };
  }

  async function runSite() {
    if (trackPage || framed()) return; // 軌道只管理 Sandbox，不初始化另一份站台登入
    if (entry.key === 'dx' && window.CLCVault?.entrySession?.() === false && me !== 'dx') {
      return returnToLogin(); // 即使 YA/SR 有 visitor 功能，也不能停在已登出的 DX Sandbox
    }
    if (!siteKey && document.readyState !== 'complete') await new Promise(r => addEventListener('load', r, { once: true })); // 等 header.js 設好 firebaseConfig
    let site;
    if (!siteKey) site = { name: 'DX04', firebase: window.firebaseConfig }; // DX04 本身也可以由 LinFamily 帶入登入
    else try {
      const res = await fetch(CP.r('/' + siteKey + '/clc-site.json'), { cache: 'no-store' });
      if (!res.ok) return;
      site = await res.json();
    } catch (_) { return; }
    const config = site && site.firebase;
    if (!config || !config.apiKey) return;

    await waitIdle(); // 其他分頁正在同步登入：等它完成再判斷
    let had = await hasAuthUser(config.apiKey);
    if (!had && !shareBlocked() && await ancestorLoggedIn()) {
      // 只在上層站已登入時才嘗試自動登入或提示，不打擾一般訪客。
      const name = site.name || '本站';
      let tok = readToken();
      if (tok && !ancestors.includes(tok.src || 'dx')) tok = null; // 只接受上層站發的憑證
      if (!tok) {
        notice(`共用登入憑證已過期（超過 1 小時），無法自動登入 ${name}。請按右上角 🔐 登入一次，或回 LinFamily 登出後重新登入。`);
      } else {
        const err = await signInSite(config, tok);
        if (!err) { had = true; await syncDown(); } // 例：DX 由 LF 帶入登入後，順便把 YA、SR 也登好
        else notice(`自動登入 ${name} 失敗，請按右上角 🔐 登入。（${err}）`);
      }
    }
    // 登出不再靠輪詢猜（登入資料一時讀不到就被當成登出）：保管箱只在 Firebase 真的移除登入時通知（clc-entry-logout）。
    if (!window.CLCVault) setInterval(async () => { // 沒有保管箱的舊頁面照舊
      const now = await hasAuthUser(config.apiKey);
      if (had && !now) await returnToLogin();
      had = now;
    }, 1500);
  }
  // 這個入口登出了（本分頁或同入口的其他分頁）→ 回入口首頁
  window.addEventListener('clc-entry-logout', e => { e.preventDefault(); returnToLogin(true); });
  function enforceDXEntry() {
    if (window.top !== window || entry.key !== 'dx' || !window.CLCVault?.entrySession) return;
    if (!trackPage && me === 'dx' && /^\/(?:index\.html)?$/.test(vpath())) return;
    if (!window.CLCVault.entrySession()) returnToLogin();
  }
  window.addEventListener('pageshow', enforceDXEntry);
  document.addEventListener('visibilitychange', () => { if (!document.hidden) enforceDXEntry(); });

  // Same-origin DX04 / YA / SR cycling. No preloading or extra data listeners.
  // 換站時的淡入：只有左右滑換站這一次打開跨頁轉場，其他換頁不受影響（新頁那一半在 clc-site-enter.js）。
  function setViewTransition(on) {
    let st = document.getElementById('clc-site-vt');
    if (!on) { if (st) st.remove(); return; }
    if (!st) { st = document.createElement('style'); st.id = 'clc-site-vt'; st.textContent = '@view-transition{navigation:auto}::view-transition-group(root){animation-duration:.25s}'; document.head.appendChild(st); }
  }
  function installSiteSwipe() {
    if (trackPage || framed() || siteKey === 'lf') return; // LinFamily 不加入 DX04／YA／SR 左右滑切站
    if (!window.CLCSiteSnap && !document.querySelector('script[src*="clc-site-snap.js"]')) {
      const s = document.createElement('script'); s.src = CP.r('/clc-site-snap.js?v=20261212-snapshot1'); s.async = true; document.head.appendChild(s);
    }
    let gesture = null, visual = null, navigating = false;
    // 只在 DX、YA、SR 各自的首頁可以換站；子頁（例如 /sr/events/…、/ya/hymn-lyrics.html、admin-xxx.html）不能左右滑、沒有箭頭、鍵盤 ← → 也不換站
    const isHome = () => {
      if (!/^\/(?:(?:ya|sr)\/)?(?:index\.html)?$/.test(vpath()) || new URLSearchParams(location.search).has('clcInside')) return false;
      const frame = document.getElementById('appFrame');
      return !(frame && !frame.hidden && !frame.classList.contains('hidden') && (frame.dataset.src || frame.getAttribute('src')));
    };
    let hideArrows = () => {};
    const routes = ['/', '/ya/', '/sr/'].map(CP.r), labels = ['DX04', 'YA', 'SR'];
    const currentSite = () => /^\/ya(?:\/|$)/.test(vpath()) ? 1 : /^\/sr(?:\/|$)/.test(vpath()) ? 2 : 0;
    // 換站畫面＝下一站的「站卡」（clc-site-enter.js 的 CLCSiteEnter.cover）：霧化圖＋經文卡跟著手指滑進來。
    // 新站進來時貼的是同一張，所以從滑動到進站畫面不換（2026-12-01 Henry 定案）。沒存過站卡時用底色＋經文。
    const snap = () => window.CLCSiteSnap;
    let verseIdx = -1;
    if (!window.clcVerseWait) import(CP.r('/verse-wait.js?v=20261209-entry2')).catch(() => {}); // 站卡上的經文（很小，先載）
    function saveSelf() {
      if (document.prerendering || !snap() || !window.isSuperuser || window.__clcShellHidden || navigating || visual || gesture || !isHome() || document.documentElement.classList.contains('dx-locked') || document.documentElement.classList.contains('dx-auth-pending') || document.documentElement.classList.contains('clc-site-entering')) return;
      snap().save(currentSite());
    }
    function setParts(t) { visual.parts.forEach(el => { el.style.transform = t; }); }
    const covers = {};
    function makeVisual(dx) {
      const next = (currentSite() + (dx < 0 ? 1 : 2)) % routes.length;
      if (visual && visual.next === next) return;
      const prev = visual ? { css:visual.css, overflow:visual.overflow } : null; // 滑到一半改方向：保留 body 原本的樣式
      if (visual) restore(true);
      const body = document.body;
      if (verseIdx < 0 && window.clcVerseWait) verseIdx = Math.floor(Math.random() * (window.clcVerseWait.count || 1));
      const layer = covers[next] || (window.CLCSiteEnter ? window.CLCSiteEnter.cover(next, verseIdx) : document.createElement('div'));
      covers[next] = layer;
      layer.id = 'clc-site-transition';
      layer.style.position = 'fixed'; layer.style.inset = '0'; layer.style.zIndex = '0'; layer.style.pointerEvents = 'none'; layer.style.willChange = 'transform'; layer.style.transition = 'none';
      if (!window.CLCSiteEnter) layer.style.background = '#0f1117';
      visual = { layer, next, parts: [layer], css: prev ? prev.css : { transform:body.style.transform, transition:body.style.transition, position:body.style.position, zIndex:body.style.zIndex, willChange:body.style.willChange }, overflow: prev ? prev.overflow : document.documentElement.style.overflowX };
      document.documentElement.appendChild(layer);
      document.documentElement.style.overflowX = 'hidden';
      body.style.position = 'relative'; body.style.zIndex = '1'; body.style.willChange = 'transform'; body.style.transition = 'none';
    }
    function draw(dx) {
      makeVisual(dx);
      const amount = Math.max(-innerWidth, Math.min(innerWidth, dx));
      document.body.style.transform = `translate3d(${amount}px,0,0)`;
      setParts(`translate3d(${(dx < 0 ? innerWidth : -innerWidth) + amount}px,0,0)`);
    }
    function restore(keepBody) {
      if (!visual) return;
      if (!keepBody) {
        Object.assign(document.body.style, visual.css);
        document.documentElement.style.overflowX = visual.overflow;
      }
      visual.layer.remove(); visual = null;
    }
    // 換站（2026-12-01 Henry 定案）：滑動 → 快照＋霧化＋經文等待 → 新站全部好（含背景影片）才淡出一次，中間不換層、不閃。
    //  在 LF 框裡：不換頁，LF 在背後另開一個框載新站（lfShellSwap），這一頁的霧化快照一直蓋著，好了才淡出。
    //  直接開（不在框裡）：一定要換頁，所以把已經霧化的小圖片帶給新頁，新頁第一個畫面就貼上同一張（clc-site-enter.js）。
    const inShell = () => { try { const f = window.frameElement; return !!(f && f.parentElement && f.parentElement.id === 'lfShell' && typeof parent.lfShellSwap === 'function'); } catch (_) { return false; } };
    function commit(dx) { // dx < 0：往右邊的站（下一站）；dx > 0：往左邊的站（上一站）
      makeVisual(dx); // 不在這裡畫站卡：畫圖很重，會讓滑動動畫卡住（站卡在首頁閒下來時已經存好）
      const shell = inShell();
      try { sessionStorage.setItem('clc_site_enter', JSON.stringify({ at: Date.now(), verse: verseIdx, swap: shell })); } catch (_) {}
      navigating = true;
      const next = visual.next;
      const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
      const transition = reduced ? 'none' : 'transform 200ms cubic-bezier(.2,.7,.3,1)';
      document.body.style.transition = transition;
      visual.parts.forEach(el => { el.style.transition = transition; });
      document.body.style.transform = `translate3d(${dx < 0 ? -innerWidth : innerWidth}px,0,0)`;
      setParts('translate3d(0,0,0)');
      const url = withEntry(routes[next]);
      setTimeout(() => {
        if (shell && parent.lfShellSwap(url)) return;
        if (!reduced) setViewTransition(true); // 換頁那一下用跨頁淡入接起來
        setTimeout(() => { location.assign(url); }, reduced ? 0 : 200);
      }, reduced ? 0 : 210);
    }

    // 電腦版：滑鼠移到畫面左右邊緣，才淡淡出現 ‹ › 箭頭，點了換站（跟手機左右滑同一套順序與動畫）。
    // 平常完全看不到、也點不到（pointer-events:none），不影響畫面其他內容。
    if (matchMedia('(hover: hover) and (pointer: fine)').matches) {
      const canArrow = () => ['dx','lf'].includes(entry.key) && isHome() && !navigating && !!window.isSuperuser &&
        !document.documentElement.classList.contains('dx-locked') &&
        !document.querySelector('dialog[open], .is-dragging, #siteGrid.is-editing, #homeApps.is-editing, .slot-grid.is-editing, .slot-floating, .clc-hmenu');
      const mk = (side, dx) => {
        const b = document.createElement('button');
        b.type = 'button'; b.className = 'clc-edge-arrow'; b.textContent = side === 'left' ? '‹' : '›';
        // 貼齊畫面邊緣、只有內側圓角，像從邊緣拉出來的小分頁；出現時從邊緣滑出
        b.style.cssText = `position:fixed;top:60px;${side}:0;transform:translate(${side === 'left' ? '-100%' : '100%'},0);z-index:2147482000;width:40px;height:72px;border:0;` +
          `border-radius:${side === 'left' ? '0 14px 14px 0' : '14px 0 0 14px'};padding:0;` +
          'background:rgba(15,23,42,.35);color:#fff;font:400 34px/1 Arial,sans-serif;cursor:pointer;opacity:0;pointer-events:none;transition:opacity .2s,transform .2s ease-out,background .15s;';
        b.dataset.side = side;
        b.addEventListener('mouseenter', () => { b.style.background = 'rgba(15,23,42,.6)'; });
        b.addEventListener('mouseleave', () => { b.style.background = 'rgba(15,23,42,.35)'; });
        b.addEventListener('click', () => { if (canArrow()) { hide(); commit(dx); } });
        document.documentElement.appendChild(b);
        return b;
      };
      const left = mk('left', 1), right = mk('right', -1);
      const label = () => {
        const i = currentSite();
        left.setAttribute('aria-label', '切換到 ' + labels[(i + 2) % 3]); left.title = labels[(i + 2) % 3];
        right.setAttribute('aria-label', '切換到 ' + labels[(i + 1) % 3]); right.title = labels[(i + 1) % 3];
      };
      const show = (b, on) => {
        b.style.opacity = on ? '.75' : '0'; b.style.pointerEvents = on ? 'auto' : 'none';
        b.style.transform = `translate(${on ? '0' : (b.dataset.side === 'left' ? '-100%' : '100%')},0)`;
        if (on) b.style.top = ((document.getElementById('clc-header')?.getBoundingClientRect().bottom || 48) + 10) + 'px'; // Header 下方
      };
      const hide = () => { show(left, false); show(right, false); };
      hideArrows = hide;
      // Hide immediately even when the pointer enters an iframe and mousemove no longer bubbles.
      const guard = document.createElement('style');
      guard.textContent = 'html:has(#appFrame:not([hidden]):not(.hidden):is([src],[data-src])) > .clc-edge-arrow { visibility:hidden!important; pointer-events:none!important; }';
      document.head.appendChild(guard);
      window.addEventListener('popstate', hide);
      const EDGE = 72; // 離邊緣多少 px 內才出現
      document.addEventListener('mousemove', e => {
        if (!canArrow()) return hide();
        label();
        show(left, e.clientX <= EDGE);
        show(right, e.clientX >= innerWidth - EDGE);
      }, { passive:true });
      document.documentElement.addEventListener('mouseleave', hide);
      // 鍵盤 ← →：換到左邊／右邊的站（正在輸入文字、按著 Ctrl／Alt／⌘／Shift 時不作用）
      document.addEventListener('keydown', e => {
        if (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight') return;
        if (e.defaultPrevented || e.ctrlKey || e.altKey || e.metaKey || e.shiftKey || e.isComposing) return;
        const t = e.target;
        if (t && t.closest && t.closest('input, textarea, select, [contenteditable=""], [contenteditable="true"], [role="slider"], [role="tablist"], [role="listbox"], [role="menu"]')) return;
        if (!canArrow()) return;
        e.preventDefault(); hide(); commit(e.key === 'ArrowLeft' ? 1 : -1);
      });
      window.addEventListener('pageshow', hide);
    }
    window.addEventListener('pageshow', () => { navigating = false; gesture = null; restore(); setViewTransition(false); });
    // LF 外殼把這一頁換回前面（或藏到背後）時，清掉滑動狀態
    window.addEventListener('clc-shell-visibility', () => { navigating = false; gesture = null; restore(); setViewTransition(false); });
    // 能換站的人（isSuperuser，登入後才確定）：每秒再看一次，最多 20 秒
    let preTries = 0;
    // 重的事（畫站卡、預載左右站）等手指停下來 2.5 秒、瀏覽器閒下來才做，不跟滑動搶（2026-12-01 Henry）
    let lastTouch = 0;
    ['touchstart', 'touchmove', 'scroll', 'wheel'].forEach(t => addEventListener(t, () => { lastTouch = performance.now(); }, { passive:true, capture:true }));
    function whenQuiet(fn) {
      const wait = 2500 - (performance.now() - lastTouch);
      if (wait > 0 || gesture || navigating) { setTimeout(() => whenQuiet(fn), Math.max(wait, 500)); return; }
      (window.requestIdleCallback || setTimeout)(() => { if (performance.now() - lastTouch < 2500 || gesture) whenQuiet(fn); else fn(); }, { timeout: 3000 });
    }
    // 首頁讀完、穩定後先存一張站卡（不用等離開才存；LF 背後預載的框也會有），頁面還在讀資料就晚點再試
    let saveTries = 0;
    function settledSave() {
      const vw = window.clcVerseWait;
      if ((vw && vw.pending && vw.pending() > 0) || document.documentElement.classList.contains('clc-site-entering')) { if (++saveTries <= 10) setTimeout(settledSave, 1500); return; }
      if (window.__clcShellHidden) { setTimeout(settledSave, 3000); return; } // 換站軌道裡背後的站：等它換到前面才畫（不跟眼前那一頁搶）
      whenQuiet(saveSelf);
    }
    let promoting = false;
    async function promoteTrack() {
      if (promoting) return;
      promoting = true;
      try {
        // Header 先回報角色，Google 憑證／跨站登入可能稍後才同步完成；不在同步途中換頁。
        if (syncing) await syncing;
        await waitIdle();
        if (!isHome() || !window.isSuperuser || (window.clcSiteRoleState && window.clcSiteRoleState !== 'superuser') ||
            (entry.key === 'dx' && window.CLCVault?.entrySession?.() === false) ||
            (new URLSearchParams(location.search).has('sleep') || new URLSearchParams(location.search).has('clcInside')) ||
            window.top !== window || !matchMedia('(pointer:coarse)').matches || !['dx','lf'].includes(entry.key)) return;
        try { localStorage.setItem('clc_track_ok', '1'); } catch (_) {}
        const u = new URL(CP.r('/sites/'), location.href);
        u.searchParams.set('site', ['dx', 'ya', 'sr'][currentSite()]);
        if (entry.key === 'lf') u.searchParams.set('lfhome', entryURL.href);
        location.replace(u.href);
      } finally { promoting = false; }
    }
    function preloadNow() {
      if (!isHome()) return;
      if (!preTries) setTimeout(settledSave, 1500);
      if (!window.isSuperuser) { if (++preTries <= 20) setTimeout(preloadNow, 1000); return; }
      // 手機直接開的首頁、能換站的人：換到換站軌道（/sites/，瀏覽器原生左右滑，2026-12-01 Henry 定案）。
      // 記一個記號，下次一開首頁（clc-track-go，頁面最前面）就直接進軌道，不用等登入確認完
      if (window.top !== window || !matchMedia('(pointer:coarse)').matches || !['dx', 'lf'].includes(entry.key)) return;
      if (window.clcSiteRoleState && window.clcSiteRoleState !== 'superuser') return;
      promoteTrack().catch(e => console.warn('[CLC] 軌道初始化失敗', e));
    }
    const preload = () => setTimeout(() => (window.requestIdleCallback || setTimeout)(preloadNow), 1500);
    if (document.readyState === 'complete') preload(); else window.addEventListener('load', preload, { once:true });
    window.addEventListener('clc-admin-changed', () => {
      // 若驗證比初始輪詢晚完成，仍能進軌道，不必重開 PWA。
      if (window.isSuperuser && window.clcSiteRoleState === 'superuser' && window.top === window && matchMedia('(pointer:coarse)').matches && ['dx','lf'].includes(entry.key) && isHome()) preload();
    });
    // Refresh after the visible home settles, including returning to a preloaded station.
    // Limit mutation-triggered work to one attempt per 30s; no canvas work during a gesture.
    let snapshotTimer=0, lastSnapshotAttempt=0;
    function scheduleSnapshot() {
      if (!isHome() || window.__clcShellHidden || document.hidden || !window.isSuperuser || snapshotTimer) return;
      snapshotTimer=setTimeout(()=>{
        snapshotTimer=0;
        if (window.__clcShellHidden || document.hidden || !isHome()) return;
        lastSnapshotAttempt=Date.now(); saveTries=0; settledSave();
      },Math.max(1500,30000-(Date.now()-lastSnapshotAttempt)));
    }
    window.addEventListener('clc-shell-visibility',e=>{if(e.detail?.visible)scheduleSnapshot()});
    window.addEventListener('clc-admin-changed',scheduleSnapshot);
    window.addEventListener('pageshow',scheduleSnapshot);
    document.addEventListener('visibilitychange',()=>{if(!document.hidden)scheduleSnapshot()});
    if(document.body) new MutationObserver(()=>{if(!isHome())hideArrows();else scheduleSnapshot();}).observe(document.body,{childList:true,subtree:true,attributes:true,attributeFilter:['class','src','hidden']});
    window.addEventListener('pagehide', saveSelf); // 離開首頁（開 App、換頁）時存下畫面
    document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'hidden') saveSelf(); });

  }
  installSiteSwipe();

  // ---------- 休眠與自動登出：照「這個分頁是從哪一站進來的」決定誰管 ----------
  //  從 /lf/ 進來 → 照 LF 的設定（linfamily_settings/security），休眠回 LF 的 Welcome、登出回 LF。
  //  從 /（DX）進來 → 照 DX 的設定（dx04_settings/security），休眠回 DX 的歡迎動畫、登出回 DX。
  //  YA、SR 用自己的連結直接開 → 不受管制。
  // 同入口的分頁共用活動時間，LF 和 DX 分別計時。
  function installSecurity() {
    if (window.top !== window) return; // 每個 Sandbox 只由最外層啟動計時器，內層不得自行休眠／登出
    const site = SITES[entry.key];
    if (!site.security) return;
    const securityURL = `https://firestore.googleapis.com/v1/projects/${site.project}/databases/(default)/documents/${site.security}?key=${site.apiKey}`;
    const isMobile = /Android|iPhone|iPad|iPod|Mobi/i.test(navigator.userAgent) || (navigator.maxTouchPoints > 1 && /Mac/.test(navigator.platform));
    const SEC_KEY = 'clc_security_' + entry.key + (isMobile ? '_m' : '');
    const ACT_KEY = 'clc_last_active_' + entry.key;
    let sec = { sleepMin: 0, logoutMin: 0 }, lastWrite = 0, slept = false, checking = null;
    try { Object.assign(sec, JSON.parse(localStorage.getItem(SEC_KEY) || '{}')); } catch (_) {}
    const lastActive = () => { try { return Number(localStorage.getItem(ACT_KEY) || 0); } catch (_) { return 0; } };
    function writeActivity() {
      if (returningToLogin) return;
      slept = false;
      const t = Date.now();
      if (t - lastWrite < 10000) return; // 最多 10 秒寫一次
      lastWrite = t; try { localStorage.setItem(ACT_KEY, String(t)); } catch (_) {}
    }
    function touch() {
      if (returningToLogin) return;
      const la = lastActive();
      // 喚醒後第一個觸碰不能先刷新過期時間，必須先完成登出判斷。
      if (checking || (sec.logoutMin > 0 && la && Date.now() - la >= sec.logoutMin * 60000)) {
        check(false, true).then(() => { if (!returningToLogin) writeActivity(); });
      } else writeActivity();
    }
    async function anySignedIn() {
      // 只看本入口 Vault 的主站登入，不能因另一個 Sandbox／獨立 App 有登入而誤觸發。
      if (window.CLCVault) {
        if (entry.key === 'dx' && window.CLCVault.entrySession) return window.CLCVault.entrySession();
        try {
          const box = JSON.parse(localStorage.getItem('clc_vault_' + entry.key) || '{}') || {};
          if (Object.keys(box).some(k => k.startsWith(AUTH_PREFIX) && k.endsWith(':[DEFAULT]') && box[k])) return true;
        } catch (_) {}
        if (entry.key !== 'lf') return false;
        if (onLF() && window.auth?.currentUser) return true;
        // LF 本身尚使用 IndexedDB，保留其原本的登入判斷。
        return hasAuthUser(SITES.lf.apiKey);
      }
      try { if (Object.keys(sessionStorage).some(k => k.indexOf(AUTH_PREFIX) === 0)) return true; } catch (_) {}
      try { if (Object.keys(localStorage).some(k => k.indexOf(AUTH_PREFIX) === 0)) return true; } catch (_) {}
      const r = await withStore('readonly', st => st.getAllKeys());
      return !!(r && Array.isArray(r.result) && r.result.some(k => String(k).indexOf(AUTH_PREFIX) === 0));
    }
    const onLF = () => /^\/lf(\/|$)/.test(vpath());
    function goSleep() {
      if (entry.key === 'lf') {
        if (onLF() && typeof window.lfSleep === 'function') {
          window.dispatchEvent(new CustomEvent('clc-entry-sleep'));
          return window.lfSleep();
        }
        try { sessionStorage.removeItem('linfamily_entered'); } catch (_) {} // 回到 LF 時停在 Welcome
        return location.assign(homeURL);
      }
      try { sessionStorage.removeItem('clc_dx04_welcome_seen_v1'); } catch (_) {}
      location.replace(CP.r('/?sleep=1')); // 休眠保留登入，但必須跳過軌道快取、停在 Welcome
    }
    function check(onLoad, interacting) {
      if (checking) return checking;
      checking = (async () => {
        if (returningToLogin) return;
        enforceDXEntry();
        if (returningToLogin) return;
        const la = lastActive(); if (!la) return;
        const idle = Date.now() - la;
        if (sec.logoutMin > 0 && idle >= sec.logoutMin * 60000 && await anySignedIn()) {
          try { localStorage.removeItem(ACT_KEY); } catch (_) {}
          return returnToLogin();
        }
        if (sec.sleepMin > 0 && idle >= sec.sleepMin * 60000 && !interacting) {
          if (entry.key === 'dx' && new URLSearchParams(location.search).has('sleep')) { slept = true; return; }
          if (onLoad && !trackPage && location.pathname === homeURL) { slept = true; return; }
          if (!slept && !document.hidden) { slept = true; goSleep(); }
        }
      })().finally(() => { checking = null; });
      return checking;
    }
    fetch(securityURL).then(r => r.ok ? r.json() : null).then(j => { // 公開讀取，不用登入
      if (!j || !j.fields) return; // 讀取失敗保留上次設定，不可誤將自動登出歸零
      const f = j.fields;
      const n = k => Number((f[k] || {}).integerValue || (f[k] || {}).doubleValue || 0);
      const has = k => k in f;
      // 手機版有自己的設定（mSleepMin／mLogoutMin，0＝不休眠／不登出）；沒設過就沿用電腦版
      sec = isMobile
        ? { sleepMin: has('mSleepMin') ? n('mSleepMin') : n('sleepMin'), logoutMin: has('mLogoutMin') ? n('mLogoutMin') : n('logoutMin') }
        : { sleepMin: n('sleepMin'), logoutMin: n('logoutMin') };
      try { localStorage.setItem(SEC_KEY, JSON.stringify(sec)); } catch (_) {}
      return check(true); // 最新設定回來立即重查
    }).catch(() => {});
    check(true).then(() => { if (!lastActive() && !returningToLogin) writeActivity(); });
    // 導覽、重新整理、iframe 預載、PWA 恢復都不是人為活動。
    window.addEventListener('clc-entry-login', () => { lastWrite = 0; writeActivity(); });
    window.addEventListener('pageshow', () => check(false));
    // 事件不會自動跨 iframe 冒泡。由外層遞迴監聽同網域文件（含後來載入的主站／App）。
    // 只計使用者操作，不將預載、背景頁的初始化當成活動。
    const watched = new WeakSet();
    function watchActivity(doc) {
      if (!doc || watched.has(doc)) return;
      watched.add(doc);
      for (const ev of ['pointerdown', 'keydown', 'wheel', 'touchstart']) {
        doc.addEventListener(ev, e => { if (e.isTrusted) touch(); }, { passive: true, capture: true });
      }
      function watchFrame(frame) { try { watchActivity(frame.contentDocument); } catch (_) {} }
      doc.addEventListener('load', e => { if (e.target?.tagName === 'IFRAME') watchFrame(e.target); }, true);
      doc.querySelectorAll('iframe').forEach(watchFrame);
    }
    watchActivity(document);
    setInterval(() => { if (!document.hidden) check(false); }, 30000);
    document.addEventListener('visibilitychange', () => { if (!document.hidden) check(false); }); // 從背景回來：超過時間就休眠或登出
  }
  installSecurity();

  window.CLCSSO = { saveGoogleIdToken, shareLogin, syncDown, blockShare, logoutAll, returnToLogin, readToken, signInSite, requireEntryLogin,
    entryHome: entry.key === 'lf' && me !== 'lf' ? homeURL : '' };
  enforceDXEntry();
  window.clcSiteSSOState = 'pending';
  runSite().catch(e => console.warn('[CLC SSO] 初始化失敗', e)).finally(() => { window.clcSiteSSOState = 'settled'; });
})();
