// 換站軌道（說明在 sites/index.html）
(function () {
  var SITES = ['dx', 'ya', 'sr'], HOMES = ['/', '/ya/', '/sr/']; // 虛擬路徑（LF 網域掛在 /dx/ 時由 CLCPath 換算）
  var CP = window.CLCPath || { v: function (p) { return p; }, r: function (p) { return p; } };
  var track = document.getElementById('clcTrack'), ptr = document.getElementById('ptr');
  var q = new URLSearchParams(location.search), cur = Math.max(0, SITES.indexOf(q.get('site') || 'dx'));
  var lfhome = q.get('lfhome') || '';
  // 入口：直接開（最上層）＝DX，歡迎頁、休眠、登出都照 DX；從 LF 開的會帶 lfhome（照 LF）
  try {
    if (window.top === window && !lfhome) {
      sessionStorage.removeItem('lfHome');
      // Vault 在 head 已決定本次入口；不可在軌道初始化時改寫成別的 Sandbox。
      if (!window.CLCVault) sessionStorage.setItem('clc_entry_site', 'dx');
    }
  } catch (_) {}
  // 入口失效是退出整個 Sandbox 的理由，不只是關閉左右滑動。
  var exiting = false;
  function dxEntryLost() {
    return window.CLCVault?.entry === 'dx' && window.CLCVault.entrySession?.() === false;
  }
  // 入口失效與暫時驗權失敗分開。全部主站都用相同政策，不以眼前站的皇冠判斷。
  function authRecovery(rootRole, rootHasUser, childRole, childHasUser, childSSO, age) {
    if (rootRole === 'denied' && rootHasUser === false) return age >= 8000 ? 'logout' : '';
    if (rootRole === 'denied' && rootHasUser === true) return 'home';
    if (rootRole !== 'superuser') return age >= 25000 ? 'home' : '';
    if (childRole === 'denied' && childSSO === 'settled' && age >= 8000)
      return childHasUser === false ? 'logout' : 'home';
    if (childRole !== 'superuser' && age >= 25000) return 'home';
    return '';
  }
  // 背景站只因已確認無登入而退出整箱；pending、權限變化、載入失敗不能冒充登出。
  function backgroundRecovery(role, hasUser, sso, age) {
    return role === 'denied' && hasUser === false && sso === 'settled' && age >= 8000;
  }
  var observations = {};
  function stableAge(id, values) {
    var key = values.join('|'), now = Date.now(), old = observations[id];
    if (!old || old.key !== key) observations[id] = { key: key, at: now };
    return now - observations[id].at;
  }
  function observe(i) {
    var w = win(i), role = roleOf(w), hasUser = null, sso = '', email = '';
    try {
      sso = w?.clcSiteSSOState || '';
      if (w?.auth) {
        var u = w.auth.currentUser;
        // Firebase callback 的錯誤／尚未回覆不是 signed-out；舊版則沿用 settled role 作相容判斷。
        var state = w.clcAuthState;
        if (state === 'pending' || state === 'unknown') role = 'pending';
        else if (u) { hasUser = true; email = String(u.email || '').toLowerCase(); }
        else if (state === 'signed-out' || (!state && role === 'denied')) hasUser = false;
        if (state === 'signed-out' && !u) role = 'denied';
      }
    } catch (_) { role = 'pending'; hasUser = null; }
    return { role: role, hasUser: hasUser, sso: sso, email: email };
  }
  function backToDX() {
    exiting = true; track.style.visibility = 'hidden'; track.classList.remove('on');
    // sleep 禁止快取及自動 promote；有效登入保留，必須由人點 Welcome 才再嘗試。
    try { sessionStorage.removeItem('clc_dx04_welcome_seen_v1'); } catch (_) {}
    location.replace(CP.r('/?sleep=1&trackRecovery=1')); return true;
  }
  function recoverAuth() {
    if (exiting || window.CLCVault?.entry !== 'dx' || !window.CLCVault.entrySession) return false;
    if (dxEntryLost()) { exitTrack(); return true; }
    var root = observe(0), child = observe(cur);
    var rootAge = stableAge('root', [root.role, root.hasUser, root.sso]);
    if (root.role === 'denied' && root.hasUser === false && root.sso === 'settled' && rootAge >= 8000) { exitTrack(); return true; }
    // 不等切到 YA 或 SR 才檢查；只檢查已存在且是自己的首頁的背景主站。
    for (var i = 1; i < SITES.length; i++) {
      if (!frameOf(i) || actualHome(i) !== i) { delete observations['station'+i]; continue; }
      var c = observe(i), age = stableAge('station'+i, [c.role,c.hasUser,c.sso,c.email]);
      if (backgroundRecovery(c.role,c.hasUser,c.sso,age)) { exitTrack(); return true; }
      if (root.role === 'superuser' && c.role === 'superuser' && root.email && c.email && root.email !== c.email) {
        exitTrack(); return true; // 不同帳號不能維持同一 Sandbox
      }
    }
    // 未確認／角色不符不是登出，不破壞正常 App 頁面；首頁失敗才回 DX。
    if (actualHome(cur) !== cur && !pendingPage) return false;
    var age = stableAge('active', [cur,root.role,root.hasUser,root.sso,child.role,child.hasUser,child.sso]);
    // root 尚在確認或 SSO 尚未結束，保留等待而不因瞬時 signed-out 登出。
    var rootRole = root.role === 'denied' && root.hasUser === false && root.sso !== 'settled' ? 'pending' : root.role;
    var action = authRecovery(rootRole,root.hasUser,child.role,child.hasUser,child.sso,age);
    if (action === 'logout') { exitTrack(); return true; }
    if (action === 'home') return backToDX();
    return false;
  }
  function exitTrack() {
    if (exiting) return;
    exiting = true; track.style.visibility = 'hidden'; track.classList.remove('on');
    if (window.CLCSSO) window.CLCSSO.returnToLogin();
    else location.replace(CP.r('/?welcome=1'));
  }
  if (dxEntryLost()) { exitTrack(); return; }
  var verse = window.clcVerseWait ? Math.floor(Math.random() * (window.clcVerseWait.count || 1)) : -1;
  var isHome = function (p) { return /^\/(?:(?:ya|sr)\/)?(?:index\.html)?$/.test(p); };
  function homeIndex(href, base) {
    try {
      var u = new URL(href, base || location.href);
      var vp = CP.v(u.pathname);
      if (u.origin !== location.origin || !isHome(vp)) return -1;
      return /^\/ya\//.test(vp) ? 1 : /^\/sr\//.test(vp) ? 2 : 0;
    } catch (_) { return -1; }
  }
  // Refresh restores a same-station page only after the station and entry have independently confirmed access.
  // The URL is navigation state, never an authorization credential or an external iframe URL.
  function pageForSite(href, i) {
    if (!href) return '';
    try {
      var u = new URL(href, location.href), p = u.pathname, vp = CP.v(p);
      if (u.origin !== location.origin || u.username || u.password) return '';
      var home = homeIndex(u.href);
      // DX's in-header App is a Home document with an opaque per-tab navigation id.
      // The station itself validates the id and authenticated owner before reopening.
      if (home >= 0 && !(i === 0 && home === 0 && /^[a-z0-9-]{8,80}$/i.test(u.searchParams.get('clcInside') || ''))) return '';
      if (i === 0 ? /^\/(?:lf|ya|sr|sites|api|__)(?:\/|$)/i.test(vp) : !vp.startsWith(HOMES[i])) return '';
      return p + u.search + u.hash;
    } catch (_) { return ''; }
  }
  var pendingPage = pageForSite(q.get('page'), cur), restoringPage = '';
  function syncRoute(force) {
    var u = new URL(location.href), page = pendingPage || restoringPage;
    if (!page) { try { page = pageForSite(win(cur).location.href, cur); } catch (_) {} }
    u.searchParams.set('site', SITES[cur]);
    if (page) u.searchParams.set('page', page); else u.searchParams.delete('page');
    if (u.href !== location.href) {
      try { history.replaceState(history.state, '', u.pathname + u.search + u.hash); } catch (_) { return; }
    } else if (!force) return;
    try { if (window.parent !== window && parent.lfShellSyncUrl) parent.lfShellSyncUrl(); } catch (_) {}
  }
  function urlFor(i) { var u = new URL(CP.r(HOMES[i]), location.href); if (lfhome) u.searchParams.set('lfhome', lfhome); return u.href; }
  // Shared retained-frame lifecycle; DX owns identity, authorization and route policy.
  var life = window.SiteSwitchEngine.create({ track: track, sites: SITES, makeFrame: makeFrame });
  var slots = life.slots;
  function frameOf(i) { return life.frame(i); }
  function load(i) { return life.ensure(i); }
  function makeFrame(i, s) {
    try { if (window.CLCSiteEnter) { var c = window.CLCSiteEnter.cover(i, verse); c.classList.add('card'); s.appendChild(c); } } catch (_) {}
    var f = document.createElement('iframe'); f.title = SITES[i].toUpperCase();
    f.setAttribute('allow', 'autoplay; fullscreen; clipboard-write; microphone; camera; geolocation');
    f.addEventListener('load', function () { f.__loadAt = Date.now(); onLoad(i); });
    f.src = urlFor(i); // 建立時就設好：不會多一筆瀏覽紀錄
    return f;
  }
  function win(i) { try { return frameOf(i).contentWindow; } catch (_) { return null; } }
  function path(i) { try { return win(i).location.pathname; } catch (_) { return ''; } }
  // 權限確認中的快取畫面不是已授權。新版 Header 提供明確三態；舊版快取須有真正已驗證的 Firebase 使用者。
  function roleOf(w) {
    try {
      if (!w || w.clcSiteRoleState === 'pending') return 'pending';
      if (w.clcSiteRoleState === 'denied') return 'denied';
      if (w.clcAuthState === 'pending' || w.clcAuthState === 'unknown') return 'pending';
      if (w.clcSiteRoleState === 'superuser') return w.isSuperuser === true && (!w.auth || w.auth.currentUser?.emailVerified === true) ? 'superuser' : 'denied';
      if (w.isSuperuser === true && w.auth?.currentUser?.emailVerified === true) return 'superuser';
      return 'pending';
    } catch (_) { return 'pending'; }
  }
  function entryAllowsTrack() {
    try {
      var entry = window.CLCVault?.entry || sessionStorage.getItem('clc_entry_site');
      if (entry && entry !== 'dx' && entry !== 'lf') return false;
      if (entry === 'dx' && window.CLCVault?.entrySession) {
        if (!window.CLCVault.entrySession()) return false;
        // YA/SR 的皇冠永遠不能代替 DX 入口的實際授權。
        if (roleOf(win(0)) !== 'superuser') return false;
      }
      if (window.top !== window && window.top.lfRoleState !== undefined)
        return window.top.lfRoleState === 'superuser' && window.top.isSuperuser === true;
      return true;
    } catch (_) { return false; }
  }
  function actualHome(i) { try { return homeIndex(win(i).location.href); } catch (_) { return -1; } }
  // 明確錯站才修復；站內 App、一般子頁、暫時讀不到文件一律不重載。
  function repair(i) {
    var f = frameOf(i), actual = actualHome(i);
    if (!f || actual < 0) return false;
    if (actual === i) { f.__clcRepair = false; return false; }
    if (f.__clcRepair) return true; // 防止服務端循環轉址；不無限重載
    f.__clcRepair = true;
    try { win(i).location.replace(urlFor(i)); } catch (_) {}
    return true;
  }
  // 頁面自己的等待（登入、讀 App 清單、進站畫面）都結束才算好
  function ready(i) {
    var f = frameOf(i); if (!f || !f.__loadAt || Date.now() - f.__loadAt < 300) return false;
    try { var d = f.contentDocument, w = f.contentWindow, vw = w.clcVerseWait;
      // header 先要出來（2026-12-01 Henry：不能內容先出、header 才出），而且畫面 0.4 秒內沒再變
      var h = d.getElementById('clc-header') || d.querySelector('header');
      if (h && !(h.offsetHeight > 20 && h.firstElementChild)) return false;
      if (Date.now() - f.__loadAt < 3000 && Date.now() - (f.__mutAt || 0) < 400) return false; // 最多等穩定 3 秒（一直在動的頁面不卡住）
      return !d.getElementById('clc-site-enter') && !d.getElementById('clc-sso-busy') && !d.documentElement.classList.contains('clc-site-entering') && !(vw && vw.pending && vw.pending() > 0);
    } catch (_) { return false; }
  }
  // 好了（或載完超過 8 秒）：淡入真頁面，再拿掉站卡（頁面底色透明時才不會一直看到經文在轉）
  setInterval(function () { slots.forEach(function (s, i) {
    var f = frameOf(i); if (!f || s.classList.contains('ready')) return;
    if (ready(i) || (f.__loadAt && Date.now() - f.__loadAt > 8000)) {
      s.classList.add('ready');
      setTimeout(function () { var c = s.querySelector('.card'); if (c) c.remove(); }, 300);
    }
  }); }, 250);
  // 只在入口允許、當前站已確認 Superuser、且實際是自己的首頁時打開滑動。
  var allowed = false, preloading = false;
  function stationAtHome(i) {
    try {
      var w = win(i);
      if (actualHome(i) !== i || new URL(w.location.href).searchParams.has('clcInside')) return false;
      var frame = w.document.getElementById('appFrame');
      return !(frame && !frame.hidden && !frame.classList.contains('hidden') && (frame.dataset.src || frame.getAttribute('src')));
    } catch (_) { return false; }
  }
  function canSlide() { return allowed && !pendingPage && !restoringPage && stationAtHome(cur); }
  function scheduleNeighbors() {
    if (!allowed || preloading) return;
    var neighbors = life.missingNeighbors(cur);
    if (!neighbors.length) return;
    preloading = true;
    function next() {
      if (!allowed || !neighbors.length) { preloading = false; return; }
      whenQuiet(function () {
        if (!allowed) { preloading = false; return; }
        load(neighbors.shift());
        if (neighbors.length) setTimeout(next, 1500); else preloading = false;
      });
    }
    next();
  }
  function check() {
    if (exiting) return;
    if (dxEntryLost()) return exitTrack();
    if (recoverAuth()) return;
    if (!frameOf(cur)) load(cur);
    var w = win(cur);
    var mismatch = repair(cur);
    allowed = !mismatch && entryAllowsTrack() && roleOf(w) === 'superuser';
    if (allowed && pendingPage && actualHome(cur) === cur) {
      restoringPage = pendingPage; pendingPage = '';
      try { w.location.replace(restoringPage); } catch (_) { restoringPage = ''; }
    }
    if (allowed) {
      try { localStorage.setItem('clc_track_ok', '1'); } catch (_) {}
      scheduleNeighbors();
    }
    var on = canSlide();
    if (desktop) desktop.refresh();
    if (track.classList.contains('on') !== on) { track.classList.toggle('on', on); track.scrollLeft = track.clientWidth; }
    try { var t = w && w.document.title; if (t && document.title !== t) document.title = t; } catch (_) {}
    if (!mismatch && frameOf(cur)?.__loadAt) syncRoute(false);
  }
  setInterval(check, 400);
  // 重的事（載旁邊的站）等手指停下來、瀏覽器閒下來才做
  var lastTouch = 0;
  function whenQuiet(fn) {
    if (Date.now() - lastTouch < 2500) { setTimeout(function () { whenQuiet(fn); }, 800); return; }
    (window.requestIdleCallback || setTimeout)(fn, { timeout: 3000 });
  }
  function onLoad(i) {
    var f = frameOf(i), w = win(i), d; try { d = f.contentDocument; } catch (_) { return; }
    if (!d) return;
    if (i === cur) {
      restoringPage = '';
      // If the user navigated during authorization, do not override the new page.
      if (pendingPage && actualHome(i) < 0) {
        try { if (pageForSite(w.location.href, i)) pendingPage = ''; } catch (_) {}
      }
    }
    if (repair(i)) { if (i === cur) check(); return; }
    try { new w.MutationObserver(function () { f.__mutAt = Date.now(); }).observe(d.documentElement, { childList: true, subtree: true, attributes: true, attributeFilter: ['class', 'hidden'] }); } catch (_) {}
    ['touchstart', 'touchmove', 'scroll'].forEach(function (t) { d.addEventListener(t, function () { lastTouch = Date.now(); }, { passive: true, capture: true }); });
    // Header 的跨站連結只要求管理器換站，不得把本容器導向別站。
    d.addEventListener('click', function (e) {
      var a = e.target.closest && e.target.closest('#siteSwitcher a[href]');
      if (!a || e.defaultPrevented || e.button || e.ctrlKey || e.metaKey || e.shiftKey || e.altKey || (a.target && a.target !== '_self')) return;
      var target = homeIndex(a.href, w.location.href);
      if (target < 0) return;
      e.preventDefault();
      if (i !== cur || roleOf(w) !== 'superuser' || !entryAllowsTrack()) return;
      var menu = d.getElementById('siteSwitcher');
      if (menu) menu.classList.add('hidden');
      check();
      select(target, true);
    }, true);
    w.addEventListener('clc-admin-changed', check);
    show(i, i === cur);
    if (desktop) desktop.watch(d, function () { return i === cur; });
    pull(d, w, f);
    if (i === cur) check();
  }
  // 背後的站：暫停背景影片（clc-shell-visibility，首頁外觀會聽）
  function show(i, on) { var w = win(i); try { w.__clcShellHidden = !on; w.dispatchEvent(new CustomEvent('clc-shell-visibility', { detail: { visible: on } })); } catch (_) {} }
  // 排列：上一站、這一站、下一站（用 CSS order 排，不移動 iframe，不會重新載入）
  function layout() {
    if (desktop) desktop.hide();
    life.layout(cur, show);
    syncRoute(true);
  }
  function select(i, home) {
    if (!allowed || !entryAllowsTrack() || i < 0 || i >= SITES.length) return false;
    if (i !== cur || home) { pendingPage = ''; restoringPage = ''; }
    load(i);
    // Header 明確選站代表前往目的站首頁；原生滑動則保留已載入的頁面。
    if (home && path(i) && (actualHome(i) !== i || (i === 0 && pageForSite(win(i).location.href, i)))) {
      try { win(i).location.replace(urlFor(i)); } catch (_) {}
    }
    cur = i;
    layout(); check();
    return true;
  }
  var navigation = window.SiteSwitchEngine.navigation({
    track: track, lifecycle: life, current: function () { return cur; },
    canNavigate: canSlide, select: select
  });
  function recover() {
    if (dxEntryLost()) return exitTrack();
    slots.forEach(function (_, i) { repair(i); });
    check();
  }
  addEventListener('pageshow', recover);
  document.addEventListener('visibilitychange', function () { if (!document.hidden) recover(); });
  // 框裡的下拉重新整理（瀏覽器內建的在 iframe 裡不會動）：頁面在頂端往下拉夠遠放開，只重新載入那一站
  function pull(doc, w, f) {
    if (!doc || doc.__clcPull) return; doc.__clcPull = 1;
    var TRIGGER = 70, MAX = 110, y0 = null, x0 = 0, dy = 0;
    function atTop(el) {
      if ((w.scrollY || 0) > 0) return false;
      for (; el && el.nodeType === 1 && el !== doc.body; el = el.parentElement) { if (el.scrollTop > 0) return false; if (/^(input|textarea|select|dialog)$/i.test(el.tagName) || el.isContentEditable) return false; }
      return !doc.querySelector('dialog[open]');
    }
    function reset() { y0 = null; dy = 0; ptr.style.transition = 'opacity .15s, transform .2s'; ptr.style.opacity = 0; ptr.style.transform = 'translateY(-50px)'; }
    doc.addEventListener('touchstart', function (e) { y0 = e.touches.length === 1 && atTop(e.target) ? e.touches[0].clientY : null; x0 = y0 === null ? 0 : e.touches[0].clientX; dy = 0; }, { passive: true });
    doc.addEventListener('touchmove', function (e) {
      if (y0 === null) return;
      if (e.touches.length !== 1 || Math.abs(e.touches[0].clientX - x0) > Math.abs(e.touches[0].clientY - y0)) return reset();
      dy = Math.min(MAX, Math.max(0, (e.touches[0].clientY - y0) * 0.6));
      ptr.style.transition = 'opacity .15s'; ptr.style.opacity = dy > 10 ? Math.min(1, dy / TRIGGER) : 0;
      ptr.style.transform = 'translateY(' + (dy - 40) + 'px) rotate(' + (dy * 4) + 'deg)';
    }, { passive: true });
    doc.addEventListener('touchend', function () {
      if (y0 === null) return; if (dy < TRIGGER) return reset(); reset();
      // A registered in-header App is the active page, not the station desktop.
      var app = doc.getElementById('appFrame');
      if (app && app.dataset.src && !app.classList.contains('hidden')) {
        try { app.contentWindow.location.reload(); } catch (_) {
          try { app.contentWindow.location.replace(app.dataset.src); } catch (_) {}
        }
      } else { try { w.location.reload(); } catch (_) {} }
    });
    doc.addEventListener('touchcancel', reset);
  }
  // Mouse and keyboard enter the same native scroll-snap path as touch.
  function desktopAllowed() {
    if (!canSlide()) return false;
    try {
      var d = win(cur).document;
      return !d.documentElement.classList.contains('dx-locked') &&
        !d.querySelector('dialog[open], .is-dragging, #siteGrid.is-editing, #homeApps.is-editing, .slot-grid.is-editing, .slot-floating, .clc-hmenu');
    } catch (_) { return false; }
  }
  function requestStep(offset) {
    return desktopAllowed() && navigation.request(offset);
  }
  var desktop = window.SiteSwitchEngine.desktop({
    document: document, canSelect: desktopAllowed, request: requestStep,
    label: function (offset) { return ['DX04','YA','SR'][life.adjacent(cur, offset)]; }
  });
  load(cur);
  if (window.CLCVault?.entry === 'dx' && window.CLCVault.entrySession && cur !== 0) load(0); // 從 YA/SR 恢復時先獨立驗證 DX
  layout();
  window.CLCTrack = {
    current: function () { return SITES[cur]; },
    syncRoute: function () { syncRoute(true); },
    frame: function (k) { var i = SITES.indexOf(k); return i < 0 ? null : frameOf(i); },
    // 診斷只讀狀態，沒有帳號、憑證或權限變更接口。
    status: function () { return { entry: window.CLCVault?.entry || '', entrySession: window.CLCVault?.entrySession?.() ?? null, current: SITES[cur], enabled: canSlide(), entryAllowed: entryAllowsTrack(), slots: SITES.map(function (k, i) { var o = observe(i); return { site: k, loaded: !!frameOf(i), path: path(i), role: o.role, signedIn: o.hasUser, sso: o.sso }; }) }; }
  };
})();
