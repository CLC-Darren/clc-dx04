/* DX frame gestures: same-origin child content and existing header gesture for cross-origin sites. */
(function(){
 const frame=document.querySelector('iframe'),bar=document.querySelector('header');if(!frame||!bar)return;
 const threshold=85;let active=null,loading=false,child=null,detach=()=>{},savedHidden=bar.hidden;
 const ind=document.createElement('div');ind.setAttribute('aria-hidden','true');ind.textContent='↻';ind.style.cssText='position:fixed;left:50%;top:calc(8px + env(safe-area-inset-top));z-index:2147483600;width:36px;height:36px;margin-left:-18px;border-radius:50%;display:grid;place-items:center;font:700 22px/1 Arial;background:#fff;color:#0f766e;box-shadow:0 2px 10px #0003;opacity:0;transform:translateY(-50px);pointer-events:none';document.body.append(ind);
 function hide(){active=null;ind.style.opacity='0';ind.style.transform='translateY(-50px)'}
 function reload(){if(loading)return;const src=frame.getAttribute('src')||frame.dataset.src;if(!src)return;loading=true;ind.style.opacity='1';ind.style.transform='translateY(12px)';const spin=ind.animate?.([{transform:'translateY(12px) rotate(0)'},{transform:'translateY(12px) rotate(360deg)'}],{duration:600,iterations:Infinity});let timeout;const done=()=>{clearTimeout(timeout);frame.removeEventListener('load',done);spin?.cancel();loading=false;hide()};frame.addEventListener('load',done);timeout=setTimeout(done,8000);try{frame.contentWindow.location.reload()}catch(e){try{frame.contentWindow.location.replace(src)}catch(e){frame.src=src}}}
 const control='button,a,input,select,textarea,label,[contenteditable],[role="button"],[role="menu"],[role="dialog"],dialog,canvas,video,audio,[data-no-frame-refresh]';
 function blocked(doc){return !!(doc.querySelector('dialog[open],.lf-ctx,.lfc-pop,.slot-grid.is-editing,.is-dragging,[data-refresh-disabled="true"]')||String(doc.getSelection?.()||'').trim())}
 function atTop(target,doc){for(let el=target;el&&el!==doc.documentElement;el=el.parentElement){if(el.scrollHeight>el.clientHeight+2&&el.scrollTop>1&&/auto|scroll|overlay/.test(doc.defaultView.getComputedStyle(el).overflowY))return false}return (doc.scrollingElement?.scrollTop||0)<=1}
 function bind(target,doc,header){const start=e=>{if(e.touches.length!==1||loading||blocked(doc)||e.target.closest?.(control)||(!header&&!atTop(e.target,doc)))return;const t=e.touches[0];active={doc,x:t.clientX,y:t.clientY,dy:0,claimed:false}};
 const move=e=>{if(!active||active.doc!==doc)return;if(e.touches.length!==1||blocked(doc)||e.defaultPrevented){hide();return}const t=e.touches[0],dx=t.clientX-active.x,dy=t.clientY-active.y;if(Math.abs(dx)>15&&Math.abs(dx)>Math.abs(dy)||dy< -10){hide();return}if(!active.claimed&&dy>12&&dy>Math.abs(dx)*1.4)active.claimed=true;if(!active.claimed)return;if(!header&&!atTop(e.target,doc)){hide();return}if(e.cancelable)e.preventDefault();active.dy=dy;ind.style.opacity=String(Math.min(1,dy/threshold));ind.style.transform='translateY('+Math.min(38,dy*.55-28)+'px) rotate('+dy*3+'deg)'};
 const end=e=>{if(!active||active.doc!==doc)return;const yes=active.claimed&&active.dy>=threshold&&!blocked(doc);hide();if(yes){if(e.cancelable)e.preventDefault();reload()}};
 target.addEventListener('touchstart',start,{passive:true});target.addEventListener('touchmove',move,{passive:false});target.addEventListener('touchend',end,{passive:false});target.addEventListener('touchcancel',hide,{passive:true});return()=>{target.removeEventListener('touchstart',start);target.removeEventListener('touchmove',move);target.removeEventListener('touchend',end);target.removeEventListener('touchcancel',hide)}}
 bind(bar,document,true);
 function attach(){detach();hide();let doc;try{doc=frame.contentDocument;if(!doc)return;if(!doc.body||doc.location.href==='about:blank')return;if(doc.location.origin!==location.origin)throw Error('cross-origin')}catch(e){return}
 const href=doc.location.href;
 const scripts=[...doc.scripts].map(s=>s.src);
 // Games and apps with their own pull-refresh retain their own rules (including no reload during gameplay).
 const ownsRefresh=scripts.some(s=>/pull-refresh\.js|frame-refresh\.js/.test(s))||/\/games\//.test(doc.location.pathname);
 if(!ownsRefresh)detach=bind(doc,doc,false);
 }
 frame.addEventListener('load',attach);
 if(frame.contentDocument?.readyState==='complete')attach();
})();