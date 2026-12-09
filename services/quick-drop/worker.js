// Quick Drop: dedicated private R2 bucket, one serialized quota coordinator.
const LIMIT=5_000_000_000, MAX=2_000_000_000, PART=8*1024*1024, TTL=30*86400000, UPLOAD_TTL=7*86400000;
// Existing completed records were written with a 7-day expiry; extend them without changing upload reservations.
const expiry=f=>f.expires+(f.done&&f.retentionDays!==30?23*86400000:0);
const alive=(f,now=Date.now())=>f.keep===true||expiry(f)>now;
const used=rows=>rows.reduce((sum,f)=>sum+f.size+(f.thumbSize||0),0);
const THUMB_MAX=64*1024;
const thumbKey=id=>'thumb/'+id;
const SUPER=new Set(['darren710404@gmail.com','darren.lin@twclc.org']);
const origins=new Set(['https://linfamily.pages.dev','https://clc-dx04.pages.dev']);
const json=(v,status=200)=>Response.json(v,{status,headers:{'Cache-Control':'no-store'}});
const fail=(message,status=400)=>json({error:message},status);
// Adapted from the existing Brain Dump verifier; no runtime dependency on Brain Dump.
const projects={lf:'linfamily-31cb6',dx:'clc-dx04'};
let keyCache=null;
const authError=code=>Object.assign(new Error(code),{qdAuth:code});
const decode=s=>Uint8Array.from(atob(s.replace(/-/g,'+').replace(/_/g,'/')+'='.repeat((4-s.length%4)%4)),v=>v.charCodeAt(0));
async function signingKey(kid){
 for(let attempt=0;attempt<2;attempt++){
  if(!keyCache||keyCache.exp<=Date.now()||attempt){
   const r=await fetch('https://www.googleapis.com/service_accounts/v1/jwk/securetoken@system.gserviceaccount.com');
   if(!r.ok)throw Error('Signing keys unavailable');
   const data=await r.json();
   const age=Number(r.headers.get('Cache-Control')?.match(/max-age=(\d+)/)?.[1]||300);
   keyCache={keys:data.keys||[],exp:Date.now()+Math.min(age,3600)*1000};
  }
  const k=keyCache.keys.find(k=>k.kid===kid&&k.kty==='RSA');
  if(k)return crypto.subtle.importKey('jwk',k,{name:'RSASSA-PKCS1-v1_5',hash:'SHA-256'},false,['verify']);
 }
 throw authError('UNKNOWN_SIGNING_KEY');
}
async function identify(req,env){
 const token=req.headers.get('Authorization')?.match(/^Bearer (.+)$/)?.[1];
 const site=req.headers.get('X-Quick-Drop-Site');
 if(!token||!Object.hasOwn(projects,site))return null;
 const project=projects[site], parts=token.split('.');
 if(parts.length!==3||token.length>16000||parts.some(s=>!/^[A-Za-z0-9_-]+$/.test(s)))throw authError('BAD_TOKEN');
 const [h,p,sig]=parts;
 let head,claims;
 try{head=JSON.parse(new TextDecoder().decode(decode(h)));claims=JSON.parse(new TextDecoder().decode(decode(p)));}catch(_){throw authError('BAD_TOKEN');}
 const now=Date.now()/1000;
 if(head.alg!=='RS256'||typeof head.kid!=='string'||claims.aud!==project||claims.iss!=='https://securetoken.google.com/'+project||typeof claims.sub!=='string'||!claims.sub||claims.sub.length>128||!Number.isFinite(claims.exp)||claims.exp<=now||!Number.isFinite(claims.iat)||claims.iat>now||!Number.isFinite(claims.auth_time)||claims.auth_time>now)throw authError('WRONG_TOKEN');
 const key=await signingKey(head.kid);
 if(!await crypto.subtle.verify('RSASSA-PKCS1-v1_5',key,decode(sig),new TextEncoder().encode(h+'.'+p)))throw authError('BAD_SIGNATURE');
 const email=typeof claims.email==='string'?claims.email.toLowerCase():'';
 if(!email||claims.email_verified!==true)throw authError('EMAIL_NOT_VERIFIED');
 // Existing fixed superuser policy. Like Brain Dump, signed ID tokens expire naturally;
 // this verifier does not query Firebase's immediate disabled/revoked-token status.
 if(SUPER.has(email))return {uid:site+':'+claims.sub,write:true};
 if(site==='dx')throw authError('DX_ROLE_DENIED');
 const r=await fetch('https://firestore.googleapis.com/v1/projects/linfamily-31cb6/databases/(default)/documents/admin_users/'+encodeURIComponent(email),{headers:{Authorization:'Bearer '+token}});
 if(!r.ok)throw authError('LF_ROLE_LOOKUP_'+r.status);
 const f=(await r.json()).fields||{}, role=f.role?.stringValue;
 if(f.active?.booleanValue===false||!['admin','user','viewer'].includes(role))throw authError('LF_ROLE_DENIED');
 if(f.forceLogoutAt?.timestampValue&&claims.auth_time*1000<Date.parse(f.forceLogoutAt.timestampValue))throw authError('SESSION_REVOKED');
 return {uid:site+':'+claims.sub,write:role!=='viewer'};
}
export default {async fetch(req,env){
 const origin=req.headers.get('Origin'), url=new URL(req.url);
 const cors={'Access-Control-Allow-Origin':origin||'https://linfamily.pages.dev','Access-Control-Allow-Methods':'GET, POST, PUT, DELETE, OPTIONS','Access-Control-Allow-Headers':'Authorization, Content-Type, X-Quick-Drop-Site','Vary':'Origin','Cache-Control':'no-store'};
 if(origin&&!origins.has(origin))return fail('Origin denied',403);
 if(req.method==='OPTIONS')return new Response(null,{status:204,headers:cors});
 try{
  const ticket=url.pathname.startsWith('/download/')&&req.method==='GET';
  const user=ticket?null:await identify(req,env);
  if(!ticket&&!user)return new Response(JSON.stringify({error:'登入或權限不足'}),{status:401,headers:{...cors,'Content-Type':'application/json'}});
  const headers=new Headers(req.headers);headers.delete('Authorization');headers.delete('X-QD-UID');headers.delete('X-QD-Write');
  if(user){headers.set('X-QD-UID',user.uid);headers.set('X-QD-Write',String(user.write));}
  const result=await env.QUOTA.get(env.QUOTA.idFromName('family')).fetch(new Request(req,{headers}));
  const out=new Response(result.body,result);Object.entries(cors).forEach(([k,v])=>out.headers.set(k,v));return out;
 }catch(e){if(e.qdAuth)return new Response(JSON.stringify({error:'登入驗證未通過（'+e.qdAuth+'）',code:e.qdAuth}),{status:401,headers:{...cors,'Content-Type':'application/json'}});return new Response(JSON.stringify({error:'服務暫時無法使用'}),{status:503,headers:{...cors,'Content-Type':'application/json'}});}
}};
export class QuickDropQuota{
 constructor(ctx,env){this.ctx=ctx;this.env=env;this.tail=Promise.resolve();}
 serialize(fn){const next=this.tail.then(fn,fn);this.tail=next.catch(()=>{});return next;}
 fetch(req){return this.serialize(()=>this.handle(req));}
 alarm(){return this.serialize(async()=>{await this.sweep();await this.ctx.storage.setAlarm(Date.now()+3600000);});}
 async sweep(){
  const rows=await this.ctx.storage.list({prefix:'f:'});
  for(const [k,f] of rows){
   if(alive(f))continue;
   // Never release reserved capacity before bytes are removed.
   if(f.uploadId&&!f.done){try{await this.env.FILES.resumeMultipartUpload(f.id,f.uploadId).abort();}catch(e){if(!/not found|does not exist|10024/i.test(String(e)))continue;}}
   await this.env.FILES.delete(f.id);if(f.thumbSize)await this.env.FILES.delete(thumbKey(f.id));await this.ctx.storage.delete(k);
  }
  for(const [k,m] of await this.ctx.storage.list({prefix:'m:'}))if(!alive(m))await this.ctx.storage.delete(k);
  for(const [k,t] of await this.ctx.storage.list({prefix:'t:'}))if(t.expires<Date.now())await this.ctx.storage.delete(k);
 }
 async handle(req){
  const path=new URL(req.url).pathname.split('/').filter(Boolean), [op,id,n]=path, uid=req.headers.get('X-QD-UID'), write=req.headers.get('X-QD-Write')==='true';
  const store=this.ctx.storage, bucket=this.env.FILES;
  if(op==='download'&&req.method==='GET'){
   const t=await store.get('t:'+id);if(!t||t.expires<Date.now())return fail('連結已過期',404);
   const f=await store.get('f:'+t.id);if(!f?.done||!alive(f))return fail('檔案已過期',404);
   const o=await bucket.get(f.id);if(!o)return fail('檔案不存在',404);
   return new Response(o.body,{headers:{'Content-Type':'application/octet-stream','Content-Length':String(o.size),'Content-Disposition':"attachment; filename*=UTF-8''"+encodeURIComponent(f.name),'X-Content-Type-Options':'nosniff','Cache-Control':'no-store','Referrer-Policy':'no-referrer'}});
  }
  if(!uid)return fail('登入必要',401);
  if(!await store.getAlarm())await store.setAlarm(Date.now()+3600000);
  if(op==='list'&&req.method==='GET'){
   const rows=[...(await store.list({prefix:'f:'})).values()];
   return json({limit:LIMIT,used:used(rows),write,files:rows.filter(f=>f.done&&alive(f)).map(f=>({id:f.id,name:f.name,size:f.size,expires:f.keep?null:expiry(f),keep:!!f.keep,keptAt:f.keptAt||0,thumb:!!f.thumbSize}))});
  }
  if(op==='notes'&&req.method==='GET'){
   const notes=[...(await store.list({prefix:'m:'})).values()].filter(m=>alive(m)).sort((a,b)=>Number(!!b.keep)-Number(!!a.keep)||(a.keep&&b.keep?(b.keptAt||0)-(a.keptAt||0):a.created-b.created)||a.id.localeCompare(b.id)).map(m=>({...m,keep:!!m.keep,expires:m.keep?null:m.expires}));
   return json({write,notes});
  }
  if(op==='notes'&&((req.method==='POST'&&!id)||(req.method==='PUT'&&id&&!n))){
   if(!write)return fail('唯讀權限',403);
   const reader=req.body?.getReader();if(!reader)return fail('缺少留言');
   const chunks=[];let size=0;
   for(;;){const {done,value}=await reader.read();if(done)break;size+=value.byteLength;if(size>100000){await reader.cancel();return fail('留言太長',413);}chunks.push(value);}
   let body;try{body=JSON.parse(await new Blob(chunks).text());}catch(_){return fail('格式錯誤');}
   const text=body?.text;
   if(typeof text!=='string'||!text.trim()||text.length>16000)return fail('留言須為 1–16000 字');
   if(req.method==='PUT'){
    const note=await store.get('m:'+id);if(!note||!alive(note))return fail('留言不存在或已過期',404);
    if(!Number.isSafeInteger(body.expectedRevision)||body.expectedRevision!==(note.revision||0))return fail('留言已在其他裝置修改，請重新開啟編輯',409);
    if(note.text===text)return json({note});
    const updated={...note,text,updatedAt:Date.now(),revision:(note.revision||0)+1};
    await store.put('m:'+id,updated);return json({note:updated});
   }
   const created=Date.now(),id=crypto.randomUUID(),note={id,text,created,expires:created+TTL};
   await store.put('m:'+id,note);return json({note},201);
  }
  if((op==='keep-file'||op==='keep-note')&&req.method==='PUT'&&id){
   if(!write)return fail('唯讀權限',403);
   if(!['0','1'].includes(n))return fail('保留設定錯誤');
   const k=(op==='keep-file'?'f:':'m:')+id, item=await store.get(k);
   if(!item||(op==='keep-file'&&!item.done)||!alive(item))return fail('資料不存在或已過期',404);
   const keep=n==='1';
   if(!!item.keep!==keep){item.keep=keep;if(keep)item.keptAt=Date.now();else{delete item.keptAt;item.expires=Date.now()+TTL;if(op==='keep-file')item.retentionDays=30;}await store.put(k,item);}
   return json({ok:true,keep});
  }
  if(op==='thumb'&&id&&req.method==='GET'){
   const f=await store.get('f:'+id);if(!f?.done||!alive(f)||!f.thumbSize)return fail('縮圖不存在',404);
   const o=await bucket.get(thumbKey(id));if(!o)return fail('縮圖不存在',404);
   return new Response(o.body,{headers:{'Content-Type':'image/webp','Content-Length':String(o.size),'X-Content-Type-Options':'nosniff','Cache-Control':'no-store'}});
  }
  if(op==='thumb'&&id&&req.method==='PUT'){
   if(!write)return fail('唯讀權限',403);
   const f=await store.get('f:'+id);if(!f?.done||!alive(f))return fail('檔案不存在',404);
   if(f.thumbSize)return json({ok:true,thumb:true});
   if(!/\.(jpe?g|png|webp|gif|avif|heic|heif)$/i.test(f.name))return fail('不支援的圖片格式');
   const reader=req.body?.getReader();if(!reader)return fail('缺少縮圖');
   const chunks=[];let size=0;
   for(;;){const {done,value}=await reader.read();if(done)break;size+=value.byteLength;if(size>THUMB_MAX){await reader.cancel();return fail('縮圖超過上限',413);}chunks.push(value);}
   const bytes=new Uint8Array(await new Blob(chunks).arrayBuffer());
   if(size<16||String.fromCharCode(...bytes.slice(0,4))!=='RIFF'||String.fromCharCode(...bytes.slice(8,12))!=='WEBP')return fail('縮圖格式錯誤');
   if(used([...(await store.list({prefix:'f:'})).values()])+size>LIMIT)return fail('容量不足',409);
   await bucket.put(thumbKey(id),bytes,{httpMetadata:{contentType:'image/webp'}});f.thumbSize=size;await store.put('f:'+id,f);
   return json({ok:true,thumb:true});
  }
  if(op==='notes'&&req.method==='DELETE'){
   if(!write)return fail('唯讀權限',403);
   if(!id){let count=0;for(const [k,m] of await store.list({prefix:'m:'})){if(m.keep)continue;await store.delete(k);count++;}return json({ok:true,count});}
   if(!await store.get('m:'+id))return fail('留言不存在',404);
   await store.delete('m:'+id);return json({ok:true});
  }
  if(op==='clear'&&req.method==='DELETE'){
   if(!write)return fail('唯讀權限',403);
   let count=0;
   // Do not interrupt a different device's in-progress upload.
   for(const [k,f] of await store.list({prefix:'f:'})){if(!f.done||f.keep)continue;await bucket.delete(f.id);if(f.thumbSize)await bucket.delete(thumbKey(f.id));await store.delete(k);count++;}
   return json({ok:true,count});
  }
  if(op==='ticket'&&req.method==='POST'){
   const f=await store.get('f:'+id);if(!f?.done||!alive(f))return fail('檔案不存在',404);
   const t=crypto.randomUUID();await store.put('t:'+t,{id,expires:Date.now()+120000});return json({ticket:t});
  }
  if(!write)return fail('唯讀權限',403);
  if(op==='start'&&req.method==='POST'){
   await this.sweep();
   const {name,size}=await req.json();
   if(typeof name!=='string'||!name.trim()||name.length>240||!Number.isSafeInteger(size)||size<1||size>MAX)return fail('單檔上限 2 GB，檔名最多 240 字');
   const rows=[...(await store.list({prefix:'f:'})).values()];
   if(rows.length>=500||used(rows)+size>LIMIT)return fail('容量不足',409);
   const id=crypto.randomUUID(), f={id,name,size,uid,expires:Date.now()+UPLOAD_TTL,parts:[],done:false};
   await store.put('f:'+id,f);
   const up=await bucket.createMultipartUpload(id);f.uploadId=up.uploadId;await store.put('f:'+id,f);return json({id,partSize:PART});
  }
  const f=await store.get('f:'+id);
  if(!f)return fail('檔案不存在',404);
  if(op==='delete'&&req.method==='DELETE'){
   if(!f.done&&f.uid!==uid)return fail('權限不足',403);
   if(!f.done&&f.uploadId){try{await bucket.resumeMultipartUpload(id,f.uploadId).abort();}catch(e){if(!/not found|does not exist|10024/i.test(String(e)))throw e;}}
   await bucket.delete(id);if(f.thumbSize)await bucket.delete(thumbKey(id));await store.delete('f:'+id);return json({ok:true});
  }
  if(f.uid!==uid||f.done||!f.uploadId||f.expires<Date.now())return fail('上傳已失效',403);
  const up=bucket.resumeMultipartUpload(id,f.uploadId);
  if(op==='part'&&req.method==='PUT'){
   const num=Number(n), count=Math.ceil(f.size/PART), expected=Math.min(PART,f.size-(num-1)*PART);
   if(!Number.isInteger(num)||num<1||num>count||num>f.parts.length+1||(req.headers.has('Content-Length')&&Number(req.headers.get('Content-Length'))!==expected))return fail('分段尺寸錯誤');
   const reader=req.body?.getReader();if(!reader)return fail('缺少資料');const body=new Uint8Array(expected);let offset=0;for(;;){const {done,value}=await reader.read();if(done)break;if(offset+value.byteLength>expected){await reader.cancel();return fail('分段尺寸錯誤');}body.set(value,offset);offset+=value.byteLength;}if(offset!==expected)return fail('分段尺寸錯誤');
   const part=await up.uploadPart(num,body.buffer);f.parts[num-1]=part;await store.put('f:'+id,f);return json({ok:true});
  }
  if(op==='finish'&&req.method==='POST'){
   if(f.parts.length!==Math.ceil(f.size/PART))return fail('檔案尚未完整');
   const existing=await bucket.head(id);
   if(!existing)await up.complete(f.parts);
   const o=await bucket.head(id);if(!o||o.size!==f.size)return fail('檔案尺寸不符',409);
   f.done=true;f.expires=Date.now()+TTL;f.retentionDays=30;delete f.parts;delete f.uploadId;await store.put('f:'+id,f);return json({ok:true});
  }
  return fail('不支援的操作',404);
 }
}
