/* Shared app cabinet: site adapters own persistence and authorization. DX 另有「開放站台」下拉（siteButton）。 */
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
  let closeCurrent=null,holdMenu=false; // holdMenu：勾選站台儲存中，App 櫃重畫時不要關掉下拉
  function closeMenu(){if(!holdMenu&&closeCurrent)closeCurrent();}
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
  // 開放站台（2026-12-07）：DX App 櫃每個 App 一顆「站台」下拉，勾 YA、SR 後那幾站的首頁格子自動出現這個 App。
  // 存在 App 的 openSites（例：['ya','sr']），本站固定開放、不存。接收端見 shared/home/home-shared-apps.v1.js。
  const SITES=[{id:'ya',label:'YA'},{id:'sr',label:'SR'}];
  const openSites=a=>Array.isArray(a&&a.openSites)?SITES.map(s=>s.id).filter(id=>a.openSites.includes(id)):[];
  const setSites=(items,id,list)=>items.map(a=>{if(a.id!==id)return a;const n={...a};const v=SITES.map(s=>s.id).filter(x=>list.includes(x));if(v.length)n.openSites=v;else delete n.openSites;return n;});
  function sitesStyle(){
    if(document.getElementById('clcCabSitesCss'))return;
    const st=document.createElement('style');st.id='clcCabSitesCss';
    st.textContent='.clc-cab-sites{flex:none;display:inline-flex;align-items:center;gap:4px;min-height:32px;border:1px solid var(--border,rgba(148,163,184,.55))!important;border-radius:9999px;padding:4px 10px!important;font:inherit;font-size:13px!important;font-weight:700;line-height:1.5;white-space:nowrap;background:transparent!important;color:inherit!important;cursor:pointer}'+
      '.clc-cab-sites::after{content:"";width:6px;height:6px;margin-left:2px;border:solid currentColor;border-width:0 2px 2px 0;transform:translateY(-2px) rotate(45deg);opacity:.7}'+
      '.clc-cab-sites[aria-expanded="true"]::after{transform:translateY(1px) rotate(-135deg)}'+
      '.clc-cab-sites-menu{min-width:200px}.clc-cab-sites-menu h3{margin:4px 12px 6px;font-size:13px;font-weight:700;opacity:.7}'+
      '.clc-cab-sites-menu label{display:flex;align-items:center;gap:10px;min-height:44px;padding:0 12px;border-radius:10px;font-size:14px;font-weight:600;cursor:pointer}'+
      '.clc-cab-sites-menu label:hover{background:var(--btn,rgba(0,0,0,.06))}.clc-cab-sites-menu label.is-fixed{cursor:default;opacity:.6}'+
      '.clc-cab-sites-menu input{width:18px;height:18px;margin:0;accent-color:var(--pine,#007E8A)}'+
      '.clc-cab-sites-menu small{margin-left:auto;font-size:12px;opacity:.7}';
    document.head.append(st);
  }
  function saved(){
    let t=document.getElementById('clcCabSaved');
    if(!t){t=document.createElement('div');t.id='clcCabSaved';t.setAttribute('role','status');t.style.cssText='position:fixed;left:50%;bottom:calc(24px + env(safe-area-inset-bottom));transform:translateX(-50%);z-index:1001;padding:8px 16px;border-radius:9999px;background:rgba(15,23,42,.92);color:#fff;font-size:14px;font-weight:700;pointer-events:none;transition:opacity .2s';document.body.append(t);}
    t.textContent='已儲存';t.style.opacity='1';clearTimeout(saved.t);saved.t=setTimeout(()=>{t.style.opacity='0';},1600);
  }
  function siteButton(app,onSave,home){
    sitesStyle();
    const homeLabel=home||'DX';
    const b=document.createElement('button');
    b.type='button';b.className='clc-cab-sites';b.setAttribute('aria-haspopup','true');b.setAttribute('aria-expanded','false');
    let chosen=openSites(app);
    const paint=()=>{const t=[homeLabel,...SITES.filter(s=>chosen.includes(s.id)).map(s=>s.label)].join('・');b.textContent=t;b.title='開放站台：'+t;b.setAttribute('aria-label','開放站台：'+t);};
    paint();
    b.addEventListener('click',()=>{
      if(b.getAttribute('aria-expanded')==='true'||document.querySelector('.clc-cab-sites-menu')?.dataset.app===String(app.id)){closeMenu();return;}
      closeMenu();
      const m=document.createElement('div');m.className='dk-menu clc-cabinet-menu clc-cab-sites-menu';m.setAttribute('role','group');m.setAttribute('aria-label','開放站台');m.dataset.app=String(app.id);
      m.innerHTML='<h3>開放站台</h3>';
      const fixed=document.createElement('label');fixed.className='is-fixed';fixed.innerHTML='<input type="checkbox" checked disabled><span></span><small>本站</small>';fixed.querySelector('span').textContent=homeLabel;m.append(fixed);
      for(const s of SITES){
        const l=document.createElement('label'),c=document.createElement('input'),t=document.createElement('span');
        c.type='checkbox';c.checked=chosen.includes(s.id);t.textContent=s.label;l.append(c,t);m.append(l);
        c.addEventListener('change',async()=>{
          const prev=chosen;
          chosen=c.checked?[...chosen,s.id]:chosen.filter(x=>x!==s.id);paint();
          c.disabled=true;holdMenu=true;
          try{await onSave(chosen);saved();}catch(_){chosen=prev;c.checked=prev.includes(s.id);paint();}finally{c.disabled=false;holdMenu=true;setTimeout(()=>{holdMenu=false;},3000);}
        });
      }
      document.body.append(m);
      const r=b.getBoundingClientRect(),g=8,w=m.offsetWidth,h=m.offsetHeight;
      m.style.left=Math.max(g,Math.min(r.right-w,innerWidth-w-g))+'px';
      m.style.top=(r.bottom+g+h<=innerHeight-g?r.bottom+g:Math.max(g,r.top-g-h))+'px';
      b.setAttribute('aria-expanded','true');
      function close(){m.remove();b.setAttribute('aria-expanded','false');document.removeEventListener('pointerdown',outside,true);document.removeEventListener('keydown',key,true);if(closeCurrent===close)closeCurrent=null;}
      function outside(e){if(!m.contains(e.target)&&!b.contains(e.target))close();}
      function key(e){if(e.key==='Escape'){close();b.focus();}}
      closeCurrent=close;
      document.addEventListener('pointerdown',outside,true);
      document.addEventListener('keydown',key,true);
      m.querySelector('input:not([disabled])')?.focus();
    });
    return b;
  }
  const api={contains,home,setHome,matches,addButton,bindRowMenu,closeMenu,confirmDelete,SITES,openSites,setSites,siteButton};
  if(typeof module==='object'&&module.exports)module.exports=api;
  else root.clcAppCabinet=api;
})(typeof window==='object'?window:globalThis);
