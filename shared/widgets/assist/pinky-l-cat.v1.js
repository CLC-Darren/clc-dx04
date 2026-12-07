/*!
 * PINKY-L 全身貓（浮動時的樣子）— 由 assist-bubble.v1.js 在「離開邊緣、放在畫面中間」時載入。
 * 零件圖放在同資料夾 cat/*.webp（Darren 用 ChatGPT 重畫的 v5）。圖層：尾→身體→兩手→耳→頭（耳在頭後、尾在身體後，旋轉時不露缺口）。
 *   var cat = PinkyCat.make(baseUrl);   cat.el（SVG）；cat.wake()（掛進頁面後呼叫，開始動）
 *   cat.emote(name, ms)  cat.hold(name|'')  cat.talk(bool)  cat.music(bool)  cat.react(patch, ms)  cat.pet(true|false)
 * 動作庫跟 pinky-design/pinky-l-character-lab.v3.html 一樣：眼睛 20、耳 6、手 6、尾 6、頭 6。
 */
(function (root) {
  'use strict';
  if (root.PinkyCat) return;
  var META = { head: [74.4, 19.6, 853], body: [116.2, 630.6, 752], pawL: [542.1, 816.3, 238], pawR: [199.7, 816.3, 238], earL: [102.8, 87.1, 345], earR: [532.4, 87.1, 345], tail: [601.2, 556.8, 434, 579] };
  var circle = 'M-44 0 A44 38 0 1 0 44 0 A44 38 0 1 0 -44 0Z', smile = 'M-43 12 Q0 -55 43 12 Q0 -12 -43 12Z', sad = 'M-43 -12 Q0 55 43 -12 Q0 12 -43 -12Z',
    heart = 'M0 34 C-10 24 -52 0 -43 -23 C-33 -49 -8 -37 0 -20 C8 -37 33 -49 43 -23 C52 0 10 24 0 34Z',
    star = 'M0 -43 L12 -14 44 -13 19 7 27 39 0 20 -27 39 -19 7 -44 -13 -12 -14Z';
  var EYES = ['neutral', 'left', 'right', 'up', 'down', 'upLeft', 'upRight', 'downLeft', 'downRight', 'blink', 'doubleBlink', 'winkL', 'winkR', 'happy', 'sad', 'wide', 'sleepy', 'heart', 'star', 'scan'];
  var EARS = ['idle', 'twitch', 'perk', 'fold', 'wiggle', 'listen'], HANDS = ['idle', 'wave', 'raise', 'reach', 'tap', 'curl'],
    TAILS = ['idle', 'wag', 'curl', 'lift', 'sway', 'flick', 'tickle'], BODIES = ['idle', 'wiggle', 'shake'], HEADS = ['idle', 'tiltL', 'tiltR', 'nod', 'shake', 'bounce'];
  var DEF = { eyes: 'happy', earL: 'idle', earR: 'idle', handL: 'idle', handR: 'idle', tailMode: 'idle', headMode: 'idle', bodyMode: 'idle' };
  var CAT = { eyes: EYES, earL: EARS, earR: EARS, handL: HANDS, handR: HANDS, tailMode: TAILS, headMode: HEADS, bodyMode: BODIES };
  var MV = 1.7, DIRS = { left: [-26, 0], right: [26, 0], up: [0, -20], down: [0, 20], upLeft: [-22, -16], upRight: [22, -16], downLeft: [-22, 16], downRight: [22, 16] };
  var swing = 0, swingT = 0;
  var sin = function (t, f) { return Math.sin(t * Math.PI * 2 * (f || 1)); };

  function make(base) {
    var u = 'pc' + Math.random().toString(36).slice(2, 7), P = function (n) { return 'url(#' + u + n + ')'; };
    var img = function (n) { var m = META[n]; return '<image href="' + base + 'cat/' + n + '.webp" x="' + m[0] + '" y="' + m[1] + '" width="' + m[2] + '" height="' + (m[3] || m[2]) + '"/>'; };
    var eyeG = function (id, x) { return '<g data-n="' + id + '" transform="translate(' + x + ' 264)"><path class="h" fill="#ff37ac" filter="' + P('glow') + '"/><path class="e" fill="' + P('scan') + '"/></g>'; };
    var html = '<svg class="cab-cat-svg" viewBox="40 30 1006 1400" xmlns="http://www.w3.org/2000/svg" aria-hidden="true" focusable="false">' +
      '<defs><clipPath id="' + u + 'vc"><ellipse cx="494" cy="496" rx="270" ry="175"/></clipPath>' +
      '<radialGradient id="' + u + 'sh"><stop stop-color="#796b8c" stop-opacity=".42"/><stop offset="1" stop-color="#796b8c" stop-opacity="0"/></radialGradient>' +
      '<radialGradient id="' + u + 'hv"><stop stop-color="#ffdcf9"/><stop offset=".35" stop-color="#fa67cd" stop-opacity=".9"/><stop offset="1" stop-color="#e858c1" stop-opacity="0"/></radialGradient>' +
      '<pattern id="' + u + 'scan" width="5" height="7" patternUnits="userSpaceOnUse"><rect width="5" height="4.4" fill="#ff9dde"/><rect width="5" height="1.1" fill="#fff0fa"/></pattern>' +
      '<filter id="' + u + 'glow" x="-60%" y="-70%" width="220%" height="240%"><feGaussianBlur stdDeviation="6"/></filter></defs>' +
      '<ellipse data-n="ground" cx="540" cy="1325" rx="380" ry="46" fill="' + P('sh') + '"/><ellipse data-n="hover" cx="540" cy="1332" rx="190" ry="26" fill="' + P('hv') + '"/>' +
      '<g data-n="rig"><g data-n="bodyRig"><g data-n="tail">' + img('tail') + '</g>' + img('body') +
      '<g data-n="leftHand">' + img('pawR') + '</g><g data-n="rightHand">' + img('pawL') + '</g></g>' +
      '<g data-n="head"><g data-n="leftEar">' + img('earL') + '</g><g data-n="rightEar">' + img('earR') + '</g>' + img('head') +
      '<g clip-path="' + P('vc') + '"><g transform="translate(493 484) scale(1.9) translate(-381 -264)"><g data-n="gaze">' + eyeG('leftEye', 320) + eyeG('rightEye', 445) + '</g></g></g></g></g></svg>';
    var box = document.createElement('div'); box.innerHTML = html; var svg = box.firstChild;
    var q = function (n) { return svg.querySelector('[data-n="' + n + '"]'); };
    var N = {}; ['ground', 'hover', 'rig', 'bodyRig', 'tail', 'leftHand', 'rightHand', 'head', 'leftEar', 'rightEar', 'gaze', 'leftEye', 'rightEye'].forEach(function (k) { N[k] = q(k); });

    var state = {}, starts = {}, clock = 0, last = 0, raf = 0, point = [0, 0], gz = [0, 0], sqT = -9, lastIn = Date.now(), asleep = false, petting = false, holdMood = '', musicOn = false, talking = false;
    var timers = {}, still = matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches;
    Object.keys(DEF).forEach(function (k) { state[k] = DEF[k]; starts[k] = 0; });
    function set(p) { Object.keys(p).forEach(function (k) { if (CAT[k] && CAT[k].indexOf(p[k]) >= 0) { state[k] = p[k]; starts[k] = clock; } }); }
    function base0() { var d = {}; Object.keys(DEF).forEach(function (k) { d[k] = DEF[k]; }); applyHold(d); return d; }
    function applyHold(d) {   // 長時間狀態（聆聽、音樂…）蓋在預設上
      if (holdMood === 'listening') { d.earL = 'listen'; d.earR = 'listen'; d.eyes = 'wide'; d.headMode = 'tiltL'; }
      if (holdMood === 'sleepy') { d.eyes = 'sleepy'; d.headMode = 'nod'; }
      if (holdMood === 'working') { d.eyes = 'scan'; }
      if (musicOn) { d.headMode = 'nod'; d.tailMode = 'sway'; }
      if (talking) { d.headMode = 'nod'; d.eyes = 'happy'; }
    }
    function rest() { var d = base0(); set(d); }
    function react(p, ms) {
      set(p); var ks = Object.keys(p), key = ks.join();
      clearTimeout(timers[key]);
      timers[key] = setTimeout(function () { var d = base0(), o = {}; ks.forEach(function (k) { o[k] = d[k]; }); set(o); }, ms || 1800);
    }
    var squish = function () { var t = clock - sqT; return t > 0 && t < .8 ? Math.sin(t / .8 * Math.PI) * Math.exp(-t * 1.6) : 0; };
    var el_ = function (k) { return clock - starts[k]; };
    function rot(el, a, x, y, dx, dy, sx, sy) {
      dx = (dx || 0) * MV; dy = (dy || 0) * MV; sx = sx == null ? 1 : sx; sy = sy == null ? 1 : sy;
      el.setAttribute('transform', 'translate(' + dx + ' ' + dy + ') translate(' + x + ' ' + y + ') rotate(' + a + ') scale(' + sx + ' ' + sy + ') translate(' + (-x) + ' ' + (-y) + ')');
    }
    function ear(k, side) {
      var t = el_(k), a = 0;
      switch (state[k]) {
        case 'twitch': a = side * 10 * sin(t, 5) * Math.exp(-t * 2.5); break; case 'perk': a = -side * 10; break; case 'fold': a = side * 23; break;
        case 'wiggle': a = side * 10 * sin(t, 2.1); break; case 'listen': a = side * 13 + 3 * sin(t, 1.2); break;
      }
      return a;
    }
    function hand(k, side) {
      var t = el_(k), a = 0, x = 0, y = 0;
      switch (state[k]) {
        case 'wave': a = side * (22 + 18 * sin(t, 2)); y = -17; break; case 'raise': a = side * 45; x = side * 9; y = -36; break; case 'reach': a = side * 18; x = side * 27; y = -4; break;
        case 'tap': a = side * 8 * sin(t, 2.8); y = -12 * Math.max(0, sin(t, 2.8)); break; case 'curl': a = -side * 23; x = -side * 14; y = 10; break;
      }
      return [a, x, y];
    }
    function eye(el, d, sx, sy, x) {
      var ps = el.querySelectorAll('path'); for (var i = 0; i < ps.length; i++) ps[i].setAttribute('d', d);
      el.setAttribute('transform', 'translate(' + x + ' 264) scale(' + sx + ' ' + sy + ')');
    }
    var blink = function (a) { return a >= 0 && a < .22 ? Math.max(.05, 1 - Math.sin(a / .22 * Math.PI) * .95) : 1; };
    function draw() {
      var t = el_('eyes'), e = state.eyes, x = 0, y = 0, d = circle, sx = 1, sl = 1, sr = 1;
      if (DIRS[e]) { x = DIRS[e][0]; y = DIRS[e][1]; }
      switch (e) {
        case 'blink': sl = sr = blink(t); break; case 'doubleBlink': sl = sr = Math.min(blink(t), blink(t - .36)); break;
        case 'winkL': sl = blink(t); break; case 'winkR': sr = blink(t); break;
        case 'happy': d = smile; break; case 'sad': d = sad; break; case 'wide': sx = 1.05; sl = sr = 1.22; break;
        case 'sleepy': sl = sr = .34; y = 7; break; case 'heart': d = heart; break; case 'star': d = star; break; case 'scan': x = 26 * sin(t, .45); break;
        case 'neutral': sl = sr = blink((clock % 4.6) - 4.2); break;
      }
      x += point[0]; y += point[1];
      gz[0] += (x - gz[0]) * .17; gz[1] += (y - gz[1]) * .17;
      N.gaze.setAttribute('transform', 'translate(' + gz[0] + ' ' + gz[1] + ')');
      eye(N.leftEye, d, sx, sl, 320); eye(N.rightEye, d, sx, sr, 445);
      rot(N.leftEar, ear('earL', -1), 255, 345); rot(N.rightEar, ear('earR', 1), 740, 340);
      var l = hand('handL', -1), r = hand('handR', 1);
      rot(N.leftHand, l[0], 270, 905, l[1], l[2]); rot(N.rightHand, r[0], 715, 905, r[1], r[2]);
      var tt = el_('tailMode'), a = 0, tx = 0, ty = 0;
      switch (state.tailMode) {
        case 'wag': a = 12 * sin(tt, 1.4); break; case 'curl': a = -15; tx = -8; break; case 'lift': a = -12; ty = -5; break;
        case 'sway': a = 8 * sin(tt, .55); break; case 'tickle': a = 20 * sin(tt, 4.2) * Math.min(1, Math.max(0, 1.6 - tt * .5) * 1.2); tx = 4 * sin(tt, 4.2); break; case 'flick': a = 17 * sin(tt, 2.5) * Math.exp(-tt * 1.2); break;
      }
      rot(N.tail, a - swing * .9, 700, 1050, tx, ty);
      var h = el_('headMode'), ha = 0, hy = 0, hx = 0;
      switch (state.headMode) {
        case 'tiltL': ha = -8; break; case 'tiltR': ha = 8; break; case 'nod': hy = 6 * sin(h, 1.5); break;
        case 'shake': ha = 6 * sin(h, 2.5); hx = 7 * sin(h, 2.5); break; case 'bounce': hy = -17 * Math.abs(sin(h, 1)); break;
      }
      var bt = el_('bodyMode'), ba = 0, bx = 0;   // 身體：被摸會扭動（wiggle＝像被搔癢）、shake＝左右搖
      switch (state.bodyMode) {
        case 'wiggle': ba = 5 * sin(bt, 5) * Math.max(0, 1 - bt * .45); bx = 3 * sin(bt, 5) * Math.max(0, 1 - bt * .45); break;
        case 'shake': ba = 3 * sin(bt, 3.2) * Math.max(0, 1 - bt * .6); bx = 6 * sin(bt, 3.2) * Math.max(0, 1 - bt * .6); break;
      }
      swing += (swingT - swing) * .12;   // 被拖著走時整隻貓像被提著晃（慣性）
      rot(N.head, ha + point[0] * .12 + swing * .5, 493, 720, hx + point[0] * .25 + bx * .6, hy + 2 * sin(clock, .52));
      var bob = 5 * sin(clock, .42);
      rot(N.rig, swing, 540, 360, 0, bob);
      var sq = squish(); rot(N.bodyRig, ba, 540, 1270, bx, 0, 1 + sq * .05, 1 - sq * .07);
      N.hover.setAttribute('rx', 190 + bob * 1.7); N.ground.setAttribute('rx', 380 + bob * 3.4);
    }
    function frame(now) {
      raf = 0; if (!svg.isConnected) return;
      if (!last) last = now; var dt = Math.min(.05, (now - last) / 1000); last = now;
      if (!document.hidden) { clock += dt; draw(); }
      if (!still) raf = requestAnimationFrame(frame);
    }
    function wake() { if (!raf && svg.isConnected) { last = 0; raf = requestAnimationFrame(frame); if (still) draw(); } }
    function touch() { lastIn = Date.now(); if (asleep) { asleep = false; rest(); react({ eyes: 'wide' }, 900); } }
    // 視線追著滑鼠／手指（沒動作時回到正中）
    document.addEventListener('pointermove', function (e) {
      if (!svg.isConnected) return; var b = svg.getBoundingClientRect(); if (!b.width) return;
      point = [Math.max(-26, Math.min(26, (e.clientX - b.left - b.width / 2) / 200 * 26)), Math.max(-20, Math.min(20, (e.clientY - b.top - b.height * .33) / 200 * 20))];
      touch();
    }, { passive: true });
    // ---------- 摸到哪裡：用零件的大概範圍判斷（座標＝SVG viewBox），前面的零件優先 ----------
    function partAt(cx, cy) {
      var b = svg.getBoundingClientRect(); if (!b.width) return '';
      var x = 40 + (cx - b.left) / b.width * 1006, y = 30 + (cy - b.top) / b.height * 1400;
      var inE = function (ex, ey, rx, ry) { return Math.pow((x - ex) / rx, 2) + Math.pow((y - ey) / ry, 2) <= 1; };
      if (inE(490, 455, 372, 295)) return 'head';
      if (x > 121 && x < 421 && y > 99 && y < 330) return 'earL';
      if (x > 558 && x < 858 && y > 99 && y < 330) return 'earR';
      if (inE(318, 930, 100, 90)) return 'pawL';   // 畫面左邊的手
      if (inE(662, 930, 100, 90)) return 'pawR';
      if (x > 770 && x < 1030 && y > 600 && y < 1100) return 'tail';
      if (x > 193 && x < 784 && y > 762 && y < 1276) return 'body';
      return '';
    }
    var cools = {};
    function cool(k, ms) { var n = Date.now(); if (cools[k] && n - cools[k] < ms) return false; cools[k] = n; return true; }
    function touchPart(p, hard) {   // hard＝按下／點（反應大），否則只是滑鼠移過去（輕輕反應）
      if (!p) return; touch();
      if (p === 'tail') { if (cool('t', hard ? 400 : 1500)) { react({ tailMode: 'tickle', bodyMode: 'wiggle', eyes: 'happy', headMode: 'tiltR' }, 2600); } }
      else if (p === 'pawL' || p === 'pawR') { if (cool(p, hard ? 400 : 1500)) { var h = p === 'pawL' ? 'handL' : 'handR', o = { eyes: 'happy', bodyMode: 'wiggle' }; o[h] = hard ? 'tap' : 'wave'; react(o, 1800); } }
      else if (p === 'earL' || p === 'earR') { if (cool(p, hard ? 400 : 1200)) { var e = {}; e[p] = hard ? 'wiggle' : 'twitch'; e.headMode = p === 'earL' ? 'tiltL' : 'tiltR'; react(e, 1500); } }
      else if (p === 'body') { if (cool('b', hard ? 500 : 1800)) { sqT = clock; react({ eyes: hard ? 'heart' : 'happy', bodyMode: 'wiggle', headMode: 'bounce' }, 1800); } }
      else if (p === 'head') { if (cool('h', hard ? 500 : 3000)) { react({ eyes: 'happy', earL: 'perk', earR: 'perk', headMode: hard ? 'nod' : 'tiltL' }, 1600); } }
    }
    // 閒著時不時做不同的動作（全部動作都會出現）
    var IDLE = [
      { eyes: 'blink' }, { eyes: 'doubleBlink' }, { eyes: 'left' }, { eyes: 'right' }, { eyes: 'up' }, { eyes: 'winkL' }, { eyes: 'winkR' }, { eyes: 'heart', headMode: 'bounce' }, { eyes: 'star', headMode: 'bounce', earL: 'perk', earR: 'perk' },
      { earL: 'twitch' }, { earR: 'twitch' }, { earL: 'wiggle', earR: 'wiggle' }, { earL: 'perk', earR: 'perk', eyes: 'wide' }, { earL: 'listen', earR: 'listen', headMode: 'tiltL' }, { earL: 'fold', earR: 'fold', eyes: 'sad' },
      { tailMode: 'sway' }, { tailMode: 'wag', eyes: 'happy' }, { tailMode: 'flick' }, { tailMode: 'curl' }, { tailMode: 'lift' },
      { handL: 'wave' }, { handR: 'wave' }, { handL: 'raise', eyes: 'happy' }, { handR: 'raise', eyes: 'happy' }, { handL: 'tap' }, { handR: 'tap' }, { handL: 'reach', handR: 'reach' }, { handL: 'curl', handR: 'curl' },
      { bodyMode: 'wiggle', eyes: 'happy' }, { bodyMode: 'shake' }, { tailMode: 'tickle', bodyMode: 'wiggle' },
      { headMode: 'tiltL' }, { headMode: 'tiltR' }, { headMode: 'nod', eyes: 'happy' }, { headMode: 'shake', eyes: 'sad' }, { eyes: 'scan' }
    ];
    var iv = setInterval(function () {
      if (!svg.isConnected || still || document.hidden || petting) return;
      var idle = Date.now() - lastIn;
      if (idle > 25000 && !asleep && !holdMood) { asleep = true; set({ eyes: 'sleepy', headMode: 'nod', tailMode: 'idle' }); return; }
      if (asleep) return;
      if (Math.random() < .6) react(IDLE[Math.floor(Math.random() * IDLE.length)], 1700);
    }, 3600);
    function pet(v) {
      if (v) { petting = true; touch(); set({ eyes: 'happy', earL: 'listen', earR: 'listen', headMode: 'tiltL' }); }
      else if (petting) { petting = false; rest(); }
    }
    var EMO = {
      happy: { eyes: 'happy', earL: 'perk', earR: 'perk' }, success: { eyes: 'happy', headMode: 'bounce', earL: 'perk', earR: 'perk', tailMode: 'wag' },
      error: { eyes: 'sad', earL: 'fold', earR: 'fold', tailMode: 'curl' }, sad: { eyes: 'sad', earL: 'fold', earR: 'fold', tailMode: 'curl' },
      surprise: { eyes: 'wide', earL: 'perk', earR: 'perk', headMode: 'bounce' }, alert: { eyes: 'wide', earL: 'perk', earR: 'perk', headMode: 'shake' },
      love: { eyes: 'heart', headMode: 'bounce', tailMode: 'wag' }, curious: { eyes: 'wide', headMode: 'tiltR', earL: 'twitch' }, wink: { eyes: 'winkL', headMode: 'tiltL' },
      thinking: { eyes: 'up', headMode: 'tiltR' }, working: { eyes: 'scan' }, listening: { eyes: 'wide', earL: 'listen', earR: 'listen', headMode: 'tiltL' },
      sleepy: { eyes: 'sleepy', headMode: 'nod' }, nod: { headMode: 'nod', eyes: 'happy' }, earTwitch: { earL: 'twitch', earR: 'twitch' }, lookAround: { eyes: 'scan' }, talking: { eyes: 'happy', headMode: 'nod' }
    };
    set(DEF);
    return {
      el: svg, wake: wake, set: set, react: react, pet: pet,
      hover: function (cx, cy) { touchPart(partAt(cx, cy), false); },
      press: function (cx, cy) { var p = partAt(cx, cy); if (p === 'head') pet(true); touchPart(p, true); },
      sway: function (vx) { swingT = Math.max(-16, Math.min(16, vx * .9)); if (!vx) swingT = 0; },
      emote: function (t, ms) { touch(); sqT = (t === 'happy' || t === 'love') ? clock : sqT; react(EMO[t] || EMO.happy, ms || 1500); },
      hold: function (t) { holdMood = t || ''; rest(); },
      talk: function (v) { talking = !!v; rest(); }, music: function (v) { musicOn = !!v; rest(); },
      poke: function () { touch(); sqT = clock; react({ eyes: 'heart', headMode: 'bounce' }, 1700); },
      state: function () { var o = {}; Object.keys(state).forEach(function (k) { o[k] = state[k]; }); return o; },
      destroy: function () { clearInterval(iv); }
    };
  }
  root.PinkyCat = { make: make, catalog: CAT };
})(typeof window !== 'undefined' ? window : this);
