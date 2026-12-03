// DX/YA/SR 皇冠選單：同頁與 iframe 的點擊不共用事件樹。
(function () {
  if (window.CLC_CROWN_DISMISS_INSTALLED) return;
  window.CLC_CROWN_DISMISS_INSTALLED = true;
  const menu = () => document.getElementById('adminDropdown');
  const button = () => document.getElementById('adminLoginBtn');
  const close = () => menu()?.classList.add('hidden');
  const outside = e => {
    const m = menu(), b = button();
    if (m && !m.classList.contains('hidden') && !m.contains(e.target) && !b?.contains(e.target)) close();
  };
  // capture：即使內容元件停止冒泡，也不能阻止外部點擊收合。
  const watched = new WeakSet();
  function watch(doc) {
    if (!doc || watched.has(doc)) return;
    watched.add(doc);
    const action = doc === document ? outside : close;
    for (const type of ['pointerdown', 'click']) doc.addEventListener(type, action, true);
    doc.addEventListener('keydown', e => { if (e.key === 'Escape') close(); }, true);
    // 跨網域不能讀取內容；改看瀏覽器將焦點轉入 iframe 的訊號。
    doc.defaultView?.addEventListener('blur', () => {
      setTimeout(() => { if (doc.activeElement?.tagName === 'IFRAME') close(); }, 0);
    });
    function frame(f) { try { watch(f.contentDocument); } catch (_) {} }
    doc.addEventListener('load', e => { if (e.target?.tagName === 'IFRAME') frame(e.target); }, true);
    doc.querySelectorAll('iframe').forEach(frame);
  }
  watch(document);
  window.addEventListener('clc-shell-visibility', e => { if (e.detail?.visible === false) close(); });
})();
