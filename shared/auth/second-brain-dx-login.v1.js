// DX Header launcher. Only the existing DX Firebase session is used.
(function(){
 'use strict';
 const frame=document.getElementById('appFrame'),msg=document.getElementById('appMessage');
 const path=new URLSearchParams(location.search).get('secondBrain');
 if(!['/','/management','/architecture'].includes(path))return;
 const remote='https://second-brain-portal.darren710404.workers.dev';
 document.title='Second Brain | CLC DX04';
 // DX mounted inside LF keeps LF's own identity, cookie and PWA boundary.
 if(window.CLCPath?.mount&&location.origin==='https://linfamily.pages.dev'){
  frame.src='/open.html?'+new URLSearchParams({u:remote+path,n:'Second Brain',layout:'app'});
  frame.dataset.src=frame.src;frame.classList.remove('hidden');msg.hidden=true;return;
 }
 const base='/api/second-brain',auth=window.auth;
 const reasons={AUTH_EMAIL:'Google 帳號不在核准名單',AUTH_CONFIG:'Worker 核准名單未設定',AUTH_KEYS:'Worker 無法取得公開金鑰',AUTH_TOKEN_INVALID:'登入憑證未通過驗證',AUTH_TOKEN_MISSING:'Worker 未收到登入憑證',TOKEN_TOO_LARGE:'登入憑證超過 Cookie 大小限制',PORTAL_ACCESS_REDIRECT:'Worker 仍被舊 Access 攔截',PORTAL_SESSION_INVALID:'Worker 登入端點回應異常',PORTAL_UNAVAILABLE:'Worker 暫時無法連線',RELAY_UNAVAILABLE:'DX 登入轉送服務無法使用'};
 let generation=0,queue=Promise.resolve(),lastToken='',loaded=false,stopped=false;
 function hide(s){loaded=false;lastToken='';frame.classList.add('hidden');frame.src='about:blank';msg.hidden=false;msg.textContent=s}
 async function session(body){
  let r;try{r=await fetch(base+'/session',{method:'POST',credentials:'same-origin',cache:'no-store',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)})}catch(_){throw Error('RELAY_UNAVAILABLE')}
  let v;try{v=await r.json()}catch(_){throw Error('RELAY_UNAVAILABLE')}
  if(!r.ok||v?.ok!==true)throw Error(reasons[v?.diagnostic]?v.diagnostic:'RELAY_UNAVAILABLE');
 }
 function sync(user){
  const g=++generation;
  if(!user)hide('請先回 DX 首頁，使用原本的 Google 帳號登入。');
  queue=queue.catch(()=>{}).then(async()=>{
   if(g!==generation||stopped)return;
   if(!user){await session({logout:true}).catch(()=>{});return}
   try{
    const t=await user.getIdToken();if(g!==generation||stopped)return;
    if(t!==lastToken||!loaded){await session({token:t});if(g!==generation||stopped){await session({logout:true}).catch(()=>{});return}lastToken=t}
    if(!loaded){loaded=true;frame.src=base+path;frame.dataset.src=frame.src;frame.classList.remove('hidden');msg.hidden=true}
   }catch(e){if(g===generation&&!stopped){hide('Second Brain 無法取得授權：'+(reasons[e.message]||'無法取得 Firebase 登入憑證')+'（'+(reasons[e.message]?e.message:'DX_AUTH')+'）。');await session({logout:true}).catch(()=>{})}}
  });
 }
 if(!auth||auth.app?.options?.projectId!=='clc-dx04'){hide('DX 登入尚未初始化，請返回首頁。');return}
 msg.textContent='正在確認 DX Google 登入…';
 auth.onIdTokenChanged(sync,()=>hide('無法讀取 DX 登入狀態。'));
 setInterval(()=>{if(!stopped&&auth.currentUser)sync(auth.currentUser)},300000);
 document.addEventListener('visibilitychange',()=>{if(!document.hidden&&!stopped)sync(auth.currentUser)});
 window.addEventListener('clc-entry-logout',()=>sync(null));
 window.addEventListener('pagehide',e=>{if(!e.persisted){stopped=true;generation++}});
})();
