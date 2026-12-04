/* Shared app cabinet: site adapters own persistence and authorization. */
(function(root){
  'use strict';
  const contains=(items,id)=>items.some(a=>a && a.id===id);
  const home=items=>items.filter(a=>a.homeVisible!==false);
  const setHome=(items,id,visible)=>items.map(a=>a.id===id?{...a,homeVisible:!!visible}:a);
  const matches=(a,q)=>!q||[a.name,a.url].some(v=>String(v||'').toLowerCase().includes(String(q).trim().toLowerCase()));
  // Both sites use the same add button and row menu. Site adapters own authorization and persistence.
  function addButton(onDesk,onAdd) {
    const b=document.createElement('button');
    b.type='button'; b.textContent=onDesk?'已在主畫面':'＋ 加到主畫面'; b.disabled=!!onDesk;
    if(!onDesk)b.addEventListener('click',async()=>{
      if(b.disabled)return;
      b.disabled=true;
      try{await onAdd();}finally{if(b.isConnected)b.disabled=false;}
    });
    return b;
  }
  let closeCurrent=null;
  function closeMenu(){if(closeCurrent)closeCurrent();}
  function bindRowMenu(row,actions) {
    let timer=0,longAt=0,down=null;
    function open(x,y) {
      closeMenu();
      const list=actions(); if(!list.length)return;
      const m=document.createElement('div');m.className='dk-menu clc-cabinet-menu';m.setAttribute('role','menu');
      function close(){m.remove();document.removeEventListener('pointerdown',outside,true);document.removeEventListener('keydown',key,true);if(closeCurrent===close)closeCurrent=null;}
      function outside(e){if(!m.contains(e.target))close();}
      function key(e){if(e.key==='Escape')close();}
      for(const action of list){
        const b=document.createElement('button');b.type='button';b.setAttribute('role','menuitem');b.textContent=action.label;
        if(action.danger)b.className='dk-danger';
        b.addEventListener('click',()=>{close();action.run();});m.append(b);
      }
      document.body.append(m);
      const c=row.getBoundingClientRect(),g=8,w=m.offsetWidth,h=m.offsetHeight;
      const top=c.bottom+g+h<=innerHeight-g?c.bottom+g:c.top-g-h>=g?c.top-g-h:y;
      if(top<c.top)m.style.transformOrigin='bottom left';
      m.style.left=Math.max(g,Math.min(c.left,innerWidth-w-g))+'px';
      m.style.top=Math.max(g,Math.min(top,innerHeight-h-g))+'px';
      closeCurrent=close;
      document.addEventListener('pointerdown',outside,true);
      document.addEventListener('keydown',key,true);
    }
    row.addEventListener('contextmenu',e=>{e.preventDefault();open(e.clientX,e.clientY);});
    row.addEventListener('pointerdown',e=>{
      if(e.pointerType==='mouse'||e.target.closest('button,input,label'))return;
      clearTimeout(timer);down={x:e.clientX,y:e.clientY};
      timer=setTimeout(()=>{if(!row.isConnected||!down)return;longAt=Date.now();open(down.x,down.y);},500);
    });
    function cancel(){clearTimeout(timer);down=null;}
    row.addEventListener('pointermove',e=>{if(down&&Math.hypot(e.clientX-down.x,e.clientY-down.y)>8)cancel();});
    row.addEventListener('pointerup',cancel);row.addEventListener('pointercancel',cancel);
    row.addEventListener('click',e=>{if(Date.now()-longAt<800){e.preventDefault();e.stopPropagation();}},true);
  }
  function confirmDelete(message){
    const dlg=document.createElement('dialog');dlg.className='dk-confirm';dlg.setAttribute('aria-label','刪除確認');
    dlg.innerHTML='<form method="dialog"><h2>刪除確認</h2><p></p><div class="dk-actions"><button value="no" autofocus>取消</button><button value="yes" class="dk-danger">刪除</button></div></form>';
    dlg.querySelector('p').textContent=message;document.body.append(dlg);
    return new Promise(resolve=>{dlg.addEventListener('close',()=>{resolve(dlg.returnValue==='yes');dlg.remove();},{once:true});try{dlg.showModal();}catch(_){dlg.remove();resolve(false);}});
  }
  const api={contains,home,setHome,matches,addButton,bindRowMenu,closeMenu,confirmDelete};
  if(typeof module==='object'&&module.exports)module.exports=api;
  else root.clcAppCabinet=api;
})(typeof window==='object'?window:globalThis);
