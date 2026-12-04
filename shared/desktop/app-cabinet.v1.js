/* Shared app cabinet: site adapters own persistence and authorization. */
(function(root){
  'use strict';
  const contains=(items,id)=>items.some(a=>a && a.id===id);
  const home=items=>items.filter(a=>a.homeVisible!==false);
  const setHome=(items,id,visible)=>items.map(a=>a.id===id?{...a,homeVisible:!!visible}:a);
  const matches=(a,q)=>!q||[a.name,a.url].some(v=>String(v||'').toLowerCase().includes(String(q).trim().toLowerCase()));
  const api={contains,home,setHome,matches};
  if(typeof module==='object'&&module.exports)module.exports=api;
  else root.clcAppCabinet=api;
})(typeof window==='object'?window:globalThis);
