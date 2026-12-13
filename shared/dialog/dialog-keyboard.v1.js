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
    if(d?.matches('#lfAppDialog,#appDialog')) { if(cur){reset(cur);cur=null;} return; }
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

/* App editor: lock the underlying desktop; fit the actual visible viewport.
 * Scoped to LF/DX App edit/add dialogs, not other shared popups. */
(function(){
  'use strict';
  if(window.__clcAppEditorViewport)return;
  window.__clcAppEditorViewport=true;
  const SELECTOR='#lfAppDialog,#appDialog', GAP=8, vv=window.visualViewport;
  let current=null, saved=null, baseline=0, frame=0, touch=null;
  const props=['position','top','bottom','left','right','margin','max-height','box-sizing','overflow-y','overscroll-behavior'];
  const editor=()=>Array.from(document.querySelectorAll(SELECTOR)).find(d=>d.open)||null;
  const set=(d,k,v)=>d.style.setProperty(k,v,'important');
  function restore(){
    if(!current||!saved)return;
    for(const [k,v,p] of saved){if(v)current.style.setProperty(k,v,p);else current.style.removeProperty(k);}
    saved=null;
  }
  function sync(){
    const d=editor();
    if(d!==current){
      restore();current=d;
      if(!d){document.documentElement.classList.remove('clc-app-editor-open');baseline=0;return;}
      document.documentElement.classList.add('clc-app-editor-open');
      baseline=Math.max(window.innerHeight,vv?.height||0);
    }
    if(!d)return;
    const height=vv?.height||window.innerHeight, top=vv?.offsetTop||0;
    const f=document.activeElement;
    const editing=!!(f&&d.contains(f)&&f.matches('input:not([readonly]):not([type=button]):not([type=submit]),textarea:not([readonly]),[contenteditable=true]'));
    if(!editing&&!saved)baseline=Math.max(height,window.innerHeight);
    const shrunk=Math.max(baseline,window.innerHeight)-height>100;
    const r=d.getBoundingClientRect();
    const clipped=r.top<top-1||r.bottom>top+height+1;
    if(!(editing&&(shrunk||clipped))){restore();return;}
    if(!saved)saved=props.map(k=>[k,d.style.getPropertyValue(k),d.style.getPropertyPriority(k)]);
    set(d,'position','fixed');set(d,'bottom','auto');set(d,'left','0');set(d,'right','0');
    set(d,'margin','0 auto');set(d,'box-sizing','border-box');
    set(d,'max-height',Math.max(1,height-GAP*2)+'px');
    set(d,'overflow-y','auto');set(d,'overscroll-behavior','contain');
    set(d,'top',(top+Math.max(GAP,(height-d.offsetHeight)/2))+'px');
    // Scroll only the dialog, never scrollIntoView() on the background page.
    if(editing){
      const dr=d.getBoundingClientRect(), fr=f.getBoundingClientRect();
      const footer=d.querySelector('.lf-actions');
      const bottom=Math.min(dr.bottom-GAP,footer?footer.getBoundingClientRect().top-GAP:Infinity);
      if(fr.top<dr.top+GAP)d.scrollTop+=fr.top-dr.top-GAP;
      else if(fr.bottom>bottom)d.scrollTop+=fr.bottom-bottom;
    }
  }
  const later=()=>{if(frame)cancelAnimationFrame(frame);frame=requestAnimationFrame(()=>{frame=0;sync();});};
  const style=document.createElement('style');
  style.textContent='html.clc-app-editor-open,html.clc-app-editor-open body{overflow:hidden!important;overscroll-behavior:none!important}html.clc-app-editor-open main>section,html.clc-app-editor-open #dx-main{overscroll-behavior:none!important}html.clc-app-editor-open main>section:not(:has(dialog[open])){overflow-y:hidden!important}#lfAppDialog[open],#appDialog[open]{max-height:calc(100dvh - 16px);overflow-y:auto;overscroll-behavior:contain;touch-action:pan-y}';
  (document.head||document.documentElement).append(style);
  function inside(e,d,x,y){const r=d.getBoundingClientRect();return d.contains(e.target)&&x>=r.left&&x<=r.right&&y>=r.top&&y<=r.bottom;}
  // Some page-level wheel/touch listeners continue scrolling even under native dialog.
  // Block outside gestures; inside the modal preserve its own native scrolling.
  window.addEventListener('wheel',e=>{const d=editor();if(!d)return;if(!inside(e,d,e.clientX,e.clientY)){e.preventDefault();e.stopImmediatePropagation();}}, {capture:true,passive:false});
  window.addEventListener('touchstart',e=>{const d=editor(),t=e.touches[0];touch=d&&t?{d,inside:inside(e,d,t.clientX,t.clientY)}:null;},{capture:true,passive:true});
  window.addEventListener('touchmove',e=>{const d=editor();if(d&&(!touch||touch.d!==d||!touch.inside)){e.preventDefault();e.stopImmediatePropagation();}},{capture:true,passive:false});
  function watch(){
    for(const d of document.querySelectorAll(SELECTOR)){
      d.addEventListener('wheel',e=>e.stopPropagation(),{passive:true});
      d.addEventListener('touchmove',e=>e.stopPropagation(),{passive:true});
      d.addEventListener('close',()=>{if(current===d){restore();current=null;baseline=0;document.documentElement.classList.remove('clc-app-editor-open');}later();});
      new MutationObserver(later).observe(d,{attributes:true,attributeFilter:['open']});
    }
    later();
  }
  if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',watch,{once:true});else watch();
  vv?.addEventListener('resize',later);vv?.addEventListener('scroll',later);
  window.addEventListener('resize',later);
  document.addEventListener('focusin',later);document.addEventListener('focusout',later);
})();
