// Second Brain fixed relay, native DX only. Source mirror: LF functions/_lib/second-brain-relay.mjs.
// Cookie scoped to the relay; remote Worker independently verifies every request.
const remote='https://second-brain-portal.darren710404.workers.dev';
const host='https://clc-dx04.pages.dev',prefix='/api/second-brain',cookie='__Secure-sb-dx';
const paths=new Set(['/','/management','/architecture','/api/catalog','/api/document','/api/management','/api/architecture/status']);
const h={'cache-control':'private, no-store','x-content-type-options':'nosniff','referrer-policy':'no-referrer'};
const json=(v,status=200,extra={})=>new Response(JSON.stringify(v),{status,headers:{...h,'content-type':'application/json; charset=utf-8',...extra}});
const clear=cookie+'=; Path='+prefix+'/; Max-Age=0; HttpOnly; Secure; SameSite=Strict';
const tokenOK=t=>typeof t==='string'&&t.length<3800&&/^[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+$/.test(t);
function getCookie(r){return (r.headers.get('cookie')||'').split(';').map(s=>s.trim()).find(s=>s.startsWith(cookie+'='))?.slice(cookie.length+1)||''}
function rewrite(html){
 // Known internal page and API paths only, never external links or arbitrary destinations.
 return html.replace(/(["'])(\/(?:api\/(?:catalog|document|management|architecture\/status)|management|architecture)?)(?=["' ?])/g,(m,q,p)=>q+prefix+p);
}
export async function relay(req,f=fetch){
 const u=new URL(req.url);
 if(u.origin!==host||!u.pathname.startsWith(prefix+'/'))return json({error:'not_found'},404);
 const path=u.pathname.slice(prefix.length);
 if(req.method==='POST'&&(req.headers.get('origin')!==host||!(req.headers.get('content-type')||'').startsWith('application/json')))return json({error:'origin_denied'},403);
 if(path==='/session'){
  if(req.method!=='POST')return json({error:'method'},405);
  let body;try{const raw=await req.text();if(raw.length>5000)return json({error:'too_large'},413);body=JSON.parse(raw)}catch{return json({error:'bad_request'},400)}
  if(body?.logout===true)return json({ok:true},200,{'set-cookie':clear});
  const token=body?.token;if(typeof token==='string'&&token.length>=3800)return json({error:'invalid_token',diagnostic:'TOKEN_TOO_LARGE'},403,{'set-cookie':clear});if(!tokenOK(token))return json({error:'invalid_token',diagnostic:'AUTH_TOKEN_INVALID'},403,{'set-cookie':clear});
  try{const r=await f(remote+'/api/session',{headers:{authorization:'Bearer '+token},redirect:'manual'});if(r.status>=300&&r.status<400)return json({error:'portal_login_unavailable',diagnostic:'PORTAL_ACCESS_REDIRECT'},503,{'set-cookie':clear});let v;try{v=await r.json()}catch{return json({error:'portal_login_unavailable',diagnostic:'PORTAL_SESSION_INVALID'},503,{'set-cookie':clear})}if(!r.ok||v?.ok!==true){const allowed=['AUTH_EMAIL','AUTH_CONFIG','AUTH_KEYS','AUTH_TOKEN_INVALID','AUTH_TOKEN_MISSING'];return json({error:'portal_login_unavailable',diagnostic:allowed.includes(v?.diagnostic)?v.diagnostic:'PORTAL_SESSION_INVALID'},403,{'set-cookie':clear})}return json({ok:true},200,{'set-cookie':cookie+'='+token+'; Path='+prefix+'/; Max-Age=3600; HttpOnly; Secure; SameSite=Strict'})}catch{return json({error:'portal_unavailable',diagnostic:'PORTAL_UNAVAILABLE'},503,{'set-cookie':clear})}
 }
 if(!paths.has(path)||!(req.method==='GET'||(req.method==='POST'&&path==='/api/document')))return json({error:'not_found'},404);
 const token=getCookie(req);if(!tokenOK(token))return json({error:'access_denied'},403);
 const headers={authorization:'Bearer '+token};
 let body;if(req.method==='POST'){headers.origin=remote;headers['content-type']='application/json';body=await req.text();if(new TextEncoder().encode(body).length>1000000)return json({error:'too_large'},413)}
 try{
  const r=await f(remote+path+u.search,{method:req.method,headers,body,redirect:'manual'});
  if(r.status>=300&&r.status<400)return json({error:'portal_access_redirect'},503);
  const ct=r.headers.get('content-type')||'';
  if(r.ok&&!path.startsWith('/api/')&&ct.includes('text/html')){
   const csp=r.headers.get('content-security-policy')||'';
   if(!csp.includes("frame-ancestors 'none'")||!csp.includes("script-src 'nonce-"))return json({error:'unexpected_portal_page'},503);
   return new Response(rewrite(await r.text()),{status:200,headers:{...h,'content-type':'text/html; charset=utf-8','x-frame-options':'SAMEORIGIN','content-security-policy':csp.replace("frame-ancestors 'none'","frame-ancestors 'self'")}});
  }
  if(!ct.includes('application/json'))return json({error:'portal_unavailable'},503);
  return new Response(r.body,{status:r.status,headers:{...h,'content-type':'application/json; charset=utf-8','x-frame-options':'DENY'}});
 }catch{return json({error:'portal_unavailable'},503)}
}
