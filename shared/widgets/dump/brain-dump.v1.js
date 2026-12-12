/*!
 * CLC 共用：Brain Dump v1 — clc-dx04/shared/widgets/dump/brain-dump.v1.js
 * 小助理鈕的 🎙️ 選項打開：錄音或打字，可選「靈修／想法待辦」（不選由 AI 分），存進收件匣（ideas-incubator INBOX.md，和 Pinky 共用）。
 * 外觀、出現方式和音樂播放器同一套（直接用 music/music-player.v1.css 的 mp-* 樣式，另加 brain-dump.v1.css）：
 *   收合＝小 widget，從小助理鈕那一側長出來：左邊大圖示，右邊上面標題＋狀態、下面一排按鍵（錄音／試聽／重錄／存檔／☰）；
 *   ☰ 或點標題＝展開大卡片（電腦從同一側滑出整面、手機全螢幕半透明），裡面打字、選分類。點外面、Esc 收起，未存內容保留。
 * 錄音原檔存 R2、Gemini 轉文字，都在 DX Worker /api/dump 做（見 _worker.js）；這裡只管畫面和錄音。
 *
 * 用法（頁面要先載入 music-player.v1.css 和 brain-dump.v1.css）：
 *   CLCDump.open({
 *     getToken: () => firebase.auth().currentUser.getIdToken(),  // 必填：LF 的 Firebase 登入 token
 *     anchor: CLCAssist.get(),   // 可省略：從哪顆鈕長出來（要有 rect()、pos()、el）；沒有就貼右下
 *     api: '...',                // 可省略：預設 DX 的 /api/dump
 *     onOpenChange: open => {}   // 可省略：打開／收起時通知（LF 用來在打開時藏小助理鈕，和音樂一樣）
 *   });
 *   CLCDump.close();
 */
(function (root) {
  'use strict';
  if (root.CLCDump) return;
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
  function ic(d, fill) { return '<svg viewBox="0 0 24 24" aria-hidden="true" ' + (fill ? 'fill="currentColor" stroke="none"' : 'fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"') + '>' + d + '</svg>'; }
  var I = {
    mic: ic('<rect x="9" y="2" width="6" height="12" rx="3"/><path d="M5 10v1a7 7 0 0 0 14 0v-1"/><path d="M12 18v4"/>'),
    rec: ic('<circle cx="12" cy="12" r="7"/>', true),
    stop: ic('<rect x="6" y="6" width="12" height="12" rx="2"/>', true),
    play: ic('<path d="M7 4.5v15l13-7.5z"/>', true),
    pause: ic('<rect x="6" y="5" width="4" height="14" rx="1"/><rect x="14" y="5" width="4" height="14" rx="1"/>', true),
    redo: ic('<path d="M3 12a9 9 0 1 0 3-6.7"/><path d="M3 4v5h5"/>'),
    save: ic('<path d="M22 2 11 13"/><path d="M22 2 15 22l-4-9-9-4z"/>'),
    list: ic('<path d="M4 6h16M4 12h16M4 18h16"/>')
  };
  var MAX_SEC = 600, DRAFT = 'clc_dump_draft';
  var CAN_REC = !!(navigator.mediaDevices && navigator.mediaDevices.getUserMedia && root.MediaRecorder);
  var lastRect = null, panel = null, o = {}, rec = null, chunks = [], clip = null, audio = null, tag = '', timer = 0, started = 0, busy = false, mood = '';

  function $(s) { return panel.querySelector(s); }
  function store(v) { try { if (v) localStorage.setItem(DRAFT, v); else localStorage.removeItem(DRAFT); } catch (_) {} }
  function draft() { try { return localStorage.getItem(DRAFT) || ''; } catch (_) { return ''; } }
  function mmss(s) { s = Math.floor(s); return String(Math.floor(s / 60)).padStart(2, '0') + ':' + String(s % 60).padStart(2, '0'); }
  function toast(msg) {
    var t = $('.bd-toast'); t.textContent = msg; t.hidden = false;
    clearTimeout(t._t); t._t = setTimeout(function () { t.hidden = true; }, 4000);
  }
  function btn(a, label, icon, cls) { return '<button type="button" data-a="' + a + '" aria-label="' + label + '" title="' + label + '"' + (cls ? ' class="' + cls + '"' : '') + '>' + icon + '</button>'; }

  function build() {
    panel = document.createElement('div');
    panel.className = 'mp-panel bd-panel';
    panel.setAttribute('role', 'dialog'); panel.setAttribute('aria-label', 'Brain Dump');
    panel.innerHTML =
      '<div class="mp-now"><div class="mp-art bd-art">' + I.mic + '</div><div class="mp-meta">' +
        '<b class="mp-title" data-a="sheet">Brain Dump</b><small class="bd-status" aria-live="polite"></small>' +
        '<div class="mp-ctl">' + btn('rec', '開始錄音', I.rec, 'mp-main') + btn('play', '試聽', I.play) + btn('redo', '重錄', I.redo) +
          btn('save', '存進收件匣', I.save) + btn('sheet', '展開大卡片', I.list) + '</div></div>' +
        '<button class="mp-sr" data-a="close">關閉</button></div>' +
      '<div class="mp-sheet bd-sheet" hidden>' +
        '<textarea class="bd-text" rows="6" placeholder="想到什麼就打下來…" aria-label="文字內容"></textarea>' +
        '<div class="bd-tags" role="group" aria-label="分類（可不選，AI 會自己分）">' +
          '<button type="button" data-tag="devotion" aria-pressed="false">靈修</button>' +
          '<button type="button" data-tag="idea" aria-pressed="false">想法／待辦</button></div>' +
        '<button type="button" class="bd-save" data-a="save">存進收件匣</button>' +
      '</div>' +
      '<div class="bd-toast" role="status" hidden></div>';
    document.body.appendChild(panel);
    if (!CAN_REC) ['rec', 'play', 'redo'].forEach(function (a) { $('[data-a="' + a + '"]').hidden = true; });
    var ta = $('.bd-text');
    ta.value = draft();
    ta.oninput = function () { store(ta.value); refresh(); };
    panel.addEventListener('click', function (e) {
      var b = e.target.closest('[data-a],[data-tag]'); if (!b || b.disabled) return;
      if (b.dataset.tag) { tag = tag === b.dataset.tag ? '' : b.dataset.tag; return refresh(); }
      var a = b.dataset.a;
      if (a === 'rec') { if (rec) stopRec(); else startRec(); }
      else if (a === 'play') { if (audio) { if (audio.paused) audio.play(); else audio.pause(); } }
      else if (a === 'redo') setClip(null);
      else if (a === 'save') save();
      else if (a === 'sheet') showSheet($('.bd-sheet').hidden);
      else if (a === 'close') close();
    });
    document.addEventListener('pointerdown', function (e) {
      if (!panel.classList.contains('mp-open')) return;
      // 和音樂一樣：連小助理鈕本身也算外面（拖鈕換邊時先收起，下次打開才會從新的那一側出來）
      var t = e.target;
      if (panel.contains(t) || (t.closest && t.closest('.cab-item'))) return;
      close();
    }, true);
    document.addEventListener('keydown', function (e) { if (e.key === 'Escape' && panel.classList.contains('mp-open')) close(); });
    addEventListener('resize', function () { if (panel.classList.contains('mp-open')) place(); });
    refresh();
  }

  function tagName() { return { devotion: '靈修', idea: '想法／待辦' }[tag] || ''; }
  function refresh() {
    var has = !!clip || !!$('.bd-text').value.trim(), sec = (Date.now() - started) / 1000;
    panel.querySelectorAll('[data-a="save"]').forEach(function (b) { b.disabled = busy || !!rec || !has; });
    $('[data-a="play"]').disabled = !clip; $('[data-a="redo"]').disabled = !clip || busy;
    var r = $('[data-a="rec"]');
    r.innerHTML = rec ? I.stop : I.rec; r.disabled = busy || (!!clip && !rec);
    r.setAttribute('aria-label', rec ? '停止錄音' : '開始錄音'); r.title = r.getAttribute('aria-label');
    $('[data-a="play"]').innerHTML = audio && !audio.paused ? I.pause : I.play;
    panel.classList.toggle('bd-recording', !!rec);
    // PINKY-L 表情：錄音中專心聆聽、上傳中處理任務；存好／失敗在 save() 裡
    var an = o.anchor, m = rec ? 'listening' : busy ? 'working' : '';
    if (an && an.mood && m !== mood) { an.mood(m); mood = m; }
    var st = $('.bd-status');
    if (busy) st.textContent = clip ? '上傳中，AI 轉文字…' : '存檔中…';
    else if (rec) st.textContent = '錄音中 ' + mmss(sec) + (sec > MAX_SEC - 60 ? '（最多 10 分鐘）' : '');
    else if (clip) st.textContent = '已錄 ' + mmss(clip.sec) + (tagName() ? '・' + tagName() : '');
    else st.textContent = CAN_REC ? '按紅點錄音，☰ 打字' : '按 ☰ 打字';
    panel.querySelectorAll('.bd-tags button').forEach(function (b) { b.setAttribute('aria-pressed', String(b.dataset.tag === tag)); });
  }

  function setClip(c) {
    if (audio) { audio.pause(); audio = null; }
    if (clip && clip.url) URL.revokeObjectURL(clip.url);
    clip = c;
    if (c) { c.url = URL.createObjectURL(c.blob); audio = new Audio(c.url); audio.onplay = audio.onpause = audio.onended = refresh; }
    refresh();
  }

  function startRec() {
    navigator.mediaDevices.getUserMedia({ audio: true }).then(function (stream) {
      var type = ['audio/webm;codecs=opus', 'audio/webm', 'audio/mp4', 'audio/ogg'].filter(function (t) { return MediaRecorder.isTypeSupported && MediaRecorder.isTypeSupported(t); })[0];
      rec = type ? new MediaRecorder(stream, { mimeType: type }) : new MediaRecorder(stream);
      chunks = [];
      rec.ondataavailable = function (e) { if (e.data && e.data.size) chunks.push(e.data); };
      rec.onstop = function () {
        stream.getTracks().forEach(function (t) { t.stop(); });
        var sec = (Date.now() - started) / 1000, mime = rec.mimeType || type || 'audio/webm';
        rec = null; clearInterval(timer);
        setClip(chunks.length ? { blob: new Blob(chunks, { type: mime }), mime: mime, sec: sec } : null);
      };
      rec.start(1000); started = Date.now();
      timer = setInterval(function () { if ((Date.now() - started) / 1000 >= MAX_SEC) stopRec(); refresh(); }, 500);
      refresh();
    }).catch(function () { toast('請允許瀏覽器使用麥克風，或按 ☰ 打字。'); });
  }
  function stopRec() { if (rec && rec.state !== 'inactive') rec.stop(); }

  function b64(blob) {
    return new Promise(function (res, rej) {
      var r = new FileReader();
      r.onload = function () { res(String(r.result).split(',')[1] || ''); };
      r.onerror = rej; r.readAsDataURL(blob);
    });
  }
  var reminderSubmission = null;
  function save() {
    if (busy || rec) return;
    var text = $('.bd-text').value.trim();
    if(!reminderSubmission||reminderSubmission.text!==text||reminderSubmission.clip!==clip||reminderSubmission.tag!==tag){reminderSubmission={text,clip,tag,id:crypto.randomUUID(),at:Date.now()};}
    var attempt=reminderSubmission;
    busy = true; refresh();
    var api = o.api || (location.hostname === 'clc-dx04.pages.dev' ? '/api/dump' : 'https://clc-dx04.pages.dev/api/dump');
    Promise.all([Promise.resolve(o.getToken && o.getToken()), clip ? b64(clip.blob) : ''])
      .then(function (r) {
        if (!r[0]) throw new Error('請先登入 LinFamily');
        return fetch(api, { method: 'POST', headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ idToken: r[0], text: text, tag: tag, audio: r[1], mimeType: clip ? clip.mime : '', reminderRequestId:attempt.id, reminderRequestedAt:attempt.at }) });
      })
      .then(function (res) { return res.json().catch(function () { return { ok: false, error: '伺服器回應錯誤（' + res.status + '）' }; }); })
      .then(function (d) {
        if (!d.ok) throw new Error(d.error || '存檔失敗');
        reminderSubmission=null;setClip(null); $('.bd-text').value = ''; store(''); tag = '';
        if (o.anchor && o.anchor.emote) setTimeout(function () { o.anchor.emote('success', 2200); }, 0);
        toast(d.reminder ? '提醒已建立：'+d.title+' · '+new Date(d.due).toLocaleString('zh-TW',{timeZone:'Asia/Taipei'}) : '已存進收件匣' + (d.title ? '：' + d.title : '') + (d.full ? '（本月錄音已滿，只存文字）' : ''));
      })
      .catch(function (e) { if (o.anchor && o.anchor.emote) setTimeout(function () { o.anchor.emote('error', 1800); }, 0); toast((e && e.message) || '存檔失敗，請再試一次'); })
      .then(function () { busy = false; refresh(); });
  }

  // 位置：照音樂播放器——貼邊時從小助理鈕那一側長出來，浮動時開在鈕旁邊
  function pos() { try { return o.anchor ? o.anchor.pos() : { side: 'right' }; } catch (_) { return { side: 'right' }; } }
  function side(p) {
    var c = panel.className;
    panel.classList.toggle('mp-left', p.side === 'left' && !p.float); panel.classList.toggle('mp-float', !!p.float);
    if (c !== panel.className && !panel.classList.contains('mp-open')) { panel.style.transition = 'none'; void panel.offsetWidth; panel.style.transition = ''; }
  }
  function place() {
    var p = pos(); side(p);
    if (panel.classList.contains('mp-big')) { panel.style.top = panel.style.left = ''; return; }
    // 小助理鈕在面板打開時會藏起來（量到 0），用上次量到的位置
    var r = o.anchor ? o.anchor.rect() : { bottom: innerHeight - 100, left: innerWidth - 44, width: 44 };
    if (r.width) lastRect = r; else if (lastRect) r = lastRect;
    panel.style.top = Math.min(Math.max(12, r.bottom - panel.offsetHeight), innerHeight - panel.offsetHeight - 12) + 'px';
    panel.style.left = p.float ? Math.max(12, Math.min(r.left + r.width / 2 - panel.offsetWidth / 2, innerWidth - panel.offsetWidth - 12)) + 'px' : '';
  }
  function bigClose() { showSheet(false); }
  function showSheet(v) {
    $('.bd-sheet').hidden = !v; panel.classList.toggle('mp-big', !!v);
    if (v) BigBack.on(bigClose); else BigBack.off(bigClose);
    $('.mp-ctl [data-a="sheet"]').setAttribute('aria-expanded', String(!!v));
    place();
    if (v) $('.bd-text').focus();
  }
  function open(opts) {
    if (opts) o = opts;
    if (!panel) build();
    place(); panel.classList.add('mp-open'); refresh();
    if (o.onOpenChange) o.onOpenChange(true);
    var f = $(CAN_REC && !clip ? '[data-a="rec"]' : '[data-a="sheet"]'); if (f) f.focus();
  }
  function close() {
    if (!panel || !panel.classList.contains('mp-open')) return;
    var had = panel.contains(document.activeElement);
    panel.classList.remove('mp-open'); showSheet(false);
    if (o.onOpenChange) o.onOpenChange(false);
    if (had && o.anchor && o.anchor.el) o.anchor.el.focus();
  }

  root.CLCDump = { open: open, close: close, isOpen: function () { return !!panel && panel.classList.contains('mp-open'); } };
})(window);
