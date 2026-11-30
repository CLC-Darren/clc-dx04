// 從 LinFamily 點進來（網址帶 ?lfhome=…）時，顯示「小助理鈕」（共用 shared/widgets/assist），裡面有 🏠 回 LinFamily 主畫面。同一個分頁內切頁、切分站都會保留。
// 只有 🏠 一項時點一下直接回去；拖開後會多「還原位置」。按住 0.3 秒（電腦直接拖）可拖動。Worker 自動插入各站 HTML。
(function () {
  var script = document.currentScript;
  var configuredHome = script && script.getAttribute('data-home');
  var configuredKey = script && script.getAttribute('data-key');
  if (window.top !== window || (!configuredHome && /^\/lf(\/|$)/.test(location.pathname))) return;
  var home = configuredHome || window.CLCSSO?.entryHome || '';
  if (!home) {
    // DX 也有只載入 Home 的頁面。用同一個入口網址，並支援舊分頁的紀錄。
    var u = new URL(location.href);
    function lfHome(value) {
      try {
        var target = new URL(value);
        if (target.origin === u.origin && /^\/lf(?:\/(?:index(?:\.html)?)?)?$/.test(target.pathname)) return target.origin + '/lf/';
        if (target.origin === 'https://linfamily.pages.dev' && /^\/(?:index(?:\.html)?)?$/.test(target.pathname)) return target.origin + '/';
      } catch (_) {}
      return '';
    }
    home = lfHome(u.searchParams.get('lfhome'));
    if (!home) try {
      home = lfHome(sessionStorage.getItem('lfHome')) ||
        (sessionStorage.getItem('clc_entry_site') === 'lf' ? u.origin + '/lf/' : '');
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
  var SRC = new URL('shared/widgets/assist/assist-bubble.v1.js?v=1', (script && script.src) || location.href).href;
  var HOME = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3 10.5 12 3l9 7.5"/><path d="M5 9.5V20a1 1 0 0 0 1 1h4v-6h4v6h4a1 1 0 0 0 1-1V9.5"/></svg>';
  function add() {
    CLCAssist.get({ key: configuredKey || 'clc_assist' })
      .add({ id: 'home', order: 0, label: '回 LinFamily 主畫面', icon: HOME, onSelect: function () { location.href = home; } });
  }
  function load() {
    if (window.CLCAssist) return add();
    var s = document.createElement('script'); s.src = SRC; s.onload = add; document.head.appendChild(s);
  }
  if (document.body) load(); else document.addEventListener('DOMContentLoaded', load);
})();
