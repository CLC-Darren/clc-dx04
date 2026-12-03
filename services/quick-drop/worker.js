// Quick Drop: dedicated private R2 bucket, one serialized quota coordinator.
const LIMIT=5_000_000_000, MAX=2_000_000_000, PART=8*1024*1024, TTL=7*86400000;
const SUPER=new Set(['darren710404@gmail.com','darren.lin@twclc.org']);
const origins=new Set(['https://linfamily.pages.dev','https://clc-dx04.pages.dev']);
const json=(v,status=200)=>Response.json(v,{status,headers:{'Cache-Control':'no-store'}});
const fail=(message,status=400)=>json({error:message},status);
async function identify(req,env){
 const token=req.headers.get('Authorization')?.match(/^Bearer (.+)$/)?.[1];
 if(!token)return null;
 const site=req.headers.get('X-Quick-Drop-Site');
 if(!['lf','dx'].includes(site))return null;
 const key=site==='dx'?env.DX_FIREBASE_API_KEY:env.FIREBASE_API_KEY;
 const a=await fetch('https://identitytoolkit.googleapis.com/v1/accounts:lookup?key='+encodeURIComponent(key),{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({idToken:token})});
 if(!a.ok){
  const e=await a.json().catch(()=>({}));
  const reason=e.error?.details?.find(d=>d.reason)?.reason || String(e.error?.message||'UNKNOWN').split(' : ')[0];
  const code=String(reason).replace(/[^A-Z0-9_]/g,'').slice(0,80)||'UNKNOWN';
  console.warn('Quick Drop identity lookup rejected',site,a.status,code);
  const known=['API_KEY_HTTP_REFERRER_BLOCKED','API_KEY_SERVICE_BLOCKED','API_KEY_INVALID','API_KEY_IP_ADDRESS_BLOCKED','INVALID_ID_TOKEN','TOKEN_EXPIRED','USER_DISABLED','USER_NOT_FOUND','PROJECT_NUMBER_MISMATCH','INVALID_API_KEY','QUOTA_EXCEEDED'];
  throw Object.assign(new Error('Identity lookup rejected'),{qdAuth:known.includes(code)?code:'FIREBASE_LOOKUP_'+a.status});
 }
 const u=(await a.json()).users?.[0], email=u?.email?.toLowerCase();
 if(!email||!u.emailVerified||u.disabled){throw Object.assign(new Error('Identity rejected'),{qdAuth:u?.disabled?'USER_DISABLED':!email?'NO_EMAIL':'EMAIL_NOT_VERIFIED'});}
 if(SUPER.has(email))return {uid:site+':'+u.localId,write:true};
 if(site==='dx')throw Object.assign(new Error('Role denied'),{qdAuth:'DX_ROLE_DENIED'});
 const r=await fetch('https://firestore.googleapis.com/v1/projects/linfamily-31cb6/databases/(default)/documents/admin_users/'+encodeURIComponent(email),{headers:{Authorization:'Bearer '+token}});
 if(!r.ok)throw Object.assign(new Error('Role lookup rejected'),{qdAuth:'LF_ROLE_LOOKUP_'+r.status});
 const f=(await r.json()).fields||{}, role=f.role?.stringValue;
 if(f.active?.booleanValue===false||!['admin','user','viewer'].includes(role))throw Object.assign(new Error('Role denied'),{qdAuth:'LF_ROLE_DENIED'});
 // A forced logout invalidates sessions authenticated before the marker.
 if(f.forceLogoutAt?.timestampValue){
  const payload=JSON.parse(atob(token.split('.')[1].replace(/-/g,'+').replace(/_/g,'/')));
  if(!payload.auth_time||payload.auth_time*1000<Date.parse(f.forceLogoutAt.timestampValue))return null;
 }
 return {uid:site+':'+u.localId,write:role!=='viewer'};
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
   if(Date.now()<f.expires)continue;
   // Never release reserved capacity before bytes are removed.
   if(f.uploadId&&!f.done){try{await this.env.FILES.resumeMultipartUpload(f.id,f.uploadId).abort();}catch(e){if(!/not found|does not exist|10024/i.test(String(e)))continue;}}
   await this.env.FILES.delete(f.id);await this.ctx.storage.delete(k);
  }
  for(const [k,t] of await this.ctx.storage.list({prefix:'t:'}))if(t.expires<Date.now())await this.ctx.storage.delete(k);
 }
 async handle(req){
  const path=new URL(req.url).pathname.split('/').filter(Boolean), [op,id,n]=path, uid=req.headers.get('X-QD-UID'), write=req.headers.get('X-QD-Write')==='true';
  const store=this.ctx.storage, bucket=this.env.FILES;
  if(op==='download'&&req.method==='GET'){
   const t=await store.get('t:'+id);if(!t||t.expires<Date.now())return fail('連結已過期',404);
   const f=await store.get('f:'+t.id);if(!f?.done||f.expires<Date.now())return fail('檔案已過期',404);
   const o=await bucket.get(f.id);if(!o)return fail('檔案不存在',404);
   return new Response(o.body,{headers:{'Content-Type':'application/octet-stream','Content-Length':String(o.size),'Content-Disposition':"attachment; filename*=UTF-8''"+encodeURIComponent(f.name),'X-Content-Type-Options':'nosniff','Cache-Control':'no-store','Referrer-Policy':'no-referrer'}});
  }
  if(!uid)return fail('登入必要',401);
  if(!await store.getAlarm())await store.setAlarm(Date.now()+3600000);
  if(op==='list'&&req.method==='GET'){
   const rows=[...(await store.list({prefix:'f:'})).values()];
   return json({limit:LIMIT,used:rows.reduce((s,f)=>s+f.size,0),write,files:rows.filter(f=>f.done&&f.expires>Date.now()).map(({id,name,size,expires})=>({id,name,size,expires}))});
  }
  if(op==='ticket'&&req.method==='POST'){
   const f=await store.get('f:'+id);if(!f?.done||f.expires<Date.now())return fail('檔案不存在',404);
   const t=crypto.randomUUID();await store.put('t:'+t,{id,expires:Date.now()+120000});return json({ticket:t});
  }
  if(!write)return fail('唯讀權限',403);
  if(op==='start'&&req.method==='POST'){
   await this.sweep();
   const {name,size}=await req.json();
   if(typeof name!=='string'||!name.trim()||name.length>240||!Number.isSafeInteger(size)||size<1||size>MAX)return fail('單檔上限 2 GB，檔名最多 240 字');
   const rows=[...(await store.list({prefix:'f:'})).values()];
   if(rows.length>=500||rows.reduce((s,f)=>s+f.size,0)+size>LIMIT)return fail('容量不足',409);
   const id=crypto.randomUUID(), f={id,name,size,uid,expires:Date.now()+TTL,parts:[],done:false};
   await store.put('f:'+id,f);
   const up=await bucket.createMultipartUpload(id);f.uploadId=up.uploadId;await store.put('f:'+id,f);return json({id,partSize:PART});
  }
  const f=await store.get('f:'+id);
  if(!f)return fail('檔案不存在',404);
  if(op==='delete'&&req.method==='DELETE'){
   if(!f.done&&f.uid!==uid)return fail('權限不足',403);
   if(!f.done&&f.uploadId){try{await bucket.resumeMultipartUpload(id,f.uploadId).abort();}catch(e){if(!/not found|does not exist|10024/i.test(String(e)))throw e;}}
   await bucket.delete(id);await store.delete('f:'+id);return json({ok:true});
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
   f.done=true;f.expires=Date.now()+TTL;delete f.parts;delete f.uploadId;await store.put('f:'+id,f);return json({ok:true});
  }
  return fail('不支援的操作',404);
 }
}
