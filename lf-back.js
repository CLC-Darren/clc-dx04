// 從 LinFamily 點進來（網址帶 ?lfhome=…）時，顯示「小助理鈕」（共用 shared/widgets/assist），裡面有 🏠 回 LinFamily 主畫面。同一個分頁內切頁、切分站都會保留。
// 選單固定有 🏠 和 🎵（有 Brain Dump 權限的人多一顆 🎙️，和 🎵 一樣回 LF 外殼打開；權限由 LF 的 js/lf-dump.js 記在 clc_dump_ok）：🎵 回 LF 打開播放器（clc-dx04 上會把目前這頁開在 LF 外殼框裡，聽歌時可以繼續用這頁）。按住 0.3 秒（電腦直接拖）可拖動。Worker 自動插入各站 HTML。
(function () {
  var script = document.currentScript;
  var configuredHome = script && script.getAttribute('data-home');
  var configuredKey = script && script.getAttribute('data-key');
  var CP = window.CLCPath || { v: function (p) { return p; }, r: function (p) { return p; } }; // LF 網域掛載：虛擬路徑
  if (window.top !== window || (!configuredHome && /^\/lf(\/|$)/.test(CP.v(location.pathname)))) return;
  if (!configuredHome && window.CLCVault && window.CLCVault.entry !== 'lf') return;
  var home = configuredHome || window.CLCSSO?.entryHome || '';
  if (!home) {
    // DX 也有只載入 Home 的頁面。用同一個入口網址，並支援舊分頁的紀錄。
    var u = new URL(location.href);
    function lfHome(value) {
      try {
        var target = new URL(value);
        if (target.origin === u.origin && /^\/lf(?:\/(?:index(?:\.html)?)?)?$/.test(CP.v(target.pathname))) return target.origin + CP.r('/lf/');
        if (target.origin === 'https://linfamily.pages.dev' && /^\/(?:index(?:\.html)?)?$/.test(target.pathname)) return target.origin + '/';
      } catch (_) {}
      return '';
    }
    home = lfHome(u.searchParams.get('lfhome'));
    if (!home) try {
      home = lfHome(sessionStorage.getItem('lfHome')) ||
        (sessionStorage.getItem('clc_entry_site') === 'lf' ? u.origin + CP.r('/lf/') : '');
    } catch (_) {}
  }
  if (!configuredHome && home) {
    var absoluteHome = new URL(home, location.href).href;
    try { sessionStorage.setItem('lfHome', absoluteHome); } catch (_) {}
    try {
      var current = new URL(location.href);
      current.searchParams.set('lfhome', absoluteHome);
      history.replaceState(history.state, '', current.href);
    } catch (_) {}
  }
  if (!home) return;
  var SRC = new URL('shared/widgets/assist/assist-bubble.v1.js?v=32', (script && script.src) || location.href).href;
  var HOME = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3 10.5 12 3l9 7.5"/><path d="M5 9.5V20a1 1 0 0 0 1 1h4v-6h4v6h4a1 1 0 0 0 1-1V9.5"/></svg>';
  var NOTE = HOME.replace(/<path[\s\S]*<\/svg>$/, '<path d="M9 18V5l12-2v13"/><circle cx="6" cy="18" r="3"/><circle cx="18" cy="16" r="3"/></svg>');
  // 🎵／🎙️ 都回 LF 外殼：同網域時把這頁開在框裡，功能面板開在旁邊，這頁照常可以用
  function musicUrl(what) {
    var u = new URL(home, location.href);
    u.searchParams.set(what || 'music', '1');
    // 同網域的 LF（clc-dx04/lf/）有外殼模式：把這頁開在框裡，播放器開在旁邊
    if (u.origin === location.origin) u.searchParams.set('app', location.href);
    return u.href;
  }
  var MIC = HOME.replace(/<path[\s\S]*<\/svg>$/, '<rect x="9" y="2" width="6" height="12" rx="3"/><path d="M5 10v1a7 7 0 0 0 14 0v-1"/><path d="M12 18v4"/></svg>');
  function canDump() { try { var m = JSON.parse(localStorage.getItem('clc_dump_ok') || 'null'); return !!(m && m.t > Date.now() - 864e5); } catch (_) { return false; } }
  function add() {
    var ab = CLCAssist.get({ key: configuredKey || 'clc_assist' });
    if (canDump()) ab.add({ id: 'dump', order: 2, label: 'Brain Dump', icon: MIC, onSelect: function () { location.href = musicUrl('dump'); } });
    ab
      .add({ id: 'home', order: 0, label: '回 LinFamily 主畫面', icon: HOME, onSelect: function () { location.href = home; } })
      .add({ id: 'music', order: 1, label: '音樂', icon: NOTE, onSelect: function () { location.href = musicUrl(); } });
  }
  function load() {
    if (window.CLCAssist) return add();
    var s = document.createElement('script'); s.src = SRC; s.onload = add; document.head.appendChild(s);
  }
  if (document.body) load(); else document.addEventListener('DOMContentLoaded', load);
})();
