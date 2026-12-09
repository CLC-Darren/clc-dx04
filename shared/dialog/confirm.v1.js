/* Hymn System 共用對話框：取代瀏覽器內建的 confirm / alert / prompt（那些會跳在畫面最上方、樣式各瀏覽器不同）。
 * 一律是畫面正中間的 modal dialog，外觀與歌譜頁的編輯對話框相同；深淺色模式都適用。
 * 用法（都回傳 Promise）：
 *   if (await CLCDialog.confirm('要刪除嗎？')) …            // 確定＝true、取消／Esc／點外面＝false
 *   await CLCDialog.alert('匯出失敗');                        // 只有「知道了」
 *   const v = await CLCDialog.prompt('Key', '預設值');         // 確定＝字串、取消＝null
 *   選項：{ ok: '刪除', cancel: '先不要', danger: true, title: '標題' }
 */
(function () {
  'use strict';
  if(window.CLCDialog)return;
  // Adapted from Hymn System; nested dialogs must not close the parent.
  const style=document.createElement('style');style.textContent="/* Hymn System 共用對話框（js/hymn-dialog.js）：畫面正中間的 modal，深淺色都適用。\n   歌譜頁的編輯對話框（.hc-dialog）用同一套外觀，兩者看起來一致。 */\n.clc-confirm-dialog{position:fixed;inset:0;margin:auto;height:fit-content;width:min(calc(100% - 24px),420px);max-height:calc(100dvh - 24px);overflow:auto;box-sizing:border-box;padding:18px;border:1px solid #8190a366;border-radius:16px;background:Canvas;color:CanvasText;color-scheme:light dark;box-shadow:0 12px 40px #0004;z-index:10050}\n.dark .clc-confirm-dialog{color-scheme:dark;background:#252832;color:#f5f5f5}\n.clc-confirm-dialog::backdrop{background:#0006}\n.clc-confirm-title{font-size:16px;font-weight:700;margin:0 0 8px}\n.clc-confirm-msg{margin:0;font-size:14px;line-height:1.6;white-space:pre-line;overflow-wrap:anywhere}\n.clc-confirm-input{width:100%;box-sizing:border-box;margin-top:12px;border:1px solid #8190a366;border-radius:8px;padding:10px;background:transparent;color:inherit;font:inherit;font-size:16px}\n.clc-confirm-foot{display:flex;justify-content:flex-end;gap:8px;margin-top:16px}\n.clc-confirm-btn{min-height:44px;padding:8px 16px;border:1px solid #8190a366;border-radius:8px;background:transparent;color:inherit;font:inherit;font-size:14px;cursor:pointer}\n.clc-confirm-btn:hover{background:#8190a322}\n.clc-confirm-primary{background:#007E8A;border-color:#007E8A;color:#fff;font-weight:700}\n.clc-confirm-primary:hover{background:#006872}\n.clc-confirm-danger{background:#e11d48;border-color:#e11d48}\n.clc-confirm-danger:hover{background:#be123c}\n@media(pointer:coarse){.clc-confirm-btn{min-height:44px}}\n@media print{.clc-confirm-dialog{display:none!important}}\n";document.head.append(style);
  function el(tag, cls, text) { const e = document.createElement(tag); if (cls) e.className = cls; if (text !== undefined) e.textContent = text; return e; }

  function open(build) {
    return new Promise(resolve => {
      const dialog = el('dialog', 'clc-confirm-dialog');
      dialog.dataset.stack='';dialog.setAttribute('role','alertdialog');
      const previous=document.activeElement,parent=previous?.closest?.('dialog[open]');
      let result = build.cancelValue, done = false;
      const finish = value => { if (done) return; done = true; result = value; dialog.close(); };
      const parentClosed=()=>finish(build.cancelValue);
      parent?.addEventListener('close',parentClosed,{once:true});
      dialog.addEventListener('close', () => { parent?.removeEventListener('close',parentClosed);dialog.remove();if(previous?.isConnected)previous.focus({preventScroll:true});resolve(result); });
      dialog.addEventListener('cancel', e => { e.preventDefault(); finish(build.cancelValue); });   // Esc
      // 點對話框外面（半透明背景）＝取消；按下與放開都在外面才算，避免選字拖出去誤關。
      const outside = e => { const r = dialog.getBoundingClientRect(); return e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom; };
      let downOutside = false;
      dialog.addEventListener('pointerdown', e => { downOutside = outside(e); });
      dialog.addEventListener('click', e => { if (downOutside && outside(e)) finish(build.cancelValue); downOutside = false; });
      build.render(dialog, finish);
      document.body.append(dialog);
      const heading=dialog.querySelector('h3');if(heading){heading.id='clc-confirm-title-'+Math.random().toString(36).slice(2);dialog.setAttribute('aria-labelledby',heading.id);}else dialog.setAttribute('aria-label','確認');
      try{dialog.showModal();(dialog.querySelector('button:not(.clc-confirm-primary)') || dialog.querySelector('[data-clc-confirm-focus]') || dialog.querySelector('button'))?.focus();}catch(_){parent?.removeEventListener('close',parentClosed);dialog.remove();resolve(build.cancelValue);}
    });
  }

  function buttons(foot, finish, o, okValue) {
    if (o.cancel !== false) { const c = el('button', 'clc-confirm-btn', o.cancel || '取消'); c.type = 'button'; c.addEventListener('click', () => finish(o.cancelValue)); foot.append(c); }
    const ok = el('button', 'clc-confirm-btn clc-confirm-primary' + (o.danger ? ' clc-confirm-danger' : ''), o.ok || '確定');
    ok.type = 'button'; ok.dataset.clcConfirmFocus = '1'; ok.addEventListener('click', () => finish(okValue())); foot.append(ok);
    return ok;
  }

  const CLCDialog = {
    confirm(message, o) {
      o = Object.assign({}, o, { cancelValue: false });
      return open({ cancelValue: false, render(d, finish) {
        d.append(el('h3', 'clc-confirm-title', o.title || '確認'));
        d.append(el('p', 'clc-confirm-msg', message));
        const foot = el('div', 'clc-confirm-foot'); d.append(foot); buttons(foot, finish, o, () => true);
      } });
    },
    alert(message, o) {
      o = Object.assign({ ok: '知道了', cancel: false }, o, { cancelValue: undefined });
      return open({ cancelValue: undefined, render(d, finish) {
        if (o.title) d.append(el('h3', 'clc-confirm-title', o.title));
        d.append(el('p', 'clc-confirm-msg', message));
        const foot = el('div', 'clc-confirm-foot'); d.append(foot); buttons(foot, finish, o, () => undefined);
      } });
    },
    prompt(message, value, o) {
      o = Object.assign({}, o, { cancelValue: null });
      return open({ cancelValue: null, render(d, finish) {
        if (o.title) d.append(el('h3', 'clc-confirm-title', o.title));
        d.append(el('p', 'clc-confirm-msg', message));
        const input = el('input', 'clc-confirm-input'); input.type = 'text'; input.value = value == null ? '' : String(value); input.setAttribute('aria-label', message);
        if (o.placeholder) input.placeholder = o.placeholder;
        d.append(input);
        const foot = el('div', 'clc-confirm-foot'); d.append(foot);
        const ok = buttons(foot, finish, o, () => input.value);
        input.addEventListener('keydown', e => { if (e.key === 'Enter') { e.preventDefault(); ok.click(); } });
        queueMicrotask(() => { input.focus(); input.select(); });
      } });
    }
  };
  window.CLCDialog = CLCDialog;
})();
