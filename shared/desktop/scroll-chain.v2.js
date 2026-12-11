/* Scroll Chaining Engine 2.0.0 — scoped wheel and touch handoff. */
(function () {
  'use strict';
  const script = document.currentScript;
  const installed = new Map();
  const excluded = 'textarea,select,input,[contenteditable]:not([contenteditable="false"]),dialog,[role="dialog"],[aria-modal="true"],[role="menu"],[data-scroll-chain="off"],.ui-resizable-handle,.widget-resize,.dk-handle,.drag-handle,.reorder-handle,.slot-grid.is-editing';
  const dragging = '.ui-draggable-dragging,.ui-resizable-resizing,.reorder-source,.is-dragging,.is-resizing,.dash-dragging';
  const scrollable = /^(auto|scroll|overlay)$/;
  const blocked = s => /^(contain|none)$/.test(s.overscrollBehaviorY);
  function install({ roots, surfaces = '.todo-scroll,.widget-content,[data-scroll-chain="on"]' }) {
    if (!roots || installed.has(roots)) return;
    const style = document.createElement('style');
    style.textContent = ':is(' + roots + ') :is(' + surfaces + ') { overscroll-behavior-y: auto; }';
    document.head.appendChild(style);
    let touch = null;
    function context(target) {
      const root = target.closest?.(roots);
      if (!root || target.closest(excluded) || root.querySelector(dragging) || document.body.matches(dragging)) return null;
      const surface = target.closest(surfaces);
      return surface && root.contains(surface) ? { target, root } : null;
    }
    function chain(ctx, dy) {
      const list = [], viewport = document.scrollingElement;
      for (let el = ctx.target; el; el = el.parentElement) {
        const s = getComputedStyle(el), isViewport = el === viewport;
        const eligible = isViewport
          ? !/^(hidden|clip)$/.test(s.overflowY) && !/^(hidden|clip)$/.test(getComputedStyle(document.body).overflowY)
          : scrollable.test(s.overflowY);
        if (eligible) {
          const available = Math.max(0, dy < 0 ? el.scrollTop : el.scrollHeight - el.clientHeight - el.scrollTop);
          list.push({ el, available });
          if (blocked(s)) break;
        } else if (blocked(s) && /^(hidden|clip)$/.test(s.overflowY)) break;
        if (isViewport) break;
      }
      return list;
    }
    function distribute(list, dy) {
      let left = dy;
      for (const { el, available } of list) {
        if (Math.abs(left) < 0.5) break;
        const amount = Math.sign(left) * Math.min(Math.abs(left), available);
        if (!amount) continue;
        const before = el.scrollTop;
        el.scrollBy({ top: amount, behavior: 'instant' });
        left -= el.scrollTop - before;
      }
    }
    function wheel(e) {
      if (e.defaultPrevented || !e.cancelable || e.ctrlKey || e.shiftKey || e.altKey || e.metaKey || e.buttons || Math.abs(e.deltaY) <= Math.abs(e.deltaX)) return;
      const ctx = context(e.target); if (!ctx) return;
      const list = chain(ctx, e.deltaY);
      if (!list.length) return;
      const delta = e.deltaY * (e.deltaMode === 1 ? 16 : e.deltaMode === 2 ? list[0].el.clientHeight : 1);
      // Native wheel within the first scroller; explicit transfer for crossing its boundary.
      if (list[0].available >= Math.abs(delta) || !list.some(x => x.available > 0.5)) return;
      e.preventDefault(); distribute(list, delta);
    }
    function start(e) {
      touch = null;
      if (e.touches.length !== 1 || e.defaultPrevented) return;
      const ctx = context(e.target); if (!ctx) return;
      const t = e.touches[0];
      touch = { ctx, id: t.identifier, x: t.clientX, y: t.clientY, last: t.clientY, owned: false };
    }
    function move(e) {
      if (!touch) return;
      if (e.defaultPrevented || !e.cancelable || e.touches.length !== 1 || !context(touch.ctx.target)) { touch = null; return; }
      const t = e.touches[0]; if (t.identifier !== touch.id) { touch = null; return; }
      const dx = t.clientX - touch.x, dy = touch.last - t.clientY;
      if (!touch.owned) {
        const vertical = touch.y - t.clientY;
        if (Math.abs(dx) > Math.abs(vertical)) { touch = null; return; }
        if (!vertical) return;
        // Claim before native touch latching. If the whole chain is at its edge, leave pull-to-refresh native.
        const list = chain(touch.ctx, vertical);
        if (!list.some(x => x.available > 0.5)) { touch = null; return; }
        touch.owned = true;
      }
      touch.last = t.clientY;
      e.preventDefault();
      if (dy) distribute(chain(touch.ctx, dy), dy);
    }
    const end = () => { touch = null; };
    document.addEventListener('wheel', wheel, { passive: false });
    document.addEventListener('touchstart', start, { passive: true });
    document.addEventListener('touchmove', move, { passive: false });
    document.addEventListener('touchend', end, { passive: true });
    document.addEventListener('touchcancel', end, { passive: true });
    installed.set(roots, true);
  }
  window.ClcScrollChain = { version: '2.0.0', install };
  if (script?.dataset.scrollChainRoots) install({ roots: script.dataset.scrollChainRoots, surfaces: script.dataset.scrollChainSurfaces || undefined });
})();
