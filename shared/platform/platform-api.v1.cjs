'use strict';
const registry=require('./app-registry.v1.js');
const {createPublishService,PublicationError}=require('./publish-service.v1.cjs');
const targets=['lf','ya','sr'];
const origins=new Set(['https://clc-dx04.pages.dev','https://linfamily.pages.dev','https://clc-ya-portal.pages.dev','https://clc-sr-portal.pages.dev']);
const fail=(status,message)=>{throw new PublicationError(status,message);};
const isSite=s=>s==='dx'||targets.includes(s);
function manager(site,role){return role==='superuser'||(site!=='lf'&&site!=='dx'&&role==='admin');}
function canArrange(site,role){return site==='lf'?['superuser','admin','user'].includes(role):site!=='dx'&&manager(site,role);}
function preferenceScope(site,actor){return site==='lf'?'user:'+actor.uid:'site';}
function validSelections(selections,rows,catalog){
 const valid=new Map(rows.filter(r=>r.publication.status==='active'&&fresh(r,catalog)).map(r=>[r.key,r.revision]));
 return selections.filter(s=>s&&valid.get(s.key)===s.revision);
}
function member(site,role){return manager(site,role)||(site==='lf'&&['admin','viewer','user'].includes(role))||(['ya','sr'].includes(site)&&role==='viewer')||(site==='sr'&&role==='leader');}
function sourceApp(catalog,id) {
 const matches=catalog.filter(a=>a&&a.id===id);
 if(matches.length!==1)return null;
 const a=matches[0];
 // The first pilot only publishes unambiguous single-link apps.
 if(Array.isArray(a.menu)&&a.menu.length)return null;
 try {const d=registry.describe('dx','global',a);if(d.name.length>120||d.url.length>2048||!d.url.startsWith('https://'))return null;return d;}catch(_){return null;}
}
function fresh(row,catalog){const a=sourceApp(catalog,row.app.localId);return !!a&&a.key===row.app.key&&a.name===row.app.name&&a.url===row.app.url;}
function publicRecord(row,catalog,site) {
 const stale=!fresh(row,catalog);
 const app={...row.app};
 // Pending records are returned only to authorized managers, who must see the destination before approval.
 if(stale||row.publication.status==='revoked')delete app.url;
 return {key:row.key,app,publication:{...row.publication},revision:row.revision,stale,changedAt:row.changedAt};
}
async function readBody(request) {
 if(!/^application\/json(?:;|$)/i.test(request.headers.get('content-type')||''))fail(415,'JSON required');
 const reader=request.body?.getReader();if(!reader)fail(400,'Invalid request');
 let total=0;const chunks=[];
 try{for(;;){const {done,value}=await reader.read();if(done)break;total+=value.length;if(total>16384){await reader.cancel();fail(413,'Request too large');}chunks.push(value);}}
 finally{reader.releaseLock();}
 const data=new Uint8Array(total);let pos=0;for(const c of chunks){data.set(c,pos);pos+=c.length;}
 let b;try{b=JSON.parse(new TextDecoder().decode(data));}catch(_){fail(400,'Invalid JSON');}
 if(!b||typeof b!=='object'||Array.isArray(b))fail(400,'Invalid request');return b;
}
function createPlatformApi(deps={}) {
 return async function handle(request) {
  const origin=request.headers.get('origin');const self=new URL(request.url).origin;
  const allowed=origin&&(origin===self||origins.has(origin));
  const headers={'cache-control':'no-store','content-type':'application/json; charset=utf-8','vary':'Origin','x-content-type-options':'nosniff'};
  if(allowed)headers['access-control-allow-origin']=origin;
  const json=(data,status=200)=>new Response(JSON.stringify(data),{status,headers});
  if(request.method==='OPTIONS')return allowed?new Response(null,{status:204,headers:{...headers,'access-control-allow-methods':'GET,POST,OPTIONS','access-control-allow-headers':'authorization,content-type','access-control-max-age':'600'}}):json({ok:false,error:'Origin denied'},403);
  if(request.method==='GET') {
   let enabled=false;try{enabled=deps.enabled===true&&typeof deps.ready==='function'&&await deps.ready()===true;}catch(_){}
   return json({ok:true,enabled});
  }
  if(request.method!=='POST')return json({ok:false,error:'Method not allowed'},405);
  if(!allowed)return json({ok:false,error:'Origin denied'},403);
  try {
   if(deps.enabled!==true||!deps.repo||typeof deps.authenticate!=='function'||typeof deps.readCatalog!=='function'||await deps.ready()!==true)fail(503,'Publication unavailable');
   const b=await readBody(request);const {site,action}=b;
   if(!isSite(site)||!['list','publish','accept','revoke','refresh','preferences'].includes(action))fail(400,'Invalid request');
   // Source site is bound to the verified Firebase project; request role is ignored.
   const token=(request.headers.get('authorization')||'').match(/^Bearer ([A-Za-z0-9_.-]{1,16000})$/i)?.[1];
   if(!token)fail(401,'Authentication required');
   const actor=await deps.authenticate(site,token);
   if(!actor||actor.site!==site||actor.emailVerified!==true||typeof actor.uid!=='string'||!actor.uid)fail(401,'Authentication required');
   if(!member(site,actor.role)||deps.pilotOnly===true&&actor.role!=='superuser')fail(403,'Not authorized');
   const canManage=manager(site,actor.role);
   if(action==='preferences'&&!canArrange(site,actor.role))fail(403,'Not authorized');
   if(!['list','preferences'].includes(action)&&!canManage)fail(403,'Not authorized');
   if((action==='publish'||action==='refresh')&&site!=='dx')fail(403,'Source authorization required');
   if(action==='accept'&&site==='dx')fail(403,'Destination authorization required');
   let catalog=[];
   if(action==='revoke'){try{const c=await deps.readCatalog();if(Array.isArray(c))catalog=c;}catch(_){}}
   else {catalog=await deps.readCatalog();if(!Array.isArray(catalog))fail(503,'Source catalog unavailable');}
   if(action==='list'){
    const records=await deps.repo.list(site==='dx'?null:site);
    const rows=records.filter(row=>canManage||(row.publication.status==='active'&&fresh(row,catalog)));
    const out={ok:true,canManage,canArrange:canArrange(site,actor.role),items:rows.map(row=>publicRecord(row,catalog,site))};
    if(site!=='dx'){
     const p=await deps.repo.getPreferences(site,preferenceScope(site,actor));
     out.preferences={revision:p.revision,selections:validSelections(p.selections,records,catalog)};
    }
    return json(out);
   }
   if(action==='preferences'){
    if(!Number.isSafeInteger(b.revision)||b.revision<0||!Array.isArray(b.selections)||b.selections.length>120||b.selections.some(s=>!s||typeof s.key!=='string'||s.key.length>4096||!Number.isSafeInteger(s.revision)||s.revision<1)||new Set(b.selections.map(s=>s.key)).size!==b.selections.length)fail(400,'Invalid preferences');
    const requested=b.selections.map(s=>({key:s.key,revision:s.revision}));
    const rows=await deps.repo.list(site);
    if(validSelections(requested,rows,catalog).length!==requested.length)fail(409,'Publication changed; refresh and retry');
    const p=await deps.repo.setPreferences({site,scope:preferenceScope(site,actor),revision:b.revision,selections:requested,actorUid:actor.uid});
    if(!p)fail(409,'Preferences changed; refresh and retry');
    return json({ok:true,preferences:p});
   }
   if(action==='publish'){
    if(typeof b.localId!=='string'||!b.localId.trim()||b.localId.length>200||!targets.includes(b.targetSite))fail(400,'Invalid app or destination');
    const a=sourceApp(catalog,b.localId);if(!a)fail(422,'Unsupported or missing source app');
    const publish=createPublishService({enabled:true,verifyIdentity:async()=>actor,isDxSuperuser:async()=>actor.role==='superuser',readDxApp:async id=>id===a.localId?{id,name:a.name,url:a.url}:null,createPending:deps.repo.createPending});
    const row=await publish({idToken:token,localId:b.localId,targetSite:b.targetSite});
    return json({ok:true,item:publicRecord(row,catalog,site)});
   }
   if(typeof b.key!=='string'||b.key.length>4096||!Number.isSafeInteger(b.revision)||b.revision<1)fail(400,'Invalid publication or revision');
   const row=await deps.repo.get(b.key);
   if(!row||(site!=='dx'&&row.publication.targetSite!==site))fail(404,'Publication not found');
   if(row.revision!==b.revision)fail(409,'Publication changed; refresh and retry');
   const from=row.publication.status;let to,app=null;
   if(action==='accept'){if(from!=='pending'||!fresh(row,catalog))fail(409,'Publication is stale or no longer pending');to='active';}
   else if(action==='revoke'){if(from==='revoked')return json({ok:true,item:publicRecord(row,catalog,site)});to='revoked';}
   else if(action==='refresh'){app=sourceApp(catalog,row.app.localId);if(!app)fail(422,'Unsupported or missing source app');to='pending';}
   const changed=await deps.repo.transition({key:row.key,revision:row.revision,from,to,actorUid:actor.uid,actorSite:site,app});
   if(!changed)fail(409,'Publication changed; refresh and retry');
   return json({ok:true,item:publicRecord(changed,catalog,site)});
  } catch(err){return json({ok:false,error:err instanceof PublicationError?err.message:'Publication service unavailable'},err instanceof PublicationError?err.status:503);}
 };
}
module.exports={createPlatformApi,sourceApp,fresh,manager,member};
