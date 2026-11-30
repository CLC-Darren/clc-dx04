/*!
 * CLC 共用：小助理鈕（浮動快捷選單）v1 — clc-dx04/shared/widgets/assist/assist-bubble.v1.js
 * 一顆半透明圓鈕，貼在左右邊緣只露一半（同原本的 🏠）。點一下往畫面中間冒出一排圓形子按鈕，旁邊有文字
 * （Android Material「speed dial」）；拖曳、吸邊照 iPhone AssistiveTouch。點外面、按 Esc 收起（點的東西照常有作用）。
 *   - 只有一個選項時，點一下直接執行，圓鈕顯示那個項目的圖示（例如別站只有 🏠）。
 *   - 手機按住約 0.3 秒、電腦直接拖；放開時一律吸到最近的左／右邊（同 iPhone AssistiveTouch）。位置記在這台裝置（同網域共用一份）。
 *   - 還原預設：拖的時候，預設位置會出現虛線圓框，拖到框附近放開就吸回原位。
 *     另外電腦按右鍵、手機長按不動放開，會跳出小選單「回到預設位置」（長按後一移動就變拖曳，同 iPhone 主畫面圖示）。
 *
 *   const ab = CLCAssist.get({ key, side: 'left', bottom, color });  // 同一頁只有一顆；之後再呼叫回傳同一個（以第一次的設定為準）
 *     key：位置存在 localStorage 的名字（預設 clc_assist）；side：預設貼哪邊；bottom：預設時圓鈕中心離畫面底部幾 px（數字或函式，預設 100＋安全區）
 *   ab.add({ id, label, icon: '<svg…>', onSelect() {}, order: 0, hidden: false })   ab.update(id, { hidden: true, … })   ab.remove(id)
 *   ab.setActive(true|false)   // 例如音樂播放中：圓鈕顯示跳動的音波
 *   ab.hide(true|false)  ab.open()  ab.close()  ab.rect()  ab.pos() → { side: 'left'|'right', float, top, left }  ab.el
 * 全部選項都藏起來（或還沒加）時，整顆鈕不顯示。
 */
(function (root) {
  'use strict';
  if (root.CLCAssist) return; // 同一頁被載入兩次（例如音樂和 Brain Dump 各載一次）時，沿用第一份，才不會出現兩顆鈕
  var inst = null;
  var SV = function (d) { return '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' + d + '</svg>'; };
  var I = {
    menu: SV('<circle cx="8" cy="8" r="1.6"/><circle cx="16" cy="8" r="1.6"/><circle cx="8" cy="16" r="1.6"/><circle cx="16" cy="16" r="1.6"/>'),
    x: SV('<path d="M6 6l12 12M18 6 6 18"/>'),
    reset: SV('<path d="M3 12a9 9 0 1 0 3-6.7"/><path d="M3 4v5h5"/>'),
    eq: '<span class="cab-eq" aria-hidden="true"><i></i><i></i><i></i></span>'
  };
  var CSS = '.cab-main{position:fixed;z-index:2147483000;width:44px;height:44px;border-radius:22px;border:0;margin:0;padding:0;display:grid;place-items:center;' +
    'background:rgba(28,28,28,.45);color:#fff;opacity:.28;-webkit-backdrop-filter:blur(8px);backdrop-filter:blur(8px);box-shadow:0 2px 8px rgba(0,0,0,.15);' +
    'cursor:pointer;touch-action:none;user-select:none;-webkit-user-select:none;-webkit-touch-callout:none;-webkit-tap-highlight-color:transparent;overflow:hidden;font:inherit;' +
    'transition:opacity .2s,width .2s ease,border-radius .2s ease,left .25s ease,top .25s ease,transform .15s,box-shadow .15s}' +
    '.cab-main[hidden]{display:none}.cab-main>*{display:block;pointer-events:none;flex:none;transition:transform .2s}.cab-main svg{width:22px;height:22px}' +
    '.cab-main.cab-l{width:22px;border-radius:0 22px 22px 0}.cab-main.cab-r{width:22px;border-radius:22px 0 0 22px}' +
    '.cab-main.cab-l>*{transform:translateX(-11px)}.cab-main.cab-r>*{transform:translateX(11px)}' + // 收起時圖示正好切在螢幕邊緣，只露一半
    '@media (hover:none),(pointer:coarse){.cab-main.cab-l,.cab-main.cab-r{width:34px}.cab-main.cab-l>*{transform:translateX(-2px)}.cab-main.cab-r>*{transform:translateX(2px)}}' + // 手機多露一點，好按
    '.cab-main.cab-on{opacity:.55}' +
    '.cab-main.cab-press,.cab-main.cab-open,.cab-main:focus-visible{opacity:.92;outline:none}' +
    '.cab-main.cab-l.cab-press,.cab-main.cab-r.cab-press,.cab-main.cab-l.cab-open,.cab-main.cab-r.cab-open,.cab-main.cab-l:focus-visible,.cab-main.cab-r:focus-visible{width:50px}' +
    '.cab-main.cab-press>*,.cab-main.cab-open>*,.cab-main:focus-visible>*{transform:none}' +
    '@media (hover:hover){.cab-main:hover{opacity:.92}.cab-main.cab-l:hover,.cab-main.cab-r:hover{width:50px}.cab-main:hover>*{transform:none}}' +
    '.cab-main.cab-lift{transition:opacity .2s,transform .15s,box-shadow .15s;opacity:.95;width:44px;border-radius:22px;transform:scale(1.12);box-shadow:0 6px 18px rgba(0,0,0,.3)}.cab-main.cab-lift>*{transform:none}' +
    '.cab-ghost{position:fixed;z-index:2147482999;width:44px;height:44px;box-sizing:border-box;border-radius:50%;border:2px dashed rgba(120,120,120,.75);' +
    'background:rgba(255,255,255,.18);pointer-events:none;opacity:0;transition:opacity .15s,transform .15s,border-color .15s}' +
    '.cab-ghost.cab-show{opacity:1}.cab-ghost.cab-near{transform:scale(1.2);border-color:#2f7cf6;background:rgba(47,124,246,.15)}' +
    '.cab-ctx{position:fixed;z-index:2147483001;display:flex;align-items:center;gap:8px;min-height:40px;padding:0 14px;border:0;border-radius:10px;margin:0;cursor:pointer;' +
    'background:rgba(28,28,28,.9);color:#fff;font:500 14px/1.2 "CLC Arial",Arial,"Microsoft JhengHei","PingFang TC",sans-serif;box-shadow:0 4px 14px rgba(0,0,0,.3);white-space:nowrap;-webkit-tap-highlight-color:transparent}' +
    '.cab-ctx svg{width:18px;height:18px}.cab-ctx:disabled{opacity:.6;cursor:default}.cab-ctx:focus-visible{outline:2px solid #fff;outline-offset:2px}' +
    '.cab-eq{display:flex!important;gap:2px;align-items:flex-end;height:16px}.cab-eq i{width:3px;height:6px;background:currentColor;border-radius:1px;animation:cabEq 1s ease-in-out infinite}' +
    '.cab-eq i:nth-child(2){animation-delay:-.4s}.cab-eq i:nth-child(3){animation-delay:-.7s}@keyframes cabEq{0%,100%{height:4px}50%{height:16px}}' +
    '.cab-item{position:fixed;z-index:2147483001;display:flex;align-items:center;gap:8px;border:0;margin:0;padding:0;background:none;cursor:pointer;color:#fff;' +
    'font:500 14px/1.2 "CLC Arial",Arial,"Microsoft JhengHei","PingFang TC",sans-serif;-webkit-tap-highlight-color:transparent;-webkit-user-select:none;user-select:none;' +
    'opacity:0;transform:scale(.6);transition:opacity .16s ease,transform .16s ease}' +
    '.cab-item.cab-in{opacity:1;transform:none}.cab-item.cab-rr{flex-direction:row-reverse}.cab-item:focus-visible{outline:none}' +
    '.cab-dot{width:44px;height:44px;border-radius:50%;display:grid;place-items:center;flex:none;background:rgba(28,28,28,.85);box-shadow:0 2px 8px rgba(0,0,0,.28)}.cab-dot svg{width:22px;height:22px}' +
    '.cab-lab{padding:6px 10px;border-radius:8px;background:rgba(28,28,28,.85);white-space:nowrap;box-shadow:0 2px 8px rgba(0,0,0,.2)}' +
    '.cab-item:focus-visible .cab-dot{outline:2px solid #fff;outline-offset:2px}' +
    '@media (hover:hover){.cab-item:hover .cab-dot,.cab-item:hover .cab-lab{background:rgba(28,28,28,.96)}}' +
    '@media (prefers-reduced-motion:reduce){.cab-main,.cab-item{transition:none}.cab-eq i{animation:none;height:10px}}';

  function safeBottom() {
    var p = document.createElement('div');
    p.style.cssText = 'position:fixed;left:0;bottom:0;width:0;height:env(safe-area-inset-bottom,0px);visibility:hidden;pointer-events:none';
    document.body.appendChild(p); var v = p.offsetHeight || 0; p.remove(); return v;
  }

  function create(o) {
    var SIZE = 44, GAP = 10, key = o.key || 'clc_assist';
    var DEF_EDGE = o.side === 'right' ? 'right' : 'left';
    var items = [], active = false, hidden = false, isOpen = false, nodes = [];
    var sb = safeBottom();
    function defBottom() { var b = o.bottom; return b == null ? 100 + sb : typeof b === 'function' ? b() : b; }
    // pos：edge＝'left'|'right'（吸邊）或 ''（浮動，用 x）；y＝圓心高度占畫面比例；y＝null＝預設高度
    var pos = { edge: DEF_EDGE, y: null };
    try {
      var s = JSON.parse(localStorage.getItem(key) || 'null');
      if (s && typeof s.y === 'number' && s.y >= 0 && s.y <= 1 && (s.edge === 'left' || s.edge === 'right' || (s.edge === '' && s.x >= 0 && s.x <= 1))) pos = s;
    } catch (_) {}
    function isDefault() { return pos.edge === DEF_EDGE && pos.y == null; }
    function save() { try { if (isDefault()) localStorage.removeItem(key); else localStorage.setItem(key, JSON.stringify(pos)); } catch (_) {} }

    if (!document.getElementById('cabCss')) { var st = document.createElement('style'); st.id = 'cabCss'; st.textContent = CSS; document.head.appendChild(st); }
    var main = document.createElement('button');
    main.type = 'button'; main.className = 'cab-main'; main.hidden = true;
    main.setAttribute('aria-haspopup', 'menu'); main.setAttribute('aria-expanded', 'false');
    if (o.color) main.style.background = o.color;
    document.body.appendChild(main);

    function centerY() { return pos.y == null ? innerHeight - defBottom() : pos.y * innerHeight; }
    function place() {
      main.classList.toggle('cab-l', pos.edge === 'left');
      main.classList.toggle('cab-r', pos.edge === 'right');
      main.style.top = Math.min(innerHeight - SIZE - 8, Math.max(8, centerY() - SIZE / 2)) + 'px';
      if (pos.edge === 'left') { main.style.left = '0px'; main.style.right = ''; }
      else if (pos.edge === 'right') { main.style.left = ''; main.style.right = '0px'; }
      else { main.style.right = ''; main.style.left = Math.min(innerWidth - SIZE - 8, Math.max(8, pos.x * innerWidth - SIZE / 2)) + 'px'; }
    }

    function shown() { return items.filter(function (it) { return !it.hidden; }).sort(function (a, b) { return (a.order || 0) - (b.order || 0); }); }
    function choices() { return shown(); }
    function render() {
      var v = shown();
      main.hidden = hidden || !v.length;
      if (!v.length && isOpen) close();
      var one = v.length === 1 && choices().length === 1;
      main.innerHTML = isOpen ? I.x : active ? I.eq : v.length === 1 ? v[0].icon : I.menu;
      main.classList.toggle('cab-on', active);
      main.setAttribute('aria-label', isOpen ? '收起選單' : one ? v[0].label : '快捷選單');
      main.title = main.getAttribute('aria-label');
      if (one) main.removeAttribute('aria-haspopup'); else main.setAttribute('aria-haspopup', 'menu');
      if (isOpen) layout();
    }

    // ---------- 展開選單：圓鈕在下半部就往上長，在上半部就往下長；水平往畫面中間 ----------
    function clear() { nodes.forEach(function (n) { n.remove(); }); nodes = []; }
    function layout() {
      clear();
      var r = main.getBoundingClientRect(), mx = r.left + r.width / 2, my = r.top + r.height / 2;
      var side = pos.edge || (mx < innerWidth / 2 ? 'left' : 'right');
      var cx = side === 'left' ? Math.max(12 + SIZE / 2, mx) : Math.min(innerWidth - 12 - SIZE / 2, mx);
      var up = my > innerHeight / 2, list = choices();
      list.forEach(function (it, i) {
        var b = document.createElement('button');
        b.type = 'button'; b.className = 'cab-item' + (side === 'right' ? ' cab-rr' : ''); b.setAttribute('role', 'menuitem');
        b.innerHTML = '<span class="cab-dot">' + it.icon + '</span><span class="cab-lab"></span>';
        b.querySelector('.cab-lab').textContent = it.label;
        var y = my + (up ? -1 : 1) * (i + 1) * (SIZE + GAP) - SIZE / 2;
        b.style.top = Math.max(8, Math.min(innerHeight - SIZE - 8, y)) + 'px';
        if (side === 'left') b.style.left = (cx - SIZE / 2) + 'px'; else b.style.right = (innerWidth - cx - SIZE / 2) + 'px';
        b.style.transformOrigin = (side === 'left' ? '22px ' : 'calc(100% - 22px) ') + (up ? '100%' : '0');
        b.style.transitionDelay = (i * 30) + 'ms';
        b.addEventListener('click', function () { close(); if (it.onSelect) it.onSelect(); });
        document.body.appendChild(b); nodes.push(b);
      });
      requestAnimationFrame(function () { nodes.forEach(function (n) { n.classList.add('cab-in'); }); });
    }
    function open(focusFirst) {
      if (isOpen || main.hidden) return;
      isOpen = true; main.classList.add('cab-open'); main.setAttribute('aria-expanded', 'true');
      render();
      if (focusFirst && nodes[0]) nodes[0].focus();
    }
    function close() {
      if (!isOpen) return;
      var had = nodes.indexOf(document.activeElement) >= 0;
      isOpen = false; main.classList.remove('cab-open'); main.setAttribute('aria-expanded', 'false');
      clear(); render();
      if (had) main.focus();
    }
    function activate(kb) {
      var c = choices();
      if (c.length === 1) { if (c[0].onSelect) c[0].onSelect(); return; }
      if (isOpen) close(); else open(kb);
    }

    // ---------- 拖曳：手機按住 0.3 秒、電腦直接拖 ----------
    var hold = null, lifted = false, moved = false, ptype = '', sx = 0, sy = 0, dx = 0, dy = 0, dragged = false, near = false;
    // 小選單：只有「回到預設位置」
    var ctx = null;
    function hideCtx() { if (ctx) { ctx.remove(); ctx = null; } }
    function showCtx() {
      close(); hideCtx();
      var r = main.getBoundingClientRect(), left = r.left + r.width / 2 < innerWidth / 2;
      ctx = document.createElement('button'); ctx.type = 'button'; ctx.className = 'cab-ctx'; ctx.setAttribute('role', 'menuitem');
      ctx.innerHTML = I.reset + '<span>' + (isDefault() ? '已在預設位置' : '回到預設位置') + '</span>';
      ctx.disabled = isDefault();
      ctx.addEventListener('click', function () { hideCtx(); pos = { edge: DEF_EDGE, y: null }; save(); place(); render(); main.focus(); });
      document.body.appendChild(ctx);
      ctx.style.top = Math.max(8, Math.min(innerHeight - ctx.offsetHeight - 8, r.top + r.height / 2 - ctx.offsetHeight / 2)) + 'px';
      if (left) ctx.style.left = (Math.max(r.right, 44) + 8) + 'px'; else ctx.style.right = (innerWidth - Math.min(r.left, innerWidth - 44) + 8) + 'px';
      if (!ctx.disabled) ctx.focus();
    }
    var ghost = document.createElement('div'); ghost.className = 'cab-ghost'; ghost.setAttribute('aria-hidden', 'true');
    // 預設位置的圓心（虛線框畫在這裡；貼邊時框露出一半，和圓鈕預設樣子一樣）
    function home() { return { x: DEF_EDGE === 'left' ? 0 : innerWidth, y: Math.min(innerHeight - SIZE / 2 - 8, Math.max(SIZE / 2 + 8, innerHeight - defBottom())) }; }
    function lift() {
      lifted = true; close(); main.classList.add('cab-lift'); if (navigator.vibrate) navigator.vibrate(10);
      var h = home(); document.body.appendChild(ghost);
      ghost.style.left = (h.x - SIZE / 2) + 'px'; ghost.style.top = (h.y - SIZE / 2) + 'px';
      ghost.classList.remove('cab-near'); requestAnimationFrame(function () { ghost.classList.add('cab-show'); });
    }
    main.addEventListener('pointerdown', function (e) {
      ptype = e.pointerType;
      if (e.button > 0) return;
      var r = main.getBoundingClientRect();
      sx = e.clientX; sy = e.clientY; dx = sx - (r.left + r.width / 2); dy = sy - (r.top + r.height / 2);
      lifted = false; moved = false; dragged = false; hideCtx(); main.classList.add('cab-press');
      try { main.setPointerCapture(e.pointerId); } catch (_) {}
      hold = e.pointerType === 'mouse' ? 'mouse' : setTimeout(lift, 300);
    });
    main.addEventListener('pointermove', function (e) {
      if (!hold) return;
      var d = Math.hypot(e.clientX - sx, e.clientY - sy);
      if (hold === 'mouse' && !lifted && d > 6) lift();
      if (!lifted) { if (d > 10) { clearTimeout(hold); hold = null; main.classList.remove('cab-press'); } return; }
      if (!moved && d < 10) return;   // 長按後還沒移動：先不動（放開＝跳出小選單）
      moved = true; e.preventDefault();
      main.classList.remove('cab-l', 'cab-r');
      var cx = Math.min(innerWidth - SIZE / 2, Math.max(SIZE / 2, e.clientX - dx)), cy = Math.min(innerHeight - SIZE / 2, Math.max(SIZE / 2, e.clientY - dy));
      main.style.right = ''; main.style.left = (cx - SIZE / 2) + 'px'; main.style.top = (cy - SIZE / 2) + 'px';
      var h = home(), n = Math.hypot(cx - h.x, cy - h.y) < 56;
      if (n !== near) { near = n; ghost.classList.toggle('cab-near', n); if (n && navigator.vibrate) navigator.vibrate(8); }
    });
    function drop() {
      main.classList.remove('cab-press');
      if (hold && hold !== 'mouse') clearTimeout(hold);
      hold = null;
      if (!lifted) return;
      lifted = false; dragged = true; main.classList.remove('cab-lift'); ghost.classList.remove('cab-show', 'cab-near'); ghost.remove();
      if (!moved) { near = false; place(); showCtx(); return; }   // 長按不動放開：小選單
      var r = main.getBoundingClientRect(), cx = r.left + r.width / 2, cy = r.top + r.height / 2;
      // 拖到虛線框附近＝回預設；其他一律吸到最近的一邊
      pos = near ? { edge: DEF_EDGE, y: null } : { edge: cx < innerWidth / 2 ? 'left' : 'right', y: cy / innerHeight };
      near = false; save(); place(); render();
    }
    main.addEventListener('pointerup', drop);
    main.addEventListener('pointercancel', drop);
    main.addEventListener('contextmenu', function (e) { e.preventDefault(); if (ptype !== 'touch' && ptype !== 'pen') showCtx(); });   // 電腦右鍵
    main.addEventListener('click', function (e) { if (dragged) { dragged = false; return; } activate(e.detail === 0); });

    // 點外面就收起（不擋住被點的東西）；Esc 收起；方向鍵在選項間移動
    document.addEventListener('pointerdown', function (e) {
      if (ctx && e.target !== ctx && !ctx.contains(e.target)) hideCtx();
      if (isOpen && e.target !== main && nodes.indexOf(e.target.closest && e.target.closest('.cab-item')) < 0) close();
    }, true);
    // 點到頁面裡的 iframe（影片、嵌入的頁面）時，點擊不會傳到這一頁；焦點跑進 iframe 也算點外面
    addEventListener('blur', function () {
      setTimeout(function () { var a = document.activeElement; if (a && a.tagName === 'IFRAME') { hideCtx(); if (isOpen) close(); } }, 0);
    });
    document.addEventListener('keydown', function (e) {
      if (ctx && e.key === 'Escape') { hideCtx(); main.focus(); return; }
      if (!isOpen) return;
      if (e.key === 'Escape') { e.preventDefault(); close(); main.focus(); return; }
      var i = nodes.indexOf(document.activeElement);
      if (i < 0 || (e.key !== 'ArrowUp' && e.key !== 'ArrowDown')) return;
      e.preventDefault();
      var up = parseFloat(nodes[0].style.top) < parseFloat(main.style.top);
      var step = (e.key === 'ArrowUp') === up ? 1 : -1;
      nodes[(i + step + nodes.length) % nodes.length].focus();
    });
    addEventListener('resize', function () { hideCtx(); place(); if (isOpen) layout(); });
    place();

    function find(id) { for (var i = 0; i < items.length; i++) if (items[i].id === id) return i; return -1; }
    return {
      el: main,
      add: function (it) { var i = find(it.id); if (i >= 0) items[i] = Object.assign(items[i], it); else items.push(Object.assign({}, it)); render(); return this; },
      update: function (id, patch) { var i = find(id); if (i >= 0) { Object.assign(items[i], patch); render(); } return this; },
      remove: function (id) { var i = find(id); if (i >= 0) { items.splice(i, 1); render(); } return this; },
      setActive: function (v) { active = !!v; render(); return this; },
      hide: function (v) { hidden = !!v; if (hidden) close(); render(); return this; },
      open: function () { open(false); }, close: close,
      rect: function () { return main.getBoundingClientRect(); },
      pos: function () {
        var r = main.getBoundingClientRect();
        return { side: pos.edge || (r.left + r.width / 2 < innerWidth / 2 ? 'left' : 'right'), float: !pos.edge, top: r.top, left: r.left };
      }
    };
  }

  root.CLCAssist = {
    version: 1,
    get: function (o) {
      if (inst) return inst;
      if (!document.body) throw new Error('CLCAssist.get：要等 body 出現後再呼叫');
      inst = create(o || {}); return inst;
    }
  };
})(typeof window !== 'undefined' ? window : this);
