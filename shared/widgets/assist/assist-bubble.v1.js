/*!
 * CLC 共用：PINKY-L（小助理鈕，浮動快捷選單）v1 — clc-dx04/shared/widgets/assist/assist-bubble.v1.js
 * 貓耳 EVE 頭像，貼在左右邊緣「探頭」：兩側收合時鏡射探頭，滑鼠移過去整顆滑出；手機有加大的可點範圍。
 * 點一下，子按鈕沿著頭像外側排成弧形冒出來，旁邊有文字；拖曳、吸邊照 iPhone AssistiveTouch。點外面、按 Esc 收起（點的東西照常有作用）。
 * 臉是插畫 pinky-l.webp（同資料夾），眼睛、耳朵、頭的動作用 SVG 疊上去；表情庫見下面 FACES（ab.faces() 列出全部）。
 * 表情：打開選單／滑鼠移過去＝開心；音樂播放中＝點頭；Brain Dump 錄音＝專心聆聽、上傳＝處理任務中、存好＝完成任務、失敗＝難過；
 *   其他時間隨機（眨眼、張望、歪頭、想睡、愛心…）。
 *   - 只有一個選項時也一樣顯示 PINKY-L，點開弧形裡只有那一顆。
 *   - 手機按住約 0.3 秒、電腦直接拖；放開時一律吸到最近的左／右邊（同 iPhone AssistiveTouch）。位置記在這台裝置（同網域共用一份）。
 *   - 還原預設：拖的時候，預設位置會出現虛線圓框，拖到框附近放開就吸回原位。
 *     另外電腦按右鍵、手機長按不動放開，會跳出小選單「回到預設位置」（長按後一移動就變拖曳，同 iPhone 主畫面圖示）。
 *
 *   圖示只有「從 LinFamily 進來」才會出現（見 fromLF）；其他地方就算有加選項也不顯示（隱藏功能）。
 *   const ab = CLCAssist.get({ key, side: 'left', bottom, color, always });  // always: true＝不管從哪進來都顯示（測試頁用）  // 同一頁只有一顆；之後再呼叫回傳同一個（以第一次的設定為準）
 *     key：位置存在 localStorage 的名字（預設 clc_assist）；side：預設貼哪邊；bottom：預設時圓鈕中心離畫面底部幾 px（數字或函式，預設 130＋安全區）
 *   ab.add({ id, label, icon: '<svg…>', onSelect() {}, order: 0, hidden: false })   ab.update(id, { hidden: true, … })   ab.remove(id)
 *   ab.setActive(true|false)   // 音樂播放中：EVE 跟著節奏點頭
 *   ab.emote(name, ms)   // 臨時表情，例如 emote('success', 2000)
 *   ab.mood(name|'')     // 長時間狀態（例如 'listening'），傳 '' 取消；ab.setTalking(true|false) 說話閃動
 *   ab.hide(true|false)  ab.open()  ab.close()  ab.rect()  ab.pos() → { side: 'left'|'right', float, top, left }  ab.el
 * 全部選項都藏起來（或還沒加）時，整顆鈕不顯示。
 */
(function (root) {
  'use strict';
  if (root.CLCAssist) return; // 同一頁被載入兩次（例如音樂和 Brain Dump 各載一次）時，沿用第一份，才不會出現兩顆鈕
  var inst = null, BUILD = '33';   // 每次改這個檔、換載入網址的 ?v= 時一起加一
  var SV = function (d) { return '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' + d + '</svg>'; };
  var I = { reset: SV('<path d="M3 12a9 9 0 1 0 3-6.7"/><path d="M3 4v5h5"/>') };
  var W = 60, H = 48, B = 40, CW = 150, CH = 209;   // CW/CH：浮動時全身貓的大小（頭約是貼邊小頭的兩倍）
     // PINKY-L 主鈕寬高（貼邊展開時的標籤）、子按鈕圓直徑
  var FONT = 'font:500 14px/1.2 "CLC Arial",Arial,"Microsoft JhengHei","PingFang TC",sans-serif;';
  var CAB_REVEAL = 'width:' + W + 'px;--cab-head-opacity:1;--cab-peek:none;--cab-bg:rgba(102,102,108,.86);' +
    '--cab-blur:blur(10px);--cab-shadow:0 4px 14px rgba(0,0,0,.14),inset 0 1px 0 rgba(255,255,255,.24);';
  var CSS = '.cab-main{position:fixed;z-index:2147483000;width:' + W + 'px;height:' + H + 'px;border-radius:' + H / 2 + 'px;border:0;margin:0;padding:0;display:flex;align-items:center;justify-content:center;' +
    'appearance:none;-webkit-appearance:none;background:transparent;color:#fff;' +
    'cursor:pointer;touch-action:none;user-select:none;-webkit-user-select:none;-webkit-touch-callout:none;-webkit-tap-highlight-color:transparent;overflow:visible;font:inherit;' +
    'transition:width .3s cubic-bezier(.22,1,.36,1),border-radius .2s ease,left .25s ease,top .25s ease,transform .15s;' +
    '--cab-bg:rgba(118,118,122,.72);--cab-blur:blur(10px);--cab-shadow:0 4px 14px rgba(0,0,0,.14),inset 0 1px 0 rgba(255,255,255,.24)}' +
    // 底座獨立繪製毛玻璃，透明度只套在探頭的角色圖層。
    '.cab-main::after{content:"";position:absolute;top:0;right:0;bottom:0;left:0;z-index:-1;pointer-events:none;border-radius:inherit;' +
    'background:var(--cab-color,var(--cab-bg));box-shadow:var(--cab-shadow);-webkit-backdrop-filter:var(--cab-blur);backdrop-filter:var(--cab-blur);transition:background .2s,box-shadow .15s}' +
    '.cab-main[hidden]{display:none}.cab-main>*{display:block;pointer-events:none;flex:none;opacity:var(--cab-head-opacity,1);transform:var(--cab-peek,none);transition:opacity .2s,transform .3s cubic-bezier(.22,1,.36,1)}.cab-main>svg{width:22px;height:22px}' +
    // 角色置中於貼邊按鈕，再往外推；右側鏡射左側的姿勢。
    '.cab-main.cab-l,.cab-main.cab-r{width:26px;--cab-bg:transparent;--cab-blur:none;--cab-shadow:none;--cab-head-opacity:.72}' +
    '.cab-main.cab-l{border-radius:0 ' + H / 2 + 'px ' + H / 2 + 'px 0;--cab-peek:translateX(-13px) rotate(12deg)}' +
    '.cab-main.cab-r{border-radius:' + H / 2 + 'px 0 0 ' + H / 2 + 'px;--cab-peek:translateX(13px) rotate(-12deg);--cab-facing:-1}' +
    '.cab-main::before{content:"";position:absolute;top:-6px;bottom:-6px;left:-18px;right:-18px}' +
    '.cab-main.cab-press,.cab-main.cab-open{' + CAB_REVEAL + '}' +
    '.cab-main:focus-visible{' + CAB_REVEAL + 'outline:2px solid #fff;box-shadow:0 0 0 4px #ff3b84}' +
    '@media (hover:hover){.cab-main:hover{' + CAB_REVEAL + '}}' +
    '.cab-main.cab-lift{transition:transform .15s;--cab-peek:none;--cab-head-opacity:1;width:' + W + 'px;border-radius:' + H / 2 + 'px;transform:scale(1.1);--cab-shadow:0 6px 18px rgba(0,0,0,.3)}' +
    // 貼邊展開＝只有底座色塊、沒有陰影；離開邊（浮動或被拖著）＝沒有色塊，只有一點點陰影，像飄在空中
    '.cab-main.cab-open .cab-eve,.cab-main.cab-press .cab-eve{filter:none}@media (hover:hover){.cab-main.cab-l:hover .cab-eve,.cab-main.cab-r:hover .cab-eve{filter:none}}' +
    '.cab-main.cab-free,.cab-main.cab-lift{--cab-bg:transparent;--cab-blur:none;--cab-shadow:none}' +
    '.cab-main.cab-free .cab-eve,.cab-main.cab-lift .cab-eve{filter:drop-shadow(0 4px 5px rgba(0,0,0,.22))}' +
    // 頭比標籤大一點、往上提，耳朵破格露出標籤上緣；整顆頭輕輕飄（同原型），打開／hover 時開心晃
    '.cab-eve{width:54px;height:48px;margin-top:-9px;overflow:visible;filter:drop-shadow(0 2px 5px rgba(0,0,0,.22));transform:scaleX(var(--cab-facing,1));animation:cabFloat 3.4s ease-in-out infinite}' +
    '@keyframes cabFloat{0%,100%{transform:scaleX(var(--cab-facing,1)) translateY(0) rotate(0)}50%{transform:scaleX(var(--cab-facing,1)) translateY(-2px) rotate(1.2deg)}}' +
    '.cab-main.cab-open .cab-eve,.cab-main.cab-press .cab-eve{animation:cabBob .9s ease-in-out infinite}@media (hover:hover){.cab-main:hover .cab-eve{animation:cabBob .9s ease-in-out infinite}}' +
    '@keyframes cabBob{0%,100%{transform:scaleX(var(--cab-facing,1)) translateY(0) scale(1.03)}50%{transform:scaleX(var(--cab-facing,1)) translateY(-2.5px) scale(1.05)}}' +
    // 浮動時變全身貓：不要底座色塊、不隨 hover／展開變寬，陰影是貓腳下那圈
    '.cab-main.cab-cat{width:' + CW + 'px!important;height:' + CH + 'px!important;border-radius:0!important;transition:left .25s ease,top .25s ease,transform .15s!important}' +
    '.cab-main.cab-cat.cab-lift{transition:transform .15s!important}' +
    '.cab-main.cab-cat::after{display:none}.cab-main.cab-cat>.cab-cat-svg{width:100%;height:100%;overflow:visible;margin:0;filter:none}.cab-main.cab-cat:focus-visible{box-shadow:none;outline:none}' +
    '.cab-ghost{position:fixed;z-index:2147482999;width:' + W + 'px;height:' + H + 'px;box-sizing:border-box;border-radius:' + H / 2 + 'px;border:2px dashed rgba(120,120,120,.75);' +
    'background:rgba(255,255,255,.18);pointer-events:none;opacity:0;transition:opacity .15s,transform .15s,border-color .15s}' +
    '.cab-ghost.cab-show{opacity:1}.cab-ghost.cab-near{transform:scale(1.15);border-color:#ff3b84;background:rgba(255,59,132,.12)}' +
    '.cab-ctx{position:fixed;z-index:2147483001;display:flex;align-items:center;gap:8px;min-height:40px;padding:0 14px;border:0;border-radius:10px;margin:0;cursor:pointer;' +
    'background:rgba(28,28,28,.9);color:#fff;' + FONT + 'box-shadow:0 4px 14px rgba(0,0,0,.3);white-space:nowrap;-webkit-tap-highlight-color:transparent}' +
    '.cab-ctx svg{width:18px;height:18px}.cab-ctx:disabled{opacity:.6;cursor:default}.cab-ctx:focus-visible{outline:2px solid #fff;outline-offset:2px}' +
    // 弧形子按鈕：從頭像中心彈出來（--fx/--fy＝頭像中心相對這顆的位置）
    '.cab-item{touch-action:none;position:fixed;z-index:2147483001;display:flex;align-items:center;gap:8px;min-height:44px;border:0;margin:0;padding:0;background:none;cursor:pointer;color:#fff;' +
    FONT + '-webkit-tap-highlight-color:transparent;-webkit-user-select:none;user-select:none;' +
    'opacity:0;transform:rotate(var(--rot,-50deg)) scale(.5);transition:transform .45s cubic-bezier(.22,1.12,.36,1),opacity .22s ease}' +
    '.cab-item.cab-in{opacity:var(--o,1);transform:none}.cab-item.cab-far .cab-lab{opacity:0!important}.cab-item.cab-far{pointer-events:none}.cab-item.cab-snap{transition:top .28s cubic-bezier(.22,1,.36,1),left .28s cubic-bezier(.22,1,.36,1),right .28s cubic-bezier(.22,1,.36,1),opacity .28s ease,transform .28s ease}.cab-item.cab-rr{flex-direction:row-reverse}.cab-item:focus-visible{outline:none}' +
    '.cab-dot{width:' + B + 'px;height:' + B + 'px;border-radius:50%;display:grid;place-items:center;flex:none;box-sizing:border-box;border:1px solid rgba(255,255,255,.24);' +
    'background:rgba(88,88,94,.88);-webkit-backdrop-filter:blur(8px);backdrop-filter:blur(8px);box-shadow:0 3px 10px rgba(0,0,0,.18);transition:transform .2s,background .2s,border-color .2s}.cab-dot svg{width:18px;height:18px}' +
    '.cab-lab{position:absolute;top:50%;left:calc(100% + 6px);transform:translateY(-50%);padding:3px 8px;border-radius:999px;background:rgba(62,62,68,.88);-webkit-backdrop-filter:blur(8px);backdrop-filter:blur(8px);border:1px solid rgba(255,255,255,.12);white-space:nowrap;box-shadow:0 1px 5px rgba(0,0,0,.14);font-size:11px;line-height:1.3;opacity:0;pointer-events:none;transition:opacity .15s ease}.cab-rr .cab-lab{left:auto;right:calc(100% + 6px)}' +
    '.cab-item:focus-visible .cab-lab{opacity:1}' +
    '.cab-item:focus-visible .cab-dot{outline:2px solid #fff;outline-offset:2px;border-color:#ff8ab6}' +
    '@media (hover:hover){.cab-item:hover .cab-dot{background:rgba(65,65,72,.95);border-color:#ff8ab6;transform:scale(1.08)}.cab-item:hover .cab-lab{opacity:1;background:rgba(42,42,48,.96)}}' +
    '.cab-item:active .cab-dot{transform:scale(.94)}' +
    '@media (prefers-reduced-motion:reduce){.cab-main,.cab-main::after,.cab-main>*,.cab-item{transition:none}.cab-eve{animation:none!important}}';

  // ---------- PINKY-L 的臉：貓耳 EVE（插畫 pinky-l.webp＋SVG 眼睛／耳朵動畫） ----------
  var BASE = (function () {
    var s = document.currentScript && document.currentScript.src;
    try { return new URL('./', s || 'https://clc-dx04.pages.dev/shared/widgets/assist/').href; } catch (_) { return 'https://clc-dx04.pages.dev/shared/widgets/assist/'; }
  })();
  var ART = (function () {
    var s = document.currentScript && document.currentScript.src;
    try { return new URL('pinky-l.webp?v=1', s || 'https://clc-dx04.pages.dev/shared/widgets/assist/').href; } catch (_) { return 'https://clc-dx04.pages.dev/shared/widgets/assist/pinky-l.webp?v=1'; }
  })();
  var oval = 'M -13 0 A 13 10 0 1 0 13 0 A 13 10 0 1 0 -13 0 Z', smile = 'M -13 4 Q 0 -16 13 4 Q 0 -5 -13 4 Z', narrow = 'M -13 1 Q 0 -5 13 1 Q 0 7 -13 1 Z',
    wide = 'M -11 0 A 11 13 0 1 0 11 0 A 11 13 0 1 0 -11 0 Z', heart = 'M 0 11 C -26 -6 -9 -18 0 -7 C 9 -18 26 -6 0 11 Z', sad = 'M -13 -2 Q 0 7 13 -2 Q 0 15 -13 -2 Z';
  // 表情庫（同 Henry 的原型）：l/r 眼形、x/y 視線、tilt 歪頭、ear 耳朵（1 左抖 2 右抖 3 雙耳豎起）、motion 動作
  var FACES = {
    neutral: { l: oval, r: oval }, happy: { l: smile, r: smile, tilt: -3, ear: 3 },
    curious: { l: oval, r: narrow, x: 3, y: -1, tilt: 7, ear: 1 }, wink: { l: narrow, r: oval, tilt: -3 },
    surprise: { l: wide, r: wide, y: -2, motion: 'bounce', ear: 3 }, thinking: { l: oval, r: narrow, x: 4, y: -5, tilt: 5, motion: 'think' },
    listening: { l: oval, r: oval, tilt: -6, ear: 2, motion: 'listen' }, working: { l: narrow, r: narrow, motion: 'scan' },
    success: { l: smile, r: smile, motion: 'bounce', ear: 3 }, error: { l: sad, r: sad, motion: 'shake' },
    sleepy: { l: narrow, r: narrow, y: 3, tilt: 4, motion: 'sleep' }, love: { l: heart, r: heart, motion: 'bounce' },
    nod: { l: oval, r: oval, motion: 'nod' }, alert: { l: wide, r: wide, motion: 'shake', ear: 3 },
    earTwitch: { l: oval, r: oval, ear: 1, motion: 'ear' }, talking: { l: oval, r: oval, motion: 'talk' }, lookAround: { l: oval, r: oval, motion: 'scan' }
  };
  var IDLE = ['happy', 'curious', 'wink', 'surprise', 'sleepy', 'earTwitch', 'lookAround', 'nod', 'love'];
  function makeEve(options) {
    var calmTalk = !!(options && options.calmTalk), talkFaces = ['neutral','happy','curious','neutral','nod','happy'], talkIndex = 0;
    var p = 'cabEve' + Math.random().toString(36).slice(2, 7), u = function (n) { return 'url(#' + p + n + ')'; };
    var img = function (clip) { return '<image href="' + ART + '" width="120" height="106" preserveAspectRatio="none" clip-path="' + u(clip) + '"/>'; };
    // 耳朵：轉軸放在耳根和頭殼交界的中點；底下墊一條不動的耳根（B 開頭的 clip），耳朵往外轉時補滿縫，不會像跟頭分家
    var ear = function (x, clip) { var y = 26; return img('B' + clip) + '<g transform="translate(' + x + ' ' + y + ')"><g data-e="' + (x < 60 ? 'l' : 'r') + '"><g transform="translate(' + -x + ' ' + -y + ')">' + img(clip) + '</g></g></g>'; };
    var eye = function (k, x) { return '<g data-e="' + k + 'e" transform="translate(' + x + ' 64)"><path data-e="' + k + 'p" d="' + oval + '" fill="#ff3b84"/></g>'; };
    var wrap = document.createElement('span');
    wrap.setAttribute('aria-hidden', 'true');
    wrap.innerHTML = '<svg class="cab-eve" viewBox="0 0 120 106" focusable="false"><defs>' +
      '<filter id="' + p + 'G" x="-70%" y="-90%" width="240%" height="280%"><feGaussianBlur stdDeviation="2.3" result="b"/><feMerge><feMergeNode in="b"/><feMergeNode in="SourceGraphic"/></feMerge></filter>' +
      '<pattern id="' + p + 'L" width="4" height="1.65" patternUnits="userSpaceOnUse"><rect width="4" height=".95" fill="#fff"/><rect y=".95" width="4" height=".7" fill="#fff" opacity=".28"/></pattern>' +
      '<mask id="' + p + 'M"><rect width="120" height="106" fill="' + u('L') + '"/></mask>' +
      '<clipPath id="' + p + 'V"><path d="M14 68 C14 50 34 33 60 33 C86 33 106 50 106 68 C106 84 89 90 60 90 C31 90 14 84 14 68Z"/></clipPath>' +
      // 耳朵只切到和頭殼的交界線（不帶到頭殼），耳根轉動時會藏到頭殼後面，不會冒出尖角
      '<clipPath id="' + p + 'EL"><path d="M0 0H44V14Q22 21 8 48H0Z"/></clipPath><clipPath id="' + p + 'ER"><path d="M76 0V14Q98 21 112 48H120V0Z"/></clipPath>' +
      '<clipPath id="' + p + 'BEL"><path d="M8 48Q22 21 44 14L44 8Q16 14 0 43L0 48Z"/></clipPath><clipPath id="' + p + 'BER"><path d="M112 48Q98 21 76 14L76 8Q104 14 120 43L120 48Z"/></clipPath>' +
      '<clipPath id="' + p + 'S"><path d="M0 0H120V106H0Z M0 0V48H8Q22 21 44 14V0Z M76 0V14Q98 21 112 48H120V0Z" clip-rule="evenodd"/></clipPath></defs>' +
      '<g data-e="head" transform="translate(60 56)"><g transform="translate(-60 -56)">' +
      ear(24, 'EL') + ear(96, 'ER') + img('S') +
      '<g clip-path="' + u('V') + '"><g data-e="eyes" filter="' + u('G') + '" mask="' + u('M') + '">' + eye('l', 42) + eye('r', 79) + '</g></g></g></g></svg>';
    var q = function (k) { return wrap.querySelector('[data-e="' + k + '"]'); };
    var head = q('head'), eyes = q('eyes'), le = q('le'), re = q('re'), lp = q('lp'), rp = q('rp'), earL = q('l'), earR = q('r');
    var reduce = root.matchMedia && matchMedia('(prefers-reduced-motion: reduce)');
    var expr = 'neutral', exprStart = 0, exprEnd = 0, hold = '', talking = false, music = false, last = 0, raf = 0;
    var cx = 0, cy = 0, tx = 0, ty = 0, tilt = 0, tTilt = 0, nextLook = performance.now() + 3500, nextBlink = 0, nextEar = 0, earSide = 0, earEnd = 0;
    // 播一個表情；ms＝0 表示一直維持（直到下一個）
    function play(type, ms) {
      var f = FACES[type]; if (!f) return false;
      var now = performance.now();
      expr = type; exprStart = now; exprEnd = ms === 0 ? Infinity : now + Math.max(100, ms || 2400);
      lp.setAttribute('d', f.l); rp.setAttribute('d', f.r);
      tx = f.x || 0; ty = f.y || 0; tTilt = f.tilt || 0; earSide = f.ear || 0; earEnd = now + 650;
      nextLook = now + Math.max(3000, ms || 0) + 1800 + Math.random() * 3500;
      wake(); return true;
    }
    function rest() { if (calmTalk && talking) { play(talkFaces[talkIndex++ % talkFaces.length], 2300 + Math.random() * 900); return; } play(hold || (music ? 'nod' : 'neutral'), 0); }   // 臨時表情結束後回到的狀態
    function frame(now) {
      raf = 0;
      if (!wrap.isConnected || document.hidden) return;   // 不在畫面上就停；回來時 wake() 再開
      raf = requestAnimationFrame(frame);
      if (now - last < 32) return;   // 約 30fps，省電
      last = now;
      var still = reduce && reduce.matches;
      if (now >= exprEnd) rest();
      if (expr === 'neutral' && !hold && !talking && now >= nextLook) play(IDLE[Math.floor(Math.random() * IDLE.length)], 1300 + Math.random() * 900);   // 待機隨機
      var m = still ? '' : FACES[expr].motion, el = (now - exprStart) / 1000, bob = 0, dx = 0, sh = 0;
      if (m === 'bounce') bob = -4 * Math.abs(Math.sin(el * 7));
      else if (m === 'nod') bob = 3 * Math.sin(el * (music ? 6.3 : 8));   // 音樂：約 120 BPM 點頭
      else if (m === 'shake') sh = 4 * Math.sin(el * 11);
      else if (m === 'scan') dx = 4 * Math.sin(el * 3);
      else if (m === 'think') dx = 2 * Math.sin(el * 2);
      else if (m === 'sleep') bob = 2 * Math.sin(el * 2);
      else if (m === 'listen') sh = 1.5 * Math.sin(el * 3);
      if (expr === 'neutral' && !hold && now >= nextEar && earSide === 0) { earSide = Math.random() > 0.45 ? 1 : 2; earEnd = now + 380; nextEar = now + 2200 + Math.random() * 3200; }
      if (earSide && earSide !== 3 && now >= earEnd) earSide = 0;
      if (earSide === 3 && now >= exprEnd - 50) earSide = 0;
      var w = still ? 0 : Math.sin(now * 0.0028) * 2.2, la = -w, ra = w;
      if (earSide === 1) la = -13 + Math.sin(now * 0.045) * 5;
      else if (earSide === 2) ra = 13 - Math.sin(now * 0.045) * 5;
      else if (earSide === 3) { la = -9; ra = 9; }
      var tk = !calmTalk && !still && (talking || m === 'talk');
      if (tk) { var t = Math.abs(Math.sin(now * 0.025)) * 5; la -= t; ra += t; }
      earL.setAttribute('transform', 'rotate(' + (la * 0.7).toFixed(2) + ')'); earR.setAttribute('transform', 'rotate(' + (ra * 0.7).toFixed(2) + ')');
      var sy = 1;
      if (expr !== 'happy' && expr !== 'success' && expr !== 'love') {
        if (now >= nextBlink && now <= nextBlink + 170) sy = Math.max(0.08, 1 - Math.sin((now - nextBlink) / 170 * Math.PI) * 0.92);
        else if (now > nextBlink + 170) nextBlink = now + 2400 + Math.random() * 2400;
      }
      var sx = 1, col = '#ff3b84';
      if (tk) { var wv = Math.sin(now * 0.022) * 0.5 + Math.sin(now * 0.037) * 0.5; sx = 1 + wv * 0.08; sy *= 1 + Math.abs(wv) * 0.22; col = wv > 0.15 ? '#ff75ab' : '#ff2a78'; }
      else if (music && expr === 'nod') col = Math.sin(el * 6.3) > 0.3 ? '#ff75ab' : '#ff3b84';
      lp.setAttribute('fill', col); rp.setAttribute('fill', col);
      var k = still ? 1 : 0.13;   // 每 32ms 的阻尼
      cx += (tx - cx) * k; cy += (ty - cy) * k; tilt += (tTilt - tilt) * (still ? 1 : 0.1);
      head.setAttribute('transform', 'translate(60 ' + (56 + bob).toFixed(2) + ') rotate(' + (tilt + sh).toFixed(2) + ')');
      eyes.setAttribute('transform', 'translate(' + (cx + dx).toFixed(2) + ' ' + cy.toFixed(2) + ')');
      var s = sx.toFixed(3) + ' ' + sy.toFixed(3);
      le.setAttribute('transform', 'translate(42 64) rotate(-6) scale(' + s + ')');
      re.setAttribute('transform', 'translate(79 64) rotate(6) scale(' + s + ')');
    }
    function wake() { if (!raf && wrap.isConnected && !document.hidden) raf = requestAnimationFrame(frame); }
    document.addEventListener('visibilitychange', wake);
    return {
      el: wrap, wake: wake, list: function () { return Object.keys(FACES); },
      emote: function (t, ms) { if (t === 'think') t = 'working'; play(t, ms); },
      // 長時間狀態（錄音中＝聆聽、上傳中＝處理中…）：設了就一直維持，傳空字串取消
      hold: function (t) { t = FACES[t] ? t : ''; if (hold === t) return; hold = t; rest(); },
      talk: function (v) { if (talking === !!v) return; talking = !!v; if (v && calmTalk) { talkIndex = 0; rest(); } else if (v) play('talking', 0); else rest(); },
      music: function (v) { if (music === !!v) return; music = !!v; if (!hold) rest(); }
    };
  }

  function safeBottom() {
    var p = document.createElement('div');
    p.style.cssText = 'position:fixed;left:0;bottom:0;width:0;height:env(safe-area-inset-bottom,0px);visibility:hidden;pointer-events:none';
    document.body.appendChild(p); var v = p.offsetHeight || 0; p.remove(); return v;
  }

  function create(o) {
    var key = o.key || 'clc_assist';
    // 規則（Darren 2026-12-07）：PINKY-L 圖示只有「從 LinFamily 進來」才會出現；其他地方（例如直接開 DX）就算頁面有加選項，也是隱藏功能，不顯示。
    // 判斷方式同 lf-back.js：在 LF 自己的網站、網址帶 ?lfhome=、或這個分頁記得從 LF 進來。測試頁可傳 always: true。
    function fromLF() {
      if (o.always === true) return true;
      try {
        if ((/^(?:[a-z0-9-]{1,63}\.)?linfamily\.pages\.dev$/.test(location.hostname)) || /^\/lf(?:\/|$)/.test(location.pathname)) return true;
        if (new URLSearchParams(location.search).get('lfhome')) return true;
        if (sessionStorage.getItem('lfHome') || sessionStorage.getItem('clc_entry_site') === 'lf') return true;
      } catch (_) {}
      return false;
    }
    var DEF_EDGE = o.side === 'right' ? 'right' : 'left';
    var hoverMode = /^\/lf(?:\/|$)/.test(location.pathname) || (/^(?:[a-z0-9-]{1,63}\.)?linfamily\.pages\.dev$/.test(location.hostname));
    var hoverTimer = null, hoverOpened = false;
    var items = [{ id: 'copy-link', order: 90, label: '複製網址', icon: '<svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M10 14a4 4 0 0 0 5.7 0l3-3a4 4 0 0 0-5.7-5.7l-1 1"/><path d="M14 10a4 4 0 0 0-5.7 0l-3 3a4 4 0 0 0 5.7 5.7l1-1"/></svg>', onSelect: copyLink }], active = false, hidden = false, isOpen = false, nodes = [], extra = [], off = 0, swiped = false;
    var MAXV = 4;   // 一次最多顯示 4 格，其餘像滑軌（carousel）往上滑才看得見
    function pageUrl() {
      var raw = (document.body && document.body.dataset.lfShareUrl) || window.CLC_SHARE_URL || location.href;
      try { var r = window.CLCShareURL && window.CLCShareURL.resolve(raw, location.href); if (r) return r; } catch (_) {}
      try { return new URL(raw, location.href).href; } catch (_) { return location.href; }
    }
    function copyLink() {
      var u = pageUrl();
      function ok() { fx.emote('happy', 1200); }
      if (navigator.clipboard && window.isSecureContext) { navigator.clipboard.writeText(u).then(ok, fallback); } else fallback();
      function fallback() {
        var a = document.createElement('textarea'); a.value = u; a.style.cssText = 'position:fixed;opacity:0'; document.body.appendChild(a); a.select();
        var done = false; try { done = document.execCommand('copy'); } catch (_) {} a.remove();
        if (done) ok(); else window.prompt('請手動複製網址', u);
      }
    }
    var sb = safeBottom();
    function defBottom() { var b = o.bottom; return b == null ? 130 + sb : typeof b === 'function' ? b() : b; }   // 130：展開的弧形整條放得下，最下面那顆不會貼底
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
    if (o.color) main.style.setProperty('--cab-color', o.color);
    document.body.appendChild(main);
    var eve = makeEve(), eveOn = false, oneIcon = null;

    // ---------- 浮動（不貼邊）時換成全身貓：pinky-l-cat.v1.js 第一次需要時才載入，載好前先用小頭 ----------
    var cat = null, catOn = false, catLoading = false;
    function wantCat() { return pos.edge === '' && !!cat; }
    function mw() { return wantCat() ? CW : W; }
    function mh() { return wantCat() ? CH : H; }
    var fx = {
      emote: function (t, ms) { eve.emote(t, ms); if (cat) cat.emote(t, ms); },
      hold: function (t) { eve.hold(t); if (cat) cat.hold(t); },
      talk: function (v) { eve.talk(v); if (cat) cat.talk(v); },
      music: function (v) { eve.music(v); if (cat) cat.music(v); }
    };
    function loadCat() {
      if (cat || catLoading) return; catLoading = true;
      function done() { if (root.PinkyCat) { cat = root.PinkyCat.make(BASE); cat.music(active); place(); if (isOpen) layout(); } }
      if (root.PinkyCat) return done();
      var sc = document.createElement('script'); sc.src = BASE + 'pinky-l-cat.v1.js?v=1'; sc.onload = done; sc.onerror = function () { catLoading = false; };
      document.head.appendChild(sc);
    }
    function syncBody() {
      if (pos.edge === '') loadCat();
      var c = wantCat();
      main.classList.toggle('cab-cat', c);
      // 小頭和全身貓都留在按鈕裡、只切換顯示（拿掉再放回去，Safari 會把頭殼圖畫成透明、只剩眼睛）
      if (!eveOn) { main.innerHTML = ''; main.appendChild(eve.el); eveOn = true; oneIcon = null; }
      if (c && cat.el.parentNode !== main) main.appendChild(cat.el);
      eve.el.style.display = c ? 'none' : ''; if (cat) cat.el.style.display = c ? '' : 'none'; catOn = c;
      if (catOn && !main.hidden) cat.wake(); else if (eveOn && !main.hidden) eve.wake();
    }
    function centerY() { return pos.y == null ? innerHeight - defBottom() : pos.y * innerHeight; }
    function place() {
      main.classList.toggle('cab-l', pos.edge === 'left');
      main.classList.toggle('cab-free', pos.edge === '');
      main.classList.toggle('cab-r', pos.edge === 'right');
      syncBody();
      main.style.top = Math.min(innerHeight - mh() - 8, Math.max(8, centerY() - mh() / 2)) + 'px';
      if (pos.edge === 'left') { main.style.left = '0px'; main.style.right = ''; }
      else if (pos.edge === 'right') { main.style.left = ''; main.style.right = '0px'; }
      else { main.style.right = ''; main.style.left = Math.min(innerWidth - mw() - 8, Math.max(8, pos.x * innerWidth - mw() / 2)) + 'px'; }
    }

    // 「複製網址」是每頁都有的內建選項：只有頁面還有別的選項時才出現，不單獨撐出 Pinky 頭像
    function shown() {
      var RK = { home: 1, dump: 2, music: 3, 'pinky-ai': 4, 'copy-link': 5 };
      function rk(it) { return RK[it.id] || 10 + (it.order || 0); }
      var v = items.filter(function (it) { return !it.hidden; }).sort(function (a, b) { return rk(a) - rk(b); });
      return v.every(function (it) { return it.id === 'copy-link'; }) ? [] : v;
    }
    function choices() { return shown(); }
    function render() {
      var v = shown();
      main.hidden = hidden || !v.length || !fromLF();
      if (!v.length && isOpen) close();
      var one = false;   // 一律顯示 PINKY-L（以前只有一個選項時會改成那個圖示、點了直接執行，看起來像舊版的淡淡小鈕）
      if (one) { if (oneIcon !== v[0].icon) { main.innerHTML = oneIcon = v[0].icon; eveOn = false; } }   // 只有一個選項：顯示那個圖示
      else syncBody();
      fx.music(active);
      main.setAttribute('aria-label', isOpen ? '收起 PINKY-L 選單' : one ? v[0].label : 'PINKY-L 快捷選單');
      main.title = main.getAttribute('aria-label');
      if (one) main.removeAttribute('aria-haspopup'); else main.setAttribute('aria-haspopup', 'menu');
      if (isOpen) layout();
    }

    // ---------- 展開選單：子按鈕排成弧形圍著頭像，朝畫面中間；靠上／靠下時整條弧轉向，避免超出畫面 ----------
    function clear() { wheel = null; nodes.forEach(function (n) { n.remove(); }); nodes = []; extra.forEach(function (n) { n.remove(); }); extra = []; }
    function center() {   // 用最後位置算（展開動畫中量 rect 會量到一半）
      var r = main.getBoundingClientRect(), my = r.top + r.height / 2;
      if (pos.edge === 'left') return { x: W / 2, y: my, side: 'left' };
      if (pos.edge === 'right') return { x: innerWidth - W / 2, y: my, side: 'right' };
      // Free-position CSS left/top can still be transitioning after the first undock.
      // Anchor the menu to the final placed position and final body dimensions, not an intermediate rect.
      var left = parseFloat(main.style.left), top = parseFloat(main.style.top);
      var mx = Number.isFinite(left) ? left + mw() / 2 : r.left + r.width / 2;
      my = Number.isFinite(top) ? top + mh() / 2 : my;
      var sd = mx < innerWidth / 2 ? 'left' : 'right';
      if (wantCat()) mx += (sd === 'left' ? 1 : -1) * (CW - W) / 2;   // 全身貓比小頭寬：弧形圓心往外推，選項才不會疊在貓身上
      return { x: mx, y: my, side: sd };
    }
    // ---------- 弧形滾輪：項目沿弧線排，沿弧拖動（手機）／滾輪（桌機）轉動；超出的在邊緣淡出露一點，表示還有 ----------
    var VIS = 4, MAXN = 8, wheel = null;   // 一次顯示 4 格；最多 8 個項目
    function wrapRel(rel, N) {   // 7 個以上才繞一整圈：把相對位置折進 [1.5-N/2, 1.5+N/2)
      var lo = 1.5 - N / 2; return rel - Math.floor((rel - lo) / N) * N;
    }
    function wheelPlace(animate) {
      if (!wheel) return;
      var N = wheel.list.length, loop = N >= 7, W2 = wheel;
      W2.nodes.forEach(function (b, i) {
        var rel = i - off; if (loop) rel = wrapRel(rel, N);
        var d = Math.max(0, -rel, rel - (VIS - 1));   // 超出 4 格視窗的距離
        var ang = (W2.a0 + rel * W2.th) * Math.PI / 180;   // 一律沿圓弧排：圓心到圓心的弧距相等
        var x = W2.cc.x + W2.dir * W2.R * Math.cos(ang), y = W2.cc.y + W2.R * Math.sin(ang);
        var vis = d < 1.2;
        b.style.setProperty('--o', vis ? Math.max(0, 1 - d * 0.6).toFixed(2) : '0');
        b.style.setProperty('--s', vis ? (1 - Math.min(d, 1) * 0.2).toFixed(2) : '.6');
        b.classList.toggle('cab-far', !vis || d > 0.5);
        b.tabIndex = d > 0.5 ? -1 : 0;
        b.classList.toggle('cab-snap', !!animate);
        b.style.top = (y - 22) + 'px';
        if (W2.c.side === 'left') b.style.left = (x - B / 2) + 'px'; else b.style.right = (innerWidth - x - B / 2) + 'px';
      });
    }
    function layout() {
      clear();
      var c = center(), dir = c.side === 'left' ? 1 : -1, list = choices().slice(0, MAXN), n = list.length;
      if (!n) return;
      off = Math.max(0, Math.min(Math.max(0, n - VIS), off));
      var lo = B / 2 + 16, hi = innerHeight - B / 2 - 32 - sb;   // 底部多留一點（含 iPhone 安全區）
      var slots = Math.max(3, Math.min(n, VIS));   // 弧上至少 3 格（上、中、下），從最上面開始放；少於 4 個時下面留空
      // 圓弧距離照 Henry 調好的舊版（f8ea055）：3 格 R=75、相鄰 55°（弦長 69）；4 格 R=88、同樣弦長 69
      var R = slots > 3 ? 88 : 75, th = 2 * Math.asin(69 / (2 * R)) * 180 / Math.PI, a0 = -(slots - 1) / 2 * th;
      var top = R * Math.sin(a0 * Math.PI / 180), bot = R * Math.sin((a0 + (slots - 1) * th) * Math.PI / 180);
      var shift = Math.min(0, hi - (c.y + bot)) || Math.max(0, lo - (c.y + top));   // 靠上／靠下放不下時，整個圓弧平移（不轉歪）
      var cc = { x: c.x, y: c.y + shift };
      var nodesNew = [];
      list.forEach(function (it, i) {
        var b = document.createElement('button');
        b.type = 'button'; b.className = 'cab-item' + (c.side === 'right' ? ' cab-rr' : ''); b.setAttribute('role', 'menuitem');
        b.setAttribute('aria-label', it.label); b.innerHTML = '<span class="cab-dot">' + it.icon + '</span><span class="cab-lab"></span>';
        b.querySelector('.cab-lab').textContent = it.label;
        var rot0 = -dir * (115 + a0 + i * th);   // 從畫面邊緣（圓弧延長線 115°）沿弧滑進來；收起走同一條路反向
        b.style.setProperty('--rot', rot0 + 'deg');
        if (hoverMode) {
          b.style.transform = 'rotate(var(--rot)) scale(.82)';
          b.style.transition = 'transform .48s cubic-bezier(.25,.75,.25,1),opacity .32s ease';
          b.style.transitionDelay = '120ms';
          if (matchMedia('(prefers-reduced-motion: reduce)').matches) { b.style.transition = 'none'; b.style.transitionDelay = '0ms'; }
          b.addEventListener('pointerenter', cancelHoverClose);
          b.addEventListener('pointerleave', scheduleHoverClose);
        } else b.style.transitionDelay = (i * 45) + 'ms';
        b.addEventListener('click', function () { if (swiped) { swiped = false; return; } close(); if (it.onSelect) it.onSelect(); });
        b.addEventListener('pointerdown', function (e) { startSwipe(e); });
        document.body.appendChild(b); nodes.push(b); nodesNew.push(b);
      });
      wheel = { list: list, nodes: nodesNew, c: c, cc: cc, dir: dir, R: R, th: th, a0: a0, D: 69 };
      wheelPlace(false);
      nodes.forEach(function (b) { b.style.transformOrigin = (cc.x - b.offsetLeft) + 'px ' + (cc.y - b.offsetTop) + 'px'; });
      requestAnimationFrame(function () { requestAnimationFrame(function () {
        nodes.forEach(function (n) { n.classList.add('cab-in'); if (hoverMode) n.style.transform = 'none'; });
        setTimeout(function () { wheelPlace(true); }, 700 + nodes.length * 45);   // 進場動畫跑完後才開啟滑動動畫
      }); });
    }
    function scroll(d) {   // d＝+1：往下轉一格（露出後面的項目）
      var n = nodes.length; if (n <= VIS) return;
      var loop = n >= 7, nx = off + d;
      if (loop) nx = ((nx % n) + n) % n; else nx = Math.max(0, Math.min(n - VIS, nx));
      if (nx === off) return; off = nx; wheelPlace(true);
    }
    var sw = null;
    function startSwipe(e) { if (!wheel || nodes.length <= VIS) return; sw = { y: e.clientY, off0: off, moved: false }; }
    function swipeEnd() {
      if (!sw) return; var s = sw; sw = null;
      if (!s.moved) return;
      var n = nodes.length, loop = n >= 7, t = Math.round(off);
      off = loop ? ((t % n) + n) % n : Math.max(0, Math.min(n - VIS, t));
      wheelPlace(true); setTimeout(function () { swiped = false; }, 350);
    }
    document.addEventListener('pointermove', function (e) {
      if (!sw || !isOpen || !wheel) return;
      var dy = sw.y - e.clientY;   // 往上拖＝往後面的項目走
      if (!sw.moved && Math.abs(dy) < 8) return;
      sw.moved = true; swiped = true;
      var n = nodes.length, v = sw.off0 + dy / wheel.D;
      if (n >= 7) v = ((v % n) + n) % n; else v = Math.max(-0.3, Math.min(n - VIS + 0.3, v));
      off = v; wheelPlace(false);
    });
    document.addEventListener('pointerup', swipeEnd);
    document.addEventListener('pointercancel', swipeEnd);
    // 滾輪：整個選單範圍（貓／頭像＋所有選項外圍再多 36px）都能轉；連續平滑滑動，停下來才靠到最近的一格
    var wheelSnapT = null;
    function wheelZone(x, y) {
      var r = main.getBoundingClientRect(), L = r.left, T = r.top, R = r.right, Bm = r.bottom;
      nodes.forEach(function (n) { var q = n.getBoundingClientRect(); L = Math.min(L, q.left); T = Math.min(T, q.top); R = Math.max(R, q.right); Bm = Math.max(Bm, q.bottom); });
      return x >= L - 36 && x <= R + 36 && y >= T - 36 && y <= Bm + 36;
    }
    document.addEventListener('wheel', function (e) {
      if (!isOpen || !nodes.length || !wheelZone(e.clientX, e.clientY)) return;
      e.preventDefault();
      var n = nodes.length; if (n <= VIS || !e.deltaY) return;
      var dy = Math.max(-120, Math.min(120, e.deltaY * (e.deltaMode === 1 ? 33 : 1)));
      off += dy / 320;   // 一格滾輪約轉 0.3 個項目；觸控板的小幅度會連續累加
      off = n >= 7 ? ((off % n) + n) % n : Math.max(0, Math.min(n - VIS, off));
      wheelPlace(false);
      clearTimeout(wheelSnapT);
      wheelSnapT = setTimeout(function () {
        off = Math.round(off); off = n >= 7 ? ((off % n) + n) % n : Math.max(0, Math.min(n - VIS, off));
        wheelPlace(true);
      }, 160);
    }, { passive: false });
    // 展開後 8 秒沒人碰（沒有點、拖、滾、按鍵，滑鼠也不在選單上）就自動收回
    var idleTimer = null, IDLE_MS = 8000;
    function armIdle() {
      clearTimeout(idleTimer); if (!isOpen) return;
      idleTimer = setTimeout(function () {
        if (!isOpen) return;
        if (sw || main.matches(':hover') || nodes.some(function (n) { return n.matches(':hover'); })) return armIdle();
        close();
      }, IDLE_MS);
    }
    ['pointerdown', 'pointermove', 'wheel', 'keydown', 'touchstart'].forEach(function (t) {
      document.addEventListener(t, function (e) { if (isOpen && e.target && e.target.closest && (e.target === main || main.contains(e.target) || e.target.closest('.cab-item'))) armIdle(); }, { passive: true, capture: true });
    });
    function open(focusFirst) {
      if (isOpen || main.hidden) return;
      isOpen = true; off = 0; main.classList.add('cab-open'); main.setAttribute('aria-expanded', 'true');
      fx.emote('happy', 1500);
      armIdle();
      render();
      if (focusFirst && nodes.length) nodes[0].focus();
    }
    function close() {
      cancelHoverClose(); hoverOpened = false; clearTimeout(idleTimer);
      if (!isOpen) return;
      var had = nodes.indexOf(document.activeElement) >= 0;
      isOpen = false; main.classList.remove('cab-open'); main.setAttribute('aria-expanded', 'false');
      extra.forEach(function (n) { n.remove(); }); extra = [];
      if (nodes.length) {   // 收起：沿進場同一條弧反向滑回頭像（順序也反過來）
        var outgoing = nodes, cc = wheel && wheel.cc, n = outgoing.length; nodes = []; wheel = null;
        extra.forEach(function (x) { x.remove(); }); extra = [];
        outgoing.forEach(function (b, i) {
          if (cc) b.style.transformOrigin = (cc.x - b.offsetLeft) + 'px ' + (cc.y - b.offsetTop) + 'px';
          b.style.pointerEvents = 'none'; b.tabIndex = -1;
          b.classList.remove('cab-snap');
          if (hoverMode) b.style.transition = 'transform .48s cubic-bezier(.25,.75,.25,1),opacity .32s ease';
          b.style.transitionDelay = ((n - 1 - i) * 45) + 'ms';
          b.style.transform = 'rotate(var(--rot)) scale(.5)'; b.classList.remove('cab-in');
        });
        setTimeout(function () { outgoing.forEach(function (b) { b.remove(); }); }, 600 + n * 45);
      } else clear();
      render();
      if (had) main.focus();
    }
    function activate(kb) {
      var c = choices();
      if (isOpen) close(); else open(kb);
    }
    function cancelHoverClose() { clearTimeout(hoverTimer); hoverTimer = null; }
    function scheduleHoverClose(e) {
      return;   // 選單展開後不因為滑鼠離開就縮回，只有點外面、Esc 或選了項目才收（要來得及點選單）
      cancelHoverClose();
      hoverTimer = setTimeout(function () {
        if (hold || lifted) return;
        if (!main.matches(':hover') && !nodes.some(function (n) { return n.matches(':hover'); })) close();
      }, 280);
    }
    main.addEventListener('pointerenter', function (e) {
      if (e.pointerType !== 'mouse' || lifted || hold || ctx) return;
      cancelHoverClose();
      if (!isOpen && hoverMode) { hoverOpened = true; open(false); }
      else if (!isOpen) fx.emote('happy', 1300);
    });
    main.addEventListener('pointerleave', scheduleHoverClose);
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
      if (cat && wantCat()) cat.press(e.clientX, e.clientY);
      hold = e.pointerType === 'mouse' ? 'mouse' : setTimeout(lift, 300);
    });
    main.addEventListener('pointermove', function (e) {
      if (cat && wantCat() && !lifted && e.pointerType === 'mouse') cat.hover(e.clientX, e.clientY);
      if (lifted && moved && cat && wantCat()) cat.sway(e.movementX || 0);
      if (!hold) return;
      var d = Math.hypot(e.clientX - sx, e.clientY - sy);
      if (hold === 'mouse' && !lifted && d > 6) lift();
      if (!lifted) { if (d > 10) { clearTimeout(hold); hold = null; main.classList.remove('cab-press'); } return; }
      if (!moved && d < 10) return;   // 長按後還沒移動：先不動（放開＝跳出小選單）
      moved = true; e.preventDefault();
      main.classList.remove('cab-l', 'cab-r');
      var cx = Math.min(innerWidth - mw() / 2, Math.max(mw() / 2, e.clientX - dx)), cy = Math.min(innerHeight - mh() / 2, Math.max(mh() / 2, e.clientY - dy));
      main.style.right = ''; main.style.left = (cx - mw() / 2) + 'px'; main.style.top = (cy - mh() / 2) + 'px';
      var h = home(), n = Math.hypot(cx - h.x, cy - h.y) < 56;
      if (n !== near) { near = n; ghost.classList.toggle('cab-near', n); if (n && navigator.vibrate) navigator.vibrate(8); }
    });
    function drop() {
      main.classList.remove('cab-press'); if (cat) { cat.pet(false); cat.sway(0); }
      if (hold && hold !== 'mouse') clearTimeout(hold);
      hold = null;
      if (!lifted) return;
      lifted = false; dragged = true; main.classList.remove('cab-lift'); ghost.classList.remove('cab-show', 'cab-near'); ghost.remove();
      if (!moved) { near = false; place(); showCtx(); return; }   // 長按不動放開：小選單
      var r = main.getBoundingClientRect(), cx = r.left + r.width / 2, cy = r.top + r.height / 2;
      // 拖到虛線框附近＝回預設；靠近左右邊（SNAP 內）＝吸邊；放在畫面中間＝不吸附，變成全身貓飄在那裡
      var SNAP = 90;
      pos = near ? { edge: DEF_EDGE, y: null } : (cx < SNAP || cx > innerWidth - SNAP) ? { edge: cx < innerWidth / 2 ? 'left' : 'right', y: cy / innerHeight } : { edge: '', x: cx / innerWidth, y: cy / innerHeight };
      near = false; save(); place(); render();
    }
    main.addEventListener('pointerup', drop);
    main.addEventListener('pointercancel', drop);
    main.addEventListener('contextmenu', function (e) { e.preventDefault(); if (ptype !== 'touch' && ptype !== 'pen') showCtx(); });   // 電腦右鍵
    // 快速回首頁（只限電腦）：滑鼠雙擊頭像，或按 Alt＋H；執行選單裡的「回主畫面」（沒有這一項＝已經在首頁，就只開心一下）
    function goHome() { var h = items.filter(function (it) { return it.id === 'home' && !it.hidden; })[0]; close(); if (h && h.onSelect) h.onSelect(); else fx.emote('happy', 1200); }
    main.addEventListener('dblclick', function (e) { if (ptype !== 'mouse' || dragged) return; e.preventDefault(); goHome(); });
    document.addEventListener('keydown', function (e) {
      if (!e.altKey || e.ctrlKey || e.metaKey || e.shiftKey || e.code !== 'KeyH' || main.hidden) return;
      var t = e.target; if (t && (t.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName))) return;
      e.preventDefault(); goHome();
    });
    main.addEventListener('click', function (e) { if (dragged) { dragged = false; return; } if (hoverMode && ptype === 'mouse' && hoverOpened && e.detail !== 0) return; activate(e.detail === 0); });

    // 點外面就收起（不擋住被點的東西）；Esc 收起；方向鍵在選項間移動
    document.addEventListener('pointerdown', function (e) {
      if (ctx && e.target !== ctx && !ctx.contains(e.target)) hideCtx();
      var ci = e.target.closest && e.target.closest('.cab-item');
      if (isOpen && e.target !== main && nodes.indexOf(ci) < 0 && extra.indexOf(ci) < 0) close();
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
      var step = e.key === 'ArrowUp' ? -1 : 1;
      var j = i + step; if (j >= 0 && j < nodes.length && nodes[j].tabIndex < 0) { scroll(step); }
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
      setTalking: function (v) { fx.talk(v); return this; },
      emote: function (type, ms) { fx.emote(type, ms); return this; },
      mood: function (type) { fx.hold(type); return this; },
      faces: function () { return eve.list(); },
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
    version: 1, build: BUILD,
    // Inline face for readers and dialogs; does not create the floating shortcut menu.
    createFace: function (options) { return makeEve(options); },
    get: function (o) {
      if (inst) return inst;
      if (!document.body) throw new Error('CLCAssist.get：要等 body 出現後再呼叫');
      inst = create(o || {}); return inst;
    }
  };
})(typeof window !== 'undefined' ? window : this);
