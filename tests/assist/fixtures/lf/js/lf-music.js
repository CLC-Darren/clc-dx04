/*!
 * LF 音樂播放器接線 — js/lf-music.js
 * 播放器本體是共用的 clc-dx04/shared/widgets/music/；這裡只管 LF 自己的事：
 *   1. 清單存在 Firestore users/{uid}/music/playlists（每人一份）；「家人共用」清單存 music_shared/{清單id}（可多份，所有會員共用；刪除限建立者或 Superuser）。規則見 firestore.rules。
 *   2. 外殼模式：在 clc-dx04.pages.dev/lf/（同網域）點 App 一律不換頁（2026-11-30 起不再只限音樂播放中），
 *      改開在全螢幕框裡，桌面、播放器、小助理鈕都留著（🎵、🎙️ 不用再載入），音樂不斷。框從右邊滑進來，還沒載好時顯示淡灰骨架（不再用經文畫面）。
 *      左下 🏠 關掉框回桌面；瀏覽器返回鍵也可以。外部網站能內嵌的經 open.html 也在框裡；不能內嵌的（Google 等）照舊直接開。
 *      從 linfamily.pages.dev 打開時不用外殼，照舊換頁（音樂會停）。
 *   3. 網址帶 ?app=<網址>：直接開在框裡；再加 &music=1 會展開播放器。
 *   4. 小助理鈕（共用 clc-dx04/shared/widgets/assist）：🎵 打開播放器（一直都有，不看有沒有在播）；開在框裡時多一顆 🏠 回桌面。
 *      播放中小助理鈕顯示跳動音波。只剩一項時點一下直接執行。
 */
(function () {
  'use strict';
  var V = '20261201v32', BASE = 'https://clc-dx04.pages.dev/shared/';
  // LF 網域掛載 DX（/dx/，2026-12-06 平台搬遷）時同樣是同網域外殼；路徑一律用 DX 的虛擬路徑判斷（clc-dx04 vault.v1.js 的 CLCPath）
  var CP = window.CLCPath || { mount: '', v: function (p) { return p; }, r: function (p) { return p; } };
  var SHELL_OK = location.origin === 'https://clc-dx04.pages.dev' || !!CP.mount;
  var mp = null, shell = null, frame = null, ab = null;
  // 一進來的網址參數先記下來（開框時會把網址改成 ?app=…，music=1、dump=1 會被洗掉）；lf-dump.js 也看這個
  var START = window.lfStartSearch = location.search;
  var SV = function (d) { return '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' + d + '</svg>'; };
  var HOME = SV('<path d="M3 10.5 12 3l9 7.5"/><path d="M5 9.5V20a1 1 0 0 0 1 1h4v-6h4v6h4a1 1 0 0 0 1-1V9.5"/>');
  var NOTE = SV('<path d="M9 18V5l12-2v13"/><circle cx="6" cy="18" r="3"/><circle cx="18" cy="16" r="3"/>');

  function css(href) { var l = document.createElement('link'); l.rel = 'stylesheet'; l.href = href; document.head.appendChild(l); }
  function js(src) {
    return new Promise(function (res, rej) { var s = document.createElement('script'); s.src = src; s.onload = res; s.onerror = rej; document.head.appendChild(s); });
  }
  function libs() {
    css(BASE + 'widgets/music/music-player.v1.css?v=' + V);
    // 模糊搜尋可有可無：載不到也照樣出現 PINKY-L 和音樂（以前任一個載失敗，整顆鈕就不見）
    return Promise.all([js(BASE + 'search/fuzzy-search.v1.js?v=' + V).catch(function () {}), js(BASE + 'widgets/music/music-lists.v1.js?v=' + V),
      js(BASE + 'widgets/music/music-dock.v1.js?v=' + V), assistLib()]).then(function () { return js(BASE + 'widgets/music/music-player.v1.js?v=' + V); });
  }
  var assistP = null;
  function assistLib() { return assistP || (assistP = window.CLCAssist ? Promise.resolve() : js(BASE + 'widgets/assist/assist-bubble.v1.js?v=31')); }
  // 小助理鈕：預設貼左邊、和以前 🏠 同高；位置跟 clc-dx04 各站共用（同網域同一份）
  function assist() {
    if (!ab) ab = CLCAssist.get({ key: 'clc_assist' });
    return ab;
  }
  function whenFirebase() {
    return new Promise(function (res) {
      (function wait() { if (window.firebase && firebase.apps && firebase.apps.length) res(); else setTimeout(wait, 200); })();
    });
  }

  function mount(user) {
    var db = firebase.firestore(), TS = firebase.firestore.FieldValue.serverTimestamp;
    var doc = db.collection('users').doc(user.uid).collection('music').doc('playlists');
    // 家人共用清單：music_shared/{清單id}，每份一個文件，所有 LF 會員都能看、能新增、能改內容；
    // 刪除只限建立者（createdBy）或 Superuser。舊的 music_shared/family 直接當其中一份（沒有建立者，只有 Superuser 能刪）。
    var shared = db.collection('music_shared'), famJson = {};
    var pack = function (l) { return JSON.stringify({ name: l.name, items: l.items }); };
    var lists = CLCMusicLists.create({
      load: function () {
        return Promise.all([doc.get(), shared.get().catch(function () { return null; })]).then(function (r) {
          var d = r[0].exists ? r[0].data() : { lists: [], current: '' }, fam = [];
          if (r[1]) r[1].forEach(function (s) { var f = s.data(); fam.push({ id: s.id, name: f.name || '家人共用', items: f.items || [], shared: true, createdBy: f.createdBy || '' }); });
          famJson = {}; fam.forEach(function (l) { famJson[l.id] = pack(l); });
          // 原本那份「家人共用」還沒加過歌時資料庫裡沒有文件：照樣顯示，第一次加歌才建立
          if (r[1] && !fam.some(function (l) { return l.id === 'family'; })) fam.unshift({ id: 'family', name: '家人共用', items: [], shared: true, createdBy: '' });
          var own = (d.lists || []).filter(function (l) { return l.id !== 'family' && !l.shared; });
          if (!own.length) own.push({ id: 'my' + Date.now().toString(36), name: '我的清單', items: [] });
          return { lists: own.concat(fam), current: d.current || '' };
        });
      },
      save: function (d) {
        var jobs = [], seen = {};
        d.lists.forEach(function (l) {
          if (!l.shared) return; seen[l.id] = 1; var j = pack(l);
          if (famJson[l.id] === j) return;
          var v = { name: l.name, items: l.items, updatedAt: TS(), updatedBy: user.uid };
          if (famJson[l.id] == null) { v.createdBy = l.createdBy = user.uid; v.createdAt = TS(); }
          famJson[l.id] = j; jobs.push(shared.doc(l.id).set(v, { merge: true }));
        });
        Object.keys(famJson).forEach(function (id) { if (!seen[id]) { delete famJson[id]; jobs.push(shared.doc(id).delete()); } });
        jobs.push(doc.set({ lists: d.lists.filter(function (l) { return !l.shared; }), current: d.current, updatedAt: TS() }));
        return Promise.all(jobs);
      }
    });
    var fz = window.CLCFuzzy ? CLCFuzzy.load('https://clc-dx04.pages.dev/ya/lyrics-db/pinyin-map.json').catch(function (e) { console.warn('[音樂] 拼音表載入失敗，改用一般搜尋', e); return null; }) : Promise.resolve(null);
    return fz.then(function (fuzzy) {
      var a = assist();
      mp = CLCMusicPlayer.mount({ lists: lists, fuzzy: fuzzy,
        anchor: { rect: a.rect, pos: a.pos, focus: function () { a.el.focus(); } },
        onOpenChange: function (v) { a.hide(v); },
        // 打字搜歌：按 Enter 才搜（DX Worker /api/yt-search，金鑰 YT_API_KEY_LF 只在 Worker）
        searchYouTube: function (q) {
          return fetch('https://clc-dx04.pages.dev/api/yt-search?site=lf&q=' + encodeURIComponent(q))
            .then(function (r) { if (!r.ok) throw new Error(r.status); return r.json(); }).then(function (j) { return j.items || []; });
        },
        // 歌詞：用 YA 歌詞庫比對（clc-dx04/lf 走同網域 /ya/api；linfamily.pages.dev 直接跨網域讀 YA，YA 已開白名單）
        findLyrics: findLyrics,
        sharedLists: true,
        canDeleteList: function (l) { return !l.shared || (l.id !== 'family' && l.createdBy === user.uid) || !!window.isSuperuser; },
        // 打字時的下拉建議：YA 歌詞庫歌名（不花 YouTube 額度），點了才搜 YouTube
        suggest: function (q) {
          var API = SHELL_OK ? CP.r('/ya/api/') : 'https://clc-ya-portal.pages.dev/api/';
          return fetch(API + 'hymn-suggest?q=' + encodeURIComponent(q.slice(0, 60))).then(function (r) { return r.ok ? r.json() : {}; })
            .then(function (j) { return (j.items || []).map(function (it) { return it.title; }).filter(function (t, i, a) { return t && a.indexOf(t) === i; }); });
        },
        onPlayingChange: function (on) {
          a.setActive(on);
          // 播放中不能下拉重新整理（LF 自己的下拉 lf-pull-refresh.js 會看這個 class；瀏覽器內建的用 overscroll-behavior 擋），避免誤觸把音樂關掉
          document.documentElement.classList.toggle('lf-music-playing', on);
          document.documentElement.style.overscrollBehaviorY = document.body.style.overscrollBehaviorY = on ? 'none' : '';
        } });
      a.add({ id: 'music', order: 1, label: '音樂', icon: NOTE, onSelect: function () { mp.open(); } });
      if (new URLSearchParams(START).get('music') === '1') mp.open();
    });
  }

  function findLyrics(name) {
    var API = SHELL_OK ? CP.r('/ya/api/') : 'https://clc-ya-portal.pages.dev/api/';
    var get = function (u) { return fetch(u).then(function (r) { return r.ok ? r.json() : {}; }); };
    return get(API + 'hymn-suggest?q=' + encodeURIComponent(name.slice(0, 60))).then(function (r) {
      var it = (r.items || [])[0];
      if (!it || (it.score || 0) < 300) return null;
      var q = /^[a-f0-9]{24}$/.test(it.id) ? 'id=' + it.id : 'title=' + encodeURIComponent(it.title);
      return get(API + 'hymn-search?source=1&' + q).then(function (d) {
        if (!d.found || !d.lyrics) return null;
        var text = String(d.lyrics).replace(/\r\n?/g, '\n').split('\n')
          .filter(function (l) { return !/^\s*【.*】\s*$/.test(l); })
          .map(function (l) { return /^\s*(verse|chorus|bridge|pre-?chorus)\s*\d*\s*$|^\s*(副歌|主歌)/i.test(l) ? '' : l.trim(); })
          .join('\n').replace(/\n{3,}/g, '\n\n').trim();
        return { title: it.title, lyrics: text };
      });
    });
  }

  // ---------- 外殼模式 ----------
  function buildShell() {
    if (shell) return;
    var st = document.createElement('style');
    // 大廠做法：框直接從右邊滑進來；頁面還沒好時先放淡灰骨架（0.2 秒內載好就不出現），載好淡入內容
    st.textContent = '#lfShell{position:fixed;inset:0;z-index:2147482000;background:var(--bg,#fff);transition:transform .28s cubic-bezier(.2,.8,.2,1)}#lfShell[hidden]{display:none}' +
      '#lfShell.lf-in{transform:translateX(100%)}' +
      '#lfShell iframe{position:absolute;inset:0;width:100%;height:100%;border:0;display:block;transition:opacity .2s}' +
      '#lfShell.lf-loading iframe{opacity:0}' +
      '.lf-skel{position:absolute;inset:0;padding:0 16px;opacity:0;pointer-events:none;transition:opacity .2s}' +
      '#lfShell.lf-loading .lf-skel{opacity:1;transition-delay:.2s}' +
      '.lf-skel i{display:block;border-radius:10px;background:rgba(128,128,128,.14);animation:lfSk 1.4s ease-in-out infinite}' +
      '.lf-skel .h{height:56px;margin:0 -16px 20px;border-radius:0}.lf-skel .t{height:24px;width:55%;margin-bottom:16px}' +
      '.lf-skel .l{height:14px;margin-bottom:12px}.lf-skel .s{width:70%}.lf-skel .b{height:120px;margin:20px 0}' +
      '@keyframes lfSk{50%{opacity:.5}}' +
      '@media (prefers-reduced-motion:reduce){#lfShell{transition:none}.lf-skel i{animation:none}}';
    document.head.appendChild(st);
    shell = document.createElement('div'); shell.id = 'lfShell'; shell.hidden = true;
    shell.innerHTML = '<div class="lf-skel" aria-hidden="true"><i class="h"></i><i class="t"></i><i class="l"></i><i class="l"></i><i class="l s"></i><i class="b"></i><i class="l"></i><i class="l s"></i></div><iframe title="App" allow="fullscreen; clipboard-write; geolocation; camera; microphone"></iframe>';
    document.body.appendChild(shell);
    frame = shell.querySelector('iframe');
    // 框裡換頁時，網址列跟著更新（同網域才讀得到），重新整理會回到同一頁
    // 點框裡的頁面時（焦點跑進框裡）播放器也要縮回去
    addEventListener('blur', function () { setTimeout(function () { if (document.activeElement === frame) collapse(); }, 0); });
    bindFrame(frame);
  }
  // 骨架什麼時候收：框裡頁面載完（load）、而且頁面自己的等待（verse-wait.js 在框裡改呼叫這裡）都結束
  var holds = 0, loaded = false, loadGeneration = 0;
  // 載完後多等 0.15 秒再拿掉骨架：框裡頁面一載完就開始的讀取（verse-wait.js 會改呼叫 lfShellHold）也一起等，只出現一次等待畫面
  var settleT;
  function resetShellLoad(start) {
    // A completion from a departed iframe must not release the next iframe's hold.
    loadGeneration++; clearTimeout(settleT); holds = 0; loaded = false;
    if (start) shell.classList.add('lf-loading');
  }
  function settle() {
    if (!shell || !loaded || holds) return;
    clearTimeout(settleT);
    var generation = loadGeneration;
    settleT = setTimeout(function () { if (generation === loadGeneration && loaded && !holds) shell.classList.remove('lf-loading'); }, 150);
  }
  window.lfShellHold = function (timeout) {
    if (!shell || shell.hidden) return function () {};
    holds++; shell.classList.add('lf-loading');
    var generation = loadGeneration, done = false, t = setTimeout(fin, timeout || 8000);
    function fin() { if (done) return; done = true; clearTimeout(t); if (generation !== loadGeneration) return; holds = Math.max(0, holds - 1); settle(); }
    return fin;
  };
  // 框換網址一律用 location.replace：直接改 frame.src 會在瀏覽紀錄多塞一筆（關框塞 about:blank、開下一個又一筆），
  // 按返回會先退到白頁、要按第二次才回去（2026-11-30 Henry 回報）
  function navFrame(href) { try { frame.contentWindow.location.replace(href); } catch (_) { frame.src = href; } }
  // 框裡的下拉重新整理：瀏覽器內建的在 iframe 裡不會動（2026-12-01 Henry 回報 YA 不能下拉），所以自己接。
  // 頁面捲到頂、手指往下拉夠遠放開 → 只重新載入框裡這一頁（音樂在外面，不會斷）
  var ptrInd;
  function pullToRefresh(doc) {
    if (!doc || doc.__lfPull) return; doc.__lfPull = 1;
    if (!ptrInd) {
      ptrInd = document.createElement('div'); ptrInd.setAttribute('aria-hidden', 'true'); ptrInd.textContent = '↻';
      ptrInd.style.cssText = 'position:absolute;left:50%;top:calc(8px + env(safe-area-inset-top));z-index:3;width:36px;height:36px;margin-left:-18px;border-radius:50%;display:grid;place-items:center;font-size:20px;font-weight:700;background:#E6E7E9;color:#4E8B7E;box-shadow:0 2px 10px rgba(0,0,0,.18);opacity:0;transform:translateY(-50px);pointer-events:none';
      shell.appendChild(ptrInd);
    }
    var TRIGGER = 70, MAX = 110, startY = null, startX = 0, dy = 0, win = doc.defaultView;
    function atTop(el) {
      if ((win.scrollY || doc.scrollingElement && doc.scrollingElement.scrollTop || 0) > 0) return false;
      for (; el && el !== doc.body && el.nodeType === 1; el = el.parentElement) {
        if (el.scrollTop > 0) return false;
        if (/^(input|textarea|select|dialog)$/i.test(el.tagName) || el.isContentEditable) return false;
      }
      return !doc.querySelector('dialog[open]');
    }
    function reset() { startY = null; dy = 0; ptrInd.style.transition = 'opacity .15s, transform .2s'; ptrInd.style.opacity = 0; ptrInd.style.transform = 'translateY(-50px)'; }
    doc.addEventListener('touchstart', function (e) { startY = e.touches.length === 1 && atTop(e.target) ? e.touches[0].clientY : null; startX = startY === null ? 0 : e.touches[0].clientX; dy = 0; }, { passive: true });
    doc.addEventListener('touchmove', function (e) {
      if (startY === null) return;
      if (e.defaultPrevented || e.touches.length !== 1) return reset();
      if (Math.abs(e.touches[0].clientX - startX) > Math.abs(e.touches[0].clientY - startY)) return reset(); // 左右滑（換站）不算
      dy = Math.min(MAX, Math.max(0, (e.touches[0].clientY - startY) * 0.6));
      ptrInd.style.transition = 'opacity .15s'; ptrInd.style.opacity = dy > 10 ? Math.min(1, dy / TRIGGER) : 0;
      ptrInd.style.transform = 'translateY(' + (dy - 40) + 'px) rotate(' + (dy * 4) + 'deg)';
    }, { passive: true });
    doc.addEventListener('touchend', function () {
      if (startY === null) return;
      if (dy < TRIGGER) return reset();
      startY = null; ptrInd.style.opacity = 0;
      var app = doc.getElementById('appFrame');
      if (app && app.dataset.src && !app.classList.contains('hidden')) {
        try { app.contentWindow.location.reload(); } catch (_) {
          try { app.contentWindow.location.replace(app.dataset.src); } catch (_) {}
        }
      } else { try { win.location.reload(); } catch (_) {} }
      setTimeout(reset, 300);
    });
    doc.addEventListener('touchcancel', reset);
  }
  // 框的底色跟著裡面的頁面（DX 是深色）：換頁時新頁還沒畫出來的那一下，露出的是同色而不是白色，才不會閃
  function siteKey(href) { try { return (CP.v(new URL(href, location.href).pathname).split('/')[1] || 'dx'); } catch (_) { return ''; } }
  function rememberBg(f) {
    f = f || frame;
    try {
      var d = f.contentDocument, c = getComputedStyle(d.body).backgroundColor;
      if (/rgba\(0, 0, 0, 0\)|transparent/.test(c)) c = getComputedStyle(d.documentElement).backgroundColor;
      if (/rgba\(0, 0, 0, 0\)|transparent/.test(c)) return;
      f.style.background = c; if (f === frame) shell.style.background = c;
      localStorage.setItem('lf_shell_bg_' + siteKey(f.contentWindow.location.href), c);
    } catch (_) {}
  }
  function presetBg(href) {
    var c = ''; try { c = localStorage.getItem('lf_shell_bg_' + siteKey(href)) || ''; } catch (_) {}
    shell.style.background = frame.style.background = c;
  }
  function collapse() { if (mp) mp.close(); if (window.CLCDump) CLCDump.close(); if (ab) ab.close(); }
  function bindFrame(f) {
    f.addEventListener('load', function () {
      var cur = 'x'; try { cur = f.contentWindow.location.href; } catch (_) {}
      if (f === frame && cur !== 'about:blank') { loaded = true; settle(); }
      if (cur === 'about:blank') { f.__trackPromoting = null; return; }
      if (!homeKey(cur)) f.__trackPromoting = null;
      f.__loadAt = Date.now();
      if (f !== frame && !(swapping && swapping.frame === f)) showState(f, false); // 換站中背後的新框：先暫停影片
      rememberBg(f);
      try { pullToRefresh(f.contentDocument); } catch (_) {}
      // 點框裡的頁面（空白處也算）就收起音樂、Brain Dump、小助理鈕的選單；手機點空白處焦點不會跑進框，光靠 blur 收不到
      try { f.contentDocument.addEventListener('pointerdown', collapse, true); } catch (_) {}
      if (f !== frame) return; // 背後還在載的新框：換到前面時才更新網址
      if (ensureTrack()) return;
      syncUrl();
      // 換到別的頁面時：正在播才留著播放器把手，沒在播就藏起來（回桌面會再出現）
      if (mp) mp.close();
    });
  }
  // 框裡換頁時，網址列跟著更新（同網域才讀得到），重新整理會回到同一頁
  function syncUrl() {
    try {
      var href = frame.contentWindow.location.href; if (!/^https?:/.test(href)) return;
      document.title = frame.contentDocument.title || document.title;
      history.replaceState(history.state, '', appUrl(href));
    } catch (_) {}
  }
  // ---------- DX／YA／SR 首頁：開換站軌道（2026-12-01 Henry 定案）----------
  // 2026-12-02：LF 當下已確認 Superuser 才進軌道，不依賴跨入口的 clc_track_ok（SR 連動登出後會清掉）。
  // /sites/ 仍自行確認內層站台權限，才解鎖原生左右滑與預載。
  // LF 自己的滑動、LF overlay、PINKY-L 都在外面，不受影響。
  function homeKey(href) {
    try { var u = new URL(href, location.href); if (u.origin !== location.origin) return ''; var m = /^\/(?:(ya|sr)\/)?(?:index\.html)?$/.exec(CP.v(u.pathname)); return m ? (m[1] || 'dx') : ''; } catch (_) { return ''; }
  }
  function trackKey(href) {
    try {
      var u = new URL(href, location.href);
      if (u.origin === location.origin && /^\/sites\/?$/.test(CP.v(u.pathname))) {
        var k = u.searchParams.get('site');
        return ['dx','ya','sr'].includes(k) ? k : 'dx';
      }
    } catch (_) {}
    return '';
  }
  function mobileTrack() { try { return matchMedia('(pointer:coarse)').matches; } catch (_) { return false; } }
  function trackHref(href) {
    var k = homeKey(href) || trackKey(href); if (!k) return href;
    if (!mobileTrack() || window.isSuperuser !== true || (window.lfRoleState && window.lfRoleState !== 'superuser')) return href;
    var t = new URL(CP.r('/sites/'), location.href);
    t.searchParams.set('site', k); t.searchParams.set('lfhome', new URL(CP.r('/lf/'), location.href).href);
    // Keep the existing track route on reload; track.js validates the page and waits for authorization.
    if (trackKey(href)) {
      var page = new URL(href, location.href).searchParams.get('page');
      if (page) t.searchParams.set('page', page);
    }
    return t.href;
  }
  // 回復或 iframe 直接導航到普通主站首頁時，已確認 LF Superuser 才補進軌道；不觸碰 App／子頁。
  function ensureTrack() {
    if (!shell || shell.hidden || swapping || !mobileTrack() || window.lfRoleState !== 'superuser') return false;
    var href; try { href = frame.contentWindow.location.href; } catch (_) { return false; }
    if (!homeKey(href)) return false;
    var target = trackHref(href);
    if (target === href || frame.__trackPromoting === href) return false;
    frame.__trackPromoting = href;
    resetShellLoad(true);
    presetBg(target); navFrame(target);
    history.replaceState(history.state, '', appUrl(target));
    return true;
  }
  var pendingOpen = null;
  function mainStation(href) { return !!(homeKey(href) || trackKey(href)); }
  function resumeTrack() {
    if (window.lfRoleState === 'pending') return;
    if (pendingOpen) {
      var request = pendingOpen; pendingOpen = null;
      if (window.lfRoleState !== 'superuser') {
        if (request.replace) closeApp(); // 冷啟動不能用舊網址替未授權帳號恢復主站
        return;
      }
      openApp(request.href, request.replace);
      return;
    }
    if (window.lfRoleState === 'denied' && shell && !shell.hidden) {
      try { if (mainStation(frame.contentWindow.location.href)) closeApp(); } catch (_) {}
      return;
    }
    ensureTrack();
  }
  window.addEventListener('lf-role-settled', resumeTrack);
  window.addEventListener('pageshow', resumeTrack);
  document.addEventListener('visibilitychange', function () { if (!document.hidden) resumeTrack(); });
  window.lfShellSyncUrl = function () { syncUrl(); }; // 軌道換站後更新 LF 網址（重新整理才會回到同一站）
  function showState(f, on) { // 通知框裡的頁面：被藏到背後／換到前面（背景影片暫停／繼續）
    try { f.contentWindow.__clcShellHidden = !on; f.contentWindow.dispatchEvent(new CustomEvent('clc-shell-visibility', { detail: { visible: on } })); } catch (_) {}
  }

  // 左右滑換站（clc-sso.js 在框裡呼叫）：不換頁。新站放在背後另一個框先載，舊框（霧化快照＋經文）一直蓋在上面，
  // 新站全部好了（clc-site-enter.js 呼叫 lfShellSwapReady，含背景影片開始播）才把舊框淡出、拿掉。音樂在外層不受影響。
  var swapping = null;
  window.lfShellSwap = function (href) {
    if (!shell || shell.hidden || swapping) return false;
    var old = frame, nf, poll = 0;
    {
      nf = document.createElement('iframe');
      nf.title = old.title; nf.setAttribute('allow', old.getAttribute('allow') || '');
      nf.src = href; // 新框第一次載入不會多一筆瀏覽紀錄
      nf.style.background = old.style.background;
      old.parentNode.insertBefore(nf, old); // 放在舊框後面（被蓋住，但在畫面上，影片才會照常開始播）
      bindFrame(nf);
    }
    var done = false, t = setTimeout(reveal, 10000); // 最多等 10 秒：卡住也要讓人看到實際狀況
    function reveal() {
      if (done) return; done = true; clearTimeout(t); clearInterval(poll);
      frame = nf; swapping = null;
      history.pushState({ lfShell: 1 }, '', appUrl(href)); // 返回鍵回上一站
      syncUrl();
      old.style.transition = 'opacity .3s ease-out'; old.style.opacity = '0'; old.style.pointerEvents = 'none';
      setTimeout(function () { old.remove(); }, 340);
      if (mp) mp.close();
    }
    swapping = { frame: nf, reveal: reveal, cancel: function () { done = true; clearTimeout(t); clearInterval(poll); nf.remove(); swapping = null; } };
    return true;
  };
  window.lfShellSwapReady = function (win) { if (swapping && swapping.frame.contentWindow === win) swapping.reveal(); };
  function appUrl(href) { var u = new URL(location.href); u.search = '?app=' + encodeURIComponent(href); u.hash = ''; return u.href; }
  function openApp(href, replace) {
    if (mobileTrack() && mainStation(href)) {
      if (window.lfRoleState === 'pending') { pendingOpen = { href: href, replace: replace }; return; }
      if (window.lfRoleState === 'denied' && (replace || trackKey(href))) { closeApp(); return; }
    }
    pendingOpen = null;
    href = trackHref(href);
    buildShell();
    // 框直接滑進來（一進來就開框的不滑）；載完才拿掉骨架
    var slide = shell.hidden && !replace;
    resetShellLoad(true);
    if (slide) shell.classList.add('lf-in');
    presetBg(href); navFrame(href); shell.hidden = false; document.documentElement.style.overflow = 'hidden';
    if (slide) { void shell.offsetWidth; shell.classList.remove('lf-in'); }
    history[replace ? 'replaceState' : 'pushState']({ lfShell: 1, root: !!replace }, '', appUrl(href));
    // 小助理鈕多一顆 🏠：關框回桌面
    assistLib().then(function () {
      // 直接關框，不用「返回」：框裡換過頁的話，返回只會在框裡退一頁（2026-11-30 Henry 回報 🏠 沒反應）
      assist().add({ id: 'home', order: 0, label: '回 LinFamily 主畫面', icon: HOME, onSelect: closeApp });
    });
  }
  function closeApp() {
    pendingOpen = null;
    if (!shell) {
      var pendingUrl = new URL(location.href);
      if (pendingUrl.searchParams.has('app')) { pendingUrl.searchParams.delete('app'); history.replaceState(null, '', pendingUrl.href); }
      return;
    }
    if (swapping) swapping.cancel();
    resetShellLoad(false);
    shell.classList.remove('lf-loading');
    shell.hidden = true; navFrame('about:blank'); document.documentElement.style.overflow = '';
    if (ab) ab.remove('home');
    var u = new URL(location.href); u.searchParams.delete('app'); u.searchParams.delete('music');
    history.replaceState(null, '', u.href);
  }
  // 休眠由 LF Sandbox 外層統一發出：關閉子站框，讓 LF Welcome 顯示；音樂留在外層。
  window.addEventListener('clc-entry-sleep', closeApp);
  function allowed(url) {
    return SHELL_OK && url.origin === location.origin && !/^\/lf\/?(index\.html)?$/.test(CP.v(url.pathname));
  }

  document.addEventListener('click', function (e) {
    if (!SHELL_OK || e.defaultPrevented || e.button || e.metaKey || e.ctrlKey || e.shiftKey) return;
    var a = e.target.closest && e.target.closest('a[href]');
    if (!a || (a.target && a.target !== '_self') || a.hasAttribute('download')) return;
    var url; try { url = new URL(a.href, location.href); } catch (_) { return; }
    if (!allowed(url)) return;
    e.preventDefault(); e.stopPropagation();
    openApp(url.href);
  }, true);
  addEventListener('popstate', function (e) {
    if (e.state && e.state.lfShell) {
      var app = new URLSearchParams(location.search).get('app');
      if (!app) return;
      if (!shell || shell.hidden || (mobileTrack() && mainStation(app) && window.lfRoleState === 'pending')) return openApp(app, true);
      if (mobileTrack() && mainStation(app) && window.lfRoleState === 'denied') return closeApp();
      app = trackHref(app);
      // 滑過站之後按返回：回上一站（重新載入，骨架蓋著）
      var cur = ''; try { cur = frame.contentWindow.location.href; } catch (_) {}
      if (cur && (siteKey(cur) !== siteKey(app) || (trackKey(app) && trackKey(cur) !== trackKey(app)))) { resetShellLoad(true); presetBg(app); navFrame(app); }
    }
    else closeApp();
  });

  // 帶 ?app= 進來（例如 App 頁上的播放器把手）：直接開在框裡
  (function () {
    var app = new URLSearchParams(location.search).get('app');
    if (!app) return;
    var url; try { url = new URL(app, location.href); } catch (_) { return; }
    if (allowed(url)) openApp(url.href, true);
  })();

  libs().then(whenFirebase).then(function () {
    firebase.auth().onAuthStateChanged(function (user) { if (user && !mp) mount(user).catch(function (e) { console.warn('[音樂] 掛載失敗', e); }); });
  }).catch(function (e) { console.warn('[音樂] 程式載入失敗', e); });
})();
