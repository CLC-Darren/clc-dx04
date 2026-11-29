// DX04／YA／SR 左右滑換站用的「假頁面」。clc-sso.js 會自動載入，各站不用另外引用。
// 離開某站首頁時把當下畫面存一份（只存 HTML／CSS，不存程式），滑到那一站時先顯示這份畫面。
// 存在 IndexedDB（圖示是 data:image 時畫面可能很大，localStorage 放不下）。
// 假頁面放在不執行程式的 iframe 裡，不連 Firebase。
(function () {
  if (window.CLCSiteSnap) return;
  const KEYS = ['dx', 'ya', 'sr'], DB = 'clc_site_snap', STORE = 'snaps', MAX = 8000000;
  const DROP = 'script, noscript, iframe, video, audio, template, dialog, object, embed, #clc-site-transition, #clc-site-vt, #clc-site-enter, #clc-site-enter-css, #dx04-welcome-overlay, #clc-sso-busy, [aria-busy="true"], [data-clc-nosnap], .clc-edge-arrow, .clc-hmenu, .clc-hmenu-toast, link[rel="preload"], link[rel="modulepreload"], link[rel="manifest"], link[rel="prefetch"]';
  const built = {};
  let dbp = null;
  try { KEYS.forEach(k => localStorage.removeItem('clc_snap_' + k)); } catch (_) {} // 清掉舊版存在 localStorage 的畫面

  function db() {
    if (!dbp) dbp = new Promise((ok, no) => {
      const r = indexedDB.open(DB, 1);
      r.onupgradeneeded = () => r.result.createObjectStore(STORE);
      r.onsuccess = () => ok(r.result);
      r.onerror = () => no(r.error);
    });
    return dbp;
  }
  async function tx(mode, fn) {
    const d = await db();
    return new Promise((ok, no) => {
      const t = d.transaction(STORE, mode), req = fn(t.objectStore(STORE));
      t.oncomplete = () => ok(req && req.result);
      t.onerror = t.onabort = () => no(t.error);
    });
  }

  const visible = c => c && c !== 'transparent' && !/rgba\(.*,\s*0\)$/.test(c);
  function pageBg() {
    const b = getComputedStyle(document.body).backgroundColor, h = getComputedStyle(document.documentElement).backgroundColor;
    return visible(b) ? b : visible(h) ? h : '';
  }

  // i：0 DX、1 YA、2 SR。bodyCss／htmlOverflow：滑動中 body 被改過時，傳入原本的值。
  function save(i, bodyCss, htmlOverflow) {
    try {
      const doc = document.documentElement.cloneNode(true);
      // 程式動態加進去的樣式（gridstack 卡片位置、Tailwind 等用 insertRule）不在 <style> 文字裡，照實際規則寫回去
      const live = document.querySelectorAll('style'), copy = doc.querySelectorAll('style');
      live.forEach((el, k) => {
        try { const rules = el.sheet && el.sheet.cssRules; if (rules && copy[k]) copy[k].textContent = Array.from(rules, r => r.cssText).join('\n'); } catch (_) {}
      });
      try {
        (document.adoptedStyleSheets || []).forEach(sh => {
          const st = document.createElement('style'); st.textContent = Array.from(sh.cssRules, r => r.cssText).join('\n');
          (doc.querySelector('head') || doc).appendChild(st);
        });
      } catch (_) {}
      // 捲動中的區塊（卡片內容、橫向清單）記下位置，假頁面打開時捲回去
      const liveAll = document.body.querySelectorAll('*'), copyBody = doc.querySelector('body');
      const copyAll = copyBody ? copyBody.querySelectorAll('*') : [];
      if (copyAll.length === liveAll.length) liveAll.forEach((el, k) => {
        if (el.scrollTop > 0) copyAll[k].setAttribute('data-clc-st', Math.round(el.scrollTop));
        if (el.scrollLeft > 0) copyAll[k].setAttribute('data-clc-sl', Math.round(el.scrollLeft));
      });
      doc.querySelectorAll(DROP).forEach(n => n.remove());
      doc.classList.remove('clc-site-entering');
      const body = doc.querySelector('body');
      if (body && bodyCss) Object.assign(body.style, bodyCss);
      if (htmlOverflow !== undefined) doc.style.overflowX = htmlOverflow;
      doc.querySelectorAll('[autofocus]').forEach(n => n.removeAttribute('autofocus'));
      const head = doc.querySelector('head') || doc;
      const base = document.createElement('base'); base.href = location.href; head.prepend(base);
      const st = document.createElement('style');
      st.textContent = '*,*::before,*::after{animation:none!important;transition:none!important}html,body{overflow:hidden!important}';
      head.append(st);
      const html = '<!doctype html>' + doc.outerHTML;
      if (html.length > MAX) return Promise.resolve();
      const snap = { html, y: Math.round(scrollY), bg: pageBg(), at: Date.now(), w: innerWidth };
      return tx('readwrite', s => s.put(snap, KEYS[i])).catch(() => {});
    } catch (_) { return Promise.resolve(); }
  }

  const load = i => tx('readonly', s => s.get(KEYS[i])).catch(() => null);

  function restoreScroll(f, s) {
    try {
      f.contentWindow.scrollTo(0, s.y || 0);
      f.contentDocument.querySelectorAll('[data-clc-st],[data-clc-sl]').forEach(el => { el.scrollTop = +el.dataset.clcSt || 0; el.scrollLeft = +el.dataset.clcSl || 0; });
    } catch (_) {}
  }
  // 存的時候跟現在的視窗寬度要一樣（手機轉橫、換裝置都不一樣），不一樣就不用快照，改用黑卡
  const fits = s => !!(s && s.html && s.w && Math.abs(s.w - innerWidth) <= 2);
  function makeFrame(s) {
    const f = document.createElement('iframe');
    f.className = 'clc-snap-frame';
    f.setAttribute('aria-hidden', 'true'); f.setAttribute('sandbox', 'allow-same-origin'); f.tabIndex = -1;
    f.dataset.at = String(s.at);
    f.style.cssText = `position:fixed;left:0;top:0;width:100vw;height:${innerHeight}px;border:0;margin:0;padding:0;z-index:0;pointer-events:none;visibility:hidden;background:${s.bg || 'transparent'};will-change:transform;`;
    f.addEventListener('load', () => restoreScroll(f, s));
    f.srcdoc = s.html;
    f.snap = s;
    return f;
  }

  // 先把某站的假頁面排版好、藏起來（同一份畫面只建一次）。
  async function frame(i) {
    const s = await load(i);
    if (!fits(s)) return null;
    let f = built[i];
    if (f && f.isConnected && f.dataset.at === String(s.at)) return f;
    if (f) f.remove();
    f = makeFrame(s);
    document.documentElement.appendChild(f);
    built[i] = f;
    return f;
  }
  const ready = i => (built[i] && built[i].isConnected && fits(built[i].snap) ? built[i] : null);

  function clear() {
    Object.keys(built).forEach(k => { built[k].remove(); delete built[k]; });
    try { indexedDB.deleteDatabase(DB); } catch (_) {}
  }

  window.CLCSiteSnap = { save, load, frame, ready, clear, fits };
})();
