// 換站軌道（說明在 sites/index.html）
(function () {
  var SITES = ['dx', 'ya', 'sr'], HOMES = ['/', '/ya/', '/sr/'];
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
  var verse = window.clcVerseWait ? Math.floor(Math.random() * (window.clcVerseWait.count || 1)) : -1;
  var isHome = function (p) { return /^\/(?:(?:ya|sr)\/)?(?:index\.html)?$/.test(p); };
  function homeIndex(href, base) {
    try {
      var u = new URL(href, base || location.href);
      if (u.origin !== location.origin || !isHome(u.pathname)) return -1;
      return /^\/ya\//.test(u.pathname) ? 1 : /^\/sr\//.test(u.pathname) ? 2 : 0;
    } catch (_) { return -1; }
  }
  function urlFor(i) { var u = new URL(HOMES[i], location.href); if (lfhome) u.searchParams.set('lfhome', lfhome); return u.href; }
  var slots = SITES.map(function (k, i) { var s = document.createElement('div'); s.className = 'slot'; s.dataset.site = k; track.appendChild(s); return s; });
  function frameOf(i) { return slots[i].querySelector('iframe'); }
  function load(i) {
    var s = slots[i]; if (frameOf(i)) return;
    try { if (window.CLCSiteEnter) { var c = window.CLCSiteEnter.cover(i, verse); c.classList.add('card'); s.appendChild(c); } } catch (_) {}
    var f = document.createElement('iframe'); f.title = SITES[i].toUpperCase();
    f.setAttribute('allow', 'autoplay; fullscreen; clipboard-write; microphone; camera; geolocation');
    f.addEventListener('load', function () { f.__loadAt = Date.now(); onLoad(i); });
    f.src = urlFor(i); // 建立時就設好：不會多一筆瀏覽紀錄
    s.appendChild(f);
  }
  function win(i) { try { return frameOf(i).contentWindow; } catch (_) { return null; } }
  function path(i) { try { return win(i).location.pathname; } catch (_) { return ''; } }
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
  // 能不能左右滑：這一站確定是能換站的人（isSuperuser），而且還在首頁（開了 App 就鎖住，返回首頁再打開）
  var allowed = false;
  function canSlide() { return allowed && isHome(path(cur)); }
  function check() {
    var w = win(cur);
    if (!allowed && w && w.isSuperuser) {
      allowed = true;
      try { localStorage.setItem('clc_track_ok', '1'); } catch (_) {}
      // 固定本輪預載目標；使用者滑動不能改變第二次預載的站。
      var neighbors = [(cur + 1) % 3, (cur + 2) % 3];
      whenQuiet(function () { if (allowed) load(neighbors[0]); setTimeout(function () { whenQuiet(function () { if (allowed) load(neighbors[1]); }); }, 1500); });
    }
    var on = canSlide();
    if (track.classList.contains('on') !== on) { track.classList.toggle('on', on); track.scrollLeft = track.clientWidth; }
    try { var t = w && w.document.title; if (t && document.title !== t) document.title = t; } catch (_) {}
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
    try { new w.MutationObserver(function () { f.__mutAt = Date.now(); }).observe(d.documentElement, { childList: true, subtree: true, attributes: true, attributeFilter: ['class', 'hidden'] }); } catch (_) {}
    ['touchstart', 'touchmove', 'scroll'].forEach(function (t) { d.addEventListener(t, function () { lastTouch = Date.now(); }, { passive: true, capture: true }); });
    // Header 的跨站連結只要求管理器換站，不得把本容器導向別站。
    d.addEventListener('click', function (e) {
      var a = e.target.closest && e.target.closest('#siteSwitcher a[href]');
      if (!a || e.defaultPrevented || e.button || e.ctrlKey || e.metaKey || e.shiftKey || e.altKey || (a.target && a.target !== '_self')) return;
      var target = homeIndex(a.href, w.location.href);
      if (target < 0) return;
      e.preventDefault();
      if (i !== cur || !w.isSuperuser || !allowed) return;
      var menu = d.getElementById('siteSwitcher');
      if (menu) menu.classList.add('hidden');
      select(target, true);
    }, true);
    show(i, i === cur);
    pull(d, w, f);
    if (i === cur) check();
  }
  // 背後的站：暫停背景影片（clc-shell-visibility，首頁外觀會聽）
  function show(i, on) { var w = win(i); try { w.__clcShellHidden = !on; w.dispatchEvent(new CustomEvent('clc-shell-visibility', { detail: { visible: on } })); } catch (_) {} }
  // 排列：上一站、這一站、下一站（用 CSS order 排，不移動 iframe，不會重新載入）
  function layout() {
    slots.forEach(function (s, i) { var pos = (i - cur + 3) % 3; s.style.order = pos === 0 ? 1 : pos === 1 ? 2 : 0; show(i, i === cur); });
    track.scrollLeft = track.clientWidth;
    var u = new URL(location.href); u.searchParams.set('site', SITES[cur]);
    try { history.replaceState(history.state, '', u.pathname + u.search); } catch (_) {}
    try { if (window.parent !== window && parent.lfShellSyncUrl) parent.lfShellSyncUrl(); } catch (_) {}
  }
  function select(i, home) {
    if (!allowed || i < 0 || i >= SITES.length) return false;
    load(i);
    // Header 明確選站代表前往目的站首頁；原生滑動則保留已載入的頁面。
    if (home && path(i) && homeIndex(win(i).location.href) !== i) {
      try { win(i).location.replace(urlFor(i)); } catch (_) {}
    }
    cur = i;
    layout(); check();
    return true;
  }
  function settled() {
    var idx = Math.round(track.scrollLeft / track.clientWidth);
    if (!allowed || !track.clientWidth || idx === 1) return;
    select((cur + (idx === 2 ? 1 : 2)) % 3, false);
  }
  var tm = null;
  if ('onscrollend' in window) track.addEventListener('scrollend', settled);
  else track.addEventListener('scroll', function () { clearTimeout(tm); tm = setTimeout(settled, 150); }, { passive: true }); // Safari 沒有 scrollend
  addEventListener('resize', function () { track.scrollLeft = track.clientWidth; });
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
    doc.addEventListener('touchend', function () { if (y0 === null) return; if (dy < TRIGGER) return reset(); reset(); try { w.location.reload(); } catch (_) {} });
    doc.addEventListener('touchcancel', reset);
  }
  load(cur); layout();
  window.CLCTrack = { current: function () { return SITES[cur]; }, frame: function (k) { return frameOf(SITES.indexOf(k)); } };
})();
