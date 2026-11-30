/*!
 * CLC 共用：PINKY-L（小助理鈕，浮動快捷選單）v1 — clc-dx04/shared/widgets/assist/assist-bubble.v1.js
 * 貓耳 EVE 頭像，貼在左右邊緣「探頭」：電腦只露半顆頭（一耳一眼），滑鼠移過去整顆滑出；手機多露一點好按。
 * 點一下，子按鈕沿著頭像外側排成弧形冒出來，旁邊有文字；拖曳、吸邊照 iPhone AssistiveTouch。點外面、按 Esc 收起（點的東西照常有作用）。
 * 表情：打開選單／滑鼠移過去＝開心笑眼；setActive(true)（音樂播放中）＝跟著節奏點頭、眼睛發亮；
 *   setTalking(true)（Brain Dump 錄音中）＝說話閃動；emote('happy'|'curious', ms) 臨時表情；其他時間隨機看看、眨眼、抖耳朵。
 *   - 只有一個選項時，點一下直接執行，圓鈕顯示那個項目的圖示（例如別站只有 🏠）。
 *   - 手機按住約 0.3 秒、電腦直接拖；放開時一律吸到最近的左／右邊（同 iPhone AssistiveTouch）。位置記在這台裝置（同網域共用一份）。
 *   - 還原預設：拖的時候，預設位置會出現虛線圓框，拖到框附近放開就吸回原位。
 *     另外電腦按右鍵、手機長按不動放開，會跳出小選單「回到預設位置」（長按後一移動就變拖曳，同 iPhone 主畫面圖示）。
 *
 *   const ab = CLCAssist.get({ key, side: 'left', bottom, color });  // 同一頁只有一顆；之後再呼叫回傳同一個（以第一次的設定為準）
 *     key：位置存在 localStorage 的名字（預設 clc_assist）；side：預設貼哪邊；bottom：預設時圓鈕中心離畫面底部幾 px（數字或函式，預設 100＋安全區）
 *   ab.add({ id, label, icon: '<svg…>', onSelect() {}, order: 0, hidden: false })   ab.update(id, { hidden: true, … })   ab.remove(id)
 *   ab.setActive(true|false)   // 音樂播放中：EVE 跟著節奏點頭
 *   ab.setTalking(true|false)  ab.emote('happy'|'curious'|'think', ms)
 *   ab.hide(true|false)  ab.open()  ab.close()  ab.rect()  ab.pos() → { side: 'left'|'right', float, top, left }  ab.el
 * 全部選項都藏起來（或還沒加）時，整顆鈕不顯示。
 */
(function (root) {
  'use strict';
  if (root.CLCAssist) return; // 同一頁被載入兩次（例如音樂和 Brain Dump 各載一次）時，沿用第一份，才不會出現兩顆鈕
  var inst = null;
  var SV = function (d) { return '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' + d + '</svg>'; };
  var I = { reset: SV('<path d="M3 12a9 9 0 1 0 3-6.7"/><path d="M3 4v5h5"/>') };
  var W = 60, H = 48, B = 40;   // PINKY-L 主鈕寬高（貼邊展開時的標籤）、子按鈕圓直徑
  var FONT = 'font:500 14px/1.2 "CLC Arial",Arial,"Microsoft JhengHei","PingFang TC",sans-serif;';
  var CSS = '.cab-main{position:fixed;z-index:2147483000;width:' + W + 'px;height:' + H + 'px;border-radius:' + H / 2 + 'px;border:0;margin:0;padding:0;display:grid;place-items:center;' +
    'background:rgba(118,118,122,.72);color:#fff;opacity:.9;-webkit-backdrop-filter:blur(10px);backdrop-filter:blur(10px);box-shadow:0 4px 14px rgba(0,0,0,.14),inset 0 1px 0 rgba(255,255,255,.24);' +
    'cursor:pointer;touch-action:none;user-select:none;-webkit-user-select:none;-webkit-touch-callout:none;-webkit-tap-highlight-color:transparent;overflow:hidden;font:inherit;' +
    'transition:opacity .2s,width .3s cubic-bezier(.22,1,.36,1),border-radius .2s ease,left .25s ease,top .25s ease,transform .15s,box-shadow .15s,background .2s}' +
    '.cab-main[hidden]{display:none}.cab-main>*{display:block;pointer-events:none;flex:none;transition:transform .3s cubic-bezier(.22,1,.36,1)}.cab-main>svg{width:22px;height:22px}' +
    // 探頭：電腦只露 26px（半顆頭：一耳一眼），頭的中心壓在螢幕邊緣外一點
    '.cab-main.cab-l{width:26px;border-radius:0 ' + H / 2 + 'px ' + H / 2 + 'px 0}.cab-main.cab-r{width:26px;border-radius:' + H / 2 + 'px 0 0 ' + H / 2 + 'px}' +
    '.cab-main.cab-l>*{transform:translateX(-13px)}.cab-main.cab-r>*{transform:translateX(13px)}' +
    '@media (hover:none),(pointer:coarse){.cab-main.cab-l,.cab-main.cab-r{width:40px}.cab-main.cab-l>*{transform:translateX(-7px)}.cab-main.cab-r>*{transform:translateX(7px)}}' + // 手機多露一點，好按
    '.cab-main.cab-press,.cab-main.cab-open,.cab-main:focus-visible{opacity:1;outline:none;background:rgba(102,102,108,.86)}' +
    '.cab-main:focus-visible{box-shadow:0 0 0 2px #fff,0 0 0 4px #ff3b84}' +
    '.cab-main.cab-l.cab-press,.cab-main.cab-r.cab-press,.cab-main.cab-l.cab-open,.cab-main.cab-r.cab-open,.cab-main.cab-l:focus-visible,.cab-main.cab-r:focus-visible{width:' + W + 'px}' +
    '.cab-main.cab-press>*,.cab-main.cab-open>*,.cab-main:focus-visible>*{transform:none}' +
    '@media (hover:hover){.cab-main:hover{opacity:1;background:rgba(102,102,108,.86)}.cab-main.cab-l:hover,.cab-main.cab-r:hover{width:' + W + 'px}.cab-main:hover>*{transform:none}}' +
    '.cab-main.cab-lift{transition:opacity .2s,transform .15s,box-shadow .15s;opacity:1;width:' + W + 'px;border-radius:' + H / 2 + 'px;transform:scale(1.1);box-shadow:0 6px 18px rgba(0,0,0,.3)}.cab-main.cab-lift>*{transform:none}' +
    '.cab-eve{width:54px;height:44px;overflow:visible;filter:drop-shadow(0 2px 5px rgba(0,0,0,.22))}' +
    '.cab-ghost{position:fixed;z-index:2147482999;width:' + W + 'px;height:' + H + 'px;box-sizing:border-box;border-radius:' + H / 2 + 'px;border:2px dashed rgba(120,120,120,.75);' +
    'background:rgba(255,255,255,.18);pointer-events:none;opacity:0;transition:opacity .15s,transform .15s,border-color .15s}' +
    '.cab-ghost.cab-show{opacity:1}.cab-ghost.cab-near{transform:scale(1.15);border-color:#ff3b84;background:rgba(255,59,132,.12)}' +
    '.cab-ctx{position:fixed;z-index:2147483001;display:flex;align-items:center;gap:8px;min-height:40px;padding:0 14px;border:0;border-radius:10px;margin:0;cursor:pointer;' +
    'background:rgba(28,28,28,.9);color:#fff;' + FONT + 'box-shadow:0 4px 14px rgba(0,0,0,.3);white-space:nowrap;-webkit-tap-highlight-color:transparent}' +
    '.cab-ctx svg{width:18px;height:18px}.cab-ctx:disabled{opacity:.6;cursor:default}.cab-ctx:focus-visible{outline:2px solid #fff;outline-offset:2px}' +
    // 弧形子按鈕：從頭像中心彈出來（--fx/--fy＝頭像中心相對這顆的位置）
    '.cab-item{position:fixed;z-index:2147483001;display:flex;align-items:center;gap:8px;min-height:44px;border:0;margin:0;padding:0;background:none;cursor:pointer;color:#fff;' +
    FONT + '-webkit-tap-highlight-color:transparent;-webkit-user-select:none;user-select:none;' +
    'opacity:0;transform:translate(var(--fx,0),var(--fy,0)) scale(.4);transition:transform .42s cubic-bezier(.22,1.18,.36,1),opacity .28s ease}' +
    '.cab-item.cab-in{opacity:1;transform:none}.cab-item.cab-rr{flex-direction:row-reverse}.cab-item:focus-visible{outline:none}' +
    '.cab-dot{width:' + B + 'px;height:' + B + 'px;border-radius:50%;display:grid;place-items:center;flex:none;box-sizing:border-box;border:1px solid rgba(255,255,255,.24);' +
    'background:rgba(88,88,94,.88);-webkit-backdrop-filter:blur(8px);backdrop-filter:blur(8px);box-shadow:0 3px 10px rgba(0,0,0,.18);transition:transform .2s,background .2s,border-color .2s}.cab-dot svg{width:18px;height:18px}' +
    '.cab-lab{padding:5px 11px;border-radius:999px;background:rgba(62,62,68,.9);-webkit-backdrop-filter:blur(8px);backdrop-filter:blur(8px);border:1px solid rgba(255,255,255,.14);white-space:nowrap;box-shadow:0 2px 8px rgba(0,0,0,.16);font-size:13px}' +
    '.cab-item:focus-visible .cab-dot{outline:2px solid #fff;outline-offset:2px;border-color:#ff8ab6}' +
    '@media (hover:hover){.cab-item:hover .cab-dot{background:rgba(65,65,72,.95);border-color:#ff8ab6;transform:scale(1.08)}.cab-item:hover .cab-lab{background:rgba(42,42,48,.96)}}' +
    '.cab-item:active .cab-dot{transform:scale(.94)}' +
    '@media (prefers-reduced-motion:reduce){.cab-main,.cab-main>*,.cab-item{transition:none}}';

  // ---------- PINKY-L 的臉：貓耳 EVE（SVG＋表情動畫） ----------
  var EYE = {
    nl: 'M -13 2 C -13 -5.5, 13 -4.5, 13 2 C 13 7.5, -13 7.5, -13 2 Z',
    nr: 'M -13 2 C -13 -4.5, 13 -5.5, 13 2 C 13 7.5, -13 7.5, -13 2 Z',
    happy: 'M -13 4 C -10 -5.5, 10 -5.5, 13 4 C 9 -0.5, -9 -0.5, -13 4 Z',
    squint: 'M -13 1.5 C -13 -2, 13 -2, 13 1.5 C 13 4, -13 4, -13 1.5 Z'
  };
  function makeEve() {
    var p = 'cabEve' + Math.random().toString(36).slice(2, 7), u = function (n) { return 'url(#' + p + n + ')'; };
    var shell = u('S');
    var ear = function (x, d1, d2) { return '<g transform="translate(' + x + ',31)"><g data-e="' + (x < 60 ? 'l' : 'r') + '"><g transform="translate(' + -x + ',-31)">' +
      '<path d="' + d1 + '" fill="' + shell + '" stroke="#fff" stroke-width="1.2" stroke-linejoin="round"/><path d="' + d2 + '" fill="' + u('P') + '"/></g></g></g>'; };
    var visor = 'M 16 58 C 16 38, 36 33, 60 33 C 84 33, 104 38, 104 58 C 104 74, 86 79, 60 79 C 34 79, 16 74, 16 58 Z';
    var wrap = document.createElement('span');
    wrap.setAttribute('aria-hidden', 'true');
    wrap.innerHTML = '<svg class="cab-eve" viewBox="0 0 120 96" focusable="false"><defs>' +
      '<radialGradient id="' + p + 'S" cx="42%" cy="28%" r="74%"><stop offset="0%" stop-color="#fff"/><stop offset="56%" stop-color="#f6f8fb"/><stop offset="88%" stop-color="#dfe4ec"/><stop offset="100%" stop-color="#c3cbd8"/></radialGradient>' +
      '<linearGradient id="' + p + 'P" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stop-color="#ffdce8"/><stop offset="100%" stop-color="#ffb0cc"/></linearGradient>' +
      '<filter id="' + p + 'G" x="-40%" y="-40%" width="180%" height="180%"><feGaussianBlur stdDeviation="2.4" result="b"/><feMerge><feMergeNode in="b"/><feMergeNode in="SourceGraphic"/></feMerge></filter>' +
      '<pattern id="' + p + 'L" width="4" height="2.5" patternUnits="userSpaceOnUse"><rect width="4" height="1.6" fill="#fff"/><rect y="1.6" width="4" height=".9" fill="#fff" fill-opacity=".28"/></pattern>' +
      '<mask id="' + p + 'M"><rect width="120" height="96" fill="' + u('L') + '"/></mask><clipPath id="' + p + 'C"><path d="' + visor + '"/></clipPath></defs>' +
      '<g data-e="head" transform="translate(60,56)"><g transform="translate(-60,-56)">' +
      ear(33, 'M 21 38 C 17 22, 19 8, 25 6 C 31 5, 41 16, 46 27 Z', 'M 24 33 C 22 22, 23 13, 26.5 12 C 30.5 11, 37 19, 41 26 Z') +
      ear(87, 'M 99 38 C 103 22, 101 8, 95 6 C 89 5, 79 16, 74 27 Z', 'M 96 33 C 98 22, 97 13, 93.5 12 C 89.5 11, 83 19, 79 26 Z') +
      '<path d="M 6 58 C 6 30, 31 20, 60 20 C 89 20, 114 30, 114 58 C 114 78, 92 85, 60 85 C 28 85, 6 78, 6 58 Z" fill="' + shell + '" stroke="#fff" stroke-width="1.2"/>' +
      '<ellipse cx="52" cy="27" rx="22" ry="3.8" transform="rotate(-5 52 27)" fill="#fff" opacity=".88"/>' +
      '<path d="' + visor + '" fill="#0b0b0f" stroke="#23252e" stroke-width="1.2"/>' +
      '<g clip-path="' + u('C') + '"><g data-e="eyes" filter="' + u('G') + '" mask="' + u('M') + '">' +
      '<g data-e="le" transform="translate(41,56)"><path data-e="lp" d="' + EYE.nl + '" fill="#ff3b84"/></g>' +
      '<g data-e="re" transform="translate(79,56)"><path data-e="rp" d="' + EYE.nr + '" fill="#ff3b84"/></g></g>' +
      '<path d="M 28 41 Q 60 35 92 41" fill="none" stroke="#fff" stroke-width="1.6" stroke-linecap="round" opacity=".16"/></g></g></g></svg>';
    var q = function (k) { return wrap.querySelector('[data-e="' + k + '"]'); };
    var head = q('head'), eyes = q('eyes'), le = q('le'), re = q('re'), lp = q('lp'), rp = q('rp'), earL = q('l'), earR = q('r');
    var reduce = root.matchMedia && matchMedia('(prefers-reduced-motion: reduce)');
    var expr = 'neutral', exprEnd = 0, talking = false, music = false, last = 0, raf = 0;
    var cx = 0, cy = 0, tx = 0, ty = 0, tilt = 0, tTilt = 0, nextLook = 0, nextBlink = 0, nextEar = 0, earSide = 0, earEnd = 0;
    function shape(l, r) { lp.setAttribute('d', l); rp.setAttribute('d', r); }
    function emote(type, ms) {
      var now = performance.now();
      expr = type; exprEnd = now + (ms || 1500);
      if (type === 'happy') { shape(EYE.happy, EYE.happy); tx = 0; ty = -1.2; tTilt = -3.5; earSide = 3; earEnd = exprEnd; }
      else if (type === 'curious') { shape(EYE.nl, EYE.squint); tx = 4.2; ty = -1.5; tTilt = 7.5; earSide = Math.random() > 0.5 ? 1 : 2; earEnd = exprEnd; }
      else if (type === 'think') { shape(EYE.squint, EYE.squint); tx = -3; ty = -2.5; tTilt = -5; }   // 上傳中：瞇眼往上想
      else { expr = 'neutral'; shape(EYE.nl, EYE.nr); tTilt = 0; }
    }
    function frame(now) {
      raf = 0;
      if (!wrap.isConnected || document.hidden) return;   // 不在畫面上就停；回來時 wake() 再開
      raf = requestAnimationFrame(frame);
      if (now - last < 32) return;   // 約 30fps，省電
      last = now;
      var still = reduce && reduce.matches;
      if (expr !== 'neutral' && now >= exprEnd) emote(music ? 'happy' : 'neutral', music ? 1e9 : 0);
      if (expr === 'neutral' && now >= nextLook) {   // 待機：隨機看看、偶爾開心或歪頭
        var roll = Math.random();
        if (roll < 0.14 && !talking) emote('happy', 1900);
        else if (roll < 0.28 && !talking) emote('curious', 2100);
        else { var a = Math.random() * Math.PI * 2, d = 1.8 + Math.random() * 5.2; tx = Math.cos(a) * d; ty = Math.sin(a) * d * 0.6; tTilt = tx / 7 * 4.5; }
        nextLook = now + 1500 + Math.random() * 1800;
      }
      if (now >= nextEar && earSide === 0) { earSide = Math.random() > 0.45 ? 1 : 2; earEnd = now + 380; nextEar = now + 2200 + Math.random() * 3200; }
      if (earSide && now >= earEnd) earSide = 0;
      var w = still ? 0 : Math.sin(now * 0.0028) * 2.2, la = -w, ra = w;
      if (earSide === 1) la = -13 + Math.sin(now * 0.045) * 5;
      else if (earSide === 2) ra = 13 - Math.sin(now * 0.045) * 5;
      else if (earSide === 3) { la = -9; ra = 9; }
      var bob = 0;
      if (music && !still) { var beat = Math.sin(now * 0.0126); bob = beat * 2.2; la -= Math.abs(beat) * 6; ra += Math.abs(beat) * 6; }   // 約 120 BPM 點頭
      if (talking) { var t = Math.abs(Math.sin(now * 0.025)) * 5; la -= t; ra += t; }
      earL.setAttribute('transform', 'rotate(' + la.toFixed(2) + ')'); earR.setAttribute('transform', 'rotate(' + ra.toFixed(2) + ')');
      var sy = 1;
      if (expr !== 'happy' && expr !== 'think') {
        if (now >= nextBlink && now <= nextBlink + 170) sy = Math.max(0.08, 1 - Math.sin((now - nextBlink) / 170 * Math.PI) * 0.92);
        else if (now > nextBlink + 170) nextBlink = now + 2400 + Math.random() * 2400;
      }
      var sx = 1, col = '#ff3b84';
      if (talking) { var wv = Math.sin(now * 0.022) * 0.5 + Math.sin(now * 0.037) * 0.5; sx = 1 + wv * 0.08; sy *= 1 + Math.abs(wv) * 0.22; col = wv > 0.15 ? '#ff75ab' : '#ff2a78'; }
      else if (music) col = Math.sin(now * 0.0126) > 0.3 ? '#ff75ab' : '#ff3b84';
      lp.setAttribute('fill', col); rp.setAttribute('fill', col);
      var k = still ? 1 : 0.13;   // 每 32ms 的阻尼
      cx += (tx - cx) * k; cy += (ty - cy) * k; tilt += (tTilt - tilt) * (still ? 1 : 0.1);
      var fl = still ? 0 : Math.sin(now * 0.00185) * 1;   // 輕輕漂浮
      head.setAttribute('transform', 'translate(60,' + (56 + fl + bob).toFixed(2) + ') rotate(' + tilt.toFixed(2) + ')');
      eyes.setAttribute('transform', 'translate(' + cx.toFixed(2) + ',' + cy.toFixed(2) + ')');
      var s = sx.toFixed(3) + ',' + sy.toFixed(3);
      le.setAttribute('transform', 'translate(41,56) rotate(-6) scale(' + s + ')');
      re.setAttribute('transform', 'translate(79,56) rotate(6) scale(' + s + ')');
    }
    function wake() { if (!raf && wrap.isConnected && !document.hidden) raf = requestAnimationFrame(frame); }
    document.addEventListener('visibilitychange', wake);
    return {
      el: wrap, wake: wake, emote: function (t, ms) { emote(t, ms); wake(); },
      talk: function (v) { if (talking === !!v) return; talking = !!v; emote(v ? 'happy' : 'neutral', v ? 700 : 0); wake(); },
      music: function (v) { if (music === !!v) return; music = !!v; emote(music ? 'happy' : 'neutral', music ? 1e9 : 0); wake(); }
    };
  }

  function safeBottom() {
    var p = document.createElement('div');
    p.style.cssText = 'position:fixed;left:0;bottom:0;width:0;height:env(safe-area-inset-bottom,0px);visibility:hidden;pointer-events:none';
    document.body.appendChild(p); var v = p.offsetHeight || 0; p.remove(); return v;
  }

  function create(o) {
    var key = o.key || 'clc_assist';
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
    var eve = makeEve(), eveOn = false, oneIcon = null;

    function centerY() { return pos.y == null ? innerHeight - defBottom() : pos.y * innerHeight; }
    function place() {
      main.classList.toggle('cab-l', pos.edge === 'left');
      main.classList.toggle('cab-r', pos.edge === 'right');
      main.style.top = Math.min(innerHeight - H - 8, Math.max(8, centerY() - H / 2)) + 'px';
      if (pos.edge === 'left') { main.style.left = '0px'; main.style.right = ''; }
      else if (pos.edge === 'right') { main.style.left = ''; main.style.right = '0px'; }
      else { main.style.right = ''; main.style.left = Math.min(innerWidth - W - 8, Math.max(8, pos.x * innerWidth - W / 2)) + 'px'; }
    }

    function shown() { return items.filter(function (it) { return !it.hidden; }).sort(function (a, b) { return (a.order || 0) - (b.order || 0); }); }
    function choices() { return shown(); }
    function render() {
      var v = shown();
      main.hidden = hidden || !v.length;
      if (!v.length && isOpen) close();
      var one = v.length === 1 && choices().length === 1;
      if (one) { if (oneIcon !== v[0].icon) { main.innerHTML = oneIcon = v[0].icon; eveOn = false; } }   // 只有一個選項：顯示那個圖示
      else if (!eveOn) { main.innerHTML = ''; main.appendChild(eve.el); eveOn = true; oneIcon = null; }
      if (eveOn && !main.hidden) eve.wake();
      eve.music(active);
      main.setAttribute('aria-label', isOpen ? '收起 PINKY-L 選單' : one ? v[0].label : 'PINKY-L 快捷選單');
      main.title = main.getAttribute('aria-label');
      if (one) main.removeAttribute('aria-haspopup'); else main.setAttribute('aria-haspopup', 'menu');
      if (isOpen) layout();
    }

    // ---------- 展開選單：子按鈕排成弧形圍著頭像，朝畫面中間；靠上／靠下時整條弧轉向，避免超出畫面 ----------
    function clear() { nodes.forEach(function (n) { n.remove(); }); nodes = []; }
    function center() {   // 用最後位置算（展開動畫中量 rect 會量到一半）
      var r = main.getBoundingClientRect(), my = r.top + r.height / 2;
      if (pos.edge === 'left') return { x: W / 2, y: my, side: 'left' };
      if (pos.edge === 'right') return { x: innerWidth - W / 2, y: my, side: 'right' };
      var mx = r.left + r.width / 2; return { x: mx, y: my, side: mx < innerWidth / 2 ? 'left' : 'right' };
    }
    function layout() {
      clear();
      var c = center(), dir = c.side === 'left' ? 1 : -1, list = choices(), n = list.length;
      var R = n > 3 ? 80 : 68, span = n < 2 ? 0 : Math.min(140, 55 * (n - 1)), lo = B / 2 + 10, hi = innerHeight - B / 2 - 10;
      // 弧上的角度（0＝水平朝畫面中間，正＝往下）；order 小的在最下面（🏠 靠拇指），和原本由下往上長一樣
      var angs = list.map(function (_, i) { return n < 2 ? 0 : span / 2 - i * span / (n - 1); });
      var bias = 0, fits = function (bs) { return angs.every(function (a) { var y = c.y + R * Math.sin((a + bs) * Math.PI / 180); return y >= lo && y <= hi && Math.abs(a + bs) <= 95; }); };
      for (var t = 0; t <= 90; t += 5) { if (fits(c.y > innerHeight / 2 ? -t : t)) { bias = c.y > innerHeight / 2 ? -t : t; break; } if (fits(c.y > innerHeight / 2 ? t : -t)) { bias = c.y > innerHeight / 2 ? t : -t; break; } }
      list.forEach(function (it, i) {
        var a = (angs[i] + bias) * Math.PI / 180;
        var x = c.x + dir * R * Math.cos(a), y = Math.max(lo, Math.min(hi, c.y + R * Math.sin(a)));
        var b = document.createElement('button');
        b.type = 'button'; b.className = 'cab-item' + (c.side === 'right' ? ' cab-rr' : ''); b.setAttribute('role', 'menuitem');
        b.innerHTML = '<span class="cab-dot">' + it.icon + '</span><span class="cab-lab"></span>';
        b.querySelector('.cab-lab').textContent = it.label;
        b.style.top = (y - 22) + 'px';
        if (c.side === 'left') b.style.left = (x - B / 2) + 'px'; else b.style.right = (innerWidth - x - B / 2) + 'px';
        b.style.transformOrigin = (c.side === 'left' ? B / 2 + 'px' : 'calc(100% - ' + B / 2 + 'px)') + ' 50%';
        b.style.setProperty('--fx', (c.x - x) + 'px'); b.style.setProperty('--fy', (c.y - y) + 'px');
        b.style.transitionDelay = ((n - 1 - i) * 40 + 20) + 'ms';   // 由上往下依序彈出
        b.addEventListener('click', function () { close(); if (it.onSelect) it.onSelect(); });
        document.body.appendChild(b); nodes.push(b);
      });
      requestAnimationFrame(function () { requestAnimationFrame(function () { nodes.forEach(function (n) { n.classList.add('cab-in'); }); }); });
    }
    function open(focusFirst) {
      if (isOpen || main.hidden) return;
      isOpen = true; main.classList.add('cab-open'); main.setAttribute('aria-expanded', 'true');
      eve.emote('happy', 1500);
      render();
      if (focusFirst && nodes.length) nodes[nodes.length - 1].focus();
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
    main.addEventListener('mouseenter', function () { if (!isOpen && !lifted) eve.emote('happy', 1300); });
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
    function home() { return { x: DEF_EDGE === 'left' ? 0 : innerWidth, y: Math.min(innerHeight - H / 2 - 8, Math.max(H / 2 + 8, innerHeight - defBottom())) }; }
    function lift() {
      lifted = true; close(); main.classList.add('cab-lift'); if (navigator.vibrate) navigator.vibrate(10);
      var h = home(); document.body.appendChild(ghost);
      ghost.style.left = (h.x - W / 2) + 'px'; ghost.style.top = (h.y - H / 2) + 'px';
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
      var cx = Math.min(innerWidth - W / 2, Math.max(W / 2, e.clientX - dx)), cy = Math.min(innerHeight - H / 2, Math.max(H / 2, e.clientY - dy));
      main.style.right = ''; main.style.left = (cx - W / 2) + 'px'; main.style.top = (cy - H / 2) + 'px';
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
      var step = e.key === 'ArrowUp' ? 1 : -1;   // 弧上 order 小的在下面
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
      setTalking: function (v) { eve.talk(v); return this; },
      emote: function (type, ms) { eve.emote(type, ms); return this; },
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
