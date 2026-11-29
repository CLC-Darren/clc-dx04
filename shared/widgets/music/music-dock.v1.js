/*!
 * CLC 共用：音樂播放器 — 吸附把手 v1 — clc-dx04/shared/widgets/music/music-dock.v1.js
 * 把手貼在左／右邊緣、半縮進去；點一下打開面板。手機按住約 0.3 秒、電腦直接拖，可拖到左右任一邊任何高度，
 * 放開吸到最近一邊並記在這台裝置。不做「從邊緣拉出來」，避免跟 iOS／Android 返回手勢搶。
 *   CLCMusicDock.create(tab, { key, avoid: { right, left }, onOpen, onMove(side) })
 *   avoid：右／左兩邊距離底部要讓開多少 px（例如 Messenger 圖示、🏠 鈕）
 */
(function (root) {
  'use strict';
  function create(tab, o) {
    o = o || {};
    var avoid = Object.assign({ right: 100, left: 74 }, o.avoid);
    var pos = { side: 'right', top: null };
    try { var s = JSON.parse(localStorage.getItem(o.key) || 'null'); if (s && (s.side === 'left' || s.side === 'right')) pos = s; } catch (_) {}

    function clamp(y) {
      var max = innerHeight - avoid[pos.side] - tab.offsetHeight - 8;
      return Math.max(70, Math.min(y, max));
    }
    function apply() {
      tab.classList.toggle('mp-left', pos.side === 'left');
      tab.style.left = tab.style.right = '';
      if (pos.top == null) { tab.style.top = ''; tab.style.bottom = (avoid[pos.side]) + 'px'; }
      else { tab.style.bottom = 'auto'; tab.style.top = clamp(pos.top) + 'px'; }
      if (o.onMove) o.onMove(pos.side);
    }

    var hold = null, lifted = false, sx = 0, sy = 0, dragged = false;
    function lift() { lifted = true; tab.classList.add('mp-lift'); if (navigator.vibrate) navigator.vibrate(10); }
    tab.addEventListener('pointerdown', function (e) {
      if (e.button > 0) return;
      sx = e.clientX; sy = e.clientY; lifted = false; dragged = false;
      try { tab.setPointerCapture(e.pointerId); } catch (_) {}
      hold = e.pointerType === 'touch' ? setTimeout(lift, 300) : 'mouse';
    });
    tab.addEventListener('pointermove', function (e) {
      if (!hold) return;
      var d = Math.hypot(e.clientX - sx, e.clientY - sy);
      if (hold === 'mouse' && !lifted && d > 6) lift();
      if (!lifted) { if (d > 10) { clearTimeout(hold); hold = null; } return; }
      e.preventDefault();
      tab.style.right = 'auto'; tab.style.bottom = 'auto';
      tab.style.left = (e.clientX - tab.offsetWidth / 2) + 'px';
      tab.style.top = (e.clientY - tab.offsetHeight / 2) + 'px';
    });
    function drop(e) {
      if (hold && hold !== 'mouse') clearTimeout(hold);
      hold = null;
      if (!lifted) return;
      lifted = false; dragged = true; tab.classList.remove('mp-lift');
      pos.side = e.clientX < innerWidth / 2 ? 'left' : 'right';
      pos.top = clamp(e.clientY - tab.offsetHeight / 2);
      try { localStorage.setItem(o.key, JSON.stringify(pos)); } catch (_) {}
      apply();
      setTimeout(function () { dragged = false; }, 0);
    }
    tab.addEventListener('pointerup', drop);
    tab.addEventListener('pointercancel', drop);
    tab.addEventListener('contextmenu', function (e) { e.preventDefault(); e.stopPropagation(); });
    tab.addEventListener('click', function () { if (!dragged && o.onOpen) o.onOpen(); });
    tab.addEventListener('keydown', function (e) {
      if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); if (o.onOpen) o.onOpen(); }
    });
    addEventListener('resize', apply);
    apply();
    return { side: function () { return pos.side; }, rect: function () { return tab.getBoundingClientRect(); } };
  }
  root.CLCMusicDock = { version: 1, create: create };
})(typeof window !== 'undefined' ? window : this);
