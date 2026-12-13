'use strict';
// Public Firebase configuration, taken from each existing site's SDK config.
// No service account key, private API secret, or user token is stored here.
const projects=Object.freeze({"dx":{"project":"clc-dx04","apiKey":"AIzaSyDbLv-XgOD7Q3J_wl81eXOuK9rqNAdzxM8"},"lf":{"project":"linfamily-31cb6","apiKey":"AIzaSyBPcURIjgwtEVi_nTaZT569e_nwJb4IsUs"},"ya":{"project":"clc-ya-portal","apiKey":"AIzaSyDAEOzDZQ4afNc4dWl2XuF9a-1x9Z1LeUA"},"sr":{"project":"clc-sr-portal","apiKey":"AIzaSyDq4QVCPxV9RHC0ciWSJgrZ9QnOsKK4B9w"}});
const bootstrap=new Set(["darren710404@gmail.com","darren.lin@twclc.org"]);
const jwksUrl='https://www.googleapis.com/service_accounts/v1/jwk/securetoken@system.gserviceaccount.com';
function bytes(s){
 if(typeof s!=='string'||!s||!/^[A-Za-z0-9_-]+$/.test(s)||s.length%4===1)throw new Error('Invalid JWT encoding');
 return Uint8Array.from(atob(s.replace(/-/g,'+').replace(/_/g,'/')+'='.repeat((4-s.length%4)%4)),c=>c.charCodeAt(0));
}
function parse(s){return JSON.parse(new TextDecoder().decode(bytes(s)));}
function createFirebaseAccess({fetcher=fetch,now=()=>Date.now(),cryptoApi=crypto,config=projects,superusers=bootstrap}={}) {
 let keys=null,expires=0,loadedAt=0,pending=null;
 async function getKeys(kid) {
  const t=now();if(keys&&expires>t&&(keys.some(k=>k.kid===kid)||t-loadedAt<30000))return keys;
  if(!pending)pending=(async()=>{
   const response=await fetcher(jwksUrl,{signal:AbortSignal.timeout(10000)});
   if(!response.ok)throw new Error('Identity keys unavailable');
   const json=await response.json();if(!Array.isArray(json.keys))throw new Error('Identity keys unavailable');
   keys=json.keys;loadedAt=now();const age=Number((response.headers.get('cache-control')||'').match(/max-age=(\d+)/i)?.[1]||300);
   expires=loadedAt+Math.min(3600,Math.max(0,age))*1000;return keys;
  })().finally(()=>{pending=null;});
  return pending;
 }
 async function firestore(project,path,token) {
  const res=await fetcher('https://firestore.googleapis.com/v1/projects/'+project+'/databases/(default)/documents/'+path,{headers:token?{Authorization:'Bearer '+token}:{},signal:AbortSignal.timeout(10000)});
  if(res.status===404)return null;
  if(!res.ok)throw new Error('Catalog or role unavailable');
  return (await res.json()).fields||{};
 }
 async function authenticate(site,token) {
  const cfg=config[site];if(!cfg||typeof token!=='string'||token.length>16000)return null;
  let h,c,parts;try{parts=token.split('.');if(parts.length!==3)return null;h=parse(parts[0]);c=parse(parts[1]);}catch(_){return null;}
  const t=Math.floor(now()/1000);
  if(h.alg!=='RS256'||typeof h.kid!=='string'||!h.kid||h.kid.length>200||c.aud!==cfg.project||c.iss!=='https://securetoken.google.com/'+cfg.project||!Number.isSafeInteger(c.exp)||c.exp<=t||!Number.isSafeInteger(c.iat)||c.iat>t+30||!Number.isSafeInteger(c.auth_time)||c.auth_time>t+30||c.auth_time>c.iat+30||typeof c.sub!=='string'||!c.sub||c.sub.length>128||c.email_verified!==true||typeof c.email!=='string'||!c.email||c.email.length>320||c.firebase?.sign_in_provider==='anonymous')return null;
  const jwk=(await getKeys(h.kid)).find(k=>k.kid===h.kid&&k.kty==='RSA');
  if(!jwk)return null;
  let valid=false;try{const k=await cryptoApi.subtle.importKey('jwk',jwk,{name:'RSASSA-PKCS1-v1_5',hash:'SHA-256'},false,['verify']);valid=await cryptoApi.subtle.verify('RSASSA-PKCS1-v1_5',k,bytes(parts[2]),new TextEncoder().encode(parts[0]+'.'+parts[1]));}catch(_){return null;}
  if(!valid)return null;
  // Native Firebase account lookup additionally checks the account's current state and revocation boundary.
  const lookup=await fetcher('https://identitytoolkit.googleapis.com/v1/accounts:lookup?key='+encodeURIComponent(cfg.apiKey),{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({idToken:token}),signal:AbortSignal.timeout(10000)});
  if(!lookup.ok)return null;
  const users=(await lookup.json()).users;
  const u=Array.isArray(users)&&users.length===1?users[0]:null;
  const email=c.email.toLowerCase(),since=Number(u?.validSince);
  if(!u||u.localId!==c.sub||String(u.email||'').toLowerCase()!==email||u.emailVerified!==true||u.disabled===true||!Number.isFinite(since)||since<0||c.auth_time<since)return null;
  let role=null;
  if(superusers.has(email)||(superusers===bootstrap&&(site==='lf'||site==='dx')&&email==='henrylin710404@gmail.com'))role='superuser';
  else if(site!=='dx'){
   const d=await firestore(cfg.project,'admin_users/'+encodeURIComponent(email),token);
   if(d&&d.active?.booleanValue===true&&(!d.email?.stringValue||d.email.stringValue.toLowerCase()===email)){
    const revoked=d.forceLogoutAt?.timestampValue;const cutoff=revoked?Date.parse(revoked):Number(d.forceLogoutAt?.integerValue||0);
    if(Number.isFinite(cutoff)&&cutoff>0&&c.auth_time*1000<cutoff)return null;
    role=d.role?.stringValue||null;
   }
  }
  return {site,uid:c.sub,emailVerified:true,role};
 }
 async function readCatalog(){
  const d=await firestore(config.dx.project,'dx04_settings/apps');
  // A missing document may mean the built-in defaults; never invent an authoritative source.
  if(!d)return [];
  if(!d.items?.arrayValue)throw new Error('Source catalog invalid');
  return (d.items.arrayValue.values||[]).map(v=>{
   const f=v.mapValue?.fields||{};return {id:f.id?.stringValue,name:f.name?.stringValue,url:f.url?.stringValue,menu:f.menu?.arrayValue?.values||[]};
  });
 }
 return {authenticate,readCatalog};
}
module.exports={createFirebaseAccess};
