// Header menu (theme and site switch), styled after the Christmas 2026 account menu.
(() => {
"use strict";
const themeKey='clc-dx04-countdown-theme', api='/api/countdown-site/v1';
const icon=d=>`<svg class="account-menu-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false">${d}</svg>`;
const row=(id,svg,label)=>`<label class="account-switch">${icon(svg)}<span class="account-menu-label">${label}</span><input id="${id}" type="checkbox" role="switch"></label>`;
const menu=document.createElement('details');
menu.className='account-menu';
menu.innerHTML='<summary aria-label="選單"><span aria-hidden="true"></span></summary><div class="account-menu-panel">'
  +row('themeToggle','<path d="M20.9 13.35A9 9 0 0 1 10.65 3.1 9 9 0 1 0 20.9 13.35Z"/>','深色模式')
  +'<button type="button" class="account-auth">'+icon('<path d="M14 4h5a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2h-5M3 12h12m-4-4 4 4-4 4"/>')+'<span class="account-menu-label">管理者登入</span></button>'
  +row('siteClosedSwitch','<circle cx="12" cy="12" r="9"/><path d="M3 12h18M12 3a15 15 0 0 1 0 18 15 15 0 0 1 0-18Z"/>','關閉站台')
  +'<p class="account-menu-status" role="status"></p></div>';
const old=document.getElementById('themeToggle');
if(!old)return;
old.replaceWith(menu);
const auth=menu.querySelector('.account-auth'), authLabel=auth.querySelector('.account-menu-label');
const theme=menu.querySelector('#themeToggle'), site=menu.querySelector('#siteClosedSwitch'), status=menu.querySelector('.account-menu-status');

function setTheme(value,save=false){
  const dark=value==='dark'; document.documentElement.dataset.theme=dark?'dark':'light'; theme.checked=dark;
  if(save){try{localStorage.setItem(themeKey,value);}catch(_){}}
}
let saved='light'; try{saved=localStorage.getItem(themeKey)||'light';}catch(_){}
setTheme(saved);
theme.addEventListener('change',()=>setTheme(theme.checked?'dark':'light',true));

const shownClosed=document.body.hasAttribute('data-site-closed');
let busy=false;
site.checked=shownClosed; site.disabled=true;
const siteRow=site.closest('label'); siteRow.hidden=true; auth.disabled=true;
const config={apiKey:'AIzaSyDbLv-XgOD7Q3J_wl81eXOuK9rqNAdzxM8',authDomain:'clc-dx04.firebaseapp.com',projectId:'clc-dx04',appId:'1:333844280279:web:84e6f122ae00bf010dd192'};
let session=null, user=null;
// Loaded when the menu is first opened, so visitors do not download the sign-in SDK.
function loadAuth(){
  session||=Promise.all(['app','auth'].map(n=>import(`https://www.gstatic.com/firebasejs/12.4.0/firebase-${n}.js`))).then(([app,sdk])=>{
    const instance=sdk.getAuth(app.initializeApp(config,'countdown2027'));
    sdk.onAuthStateChanged(instance,u=>{
      user=u; auth.disabled=false; siteRow.hidden=true;
      authLabel.textContent=u?'登出':'管理者登入';
      if(u)refresh();
    });
    return {sdk,instance};
  }).catch(()=>{session=null;status.textContent='登入功能載入失敗';});
  return session;
}
auth.addEventListener('click',async()=>{
  const s=await loadAuth(); if(!s)return;
  status.textContent='';
  try{
    if(user){await s.sdk.signOut(s.instance);return;}
    const provider=new s.sdk.GoogleAuthProvider(); provider.setCustomParameters({prompt:'select_account'});
    await s.sdk.signInWithPopup(s.instance,provider);
  }catch(_){status.textContent='登入沒有完成，請再試一次';}
});
// The server decides what is served; reload whenever this page no longer matches it.
function apply(closed){ site.checked=closed; if(closed!==shownClosed)location.reload(); }
async function call(options={}){
  const headers={...options.headers};
  if(user)headers.Authorization='Bearer '+await user.getIdToken();
  const r=await fetch(api,{cache:'no-store',...options,headers});
  if(!r.ok)throw new Error(r.status);
  const data=await r.json();
  if(user){siteRow.hidden=!data.superuser;if(!data.superuser)status.textContent='這個帳號沒有 Superuser 權限';}
  return data.closed===true;
}
async function refresh(){
  if(busy)return;
  status.textContent='';
  try{const closed=await call(); if(!busy){site.disabled=false;apply(closed);}}
  catch(_){site.disabled=true;status.textContent='暫時無法讀取站台狀態';}
}
site.addEventListener('change',async()=>{
  const next=site.checked; busy=true; site.disabled=true; status.textContent='儲存中…';
  try{const closed=await call({method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({closed:next})});status.textContent='';apply(closed);}
  catch(_){site.checked=!next;status.textContent='儲存失敗，請再試一次';}
  busy=false; site.disabled=false;
});
refresh(); setInterval(refresh,30000);
document.addEventListener('visibilitychange',()=>{if(!document.hidden)refresh();});
menu.addEventListener('toggle',()=>{if(menu.open){refresh();loadAuth();}});
document.addEventListener('pointerdown',e=>{if(menu.open&&!e.composedPath().includes(menu))menu.open=false;},true);
document.addEventListener('keydown',e=>{if(e.key==='Escape')menu.open=false;});
})();
