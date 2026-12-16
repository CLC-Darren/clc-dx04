/*!
 * CLC 共用：音樂播放器 v1 — clc-dx04/shared/widgets/music/music-player.v1.js
 * 需要先載：music-lists.v1.js、music-dock.v1.js、music-player.v1.css；可選 shared/search/fuzzy-search.v1.js。
 *
 *   const lists = CLCMusicLists.create({ load, save });       // 各站自己存（LF＝users/{uid}/…）
 *   const mp = CLCMusicPlayer.mount({
 *     lists,
 *     key: 'linfamily_music_dock',          // 把手位置存在這台裝置（加站名前綴）
 *     avoid: { right: 100, left: 74 },      // 右／左邊距離底部要讓開的 px（Messenger、🏠）
 *     fuzzy: CLCFuzzy.create({ pinyinMap }),// 可省略：清單內搜尋改用一般「包含」比對
 *     searchYouTube: q => Promise<[{ id, title }]>,  // 可省略：沒有就不顯示「搜 YouTube」
 *     onPlayingChange: playing => {}        // 各站用來決定要不要開外殼模式
 *   });
 *   findLyrics: name => Promise<{ title, lyrics }|null>  // 可省略：有就在大卡片顯示歌詞鈕（LF 接 YA 歌詞庫）
 *   anchor: { rect(), pos(), focus() }  // 可省略：交給別的鈕打開（例如小助理鈕 shared/widgets/assist），就不建自己的把手；pos()＝{ side, float }
 *   onOpenChange: open => {}             // 可省略：面板打開／收起時通知（例如打開時把小助理鈕藏起來）
 *   mp.playing()  mp.open()  mp.close()  mp.hideTab(true|false)
 * 同一頁只會有一個播放器（重複 mount 會回傳同一個）。預設只放聲音（▭ 顯示畫面時至少 200px 高，符合 YouTube 最小尺寸）。
 * v1.1：收合＝小 widget（縮圖＋歌名／清單名▾＋一排按鍵）；☰ 或點歌名＝大卡片；Esc／點外面縮回。
 */
(function (root) {
  'use strict';
  // 大卡片（mp-big，手機滿版）共用：打開時推一筆瀏覽紀錄，按「上一頁」／手勢＝收回大卡片，不會動到底下的網頁；
  // 手機滿版時鎖住底下網頁的捲動（底下只有在小 widget 時才能操作）。音樂和 Brain Dump 共用同一份（root.CLCBigBack）。
  var BigBack = root.CLCBigBack || (root.CLCBigBack = (function () {
    var cur = null, skip = 0, prevOv = null, de = document.documentElement;
    function lock(v) {
      if (v && innerWidth <= 600 && prevOv === null) { prevOv = de.style.overflow; de.style.overflow = 'hidden'; }
      else if (!v && prevOv !== null) { de.style.overflow = prevOv; prevOv = null; }
    }
    addEventListener('popstate', function () {
      if (skip) { skip--; return; }
      if (cur) { var f = cur; cur = null; lock(false); f(); }
    });
    return {
      on: function (fn) {
        if (cur) { cur = fn; return; }
        cur = fn; lock(true);
        try { history.pushState(Object.assign({}, history.state, { clcBig: 1 }), ''); } catch (_) {}
      },
      off: function (fn) {
        if (cur !== fn) return;
        cur = null; lock(false);
        if (history.state && history.state.clcBig) { skip++; history.back(); }
      }
    };
  })());
  var inst = null, ytReady = null;
  function loadYT() {
    if (ytReady) return ytReady;
    ytReady = new Promise(function (res) {
      if (root.YT && root.YT.Player) return res(root.YT);
      var prev = root.onYouTubeIframeAPIReady;
      root.onYouTubeIframeAPIReady = function () { if (prev) prev(); res(root.YT); };
      var s = document.createElement('script'); s.src = 'https://www.youtube.com/iframe_api'; document.head.appendChild(s);
    });
    return ytReady;
  }
  function h(tag, cls, html) { var e = document.createElement(tag); if (cls) e.className = cls; if (html != null) e.innerHTML = html; return e; }
  function esc(s) { return String(s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); }
  // 按鈕圖示一律用 SVG（iPhone 會把 ⏮ ⏸ ⏭ 這類字元畫成帶灰框的 emoji）
  function ic(d, fill) { return '<svg viewBox="0 0 24 24" aria-hidden="true" ' + (fill ? 'fill="currentColor" stroke="none"' : 'fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"') + '>' + d + '</svg>'; }
  var I = {
    prev: ic('<path d="M6 5v14"/><path d="M19 5 9 12l10 7z" fill="currentColor"/>'),
    next: ic('<path d="M18 5v14"/><path d="M5 5l10 7-10 7z" fill="currentColor"/>'),
    play: ic('<path d="M7 4.5v15l13-7.5z"/>', true),
    pause: ic('<rect x="6" y="4.5" width="4" height="15" rx="1"/><rect x="14" y="4.5" width="4" height="15" rx="1"/>', true),
    video: ic('<rect x="3" y="5" width="18" height="14" rx="2"/><path d="m10 9 5 3-5 3z" fill="currentColor"/>'),
    all: ic('<path d="M17 2l3 3-3 3"/><path d="M4 11V9a4 4 0 0 1 4-4h12M7 22l-3-3 3-3"/><path d="M20 13v2a4 4 0 0 1-4 4H4"/>'),
    one: ic('<path d="M17 2l3 3-3 3"/><path d="M4 11V9a4 4 0 0 1 4-4h12M7 22l-3-3 3-3"/><path d="M20 13v2a4 4 0 0 1-4 4H4"/><path d="M11 10h1v5" stroke-width="1.8"/>'),
    shuffle: ic('<path d="M16 3h5v5M4 20 21 3M21 16v5h-5M15 15l6 6M4 4l5 5"/>'),
    list: ic('<path d="M4 6h16M4 12h16M4 18h10"/>'),
    down: ic('<path d="m6 9 6 6 6-6"/>'),
    more: ic('<circle cx="5" cy="12" r="1.6"/><circle cx="12" cy="12" r="1.6"/><circle cx="19" cy="12" r="1.6"/>', true),
    check: ic('<path d="m5 12 5 5 9-10"/>'),
    plus: ic('<path d="M12 5v14M5 12h14"/>'),
    edit: ic('<path d="M4 20h4L19 9l-4-4L4 16z"/>'),
    trash: ic('<path d="M4 7h16M10 7V4h4v3M6 7l1 13h10l1-13"/>'),
    grip: ic('<path d="M5 9h14M5 15h14"/>'),
    find: ic('<circle cx="11" cy="11" r="7"/><path d="m20 20-4-4"/>'),
    x: ic('<path d="M6 6l12 12M18 6 6 18"/>'),
    lyr: ic('<path d="M12 21H6a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h7l4 4v3"/><path d="M13 3v4h4M8 11h5M8 15h3"/><circle cx="15" cy="19" r="2"/><path d="M17 19v-6l3 1.5"/>')
  };
  var NOTE = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M9 18V5l12-2v13"/><circle cx="6" cy="18" r="3"/><circle cx="18" cy="16" r="3"/></svg>';

  function mount(o) {
    if (inst) return inst;
    var L = o.lists, player = null, ready = false, pending = null, idx = -1, isPlaying = false, destroyed = false, displayedId = '';
    var tab = h('div', 'mp-tab', NOTE + '<span class="mp-eq"><i></i><i></i><i></i></span>');
    tab.setAttribute('role', 'button'); tab.tabIndex = 0; tab.setAttribute('aria-label', '展開音樂播放器');
    var panel = h('div', 'mp-panel mp-novideo');
    panel.innerHTML =
      '<div class="mp-video"><div id="mp-yt"></div><div class="mp-empty">貼上 YouTube 網址加第一首歌</div></div>' +
      // 收合（參考 Android 媒體 widget）：左邊縮圖佔滿高度，右邊上面歌名、下面一排按鍵；清單在大卡片裡
      '<div class="mp-now"><div class="mp-art">' + NOTE + '<img class="mp-thumb" alt="" hidden></div><div class="mp-meta"><b class="mp-title" data-a="sheet">還沒有歌</b>' +
      '<div class="mp-ctl"><button data-a="prev" aria-label="上一首">' + I.prev + '</button><button class="mp-main" data-a="play" aria-label="播放">' + I.play + '</button>' +
      '<button data-a="next" aria-label="下一首">' + I.next + '</button><button data-a="video" aria-label="顯示畫面" aria-pressed="false">' + I.video + '</button>' +
      '<button data-a="mode" aria-label="全部循環">' + I.all + '</button><button data-a="sheet" aria-label="展開大卡片" aria-expanded="false">' + I.list + '</button></div></div>' +
      '<button class="mp-sr" data-a="close">縮回去</button></div>' +
      '<div class="mp-sheet" hidden>' +
      // 清單／歌詞切換（參考 Apple Music、Spotify：歌詞和清單同一層，點了互換）
      '<div class="mp-tabs" role="tablist"><button role="tab" data-a="tablist" aria-selected="true">' + I.list + '清單</button>' +
      '<button role="tab" class="mp-lyr" data-a="lyr" aria-selected="false" disabled title="找不到這首的歌詞">' + I.lyr + '歌詞</button></div>' +
      '<div class="mp-lyrics" hidden><div class="mp-lyr-h"><b></b></div><div class="mp-lyr-t"></div></div>' +
      '<div class="mp-lists"><div class="mp-selw"><button class="mp-sel" data-a="selopen" aria-haspopup="listbox" aria-expanded="false" aria-label="切換清單"><span></span>' + I.down + '</button><div class="mp-menu" role="listbox" hidden></div></div><small class="mp-count"></small>' +
      '<button data-a="find" aria-label="搜尋" title="搜尋或貼網址加歌">' + I.find + '</button><button data-a="newlist" aria-label="新增清單">' + I.plus + '</button><div class="mp-morew"><button data-a="more" aria-label="更多" title="更多" aria-haspopup="menu" aria-expanded="false">' + I.more + '</button>' +
      '<div class="mp-menu mp-moremenu" role="menu" hidden><button role="menuitem" data-a="rename"><span>重新命名</span></button><button role="menuitem" data-a="dellist" class="mp-danger"><span>刪除</span></button></div></div></div>' +
      '<div class="mp-shared-note" hidden>Family Share：大家都看得到，也都能修改</div>' +
      // 搜尋框平常收起來（照 Spotify／Apple Music：搜尋是另外的入口），按 🔍 才展開，✕ 收回
      '<div class="mp-inw" hidden><input class="mp-in" type="search" autocomplete="off" placeholder="打歌名搜 YouTube，也可貼網址"><button data-a="clr" aria-label="關閉搜尋">' + I.x + '</button></div>' +
      '<div class="mp-msg" aria-live="polite"></div><div class="mp-msg mp-sync" role="status" hidden><span></span> <button data-a="retry-save" hidden>重試</button></div><ul class="mp-items"></ul></div>' +
      '<div class="mp-toast" role="status" hidden><span></span><button data-a="view">查看</button></div>';
    var anchor = o.anchor;
    if (!anchor) document.body.appendChild(tab);
    document.body.appendChild(panel);
    var $ = function (s) { return panel.querySelector(s); };
    // 電腦滑鼠移上去顯示按鈕名稱（只有圖示的按鈕看不出用途）
    panel.querySelectorAll('button[aria-label]').forEach(function (b) { b.title = b.getAttribute('aria-label'); });
    var input = $('.mp-in'), msg = $('.mp-msg'), sheet = $('.mp-sheet'), sync = $('.mp-sync'), adding = Object.create(null);
    function syncStatus(state, error) {
      sync.hidden = state === 'saved';
      sync.querySelector('span').textContent = state === 'loading' ? '正在讀取清單…' : state === 'saving' ? '尚未同步，儲存中…' : state === 'load-error' ? '清單讀取失敗，請重試' : state === 'save-error' ? '尚未儲存，請重試' : '';
      sync.querySelector('button').hidden = state !== 'load-error' && state !== 'save-error';
      if (error) console.warn('[音樂清單]', error);
    }
    function addConfirmed(id, title, song) {
      var epoch = searchEpoch, q = input.value, list = L.current().id, key = list + ':' + id;
      if (adding[key]) return;
      adding[key] = true;
      return L.addVideo(id, title, song).then(function (it) {
        if (epoch === searchEpoch && input.value === q && L.current().id === list) {
          if (it) showFind(false);
          added(it);
        }
        if (idx < 0) cue(0, false);
        nowInfo(); render();
      }).catch(function (e) { syncStatus('save-error', e); }).finally(function () { delete adding[key]; });
    }

    // 換邊時先關掉動畫再換（不然第一次打開會先從右邊滑過來）
    var lastRect = null;
    function side(p) {
      var c = panel.className;
      panel.classList.toggle('mp-left', p.side === 'left' && !p.float); panel.classList.toggle('mp-float', !!p.float);
      if (c !== panel.className && !panel.classList.contains('mp-open')) { panel.style.transition = 'none'; void panel.offsetWidth; panel.style.transition = ''; }
    }
    var dock = anchor ? { rect: anchor.rect, pos: anchor.pos, refresh: function () {} }
      : CLCMusicDock.create(tab, { key: o.key || 'clc_music_dock', avoid: o.avoid, onOpen: open, onMove: side });
    if (anchor) try { side(anchor.pos()); } catch (_) {}   // 一開始就放在小助理鈕那一側

    function open() {
      if (destroyed) return;
      // 小助理鈕打開面板時會藏起來（量到的位置是 0），改用上次量到的位置，收回小 widget 時才會回到鈕旁邊、不會跑到最上面
      var r = dock.rect(), p = dock.pos(); if (anchor) side(p);
      if (r.width) lastRect = r; else if (lastRect) r = lastRect;
      panel.classList.add('mp-open'); tab.classList.add('mp-hide'); if (o.onOpenChange) o.onOpenChange(true);
      if (panel.classList.contains('mp-big')) { panel.style.top = panel.style.left = ''; ensurePlayer(); return; }
      var top = Math.min(Math.max(12, r.bottom - panel.offsetHeight), innerHeight - panel.offsetHeight - 12);
      panel.style.top = top + 'px';
      // 浮動時面板開在把手旁邊（左右不超出畫面）；貼邊時由 CSS 貼齊那一邊
      panel.style.left = p.float ? Math.max(12, Math.min(r.left + r.width / 2 - panel.offsetWidth / 2, innerWidth - panel.offsetWidth - 12)) + 'px' : '';
      ensurePlayer();
    }
    function close() {
      var had = panel.contains(document.activeElement), was = panel.classList.contains('mp-open');
      panel.classList.remove('mp-open'); tab.classList.remove('mp-hide'); showSheet(false);
      if (was && o.onOpenChange) o.onOpenChange(false);
      if (had) { if (anchor) { if (anchor.focus) anchor.focus(); } else tab.focus(); }   // 焦點回到把手（鍵盤、讀螢幕軟體）
    }
    // 收合＝小 widget；☰ 或點歌名＝展開大卡片（電腦右側滑出、手機全螢幕），清單管理、匯入、搜尋都在大卡片裡
    function bigClose() { showSheet(false); }
    function showSheet(v) {
      sheet.hidden = !v; panel.classList.toggle('mp-big', !!v);
      if (v) BigBack.on(bigClose); else BigBack.off(bigClose);
      panel.querySelector('.mp-ctl [data-a="sheet"]').setAttribute('aria-expanded', !!v);
      if (v) { render(); open(); } else if (panel.classList.contains('mp-open')) open();
    }
    // 預設只放聲音；按「顯示畫面」才顯示畫面。全螢幕：能用就讓播放器全螢幕（電腦、Android），
    // iPhone 不支援網頁全螢幕，改成顯示畫面，再用 YouTube 播放器自己的全螢幕鈕。
    function showVideo(v) { panel.classList.toggle('mp-novideo', !v); $('[data-a="video"]').setAttribute('aria-pressed', v); open(); }
    // 播放方式：全部循環 → 單曲循環 → 隨機（全螢幕交給 YouTube 畫面右下角自己的鈕）
    var MODES = { all: '全部循環', one: '單曲循環', shuffle: '隨機播放' }, mode = 'all';
    try { mode = localStorage.getItem((o.key || 'clc_music') + '_mode') || 'all'; if (!MODES[mode]) mode = 'all'; } catch (_) {}
    setMode(mode);
    function setMode(m) {
      mode = m; try { localStorage.setItem((o.key || 'clc_music') + '_mode', m); } catch (_) {}
      var b = $('[data-a="mode"]'); b.innerHTML = I[m]; b.setAttribute('aria-label', MODES[m]); b.title = MODES[m]; b.classList.toggle('mp-act', m !== 'all');
    }
    function nextIdx(step) {
      var n = items().length;
      if (mode === 'shuffle' && n > 1) { var j; do { j = Math.floor(Math.random() * n); } while (j === idx); return j; }
      return idx + step;
    }
    function say(t) { msg.textContent = t || ''; }
    // 加歌提示：像 Spotify／YouTube Music 的底部小提示「已加入〈清單〉· 查看」，4 秒後自己消失
    var toastT = 0, lastAdded = null;
    function added(it) {
      say(''); if (!it) return say('這首已經在清單裡');
      lastAdded = it.id; var t = $('.mp-toast'); t.querySelector('span').textContent = '已加入「' + L.current().name + '」';
      t.hidden = false; clearTimeout(toastT); toastT = setTimeout(function () { t.hidden = true; }, 4000);
    }
    function viewAdded() {
      $('.mp-toast').hidden = true; showFind(false); showLyrics(false);
      var i = items().map(function (x) { return x.id; }).indexOf(lastAdded), li = $('.mp-items li[data-i="' + i + '"]');
      if (li) { li.scrollIntoView({ block: 'nearest', behavior: 'smooth' }); li.classList.add('mp-flash'); setTimeout(function () { li.classList.remove('mp-flash'); }, 1500); }
    }
    function syncClr() {}
    function showFind(v) {
      $('.mp-inw').hidden = !v; $('[data-a="find"]').setAttribute('aria-pressed', v);
      if (v) input.focus(); else { searchEpoch++; clearTimeout(sugT); input.value = ''; ytRes = []; sug = []; say(''); render(); }
    }

    function items() { return L.current().items; }
    function ensurePlayer() {
      if (destroyed || player || !items().length) return Promise.resolve(player);
      return loadYT().then(function (YT) {
        if (destroyed || player) return player;
        player = new YT.Player('mp-yt', { width: '100%', height: '100%', playerVars: { playsinline: 1, rel: 0, modestbranding: 1 },
          events: { onStateChange: onState, onReady: function () {
            if (destroyed) return;
            ready = true; var p = pending; pending = null;
            if (p) run(p); else if (items().length) cue(Math.max(idx, 0), false);
          } } });
        return player;
      });
    }
    function cue(i, play) {
      var it = items(); if (!it.length) return;
      idx = (i + it.length) % it.length;
      var job = { id: it[idx].id, play: play }; nowInfo();
      if (!player && !play && !panel.classList.contains('mp-open')) return;   // 沒打開也沒按播放時不載 YouTube
      ensurePlayer().then(function () { if (destroyed) return; if (ready) run(job); else pending = job; });
    }
    function run(job) { if (job.play) player.loadVideoById(job.id); else player.cueVideoById(job.id); }
    function onState(e) {
      if (destroyed) return;
      var S = root.YT.PlayerState, was = isPlaying;
      isPlaying = e.data === S.PLAYING || e.data === S.BUFFERING;
      $('[data-a="play"]').innerHTML = isPlaying ? I.pause : I.play;
      $('[data-a="play"]').setAttribute('aria-label', isPlaying ? '暫停' : '播放');
      tab.classList.toggle('mp-on', isPlaying);
      if (e.data === S.PLAYING && player.getVideoData) { var d = player.getVideoData(); if (d && d.title) { L.setTitle(d.video_id, d.title); nowInfo(); } }
      if (e.data === S.ENDED) { if (mode === 'one') { player.seekTo(0); player.playVideo(); } else cue(nextIdx(1), true); }
      if (was !== isPlaying && o.onPlayingChange) o.onPlayingChange(isPlaying);
    }
    function nowInfo() {
      var it = items(), v = it[idx], l = L.current();
      displayedId = v ? v.id : '';
      $('.mp-title').textContent = v ? v.title : '還沒有歌';
      lookLyrics();
      $('.mp-thumb').hidden = !v; if (v) $('.mp-thumb').src = v.thumb;
      $('.mp-count').textContent = it.length ? (idx + 1) + '／' + it.length : '';
      var d = L.data();
      var opt = function (x) { var on = x.id === d.current; return '<button role="option" data-a="selpick" data-id="' + esc(x.id) + '" aria-selected="' + on + '"><span>' + esc(x.name) + '</span>' + (on ? I.check : '') + '</button>'; };
      var mine = d.lists.filter(function (x) { return !x.shared; }), fam = d.lists.filter(function (x) { return x.shared; });
      // 自己畫的選單（原生下拉無法調行高）：照 Apple／Google 選單，每列 44px、分組標題小字淡色、目前這份打勾
      $('.mp-sel span').textContent = l ? l.name : '';
      $('.mp-menu').innerHTML = (fam.length ? '<div class="mp-mh">My Playlist</div>' + mine.map(opt).join('') + '<div class="mp-mh">Family Share</div>' + fam.map(opt).join('') : d.lists.map(opt).join(''));
      $('.mp-shared-note').hidden = !(l && l.shared);
      panel.classList.toggle('mp-none', !it.length);
    }

    // ---- 歌詞：從 YouTube 標題抓歌名（【】內、- 或 | 前），交給各站 findLyrics 比對；有才顯示歌詞鈕。比錯可按「不對？」改，記在這台裝置 ----
    var ytRes = [], sug = [], sugT = 0, lyr = null, lyrFor = '', lyrOpen = false, MAPK = (o.key || 'clc_music') + '_lyrics';
    function getMap() { try { return JSON.parse(localStorage.getItem(MAPK) || '{}'); } catch (_) { return {}; } }
    function setMap(id, n) { var m = getMap(); m[id] = n; try { localStorage.setItem(MAPK, JSON.stringify(m)); } catch (_) {} }
    function songName(t) {
      // 影片標題猜歌名（沒有搜尋歌名時才用）：【】「」《》裡的優先，否則在「|、-」分開的段落裡挑中文字最多的那段（避開「CLC 敬拜」這種頻道名）
      var m = String(t || '').match(/[【「《]([^】」》]+)[】」》]/), s = m ? m[1] : String(t || '');
      var cjk = function (x) { return (x.replace(/[(（\[].*?[)）\]]/g, '').match(/[\u4e00-\u9fff]/g) || []).length; };
      s = s.split(/\s[-–—|｜]\s|[|｜]/).reduce(function (a, b) { return cjk(b) > cjk(a) ? b : a; }).split(/\s*\/\s*/)[0];
      return s.replace(/[(（\[].*?[)）\]]/g, '').replace(/[(（].*$/, '').replace(/official|music video|mv|lyrics?|歌詞版?|live|敬拜/ig, '').trim();
    }
    function lookLyrics() {
      var v = items()[idx], btn = $('.mp-lyr');
      if (!o.findLyrics || !v) { btn.disabled = true; showLyrics(false); return; }   // 沒有歌時歌詞分頁才變灰
      if (lyrFor === v.id) return;
      lyrFor = v.id; lyr = null; btn.disabled = false;
      // 先用搜尋時打的歌名，沒有才從影片標題猜；找不到就顯示「暫無歌詞」
      var name = getMap()[v.id] || v.song || songName(v.title);
      var none = function () { if (lyrFor !== v.id) return; $('.mp-lyr-h b').textContent = name || v.title; $('.mp-lyr-t').textContent = ''; $('.mp-lyrics').classList.add('mp-nolyr'); };
      none();
      if (!name) return;
      o.findLyrics(name).then(function (r) {
        if (lyrFor !== v.id) return;
        lyr = r && r.lyrics ? r : null;
        if (!lyr) return none();
        $('.mp-lyrics').classList.remove('mp-nolyr'); $('.mp-lyr-h b').textContent = lyr.title; $('.mp-lyr-t').textContent = cleanLyrics(lyr.lyrics);
      }).catch(none);
    }
    // 拿掉段落標記（Chorus、Chrous、Verse 2、[副歌]、主歌一、Bridge…拼錯的也算），多餘空行合成一個段落間隔
    var TAG = /^\s*[\[(（【<]?\s*(pre[\s-]*)?(ch?(o?r|r?o)u?s|v(e?r|r?e)se?|bridge|intro|outro|tag|ending|interlude|refrain|coda|hook|[vcbp]|副歌|主歌|橋段|間奏|前奏|尾奏|結尾|導歌|過門)\s*[0-9０-９一二三四五六七八九十ivx]*\s*[\])）】>]?\s*[:：.、]?\s*/i;
    function cleanLyrics(t) {
      return String(t || '').replace(/\r\n?/g, '\n').split('\n').map(function (l) {
        var m = l.match(TAG); if (!m) return l;
        var rest = l.slice(m[0].length);
        return m[0].trim() && (!rest.trim() || /[:：]/.test(m[0])) ? rest : l;
      }).join('\n').replace(/\n[ \t]*(\n[ \t]*)+/g, '\n\n').trim();
    }
    function showLyrics(v) {
      lyrOpen = !!v; $('.mp-lyrics').hidden = !lyrOpen; sheet.classList.toggle('mp-showlyr', lyrOpen);
      $('.mp-lyr').setAttribute('aria-selected', lyrOpen); $('[data-a="tablist"]').setAttribute('aria-selected', !lyrOpen);
      if (lyrOpen && sheet.hidden) showSheet(true);
    }

    function render() {
      var q = input.value.trim(), it = items(), rows = it.map(function (v, i) { return { v: v, i: i }; });
      if (q && !L.parseUrl(q).videoId && !L.parseUrl(q).listId) {
        rows = o.fuzzy ? o.fuzzy.search(q, rows, { names: function (r) { return [r.v.title]; } }).map(function (r) { return r.item; })
          : rows.filter(function (r) { return r.v.title.toLowerCase().indexOf(q.toLowerCase()) >= 0; });
      }
      $('.mp-items').innerHTML = rows.map(function (r) {
        return '<li data-i="' + r.i + '"' + (r.i === idx ? ' class="mp-cur"' : '') + '><img src="' + r.v.thumb + '" alt="" loading="lazy"><span>' + esc(r.v.title) + '</span>' +
          (q ? '' : '<button data-a="grip" class="mp-grip" aria-label="拖曳排序（也可按上下鍵）" title="拖曳排序">' + I.grip + '</button>') + '<button data-a="del" aria-label="移除">' + I.x + '</button></li>';
      }).join('') + (q && !ytRes.length && o.searchYouTube && !L.parseUrl(q).videoId && !L.parseUrl(q).listId ? [q].concat(sug.filter(function (t) { return t !== q; })).map(function (t) {
        return '<li class="mp-sug" data-q="' + esc(t) + '">' + I.find + '<span>' + esc(t) + '</span></li>';
      }).join('') : '') + (q && ytRes.length ? '<li class="mp-yt-head">YouTube</li>' + ytRes.map(function (v) {
        return '<li data-yt="' + esc(v.id) + '" data-title="' + esc(v.title) + '"><img src="' + CLCMusicLists.thumb(v.id) + '" alt=""><span>' + esc(v.title) + '</span><button data-a="add" aria-label="加入">' + I.plus + '</button></li>';
      }).join('') : '');
    }

    function addFromInput() {
      var q = input.value.trim(), p = L.parseUrl(q); if (!q || (L.isLoaded && !L.isLoaded())) return;
      if (p.listId) return importList(p.listId);
      if (p.videoId) {
        addConfirmed(p.videoId);
        return;
      }
      if (o.searchYouTube) ytSearch(q);
    }
    function importList(listId) {
      say('匯入中…');
      loadYT().then(function (YT) {
        var box = h('div', 'mp-hidden'); box.id = 'mp-import'; document.body.appendChild(box);
        var tmp = new YT.Player('mp-import', { height: '200', width: '200', events: {
          onReady: function () { tmp.cuePlaylist({ listType: 'playlist', list: listId }); },
          onStateChange: function (e) {
            if (e.data !== YT.PlayerState.CUED) return;
            var ids = tmp.getPlaylist() || []; tmp.destroy(); var el = document.getElementById('mp-import'); if (el) el.remove();
            if (!ids.length) return say('這個播放清單匯入不了（可能是私人清單）');
            Promise.all(ids.slice(0, 200).map(function (id) { return L.addVideo(id); })).then(function (r) {
              say('已匯入 ' + r.filter(Boolean).length + ' 首'); input.value = ''; syncClr(); render(); nowInfo(); if (idx < 0) cue(0, false);
            }).catch(function (e) { syncStatus('save-error', e); });
          } } });
      });
    }
    var lastQ = '', searchEpoch = 0;
    function ytSearch(q) {
      lastQ = q;
      var epoch = ++searchEpoch;
      say('搜尋中…');
      o.searchYouTube(q).then(function (list) {
        if (epoch !== searchEpoch || input.value.trim() !== q) return;
        say(list.length ? '' : 'YouTube 找不到'); ytRes = list; render();
      }).catch(function (e) {
        if (epoch !== searchEpoch || input.value.trim() !== q) return;
        var m = String(e && e.message || '');
        say(m === '429' ? '今天的搜尋次數用完了，請改貼網址' : m === '503' ? '搜尋還沒設定好（金鑰），請改貼網址' : m === '403' ? '這個網址不能用搜尋' : '搜尋暫時不能用（' + (m || '連線失敗') + '），請改貼網址');
      });
    }

    panel.addEventListener('click', function (e) {
      var b = e.target.closest('button, [data-a]'), li = e.target.closest('li'), a = b && b.dataset.a;
      if (a === 'retry-save') return L.retry && L.retry().catch(function () {});
      if (L.isLoaded && !L.isLoaded() && /^(selpick|newlist|rename|dellist|add|del|grip)$/.test(a || '')) return;
      if (a === 'close') return close();
      if (a === 'sheet') return showSheet(sheet.hidden);
      if (a === 'video') return showVideo(panel.classList.contains('mp-novideo'));
      if (a === 'mode') return setMode(mode === 'all' ? 'one' : mode === 'one' ? 'shuffle' : 'all');
      if (a === 'selopen') return showMenu($('.mp-menu').hidden);
      if (a === 'selpick') { showMenu(false); if (b.dataset.id !== L.current().id) { L.select(b.dataset.id); idx = -1; cue(0, false); render(); nowInfo(); } return; }
      if (a === 'clr') return showFind(false);
      if (a === 'find') return showFind($('.mp-inw').hidden);
      if (a === 'view') return viewAdded();
      if (a === 'play') { if (!ready) return cue(Math.max(idx, 0), true); return isPlaying ? player.pauseVideo() : (idx < 0 ? cue(0, true) : player.playVideo()); }
      if (a === 'prev') return cue(idx - 1, true);
      if (a === 'next') return cue(nextIdx(1), true);
      var cl = L.current(), SH = '這是家人共用清單，';
      if (a === 'newlist') return ask('新增清單', '', { share: !!o.sharedLists }).then(function (n) {
        if (n == null) return; var sh = typeof n === 'object' && n.shared; if (typeof n === 'object') n = n.value;
        L.addList(n.trim() || (sh ? '家人共用' : ''), sh); idx = -1; render(); nowInfo();
      });
      if (a === 'more') return showMore($('.mp-moremenu').hidden);
      if (a === 'rename') { showMore(false); return renameInline(cl); }
      if (a === 'dellist') {
        showMore(false);
        if (cl.shared && o.canDeleteList && !o.canDeleteList(cl)) return say('共用清單只有建立的人或 Superuser 可以刪除');
        return ask('刪除「' + cl.name + '」？', null, cl.shared ? { note: SH + '刪掉後大家都看不到了。' } : null).then(function (ok) { if (ok) { L.removeList(cl.id); idx = -1; cue(0, false); render(); } });
      }
      if (a === 'add' && li) return addConfirmed(li.dataset.yt, li.dataset.title, lastQ);
      if (a === 'grip') return;
      if (li && li.dataset.q != null) { input.value = li.dataset.q; sug = []; return ytSearch(li.dataset.q); }
      if (a === 'lyr') return showLyrics(true);
      if (a === 'tablist') return showLyrics(false);
      if (li && li.dataset.i != null) {
        var i = +li.dataset.i;
        if (a === 'del') { L.removeVideo(items()[i].id); if (i < idx) idx--; else if (i === idx) idx = Math.min(idx, items().length - 1); render(); nowInfo(); return; }
        cue(i, true); render();
      }
    });
    // ⋯ 選單（重新命名、刪除），樣式同清單選單
    function showMore(v) { $('.mp-moremenu').hidden = !v; $('[data-a="more"]').setAttribute('aria-expanded', v); if (v) { showMenu(false); $('.mp-moremenu button').focus(); } }
    // 重新命名：直接在清單名稱的位置編輯，Enter 存、Esc 取消、點別處也存
    function renameInline(cl) {
      var w = $('.mp-selw'), inp = h('input', 'mp-in mp-rename'), done = false;
      inp.value = cl.name; inp.setAttribute('aria-label', '清單名稱'); w.appendChild(inp); inp.select();
      if (cl.shared) say('這是家人共用清單，改名後大家都會看到新名字。');
      function end(save) {
        if (done) return; done = true; var n = inp.value.trim(); inp.remove(); say('');
        if (save && n && n !== cl.name) { L.renameList(cl.id, n); render(); nowInfo(); }
        $('.mp-sel').focus();
      }
      inp.addEventListener('keydown', function (e) { if (e.key === 'Enter' && !e.isComposing) { e.preventDefault(); end(true); } else if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); end(false); } });
      inp.addEventListener('blur', function () { end(true); });
    }
    function showMenu(v) { $('.mp-menu').hidden = !v; $('.mp-sel').setAttribute('aria-expanded', v); if (v) { var c = $('.mp-menu [aria-selected="true"]'); if (c) c.focus(); } }
    panel.addEventListener('pointerdown', function (e) {
      if (!$('.mp-menu').hidden && !e.target.closest('.mp-selw')) showMenu(false);
      if (!$('.mp-moremenu').hidden && !e.target.closest('.mp-morew')) showMore(false);
    });
    panel.addEventListener('keydown', function (e) {
      var m = !$('.mp-menu').hidden ? $('.mp-menu') : !$('.mp-moremenu').hidden ? $('.mp-moremenu') : null; if (!m) return;
      if (e.key === 'Escape') { e.stopPropagation(); showMenu(false); showMore(false); (m === $('.mp-menu') ? $('.mp-sel') : $('[data-a="more"]')).focus(); }
      if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
        e.preventDefault(); var b = [].slice.call(m.querySelectorAll('button')), i = b.indexOf(document.activeElement);
        (b[Math.max(0, Math.min(b.length - 1, i + (e.key === 'ArrowDown' ? 1 : -1)))] || b[0]).focus();
      }
    }, true);
    input.addEventListener('input', function () {
      searchEpoch++; ytRes = []; sug = []; say(''); render(); syncClr(); clearTimeout(sugT);
      var q = input.value.trim(); if (!o.suggest || !q || L.parseUrl(q).videoId || L.parseUrl(q).listId) return;
      sugT = setTimeout(function () {
        o.suggest(q).then(function (l) { if (input.value.trim() === q && !ytRes.length) { sug = (l || []).slice(0, 6); render(); } }).catch(function () {});
      }, 250);
    });
    // 拖曳排序：按住 ≡ 拖（滑鼠、手指都可），鍵盤在 ≡ 上按上下鍵
    function moveTo(from, to) {
      if (to === from || to < 0 || to >= items().length) return;
      L.move(from, to);
      if (idx === from) idx = to; else if (from < idx && idx <= to) idx--; else if (to <= idx && idx < from) idx++;
      render();
    }
    var ul = $('.mp-items'), drag = null;
    ul.addEventListener('pointerdown', function (e) {
      var g = e.target.closest('[data-a="grip"]'); if (!g) return;
      e.preventDefault(); var li = g.closest('li');
      drag = { li: li, g: g, from: +li.dataset.i, to: +li.dataset.i, y0: e.clientY, s0: ul.scrollTop, h: li.offsetHeight + 2, lis: [].slice.call(ul.querySelectorAll('li[data-i]')) };
      g.setPointerCapture(e.pointerId); ul.classList.add('mp-dragging'); li.classList.add('mp-drag');
    });
    ul.addEventListener('pointermove', function (e) {
      if (!drag) return;
      var r = ul.getBoundingClientRect();
      if (e.clientY < r.top + 24) ul.scrollTop -= 8; else if (e.clientY > r.bottom - 24) ul.scrollTop += 8;
      var dy = e.clientY - drag.y0 + ul.scrollTop - drag.s0, f = drag.from, t = Math.max(0, Math.min(drag.lis.length - 1, f + Math.round(dy / drag.h)));
      drag.to = t; drag.li.style.transform = 'translateY(' + dy + 'px)';
      drag.lis.forEach(function (x) { var j = +x.dataset.i; if (x !== drag.li) x.style.transform = f < j && j <= t ? 'translateY(-' + drag.h + 'px)' : t <= j && j < f ? 'translateY(' + drag.h + 'px)' : ''; });
    });
    function endDrag() {
      if (!drag) return; var d = drag; drag = null; ul.classList.remove('mp-dragging');
      d.lis.forEach(function (x) { x.style.transform = ''; x.classList.remove('mp-drag'); });
      moveTo(d.from, d.to);
    }
    ul.addEventListener('pointerup', endDrag); ul.addEventListener('pointercancel', endDrag);
    ul.addEventListener('keydown', function (e) {
      var g = e.target.closest('[data-a="grip"]'); if (!g || (e.key !== 'ArrowUp' && e.key !== 'ArrowDown')) return;
      e.preventDefault(); var i = +g.closest('li').dataset.i, t = i + (e.key === 'ArrowUp' ? -1 : 1);
      moveTo(i, t); var ng = ul.querySelector('li[data-i="' + t + '"] [data-a="grip"]'); if (ng) ng.focus();
    });
    input.addEventListener('paste', function () { setTimeout(function () { if (L.parseUrl(input.value).videoId || L.parseUrl(input.value).listId) addFromInput(); }, 0); });
    input.addEventListener('keydown', function (e) { if (e.key === 'Enter') { e.preventDefault(); addFromInput(); } });
    panel.addEventListener('contextmenu', function (e) { e.stopPropagation(); });

    // 輸入名稱／確認刪除用 <dialog>（value 為 null＝確認框）。回傳 Promise：取消→null；確認框按確定→true。
    // ask(標題, 預設值 | null＝確認刪除, { note: 提醒文字, share: 顯示「My Playlist／Family Share」選項 })
    function ask(title, value, x) {
      x = x || {};
      return new Promise(function (res) {
        var d = h('dialog', 'mp-dlg'), isConfirm = value === null;
        d.innerHTML = '<form method="dialog"><b>' + esc(title) + '</b>' + (x.note ? '<p class="mp-dlg-note">' + esc(x.note) + '</p>' : '') +
          (isConfirm ? '' : '<input class="mp-in" value="' + esc(value) + '">') +
          (x.share ? '<div class="mp-dlg-share" role="radiogroup"><label><input type="radio" name="sh" value="0" checked>My Playlist</label><label><input type="radio" name="sh" value="1">Family Share</label></div>' : '') +
          '<div class="mp-dlg-btns"><button value="">取消</button><button value="ok" class="mp-main">' + (isConfirm ? '刪除' : '完成') + '</button></div></form>';
        document.body.appendChild(d);
        d.addEventListener('close', function () {
          var ok = d.returnValue === 'ok', inp = d.querySelector('.mp-in'); d.remove();
          var sh = d.querySelector('[name=sh]:checked');
          res(!ok ? null : isConfirm ? true : x.share ? { value: inp.value, shared: !!sh && sh.value === '1' } : inp.value);
        });
        d.showModal(); var inp = d.querySelector('.mp-in'); if (inp) inp.select();
        // 表單裡第一顆是「取消」，瀏覽器預設 Enter 會按到它；改成 Enter＝完成、Esc＝取消
        d.addEventListener('keydown', function (e) { if (e.key === 'Enter' && !e.isComposing && e.target.tagName === 'INPUT') { e.preventDefault(); d.close('ok'); } });
      });
    }

    L.on(function (_, reason) { if (destroyed) return; if (reason === 'remote' && displayedId) idx = items().findIndex(function (v) { return v.id === displayedId; }); nowInfo(); if (!sheet.hidden) render(); });
    if (L.onSaveStatus) L.onSaveStatus(syncStatus);
    L.load().then(function () { if (destroyed) return; nowInfo(); if (items().length) cue(0, false); }).catch(function (e) { syncStatus('load-error', e); });

    // 面板打開時，點面板以外的任何地方就縮回去（點的東西照常有作用）
    function outside(e) {
      if (!panel.classList.contains('mp-open')) return;
      var t = e.target;
      if (panel.contains(t) || tab.contains(t) || (t.closest && t.closest('.mp-dlg'))) return;
      close();
    }
    function escapePanel(e) { if (e.key === 'Escape' && panel.classList.contains('mp-open') && !document.querySelector('.mp-dlg')) close(); }
    document.addEventListener('pointerdown', outside, true);
    document.addEventListener('keydown', escapePanel);

    // 各站用：hideTab(true) 把把手藏起來（例如在別站的頁面、沒在播時）
    function hideTab(v) { tab.classList.toggle('mp-gone', !!v); if (v) close(); }
    function destroy() {
      if (destroyed) return;
      destroyed = true; close(); searchEpoch++; clearTimeout(sugT); clearTimeout(toastT); BigBack.off(bigClose);
      document.removeEventListener('pointerdown', outside, true); document.removeEventListener('keydown', escapePanel);
      if (L.dispose) L.dispose();
      if (player) try { player.destroy(); } catch (_) {}
      document.querySelectorAll('.mp-dlg').forEach(function (d) { d.remove(); });
      if (o.onPlayingChange) o.onPlayingChange(false);
      panel.remove(); tab.remove(); inst = null;
    }
    inst = { destroy: destroy, open: open, close: close, hideTab: hideTab, refresh: function () { if (dock.refresh) dock.refresh(); }, playing: function () { return isPlaying; }, el: panel };
    return inst;
  }
  root.CLCMusicPlayer = { version: 1, mount: mount };
})(typeof window !== 'undefined' ? window : this);
