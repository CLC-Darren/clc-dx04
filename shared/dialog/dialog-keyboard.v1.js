/* 對話框避開螢幕鍵盤（共用：LF、DX…）
 * 手機會自動把對話框推到鍵盤上方，但 Android 平板等不會，卡片下半部被鍵盤蓋住。
 * 做法（同 Android adjustResize／Material 對話框）：鍵盤打開時，把最上層的 <dialog open> 放進「看得到的區域」
 * （visualViewport）並在其中置中；放不下才貼上緣、內部捲動，並把正在輸入的欄位捲進畫面。
 * 鍵盤收起就恢復原本置中。只要載入即可，不用設定。
 */
(function () {
  'use strict';
  const vv = window.visualViewport;
  if (!vv || window.__clcDialogKb) return;
  window.__clcDialogKb = true;
  const GAP = 8;
  let cur = null;

  function reset(d) {
    if (!d) return;
    ['top', 'bottom', 'margin', 'max-height', 'box-sizing'].forEach(p => d.style.removeProperty(p));
  }
  function fit() {
    const open = document.querySelectorAll('dialog[open]');
    const d = open.length ? open[open.length - 1] : null;
    if (cur && cur !== d) { reset(cur); cur = null; }
    const kb = window.innerHeight - vv.height > 120; // 可見區明顯變矮＝鍵盤打開
    if (!d || !kb || getComputedStyle(d).position !== 'fixed') { if (cur) { reset(cur); cur = null; } return; }
    cur = d;
    const h = Math.max(160, vv.height - GAP * 2);
    d.style.setProperty('bottom', 'auto', 'important');
    d.style.setProperty('margin', '0 auto', 'important');
    d.style.setProperty('max-height', h + 'px', 'important');
    d.style.setProperty('box-sizing', 'border-box', 'important');
    const top = Math.max(GAP, (vv.height - d.offsetHeight) / 2); // 鍵盤上方的可見區置中
    d.style.setProperty('top', (vv.offsetTop + top) + 'px', 'important');
    const f = document.activeElement;
    if (f && d.contains(f) && f.scrollIntoView) f.scrollIntoView({ block: 'nearest' });
  }
  let raf = 0;
  const later = () => { cancelAnimationFrame(raf); raf = requestAnimationFrame(fit); };
  vv.addEventListener('resize', later);
  vv.addEventListener('scroll', later);
  document.addEventListener('focusin', () => setTimeout(later, 300));
  document.addEventListener('close', e => { if (e.target === cur) { reset(cur); cur = null; } }, true);
})();
