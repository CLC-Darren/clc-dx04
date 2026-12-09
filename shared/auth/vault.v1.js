/*
  CLC 登入保管箱 v1 — clc-dx04/shared/auth/vault.v1.js（2026-12-02 Henry 定案：入口＝App 沙盒）
  - 每個入口（LF、DX、YA、SR）像一個 App：從哪個入口進來，這個分頁的 DX／YA／SR 登入就放在那個入口的保管箱。
    同一入口的分頁（含安裝的 App）共用一箱；不同入口互不影響。
  - 在入口裡任何地方登出（Firebase 登入資料被移除）＝這個入口全部登出，並通知同入口的其他分頁。
  - Firebase 改用分頁自己的 sessionStorage（各站 header 看到 window.CLCVault 就用 SESSION），
    本檔在頁面最前面把保管箱的登入放回 sessionStorage，Firebase 寫入時再同步回保管箱（localStorage clc_vault_<入口>）。
  - LF 自己的登入仍在 IndexedDB（只有 LF 入口用得到）；LF 入口登出時一起清掉。
  - 由 DX Worker 插在每一頁 <head> 最前面；同步執行、不留其他全域變數。
*/
(function () {
  'use strict';
  // LF 網域掛載（2026-12-06 平台搬遷）：linfamily.pages.dev 的 /dx/ 是 DX、/dx/ya/、/dx/sr/ 是 YA、SR，其餘是 LF。
  // DX 程式一律用「虛擬路徑」判斷（DX 網域原本的樣子：LF＝/lf/、DX＝/）；v()：實際→虛擬，r()：虛擬→實際。其他網域不變。
  if (!window.CLCPath) {
    const h = location.hostname;
    const mount = (h === 'linfamily.pages.dev' || /\.linfamily\.pages\.dev$/.test(h)) ? '/dx' : '';
    const v = p => {
      if (!mount || typeof p !== 'string' || p[0] !== '/') return p;
      if (p === mount) return '/';
      return p.indexOf(mount + '/') === 0 ? p.slice(mount.length) : '/lf' + p;
    };
    const r = p => {
      if (!mount || typeof p !== 'string' || p[0] !== '/' || p[1] === '/') return p;
      if (/^\/lf(?=$|[/?#])/.test(p)) return p.slice(3).replace(/^(?=[?#]|$)/, '/');
      return mount + p;
    };
    // DX／YA／SR 原網址 → 同一個 LF 入口裡的掛載網址（其他網址原樣）
    const NATIVE = { 'https://clc-dx04.pages.dev': '', 'https://clc-ya-portal.pages.dev': '/ya', 'https://clc-sr-portal.pages.dev': '/sr' };
    const local = href => {
      if (!mount) return href;
      try {
        const u = new URL(href, location.href);
        if (!Object.prototype.hasOwnProperty.call(NATIVE, u.origin)) return href;
        return location.origin + r(NATIVE[u.origin] + u.pathname) + u.search + u.hash;
      } catch (_) { return href; }
    };
    window.CLCPath = Object.freeze({ mount, v, r, local });
  }
  if (window.CLCVault) return;
  const PREFIX = 'firebase:authUser:';
  const LF_KEY = PREFIX + 'AIzaSyBPcURIjgwtEVi_nTaZT569e_nwJb4IsUs:[DEFAULT]';
  const PARENT = { lf: '', dx: 'lf', ya: 'dx', sr: 'dx' };
  const ss = window.sessionStorage, ls = window.localStorage;
  const P = Storage.prototype, oGet = P.getItem, oSet = P.setItem, oRem = P.removeItem;
  const isAuth = k => typeof k === 'string' && k.indexOf(PREFIX) === 0 && /:\[DEFAULT\]$/.test(k) && k !== LF_KEY && (entry !== 'dx' || mainKeys.has(k)); // DX Vault 僅管理實際三主站，不攔截獨立 App 的 Firebase 登入
  const isAnyAuth = k => typeof k === 'string' && k.indexOf(PREFIX) === 0 && k !== LF_KEY; // 含 App 自己的登入（具名 Firebase app）
  const get = (st, k) => { try { return oGet.call(st, k); } catch (_) { return null; } };
  const set = (st, k, v) => { try { oSet.call(st, k, v); } catch (_) {} };
  const rem = (st, k) => { try { oRem.call(st, k); } catch (_) {} };

  // ---------- 這個分頁的入口 ----------
  const CP = window.CLCPath;
  const path = CP.v(location.pathname);
  const pageSite = /^\/lf(\/|$)/.test(path) ? 'lf' : /^\/ya(\/|$)/.test(path) ? 'ya' : /^\/sr(\/|$)/.test(path) ? 'sr' : 'dx';
  const within = (site, entry) => { for (let s = site; s; s = PARENT[s]) if (s === entry) return true; return false; };
  function findEntry() {
    if (CP.mount) return 'lf'; // LF 網域＝LF 入口；獨立 DX 在 DX 自己的網域
    const q = new URLSearchParams(location.search);
    if (q.get('lfhome')) return 'lf';
    // 獨立 DX 首頁：無明確 LF 入口且不是內嵌頁，不讓上一個 LF 分頁紀錄接管。
    if (window.top === window && /^\/(?:index\.html)?$/.test(path)) return 'dx';
    const stored = get(ss, 'clc_entry_site');
    // /sites/ 是 DX 的入口軌道，不是 query.site 所指的子站。LF 必須有明確入口或真實 LF 外殼。
    if (/^\/sites(?:\/(?:index\.html)?)?$/.test(path)) {
      try { if (window.top !== window && window.top.CLCVault?.entry === 'lf' && /^\/lf(?:\/|$)/.test(CP.v(window.top.location.pathname))) return 'lf'; } catch (_) {}
      return 'dx';
    }
    // Hymn System（App，掛在 /hymn/）：屬於「打開它的入口」，LF、DX、YA、SR 都可能；沒有入口記錄（直接開）時照 DX。
    if (/^\/hymn(\/|$)/.test(path) && PARENT.hasOwnProperty(stored)) return stored;
    if (PARENT.hasOwnProperty(stored) && within(pageSite, stored)) return stored;
    return pageSite; // 不在原入口底下（或新分頁）＝另一個 App
  }
  const previousEntry = get(ss, 'clc_entry_site');
  const entry = findEntry();
  if (window.top === window) {
    set(ss, 'clc_entry_site', entry);
    if (entry === 'dx' && /^\/(?:index\.html)?$/.test(path)) rem(ss, 'lfHome');
  }
  const VAULT = 'clc_vault_' + entry;
  const DX_KEY = PREFIX + 'AIzaSyDbLv-XgOD7Q3J_wl81eXOuK9rqNAdzxM8:[DEFAULT]';
  const mainKeys = new Set([DX_KEY, PREFIX + 'AIzaSyDAEOzDZQ4afNc4dWl2XuF9a-1x9Z1LeUA:[DEFAULT]', PREFIX + 'AIzaSyDq4QVCPxV9RHC0ciWSJgrZ9QnOsKK4B9w:[DEFAULT]']);
  // DX 入口登出的世代與鎖。舊 iframe 即使尚未收到 storage 事件，也不得復活已登出的 Vault。
  const EXIT = 'clc_vault_exit_dx', LOCK = 'clc_vault_locked_dx';
  const epoch = () => get(ls, EXIT) || '';
  const born = epoch();
  const dxLocked = () => entry === 'dx' && !!get(ls, LOCK);
  const stale = () => entry === 'dx' && born !== epoch();
  const rootDX = entry === 'dx' && window.top === window && /^\/(?:index\.html)?$/.test(path);
  let loginPermit = false;
  function entrySession() {
    if (entry !== 'dx') return null;
    return !dxLocked() && !stale() && !!readVault()[DX_KEY];
  }
  function beginEntryLogin() {
    if (!rootDX || stale()) return false;
    loginPermit = true;
    return true;
  }
  function finishEntryLogin(expectedUid) {
    if (!rootDX || !loginPermit || stale()) return false;
    const value = get(ss, DX_KEY);
    if (!value) return false;
    if (expectedUid) { try { if (JSON.parse(value).uid !== expectedUid) return false; } catch (_) { return false; } }
    const b = readVault(); b[DX_KEY] = value; set(ls, VAULT, JSON.stringify(b));
    rem(ls, LOCK); loginPermit = false;
    return true;
  }
  function cancelEntryLogin() { loginPermit = false; }
  const readVault = () => { try { return JSON.parse(get(ls, VAULT) || '{}') || {}; } catch (_) { return {}; } };

  // ---------- 開頁：保管箱 → sessionStorage（Firebase 初始化前） ----------
  // DX 的 Vault 是入口的權威來源。登出後重建頁面不能從殘留的 sessionStorage 恢復。
  if (entry === 'dx') {
    const saved = readVault();
    try { Object.keys(ss).filter(isAuth).forEach(k => { if (dxLocked() || !saved[k]) rem(ss, k); }); } catch (_) {}
  }
  const box = dxLocked() ? {} : readVault();
  Object.keys(box).forEach(k => {
    if (isAuth(k) && (get(ss, k) === null || (entry === 'dx' && previousEntry !== 'dx'))) set(ss, k, box[k]);
  });

  // ---------- Firebase 寫入／移除登入 → 同步保管箱 ----------
  let loggingOut = false;
  P.setItem = function (k, v) {
    if (this === ss && isAuth(k) && entry === 'dx') {
      if (stale()) return;
      // 不論之前是否有登出鎖，明確 popup 的 DX 資料先暫存，驗權成功後才提交 Vault。
      if (rootDX && loginPermit && k === DX_KEY) { oSet.call(this, k, v); return; }
      if (dxLocked()) return;
      // 未有 DX 主站登入，不接受 YA/SR 單獨寫入來建立 DX Sandbox。
      if (k !== DX_KEY && !entrySession()) return;
      if (k === DX_KEY && !entrySession() && !(rootDX && loginPermit)) return;
    }
    oSet.call(this, k, v);
    if (this === ss && isAuth(k) && !loggingOut) { const b = readVault(); b[k] = String(v); set(ls, VAULT, JSON.stringify(b)); }
  };
  P.removeItem = function (k) {
    if (this === ss && isAuth(k) && stale()) return; // 舊 iframe 的延遲 signOut 也不能刪除新世代登入
    const had = this === ss && isAuth(k) && !loggingOut && get(ss, k) !== null;
    oRem.call(this, k);
    if (had && !stale() && !dxLocked() && !loginPermit) logoutEntry(); // 舊世代／已登出的 Firebase 清理不得再次登出新 Session
  };

  // 刪除 IndexedDB 裡的登入：LF 入口登出時刪 LF；DX／YA／SR 的舊登入、App 自己的登入一律刪
  // （站台登出＝全部清乾淨；App 下次打開時從所在站台自動取回登入，shared/auth/app-auth.v1.js，2026-12-02）
  function clearIdb(includeLF) {
    try {
      const req = indexedDB.open('firebaseLocalStorageDb');
      req.onupgradeneeded = () => { try { req.transaction.abort(); } catch (_) {} };
      req.onsuccess = () => {
        const db = req.result;
        if (!db.objectStoreNames.contains('firebaseLocalStorage')) { db.close(); return; }
        const tx = db.transaction('firebaseLocalStorage', 'readwrite'), cur = tx.objectStore('firebaseLocalStorage').openCursor();
        cur.onsuccess = () => {
          const c = cur.result; if (!c) return;
          const k = String(c.key);
          if (isAnyAuth(k) || (includeLF && k === LF_KEY)) c.delete();
          c.continue();
        };
        tx.oncomplete = tx.onabort = () => db.close();
      };
    } catch (_) {}
  }

  function clearTab() {
    loggingOut = true;
    for (const st of [ss, ls]) { try { Object.keys(st).filter(isAnyAuth).forEach(k => rem(st, k)); } catch (_) {} }
    loggingOut = false;
  }

  // 這個入口全部登出：清保管箱、清本分頁、通知同入口其他分頁。opts.stay：不要換頁（呼叫端自己處理畫面）
  function logoutEntry(opts) {
    if (entry === 'dx') {
      if (stale() || dxLocked()) { if (!(opts && opts.stay)) announce(false); return; }
      const next = String(Date.now()) + ':' + Math.random().toString(36).slice(2);
      set(ls, LOCK, next); set(ls, EXIT, next); // 必須先封鎖所有舊頁面寫入，再清登入
    }
    rem(ls, VAULT);
    clearTab();
    clearIdb(entry === 'lf');
    set(ls, 'clc_logout', JSON.stringify({ entry, t: Date.now() }));
    if (!(opts && opts.stay)) announce(false);
  }
  // 通知 clc-sso.js 回入口首頁；沒人接手（例如沒載 clc-sso 的頁面）就重新整理
  function announce(remote) {
    if (window.top !== window) {
      // 自己寫 localStorage 不會收到 storage 事件；同入口外層必須收到明確通知。
      try {
        const owner = window.top;
        if (owner.CLCVault?.entry === entry) owner.dispatchEvent(new owner.CustomEvent('clc-entry-logout', { cancelable: true, detail: { entry, remote } }));
      } catch (_) {}
      return;
    }
    const ev = new CustomEvent('clc-entry-logout', { cancelable: true, detail: { entry, remote } });
    if (window.dispatchEvent(ev)) {
      if (entry === 'dx' && !rootDX) location.replace(CP.r('/?welcome=1'));
      else location.reload();
    }
  }

  // 同入口的其他分頁登出了 → 這個分頁也登出
  window.addEventListener('storage', e => {
    if (e.key !== 'clc_logout' || !e.newValue) return;
    let m; try { m = JSON.parse(e.newValue); } catch (_) { return; }
    if (!m || m.entry !== entry) return;
    // 延遲送達的舊登出事件不清掉新一輪登入。
    if (entry === 'dx' && !dxLocked() && !stale()) return;
    if (entry === 'dx' && !dxLocked() && stale()) { announce(true); return; }
    clearTab();
    announce(true);
  });

  window.CLCVault = { entry, pageSite, within, logoutEntry, has: k => get(ss, k) !== null,
    entrySession, dxLocked, stale, beginEntryLogin, finishEntryLogin, cancelEntryLogin, loginInProgress: () => loginPermit };
})();
