/* LF / DX 首頁 Scroll Chaining：原生垂直捲動優先，僅補桌面 wheel 到邊界時的接續。
 * 不改 GridStack 排列、拖曳、手勢、彈窗或整頁的 overscroll 設定。
 * 參考 https://developer.mozilla.org/en-US/docs/Web/CSS/overscroll-behavior
 */
(function () {
  'use strict';
  const roots = '#lfApps, #lfFamilyDesk, #dxDesk, #dxUtility';
  const excluded = 'textarea, select, input, [contenteditable]:not([contenteditable="false"]), dialog, [role="dialog"], [aria-modal="true"], [role="menu"], [data-scroll-chain="off"], .ui-resizable-handle';
  const activeDrag = '.ui-draggable-dragging, .ui-resizable-resizing, .reorder-source, .is-dragging, .is-resizing';
  const scrollable = /^(auto|scroll|overlay)$/;
  const stopsChain = style => /^(contain|none)$/.test(style.overscrollBehaviorY);
  const canMove = (el, dy) => dy < 0
    ? el.scrollTop > 1
    : el.scrollHeight - el.clientHeight - el.scrollTop > 1;

  function onWheel(e) {
    if (e.defaultPrevented || !e.cancelable || e.ctrlKey || e.shiftKey || e.altKey || e.metaKey ||
        e.buttons || Math.abs(e.deltaY) <= Math.abs(e.deltaX)) return;
    const root = e.currentTarget, target = e.target;
    if (!target.closest || target.closest(excluded) || root.querySelector(activeDrag) ||
        document.body.classList.contains('dash-dragging')) return;

    let inner = false;
    const viewport = document.scrollingElement;
    for (let el = target; el; el = el.parentElement) {
      const style = getComputedStyle(el);
      const isViewport = el === viewport;
      const eligible = isViewport
        ? !/^(hidden|clip)$/.test(style.overflowY) &&
          !(style.overflowY === 'visible' && /^(hidden|clip)$/.test(getComputedStyle(document.body).overflowY))
        : scrollable.test(style.overflowY);
      if (eligible) {
        if (canMove(el, e.deltaY)) {
          if (!inner) return; // 原生處理部件內部或一般整頁捲動。
          const unit = e.deltaMode === 1 ? 16 : e.deltaMode === 2 ? el.clientHeight : 1;
          e.preventDefault();
          el.scrollBy({ top: e.deltaY * unit, behavior: 'instant' });
          return;
        }
        if (stopsChain(style)) return; // 保留明確的隔離邊界。
        if (root.contains(el) && el !== root && el.scrollHeight > el.clientHeight + 1) inner = true;
      } else if (style.overflowY === 'hidden' && stopsChain(style)) {
        return;
      }
      if (isViewport) return;
    }
  }

  function install() {
    if (document.getElementById('clc-home-scroll-chain-v1')) return;
    const style = document.createElement('style');
    style.id = 'clc-home-scroll-chain-v1';
    // 只解除首頁卡片的舊版 contain；不動對話框、聊天室、頁面外層的防誤觸設定。
    style.textContent = ':is(' + roots + ') :is(.todo-scroll,.widget-content) { overscroll-behavior-y: auto; }';
    document.head.appendChild(style);
    document.querySelectorAll(roots).forEach(root => root.addEventListener('wheel', onWheel, { passive: false }));
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', install, { once: true });
  else install();
})();
