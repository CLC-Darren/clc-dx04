/*!
 * CLC 共用：Brain Dump 滑出卡 v1 — clc-dx04/shared/widgets/dump/brain-dump.v1.js（樣式 brain-dump.v1.css）
 * 小助理鈕的 🎙️ 選項打開：錄音或打字，可選「靈修／想法待辦」（不選由 AI 分），存進收件匣（ideas-incubator INBOX.md，和 Pinky 共用）。
 * 錄音原檔存 R2、Gemini 轉文字，全部在 DX Worker /api/dump 做（見 _worker.js）；這裡只管畫面和錄音。
 * 電腦從右側滑出（背景看得到），手機全螢幕；點外面、Esc、× 都能收；收起來不會清掉還沒存的內容。
 *
 * 用法：
 *   CLCDump.open({
 *     getToken: () => firebase.auth().currentUser.getIdToken(),  // 必填：LF 的 Firebase 登入 token
 *     api: '...',            // 可省略：預設 DX 的 /api/dump
 *     returnFocus: el        // 可省略：關閉後焦點回到哪裡（預設是打開前的焦點）
 *   });
 *   CLCDump.close();
 */
(function (root) {
  'use strict';
  if (root.CLCDump) return;
  var SV = function (d) { return '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' + d + '</svg>'; };
  var MIC = SV('<rect x="9" y="2" width="6" height="12" rx="3"/><path d="M5 10v1a7 7 0 0 0 14 0v-1"/><path d="M12 18v4"/>');
  var STOP = SV('<rect x="6" y="6" width="12" height="12" rx="2" fill="currentColor"/>');
  var X = SV('<path d="M18 6 6 18M6 6l12 12"/>');
  var MAX_SEC = 600, DRAFT = 'clc_dump_draft';
  var CAN_REC = !!(navigator.mediaDevices && navigator.mediaDevices.getUserMedia && root.MediaRecorder);
  var el = null, o = {}, rec = null, chunks = [], clip = null, tag = '', timer = 0, started = 0, busy = false, back = null;

  function $(s) { return el.querySelector(s); }
  function store(v) { try { if (v == null) localStorage.removeItem(DRAFT); else localStorage.setItem(DRAFT, v); } catch (_) {} }
  function draft() { try { return localStorage.getItem(DRAFT) || ''; } catch (_) { return ''; } }
  function mmss(s) { s = Math.floor(s); return String(Math.floor(s / 60)).padStart(2, '0') + ':' + String(s % 60).padStart(2, '0'); }
  function toast(msg) {
    var t = $('.bd-toast'); t.textContent = msg; t.hidden = false;
    clearTimeout(t._t); t._t = setTimeout(function () { t.hidden = true; }, 3500);
  }

  function build() {
    el = document.createElement('div');
    el.className = 'bd-root'; el.hidden = true;
    el.innerHTML =
      '<section class="bd-panel" role="dialog" aria-labelledby="bd-title">' +
        '<header class="bd-head"><h2 id="bd-title">Brain Dump</h2><button type="button" class="bd-x" aria-label="關閉" title="關閉">' + X + '</button></header>' +
        '<div class="bd-body">' +
          '<div class="bd-rec"' + (CAN_REC ? '' : ' hidden') + '>' +
            '<button type="button" class="bd-mic" aria-label="開始錄音" title="開始錄音">' + MIC + '</button>' +
            '<div class="bd-time" aria-live="polite">點一下開始錄音</div>' +
            '<div class="bd-clip" hidden><audio controls preload="metadata"></audio><button type="button" class="bd-redo">重錄</button></div>' +
          '</div>' +
          '<textarea class="bd-text" rows="5" placeholder="' + (CAN_REC ? '或直接打字…' : '想到什麼就打下來…') + '" aria-label="文字內容"></textarea>' +
          '<div class="bd-tags" role="group" aria-label="分類（可不選）">' +
            '<button type="button" data-tag="devotion" aria-pressed="false">靈修</button>' +
            '<button type="button" data-tag="idea" aria-pressed="false">想法／待辦</button>' +
          '</div>' +
        '</div>' +
        '<footer class="bd-foot"><button type="button" class="bd-save" disabled>存進收件匣</button></footer>' +
        '<div class="bd-toast" role="status" hidden></div>' +
      '</section>';
    document.body.appendChild(el);
    $('.bd-x').onclick = close;
    $('.bd-mic').onclick = function () { if (rec) stopRec(); else startRec(); };
    $('.bd-redo').onclick = function () { setClip(null); };
    var ta = $('.bd-text');
    ta.value = draft();
    ta.oninput = function () { store(ta.value || null); refresh(); };
    el.querySelectorAll('.bd-tags button').forEach(function (b) {
      b.onclick = function () { tag = tag === b.dataset.tag ? '' : b.dataset.tag; refresh(); };
    });
    $('.bd-save').onclick = save;
    document.addEventListener('pointerdown', function (e) {
      if (!el.hidden && !e.target.closest('.bd-panel') && !e.target.closest('.cab-main, .cab-item, .cab-ctx')) close();
    }, true);
    document.addEventListener('keydown', function (e) { if (e.key === 'Escape' && !el.hidden) close(); });
    refresh();
  }

  function refresh() {
    var has = !!clip || !!$('.bd-text').value.trim();
    $('.bd-save').disabled = busy || !!rec || !has;
    el.querySelectorAll('.bd-tags button').forEach(function (b) { b.setAttribute('aria-pressed', String(b.dataset.tag === tag)); });
    var m = $('.bd-mic');
    m.classList.toggle('bd-on', !!rec);
    m.innerHTML = rec ? STOP : MIC;
    m.setAttribute('aria-label', rec ? '停止錄音' : '開始錄音'); m.title = m.getAttribute('aria-label');
    m.hidden = !!clip;
  }

  function setClip(c) {
    if (clip && clip.url) URL.revokeObjectURL(clip.url);
    clip = c;
    var box = $('.bd-clip'), a = box.querySelector('audio');
    if (c) { c.url = URL.createObjectURL(c.blob); a.src = c.url; $('.bd-time').textContent = mmss(c.sec); }
    else { a.removeAttribute('src'); $('.bd-time').textContent = '點一下開始錄音'; }
    box.hidden = !c;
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
        var sec = (Date.now() - started) / 1000, mime = (rec.mimeType || type || 'audio/webm');
        rec = null; clearInterval(timer);
        setClip(chunks.length ? { blob: new Blob(chunks, { type: mime }), mime: mime, sec: sec } : null);
      };
      rec.start(1000); started = Date.now();
      $('.bd-time').textContent = '00:00';
      timer = setInterval(function () {
        var s = (Date.now() - started) / 1000;
        $('.bd-time').textContent = mmss(s) + (s > MAX_SEC - 60 ? '（最多 10 分鐘）' : '');
        if (s >= MAX_SEC) stopRec();
      }, 500);
      refresh();
    }).catch(function () { toast('請允許瀏覽器使用麥克風，或直接打字。'); });
  }
  function stopRec() { if (rec && rec.state !== 'inactive') rec.stop(); }

  function b64(blob) {
    return new Promise(function (res, rej) {
      var r = new FileReader();
      r.onload = function () { res(String(r.result).split(',')[1] || ''); };
      r.onerror = rej; r.readAsDataURL(blob);
    });
  }

  function save() {
    if (busy || rec) return;
    var text = $('.bd-text').value.trim(), btn = $('.bd-save');
    busy = true; refresh(); btn.textContent = clip ? '上傳中，AI 轉文字…' : '存檔中…';
    var api = o.api || (location.hostname === 'clc-dx04.pages.dev' ? '/api/dump' : 'https://clc-dx04.pages.dev/api/dump');
    Promise.all([Promise.resolve(o.getToken && o.getToken()), clip ? b64(clip.blob) : ''])
      .then(function (r) {
        if (!r[0]) throw new Error('請先登入 LinFamily');
        return fetch(api, { method: 'POST', headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ idToken: r[0], text: text, tag: tag, audio: r[1], mimeType: clip ? clip.mime : '' }) });
      })
      .then(function (res) { return res.json().catch(function () { return { ok: false, error: '伺服器回應錯誤（' + res.status + '）' }; }); })
      .then(function (d) {
        if (!d.ok) throw new Error(d.error || '存檔失敗');
        setClip(null); $('.bd-text').value = ''; store(null); tag = '';
        toast('已存進收件匣' + (d.title ? '：' + d.title : '') + (d.full ? '（本月錄音已滿，只存文字）' : ''));
      })
      .catch(function (e) { toast((e && e.message) || '存檔失敗，請再試一次'); })
      .then(function () { busy = false; btn.textContent = '存進收件匣'; refresh(); });
  }

  function open(opts) {
    o = opts || o;
    if (!el) build();
    back = o.returnFocus || document.activeElement;
    el.hidden = false;
    requestAnimationFrame(function () { el.classList.add('bd-show'); (CAN_REC && !clip ? $('.bd-mic') : $('.bd-text')).focus(); });
  }
  function close() {
    if (!el || el.hidden) return;
    el.classList.remove('bd-show');
    var reduce = root.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches;
    setTimeout(function () { if (!el.classList.contains('bd-show')) el.hidden = true; }, reduce ? 0 : 250);
    if (back && back.focus) try { back.focus(); } catch (_) {}
  }

  root.CLCDump = { open: open, close: close, isOpen: function () { return !!el && !el.hidden; } };
})(window);
