const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const {DatabaseSync}=require('node:sqlite');
const {createPublicationStore}=require('../../shared/platform/publication-store.v1.cjs');
const {createPublishService}=require('../../shared/platform/publish-service.v1.cjs');
function fixture(){
 const db=new DatabaseSync(':memory:');db.exec(fs.readFileSync(path.join(__dirname,'../../shared/platform/publications.schema.sql'),'utf8'));
 const d1={prepare(sql){return {bind(...args){return {sql,args};}};},async batch(statements){db.exec('BEGIN');try{const out=statements.map(s=>({results:s.sql.startsWith('SELECT')?db.prepare(s.sql).all(...s.args):(db.prepare(s.sql).run(...s.args),[])}));db.exec('COMMIT');return out;}catch(e){db.exec('ROLLBACK');throw e;}}};
 const run=createPublishService({enabled:true,verifyIdentity:async()=>({uid:'u1',emailVerified:true}),isDxSuperuser:async()=>true,readDxApp:async id=>({id,name:'App',url:'/app/'}),createPending:createPublicationStore(d1)});
 return {db,run};
}
const req={idToken:'test',localId:'app',targetSite:'lf'};
test('SQL-backed duplicate preserves revoked status and original record',async()=>{const {db,run}=fixture();try{const first=await run(req);assert.equal(first.publication.status,'pending');db.prepare("UPDATE app_publications SET status='revoked' WHERE publication_key=?").run(first.key);const second=await run(req);assert.equal(second.publication.status,'revoked');assert.equal(db.prepare('SELECT COUNT(*) AS n FROM app_publications').get().n,1);}finally{db.close();}});
test('destinations isolated and database rejects invalid status',async()=>{const {db,run}=fixture();try{await run(req);await run({...req,targetSite:'ya'});assert.equal(db.prepare('SELECT COUNT(*) AS n FROM app_publications').get().n,2);assert.throws(()=>db.exec("UPDATE app_publications SET status='invalid'"));}finally{db.close();}});
test('missing store fails closed',()=>assert.throws(()=>createPublicationStore(null)));
