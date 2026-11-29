/*!
 * CLC 共用：音樂播放器 — 吸附把手 v1 — clc-dx04/shared/widgets/music/music-dock.v1.js
 * 把手貼在左／右邊緣、半縮進去；點一下打開面板。手機按住約 0.3 秒、電腦直接拖，可拖到左右任一邊任何高度，
 * 放開時離左右邊緣 48px 內就吸到那一邊；拖到中間放開就變浮動（不吸附）。位置記在這台裝置。不做「從邊緣拉出來」，避免跟 iOS／Android 返回手勢搶。
 *   CLCMusicDock.create(tab, { key, avoid: { right, left }, onOpen, onMove(pos) })   pos＝{ side, top, float, left }
 *   avoid：右／左兩邊距離底部要讓開多少 px（數字或回傳數字的函式）（例如 Messenger 圖示、🏠 鈕）。預設就停在 avoid 的高度。
 */
(function (root) {
  'use strict';
  function create(tab, o) {
    o = o || {};
    var avoid = Object.assign({ right: 82, left: 140 }, o.avoid);
    var pos = { side: 'right', top: null, float: false, left: 0 };
    try { var s = JSON.parse(localStorage.getItem(o.key) || 'null'); if (s && (s.side === 'left' || s.side === 'right')) pos = Object.assign(pos, s); } catch (_) {}

    // avoid 的值可以是數字或函式（函式每次重算，例如依照聊天鈕現在有沒有顯示）
    function av(side) { var v = avoid[side]; return typeof v === 'function' ? v() : v; }
    function clamp(y) {
      var max = innerHeight - av(pos.side) - tab.offsetHeight;
      return Math.max(70, Math.min(y, max));
    }
    function apply() {
      tab.classList.toggle('mp-left', pos.side === 'left' && !pos.float);
      tab.classList.toggle('mp-float', !!pos.float);
      tab.style.left = tab.style.right = '';
      if (pos.float) {
        tab.style.bottom = 'auto';
        tab.style.left = Math.max(8, Math.min(pos.left, innerWidth - tab.offsetWidth - 8)) + 'px';
        tab.style.top = Math.max(8, Math.min(pos.top, innerHeight - tab.offsetHeight - 8)) + 'px';
      } else if (pos.top == null) {
        // 預設：底邊離畫面底部 avoid px（右邊＝剛好在 Messenger 圓圈上方留一點間隙）；🏠 的預設高度和這裡對齊
        tab.style.top = ''; tab.style.bottom = av(pos.side) + 'px';
      }
      else { tab.style.bottom = 'auto'; tab.style.top = clamp(pos.top) + 'px'; }
      if (o.onMove) o.onMove(pos);
    }

    var hold = null, lifted = false, sx = 0, sy = 0, dragged = false;
    function lift() { lifted = true; tab.classList.add('mp-lift'); if (navigator.vibrate) navigator.vibrate(10); }
    tab.addEventListener('pointerdown', function (e) {
      if (e.button > 0) return;
      sx = e.clientX; sy = e.clientY; lifted = false; dragged = false; tab.classList.add('mp-press');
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
      tab.classList.remove('mp-press');
      if (hold && hold !== 'mouse') clearTimeout(hold);
      hold = null;
      if (!lifted) return;
      lifted = false; dragged = true; tab.classList.remove('mp-lift');
      pos.side = e.clientX < innerWidth / 2 ? 'left' : 'right';
      pos.float = Math.min(e.clientX, innerWidth - e.clientX) > 48;
      pos.left = e.clientX - tab.offsetWidth / 2;
      pos.top = pos.float ? e.clientY - tab.offsetHeight / 2 : clamp(e.clientY - tab.offsetHeight / 2);
      try { localStorage.setItem(o.key, JSON.stringify(pos)); } catch (_) {}
      apply();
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
    return { pos: function () { return pos; }, refresh: apply, rect: function () { return tab.getBoundingClientRect(); } };
  }
  root.CLCMusicDock = { version: 1, create: create };
})(typeof window !== 'undefined' ? window : this);
