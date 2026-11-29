/*!
 * CLC 共用：語音輸入 v1 — clc-dx04/shared/search/voice-input.v1.js
 * 以 SR Serve 的語音姓名搜尋為底（每次新開一個辨識、舊的結果不會蓋過新的），YA/SR 歌詞頁也用。
 * 瀏覽器內建 Web Speech API；不支援（例如 Firefox）就不顯示按鈕。只管語音→輸入框，不管搜尋本身（模糊比對見 fuzzy-search.v1.js）。
 *
 * 用法：
 *   const v = CLCVoice.attach({
 *     button: el, input: el,                 // 按一下開始、再按一下停止；結果寫進 input 並觸發 input 事件
 *     lang: 'zh-TW',                         // 可省略
 *     show: btn => { btn.hidden = false; },  // 可省略：支援時怎麼顯示按鈕（tailwind 可用 classList.remove('hidden')）
 *     onState: (active, message, error) => {},// 可省略：開始／結束／錯誤時通知（error＝'denied'|'no-speech'|'failed'）
 *     messages: { listening, denied, noSpeech, failed } // 可省略：提示文字
 *   });                                      // → null（不支援）或 { toggle, stop, cancel, active }
 */
(function (root) {
  'use strict';
  var Rec = root.SpeechRecognition || root.webkitSpeechRecognition;
  var DEF = { listening: '聆聽中…', denied: '請允許瀏覽器使用麥克風，或直接輸入。', noSpeech: '沒有聽到聲音，請再按一次麥克風。', failed: '語音輸入暫時無法使用，請直接輸入。' };

  function attach(o) {
    if (!Rec || !o || !o.button || !o.input) return null;
    var msg = Object.assign({}, DEF, o.messages || {});
    var state = o.onState || function () {};
    var cur = null;
    (o.show || function (b) { b.hidden = false; })(o.button);

    function setState(active, message, error) {
      o.button.setAttribute('aria-pressed', String(active));
      state(active, message || '', error || '');
    }
    function start() {
      try {
        var r = new Rec();
        r.lang = o.lang || 'zh-TW'; r.interimResults = true; r.maxAlternatives = 1;
        r.onresult = function (e) {
          if (cur !== r) return;
          var text = Array.from(e.results, function (x) { return x[0].transcript; }).join('').replace(/[。，,.！!？?\s]+$/u, '').trim();
          if (!text) return;
          o.input.value = text;
          o.input.dispatchEvent(new Event('input', { bubbles: true }));
        };
        r.onerror = function (e) {
          if (cur !== r) return;
          cur = null;
          var code = (e.error === 'not-allowed' || e.error === 'service-not-allowed') ? 'denied' : e.error === 'no-speech' ? 'no-speech' : 'failed';
          setState(false, code === 'denied' ? msg.denied : code === 'no-speech' ? msg.noSpeech : msg.failed, code);
        };
        r.onend = function () { if (cur !== r) return; cur = null; setState(false); };
        cur = r;
        r.start();
        setState(true, msg.listening);
      } catch (_) { cur = null; setState(false, msg.failed, 'failed'); }
    }
    function stop() { if (cur) cur.stop(); }
    function cancel() { if (!cur) return; var a = cur; cur = null; a.abort(); setState(false); }
    function toggle() { if (cur) stop(); else start(); }
    o.button.addEventListener('click', toggle);
    return { toggle: toggle, stop: stop, cancel: cancel, active: function () { return !!cur; } };
  }

  root.CLCVoice = { supported: function () { return !!Rec; }, attach: attach };
})(typeof window !== 'undefined' ? window : this);
