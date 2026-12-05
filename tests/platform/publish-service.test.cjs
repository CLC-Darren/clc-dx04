const test=require('node:test'),assert=require('node:assert/strict');
const {createPublishService}=require('../../shared/platform/publish-service.v1.cjs');
function setup(overrides={}) {
 const records=new Map(),writes=[];
 const deps={enabled:true,verifyIdentity:async t=>t==='valid'?{uid:'u1',emailVerified:true}:null,isDxSuperuser:async a=>a.uid==='u1',readDxApp:async id=>id==='app1'?{id,name:'Source app',url:'/app/'}:null,createPending:async r=>{writes.push(r);if(!records.has(r.key))records.set(r.key,r);return records.get(r.key);},...overrides};
 return {run:createPublishService(deps),writes,records};
}
const req={idToken:'valid',localId:'app1',targetSite:'lf'};
test('disabled or unconfigured service fails closed',async()=>{for(const deps of [{enabled:false},{verifyIdentity:null},{createPending:null}]){const s=setup(deps);await assert.rejects(s.run(req),{status:503});assert.equal(s.writes.length,0);}});
test('unverified identity and non-superuser cannot publish',async()=>{for(const [deps,status] of [[{verifyIdentity:async()=>null},401],[{verifyIdentity:async()=>({uid:'u1',emailVerified:false})},401],[{isDxSuperuser:async()=>false},403]]){const s=setup(deps);await assert.rejects(s.run({...req,role:'superuser'}),{status});assert.equal(s.writes.length,0);}});
test('invalid destination and missing source cannot publish',async()=>{const s=setup();await assert.rejects(s.run({...req,targetSite:'dx'}),{status:400});await assert.rejects(s.run({...req,localId:'missing'}),{status:404});assert.equal(s.writes.length,0);});
test('source metadata comes only from trusted catalog and new request stays pending',async()=>{const s=setup();const r=await s.run({...req,ownerSite:'lf',url:'https://evil.example/',status:'active',actorUid:'other'});assert.equal(r.app.ownerSite,'dx');assert.equal(r.app.url,'https://clc-dx04.pages.dev/app/');assert.equal(r.publication.status,'pending');assert.equal(r.actorUid,'u1');});
test('duplicate key returns existing record without reactivation',async()=>{const s=setup();const first=await s.run(req);first.publication.status='revoked';const second=await s.run(req);assert.equal(second.key,first.key);assert.equal(second.publication.status,'revoked');assert.equal(s.records.size,1);});
test('source with unsupported URL rejected',async()=>{const s=setup({readDxApp:async id=>({id,name:'Bad',url:'javascript:alert(1)'})});await assert.rejects(s.run(req),{status:422});assert.equal(s.writes.length,0);});
