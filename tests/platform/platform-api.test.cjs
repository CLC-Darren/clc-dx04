const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const {DatabaseSync}=require('node:sqlite');
const {createPlatformApi}=require('../../shared/platform/platform-api.v1.cjs');
const {createPublicationRepository}=require('../../shared/platform/publication-store.v1.cjs');
const schema=fs.readFileSync(path.join(__dirname,'../../shared/platform/publications.schema.sql'),'utf8');
function fixture(){
 const db=new DatabaseSync(':memory:');db.exec(schema);
 const exec=(s,args)=>s.startsWith('SELECT')?{results:db.prepare(s).all(...args)}:{results:[],meta:{changes:Number(db.prepare(s).run(...args).changes)}};
 const d1={prepare(sql){const make=args=>({sql,args,all:async()=>exec(sql,args)});return {...make([]),bind(...args){return make(args);}};},async batch(stmts){db.exec('BEGIN');try{const result=stmts.map(s=>exec(s.sql,s.args));db.exec('COMMIT');return result;}catch(e){db.exec('ROLLBACK');throw e;}}};
 let catalog=[{id:'a',name:'App A',url:'/a/'},{id:'menu',name:'Menu',url:'/m/',menu:[{}]}];
 const users={dxsuper:{site:'dx',role:'superuser'},dxadmin:{site:'dx',role:'admin'},lfadmin:{site:'lf',role:'admin'},lfsuper:{site:'lf',role:'superuser'},lfuser:{site:'lf',role:'user'},lfuser2:{site:'lf',role:'user'},yaviewer:{site:'ya',role:'viewer'},yaadmin:{site:'ya',role:'admin'},sradmin:{site:'sr',role:'admin'},srleader:{site:'sr',role:'leader'},visitor:{site:'lf',role:null}};
 const repo=createPublicationRepository(d1);
 const deps={enabled:true,ready:async()=>true,repo,readCatalog:async()=>catalog,authenticate:async(site,token)=>users[token]?{...users[token],uid:token,emailVerified:true}:null};
 const api=createPlatformApi(deps);
 async function call(token,site,action,data={},options={}){
  const req=new Request('https://clc-dx04.pages.dev/api/platform/v1',{method:'POST',headers:{Origin:options.origin||'https://clc-dx04.pages.dev',Authorization:'Bearer '+token,'Content-Type':'application/json'},body:JSON.stringify({site,action,...data})});
  const r=await (options.api||api)(req);return {status:r.status,...await r.json()};
 }
 return {db,call,api,deps,setCatalog:v=>catalog=v};
}
test('end-to-end DX publish, LF approve, member discovery, source withdraw, explicit republish',async()=>{
 const f=fixture();try{
  const p=await f.call('dxsuper','dx','publish',{localId:'a',targetSite:'lf',status:'active',url:'https://evil.example'});
  assert.equal(p.status,200);assert.equal(p.item.publication.status,'pending');assert.equal(p.item.app.url,'https://clc-dx04.pages.dev/a/');
  assert.equal((await f.call('lfuser','lf','list')).items.length,0);
  assert.equal((await f.call('yaadmin','ya','list')).items.length,0);
  assert.equal((await f.call('lfadmin','lf','accept',{key:p.item.key,revision:1})).status,403);
  const a=await f.call('lfsuper','lf','accept',{key:p.item.key,revision:1});assert.equal(a.item.publication.status,'active');
  const list=await f.call('lfuser','lf','list');assert.equal(list.items.length,1);assert.equal(list.items[0].app.url,'https://clc-dx04.pages.dev/a/');assert.equal(list.items[0].createdBy,undefined);
  const r=await f.call('dxsuper','dx','revoke',{key:p.item.key,revision:2});assert.equal(r.item.publication.status,'revoked');
  assert.equal((await f.call('lfuser','lf','list')).items.length,0);
  const duplicate=await f.call('dxsuper','dx','publish',{localId:'a',targetSite:'lf'});assert.equal(duplicate.item.publication.status,'revoked');
  const fresh=await f.call('dxsuper','dx','refresh',{key:p.item.key,revision:3});assert.equal(fresh.item.publication.status,'pending');assert.equal(fresh.item.revision,4);
  assert.equal(f.db.prepare('SELECT COUNT(*) AS n FROM app_publication_events').get().n,4);
 }finally{f.db.close();}
});
test('reject anonymous, forged role, wrong project, wrong site and disallowed origin',async()=>{
 const f=fixture();try{
  assert.equal((await f.call('unknown','dx','publish',{localId:'a',targetSite:'lf'})).status,401);
  assert.equal((await f.call('dxadmin','dx','publish',{localId:'a',targetSite:'lf',role:'superuser'})).status,403);
  assert.equal((await f.call('lfsuper','dx','publish',{localId:'a',targetSite:'lf'})).status,401);
  assert.equal((await f.call('dxsuper','dx','publish',{localId:'a',targetSite:'lf'},{origin:'https://evil.example'})).status,403);
  assert.equal((await f.call('visitor','lf','list')).status,403);
  assert.equal(f.db.prepare('SELECT COUNT(*) AS n FROM app_publications').get().n,0);
 }finally{f.db.close();}
});
test('YA and SR destination isolation, ordinary scoped member cannot accept, optimistic revision conflict',async()=>{
 const f=fixture();try{
  const p=await f.call('dxsuper','dx','publish',{localId:'a',targetSite:'sr'});
  const k=p.item.key;
  assert.equal((await f.call('yaadmin','ya','accept',{key:k,revision:1})).status,404);
  assert.equal((await f.call('srleader','sr','accept',{key:k,revision:1})).status,403);
  assert.equal((await f.call('sradmin','sr','accept',{key:k,revision:1})).status,200);
  assert.equal((await f.call('dxsuper','dx','revoke',{key:k,revision:1})).status,409);
  assert.equal((await f.call('srleader','sr','list')).items.length,1);
  assert.equal((await f.call('yaadmin','ya','list')).items.length,0);
 }finally{f.db.close();}
});
test('changed/deleted source is not discoverable, refresh requires new destination approval; menu-only sources rejected',async()=>{
 const f=fixture();try{
  assert.equal((await f.call('dxsuper','dx','publish',{localId:'menu',targetSite:'lf'})).status,422);
  const p=await f.call('dxsuper','dx','publish',{localId:'a',targetSite:'lf'});const key=p.item.key;
  await f.call('lfsuper','lf','accept',{key,revision:1});
  f.setCatalog([{id:'a',name:'App A',url:'/new/'}]);
  assert.equal((await f.call('lfuser','lf','list')).items.length,0);
  assert.equal((await f.call('lfsuper','lf','list')).items[0].stale,true);
  assert.equal((await f.call('dxsuper','dx','refresh',{key,revision:2})).item.publication.status,'pending');
  assert.equal((await f.call('lfsuper','lf','accept',{key,revision:3})).item.app.url,'https://clc-dx04.pages.dev/new/');
  f.setCatalog([]);
  assert.equal((await f.call('lfuser','lf','list')).items.length,0);
 }finally{f.db.close();}
});
test('disabled capability, unavailable database, and safe response headers',async()=>{
 const f=fixture();try{
  const disabled=createPlatformApi({...f.deps,enabled:false});
  const get=await disabled(new Request('https://clc-dx04.pages.dev/api/platform/v1'));assert.equal((await get.json()).enabled,false);assert.equal(get.headers.get('cache-control'),'no-store');
  assert.equal((await f.call('dxsuper','dx','publish',{localId:'a',targetSite:'lf'},{api:disabled})).status,503);
  const getReady=await f.api(new Request('https://clc-dx04.pages.dev/api/platform/v1'));assert.equal((await getReady.json()).enabled,true);
  const preflight=await f.api(new Request('https://clc-dx04.pages.dev/api/platform/v1',{method:'OPTIONS',headers:{Origin:'https://linfamily.pages.dev'}}));assert.equal(preflight.status,204);
 }finally{f.db.close();}
});

test('LF preferences isolated per account; opt-in, order and revocation revision safe',async()=>{
 const f=fixture();try{
  f.setCatalog([{id:'a',name:'A',url:'/a/'},{id:'b',name:'B',url:'/b/'}]);
  const p=(await f.call('dxsuper','dx','publish',{localId:'a',targetSite:'lf'})).item;
  const q=(await f.call('dxsuper','dx','publish',{localId:'b',targetSite:'lf'})).item;
  await f.call('lfsuper','lf','accept',{key:p.key,revision:1});await f.call('lfsuper','lf','accept',{key:q.key,revision:1});
  const selections=[{key:p.key,revision:2},{key:q.key,revision:2}];
  assert.deepEqual((await f.call('lfuser','lf','list')).preferences.selections,[]);
  assert.equal((await f.call('lfuser','lf','preferences',{revision:0,selections})).status,200);
  assert.deepEqual((await f.call('lfuser2','lf','list')).preferences.selections,[]);
  assert.equal((await f.call('lfuser','lf','preferences',{revision:0,selections})).status,409);
  assert.equal((await f.call('lfuser','lf','preferences',{revision:1,selections:selections.slice().reverse()})).status,200);
  assert.deepEqual((await f.call('lfuser','lf','list')).preferences.selections,selections.slice().reverse());
  await f.call('dxsuper','dx','revoke',{key:p.key,revision:2});
  assert.deepEqual((await f.call('lfuser','lf','list')).preferences.selections,[selections[1]]);
  await f.call('dxsuper','dx','refresh',{key:p.key,revision:3});await f.call('lfsuper','lf','accept',{key:p.key,revision:4});
  assert.deepEqual((await f.call('lfuser','lf','list')).preferences.selections,[selections[1]]);
  assert.equal((await f.call('lfuser','lf','preferences',{revision:2,selections})).status,409);
 }finally{f.db.close();}
});
test('YA team preferences shared, viewer cannot mutate; cross-site selection rejected',async()=>{
 const f=fixture();try{
  const p=(await f.call('dxsuper','dx','publish',{localId:'a',targetSite:'ya'})).item;
  await f.call('yaadmin','ya','accept',{key:p.key,revision:1});
  const selections=[{key:p.key,revision:2}];
  assert.equal((await f.call('yaadmin','ya','preferences',{revision:0,selections})).status,200);
  assert.deepEqual((await f.call('yaviewer','ya','list')).preferences.selections,selections);
  assert.equal((await f.call('yaviewer','ya','preferences',{revision:1,selections:[]})).status,403);
  assert.equal((await f.call('lfuser','lf','preferences',{revision:0,selections})).status,409);
 }finally{f.db.close();}
});

test('pilot defaults can restrict non-superusers; withdrawal works during source outage',async()=>{
 const f=fixture();try{
  const pilot=createPlatformApi({...f.deps,pilotOnly:true});
  assert.equal((await f.call('lfuser','lf','list',{}, {api:pilot})).status,403);
  const p=(await f.call('dxsuper','dx','publish',{localId:'a',targetSite:'lf'},{api:pilot})).item;
  const outage=createPlatformApi({...f.deps,readCatalog:async()=>{throw Error('source unavailable');}});
  assert.equal((await f.call('dxsuper','dx','revoke',{key:p.key,revision:1},{api:outage})).item.publication.status,'revoked');
 }finally{f.db.close();}
});
