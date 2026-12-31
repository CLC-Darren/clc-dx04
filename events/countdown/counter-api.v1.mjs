// Shared countdown attendance. One fixed private R2 object; no other bucket paths exposed.
const KEY='events/countdown/2027/attendance-v1.json';
const LIMIT=1000000, CLIENT_LIMIT=1024;
const ORIGINS=new Set(['https://clc-dx04.pages.dev','https://countdown-public.clc-dx04.pages.dev']);
const validId=id=>typeof id==='string'&&/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(id);
const validCount=n=>Number.isSafeInteger(n)&&n>=0&&n<=LIMIT;
const initial=()=>({count:0,revision:0,clients:{}});
function publicState(state,clientId){
  const client=validId(clientId)?state.clients[clientId]:null;
  return {count:state.count,revision:state.revision,lastSeq:client?.seq??0,canUndo:!!client?.undoDelta};
}
function response(request,status,data){
  const origin=request.headers.get('Origin'), headers=new Headers({'Content-Type':'application/json; charset=utf-8','Cache-Control':'no-store','Vary':'Origin','X-Content-Type-Options':'nosniff'});
  if(ORIGINS.has(origin)){headers.set('Access-Control-Allow-Origin',origin);headers.set('Access-Control-Allow-Methods','GET, POST, OPTIONS');headers.set('Access-Control-Allow-Headers','Content-Type');}
  return new Response(status===204?null:JSON.stringify(data),{status,headers});
}
async function read(bucket){
  const obj=await bucket.get(KEY);
  if(!obj)return {state:initial(),etag:null};
  const state=await obj.json();
  if(!validCount(state?.count)||!Number.isSafeInteger(state?.revision)||state.revision<0||!state.clients||typeof state.clients!=='object'||Array.isArray(state.clients))throw new Error('invalid-state');
  return {state,etag:obj.etag};
}
function trimClients(clients,keep){
  const ids=Object.keys(clients);
  if(ids.length<=CLIENT_LIMIT)return;
  ids.filter(id=>id!==keep).sort((a,b)=>(clients[a].seen??0)-(clients[b].seen??0)).slice(0,ids.length-CLIENT_LIMIT).forEach(id=>delete clients[id]);
}
const delay=ms=>new Promise(resolve=>setTimeout(resolve,ms));
export async function handleCountdownAttendance(request,env){
  const url=new URL(request.url),origin=request.headers.get('Origin');
  if(url.origin!=='https://clc-dx04.pages.dev')return response(request,403,{error:'canonical-api-required'});
  if(origin&&!ORIGINS.has(origin))return response(request,403,{error:'origin-not-allowed'});
  if(request.method==='OPTIONS')return response(request,204,null);
  if(request.method!=='GET'&&request.method!=='POST')return response(request,405,{error:'method-not-allowed'});
  const bucket=env.DUMP_BUCKET;
  if(!bucket)return response(request,503,{error:'storage-unavailable'});
  try{
    if(request.method==='GET'){
      const {state}=await read(bucket);
      return response(request,200,publicState(state,url.searchParams.get('client')));
    }
    // Only this public event counter can be adjusted. No cookies or ambient privileges.
    if(!ORIGINS.has(origin)||!request.headers.get('Content-Type')?.startsWith('application/json'))return response(request,403,{error:'origin-not-allowed'});
    if(Number(request.headers.get('Content-Length'))>512)return response(request,413,{error:'payload-too-large'});
    const raw=await request.text();
    if(raw.length>512)return response(request,413,{error:'payload-too-large'});
    let body;try{body=JSON.parse(raw);}catch(_){return response(request,400,{error:'invalid-json'});}
    const {client,seq,kind,delta}=body??{};
    if(!validId(client)||!Number.isSafeInteger(seq)||seq<1||!['adjust','undo'].includes(kind)||(kind==='adjust'&&(!Number.isSafeInteger(delta)||delta===0||Math.abs(delta)>LIMIT)))return response(request,400,{error:'invalid-operation'});
    // R2's conditional writes ensure simultaneous clients cannot overwrite one another.
    for(let attempt=0;attempt<16;attempt++){
      const {state,etag}=await read(bucket),last=state.clients[client];
      const current=publicState(state,client);
      if(last&&seq===last.seq){
        if(last.kind!==kind||(kind==='adjust'&&last.delta!==delta))return response(request,409,{...current,error:'sequence-conflict'});
        return response(request,200,current); // retry after a lost response: do not count twice
      }
      if(last&&seq<last.seq)return response(request,409,{...current,error:'stale-operation'});
      const change=kind==='undo'?(last?.undoDelta?-last.undoDelta:0):delta;
      if(!change||!validCount(state.count+change))return response(request,409,{...current,error:change?'count-out-of-range':'nothing-to-undo'});
      state.count+=change;state.revision++;
      state.clients[client]={seq,kind,delta:kind==='adjust'?delta:0,undoDelta:kind==='adjust'?change:0,seen:state.revision};
      trimClients(state.clients,client);
      const saved=await bucket.put(KEY,JSON.stringify(state),{onlyIf:etag?{etagMatches:etag}:new Headers({'If-None-Match':'*'}),httpMetadata:{contentType:'application/json'}});
      if(saved)return response(request,200,publicState(state,client));
      await delay(8+Math.floor(Math.random()*20)*(attempt+1));
    }
    return response(request,503,{error:'concurrent-update-retry'});
  }catch(_){return response(request,503,{error:'storage-unavailable'});}
}
