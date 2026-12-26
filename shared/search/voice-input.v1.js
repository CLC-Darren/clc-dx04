/*!
 * CLC 共用：語音輸入 v1 — clc-dx04/shared/search/voice-input.v1.js
 * 以 SR Serve 的語音姓名搜尋為底（每次新開一個辨識、舊的結果不會蓋過新的），YA/SR 歌詞頁也用。
 * 先用瀏覽器內建 Web Speech API（快）；不支援或失敗（Brave、Firefox、部分電腦版）就自動改用錄音＋AI 辨識（DX /api/transcribe，Gemini），做法同待辦事項卡。
 * 兩者都不能用才不顯示按鈕。只管語音→輸入框，不管搜尋本身（模糊比對見 fuzzy-search.v1.js）。
 *
 * 用法：
 *   const v = CLCVoice.attach({
 *     button: el, input: el,                 // 按一下開始、再按一下停止；結果寫進 input 並觸發 input 事件
 *     kind: 'command',                    // 可省略：保留指令字句；預設 search
 *     lang: 'zh-TW',                         // 可省略
 *     show: btn => { btn.hidden = false; },  // 可省略：支援時怎麼顯示按鈕（tailwind 可用 classList.remove('hidden')）
 *     onState: (active, message, error) => {},// 可省略：開始／結束／錯誤時通知（error＝'denied'|'no-speech'|'failed'）
 *     messages: { listening, recording, thinking, denied, noSpeech, failed } // 可省略：提示文字
 *     transcribeUrl: '...',                  // 可省略：AI 備援網址，預設 DX 的 /api/transcribe
 *   });                                      // → null（不支援）或 { toggle, stop, cancel, active }
 */
(function (root) {
  'use strict';
  var Rec = root.SpeechRecognition || root.webkitSpeechRecognition;
  var CanRecord = !!(root.navigator && navigator.mediaDevices && navigator.mediaDevices.getUserMedia && root.MediaRecorder);
  var BROKEN = 'clc_speech_broken';   // 內建辨識失敗過（例如 Brave 的 network）就記在本機，之後直接用 AI
  var DEF = { listening: '聆聽中…', recording: 'AI 錄音中…說完再按一次麥克風', thinking: 'AI 辨識中…', denied: '請允許瀏覽器使用麥克風，或直接輸入。', noSpeech: '沒有聽到聲音，請再按一次麥克風。', failed: '語音輸入暫時無法使用，請直接輸入。' };
  function speechOk() { if (!Rec) return false; try { return localStorage.getItem(BROKEN) !== '1'; } catch (_) { return true; } }
  function markBroken() { try { localStorage.setItem(BROKEN, '1'); } catch (_) {} }

  function attach(o) {
    if ((!Rec && !CanRecord) || !o || !o.button || !o.input) return null;
    var msg = Object.assign({}, DEF, o.messages || {});
    var state = o.onState || function () {};
    var url = o.transcribeUrl || (location.hostname === 'clc-dx04.pages.dev' ? '/api/transcribe' : 'https://clc-dx04.pages.dev/api/transcribe');
    var cur = null, rec = null, busy = false, pending = false, epoch = 0, stream = null, timer = null, request = null;
    (o.show || function (b) { b.hidden = false; })(o.button);

    function setState(active, message, error) {
      o.button.setAttribute('aria-pressed', String(active));
      state(active, message || '', error || '');
    }
    function put(text) {
      text = String(text || '').replace(/[。，,.！!？?\s]+$/u, '').trim(); if (!text) return;
      o.input.value = text; o.input.dispatchEvent(new Event('input', { bubbles: true }));
    }
    function start() {
      var run = ++epoch;
      if (!speechOk()) return startAi(run);
      try {
        var r = new Rec(), fallback = false;
        r.lang = o.lang || 'zh-TW'; r.interimResults = true; r.maxAlternatives = 1;
        r.onresult = function (e) {
          if (cur !== r) return;
          put(Array.from(e.results, function (x) { return x[0].transcript; }).join(''));
        };
        r.onerror = function (e) {
          if (cur !== r) return;
          if (e.error === 'aborted') return;
          if (e.error === 'no-speech') { cur = null; return setState(false, msg.noSpeech, 'no-speech'); }
          if (e.error === 'not-allowed' || e.error === 'audio-capture') { cur = null; return setState(false, msg.denied, 'denied'); }
          fallback = CanRecord; markBroken();   // network、service-not-allowed 等：這台用不了內建辨識
          if (!fallback) { cur = null; setState(false, msg.failed, 'failed'); }
        };
        r.onend = function () { if (cur !== r) return; cur = null; if (fallback) return startAi(run); setState(false); };
        cur = r;
        r.start();
        setState(true, msg.listening);
      } catch (_) { cur = null; markBroken(); if (CanRecord) startAi(run); else setState(false, msg.failed, 'failed'); }
    }
    function releaseStream() { if (stream) { stream.getTracks().forEach(function (t) { t.stop(); }); stream = null; } }
    function startAi(run) {
      if (run !== epoch) return;
      if (!CanRecord) return setState(false, msg.failed, 'failed');
      pending = true; setState(true, msg.recording);
      navigator.mediaDevices.getUserMedia({ audio: true }).then(function (s) {
        if (run !== epoch) { s.getTracks().forEach(function (t) { t.stop(); }); return; }
        pending = false; stream = s;
        var mime = ['audio/webm;codecs=opus', 'audio/webm', 'audio/mp4', 'audio/ogg;codecs=opus'].filter(function (m) { return MediaRecorder.isTypeSupported && MediaRecorder.isTypeSupported(m); })[0] || '';
        var chunks = [], recording;
        try { recording = mime ? new MediaRecorder(s, { mimeType: mime }) : new MediaRecorder(s); rec = recording; }
        catch (_) { releaseStream(); return setState(false, msg.failed, 'failed'); }
        recording.ondataavailable = function (e) { if (run === epoch && e.data && e.data.size) chunks.push(e.data); };
        recording.onstop = function () {
          if (run !== epoch) return;
          clearTimeout(timer); releaseStream();
          var type = recording.mimeType || mime || 'audio/webm', blob = new Blob(chunks, { type: type }); rec = null;
          if (blob.size < 800) return setState(false, msg.noSpeech, 'no-speech');
          busy = true; setState(true, msg.thinking);
          var fr = new FileReader();
          fr.onloadend = function () {
            if (run !== epoch) return;
            var b64 = String(fr.result || ''); b64 = b64.slice(b64.indexOf(',') + 1);
            request = new AbortController();
            fetch(url, { method: 'POST', headers: { 'content-type': 'application/json' }, signal: request.signal, body: JSON.stringify({ audio: b64, mimeType: type, kind: o.kind || 'search' }) })
              .then(function (r) { return r.json(); })
              .then(function (d) { if (run !== epoch) return; request = null; busy = false; if (!d.ok) return setState(false, msg.failed, 'failed'); if (!String(d.text || '').trim()) return setState(false, msg.noSpeech, 'no-speech'); put(d.text); setState(false); })
              .catch(function () { if (run !== epoch) return; request = null; busy = false; setState(false, msg.failed, 'failed'); });
          };
          fr.readAsDataURL(blob);
        };
        try { recording.start(); } catch (_) { rec = null; releaseStream(); return setState(false, msg.failed, 'failed'); }
        setState(true, msg.recording);
        timer = setTimeout(function () { if (run === epoch && rec === recording && recording.state === 'recording') recording.stop(); }, 10000);
      }).catch(function () { if (run !== epoch) return; pending = false; releaseStream(); setState(false, msg.denied, 'denied'); });
    }
    function stop() { if (cur) cur.stop(); else if (rec && rec.state === 'recording') rec.stop(); else if (pending) cancel(); }
    function cancel() {
      if (!(cur || rec || pending || busy)) return;
      ++epoch; clearTimeout(timer);
      if (cur) { var a = cur; cur = null; try { a.abort(); } catch (_) {} }
      if (rec) { var old = rec; rec = null; try { if (old.state !== 'inactive') old.stop(); } catch (_) {} }
      releaseStream(); if (request) { request.abort(); request = null; }
      pending = busy = false; setState(false);
    }
    function toggle() { if (busy) return; if (cur || rec || pending) stop(); else start(); }
    o.button.addEventListener('click', toggle);
    return { toggle: toggle, stop: stop, cancel: cancel, active: function () { return !!(cur || rec || pending || busy); } };
  }

  root.CLCVoice = { supported: function () { return !!(Rec || CanRecord); }, attach: attach };
})(typeof window !== 'undefined' ? window : this);
