// Open/closed switch for the countdown event site. Only a DX Superuser may change it.
import firebaseAccess from '../../shared/platform/firebase-access.v1.cjs';
const KEY='events/countdown/2027/site-v1.json';
const ORIGIN='https://clc-dx04.pages.dev';
// Assets the closed page itself needs. Everything else (pages, roster data, images) is withheld.
const access=firebaseAccess.createFirebaseAccess();
const KEEP=/\/(?:styles\.css|theme\.js|icon\.png)$/;
const json=(status,data)=>new Response(JSON.stringify(data),{status,headers:{'Content-Type':'application/json; charset=utf-8','Cache-Control':'no-store','X-Content-Type-Options':'nosniff'}});

export async function isClosed(env){
  if(!env.DUMP_BUCKET)return false; // storage not configured (local/preview)
  try{const obj=await env.DUMP_BUCKET.get(KEY);return obj?(await obj.json()).closed!==false:true;} // never set: closed (the event is over)
  catch(_){return true;} // state unknown: do not expose the roster
}
export async function handleCountdownSite(request,env,auth=access){
  if(!env.DUMP_BUCKET)return json(503,{error:'storage-unavailable'});
  if(request.method!=='GET'&&request.method!=='POST')return json(405,{error:'method-not-allowed'});
  const token=(request.headers.get('Authorization')||'').match(/^Bearer (.+)$/)?.[1];
  const superuser=async()=>Boolean(token)&&(await auth.authenticate('dx',token))?.role==='superuser';
  if(request.method==='GET'){
    let allowed=false;try{allowed=await superuser();}catch(_){}
    return json(200,{closed:await isClosed(env),superuser:allowed});
  }
  if(new URL(request.url).origin!==ORIGIN||request.headers.get('Origin')!==ORIGIN||!request.headers.get('Content-Type')?.startsWith('application/json'))return json(403,{error:'origin-not-allowed'});
  let allowed;try{allowed=await superuser();}catch(_){return json(503,{error:'identity-unavailable'});}
  if(!allowed)return json(403,{error:'superuser-required'});
  let closed;try{closed=JSON.parse((await request.text()).slice(0,100)).closed;}catch(_){}
  if(typeof closed!=='boolean')return json(400,{error:'invalid-request'});
  try{await env.DUMP_BUCKET.put(KEY,JSON.stringify({closed,updatedAt:new Date().toISOString()}),{httpMetadata:{contentType:'application/json'}});}
  catch(_){return json(503,{error:'storage-unavailable'});}
  return json(200,{closed});
}
const CLOSED_PAGE=`<!doctype html><html lang="zh-Hant"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover"><meta name="robots" content="noindex,nofollow"><meta name="clc-public-event" content="countdown"><meta name="theme-color" content="#a31621"><title>跨年禱告會｜已關閉</title><link rel="icon" type="image/png" href="/events/countdown/icon.png"><link rel="stylesheet" href="/events/countdown/styles.css?v=20270101-1"></head><body data-site-closed><header class="topbar"><div class="brand"><span>CLC</span><span class="brand-divider"></span><strong>跨年禱告會</strong></div><div class="header-actions"><button id="themeToggle" type="button"></button></div></header><main class="closed-note"><h1>站台已關閉</h1><p>謝謝你的參與，新年快樂！</p></main><script defer src="/events/countdown/theme.js?v=20270101-1"></script></body></html>`;
export async function closedResponse(request,env,path,doc){
  if(KEEP.test(path)||!(await isClosed(env)))return null;
  const headers={'Cache-Control':'no-store, max-age=0','X-CLC-Public-Event':'countdown','Content-Type':doc?'text/html; charset=utf-8':'text/plain; charset=utf-8'};
  return new Response(request.method==='HEAD'?null:doc?CLOSED_PAGE:'closed',{status:doc?200:404,headers});
}
