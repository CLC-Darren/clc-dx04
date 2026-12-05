'use strict';
// Private D1 repository. The authorization boundary is the server API.
const targets=['lf','ya','sr'];
const cols='publication_key,app_key,owner_site,target_site,app_json,status,created_by,created_at,revision,changed_at';
function decode(row) {
 if(!row)return null;
 return {key:row.publication_key,app:JSON.parse(row.app_json),publication:{schemaVersion:1,appKey:row.app_key,ownerSite:row.owner_site,targetSite:row.target_site,status:row.status},createdBy:row.created_by,createdAt:row.created_at,revision:row.revision,changedAt:row.changed_at};
}
function createPublicationRepository(db) {
 if(!db||typeof db.prepare!=='function'||typeof db.batch!=='function')throw new Error('Private publication store unavailable');
 const select=key=>db.prepare('SELECT '+cols+' FROM app_publications WHERE publication_key=?').bind(key);
 async function createPending({key,app,publication,actorUid}) {
  if(!app||!publication||publication.status!=='pending'||app.ownerSite!=='dx'||publication.ownerSite!=='dx'||publication.appKey!==app.key||!targets.includes(publication.targetSite)||key!==app.key+':'+publication.targetSite||typeof actorUid!=='string'||!actorUid)throw new Error('Invalid pending record');
  const insert=db.prepare("INSERT INTO app_publications (publication_key,app_key,owner_site,target_site,app_json,status,created_by) VALUES (?,?,?,?,?,'pending',?) ON CONFLICT(publication_key) DO NOTHING").bind(key,app.key,'dx',publication.targetSite,JSON.stringify(app),actorUid);
  const results=await db.batch([insert,select(key)]);
  const row=decode(results[1]?.results?.[0]);
  if(!row)throw new Error('Publication record unavailable');
  return row;
 }
 async function get(key){return decode((await select(key).all()).results?.[0]);}
 async function list(target) {
  if(target!==null&&!targets.includes(target))throw new Error('Invalid destination');
  const sql='SELECT '+cols+' FROM app_publications'+(target?' WHERE target_site=?':'')+' ORDER BY publication_key LIMIT 1001';
  const q=db.prepare(sql);const rows=(await (target?q.bind(target):q).all()).results||[];
  if(rows.length>1000)throw new Error('Publication limit exceeded');
  return rows.map(decode);
 }
 async function transition({key,revision,from,to,actorUid,actorSite,app}) {
  if(!Number.isSafeInteger(revision)||revision<1||!['pending','active','revoked'].includes(from)||!['pending','active','revoked'].includes(to)||!['dx',...targets].includes(actorSite)||!actorUid)throw new Error('Invalid transition');
  const update=db.prepare('UPDATE app_publications SET status=?,app_json=COALESCE(?,app_json),revision=revision+1,changed_by=?,changed_site=?,changed_at=CURRENT_TIMESTAMP WHERE publication_key=? AND revision=? AND status=?').bind(to,app?JSON.stringify(app):null,actorUid,actorSite,key,revision,from);
  const result=await db.batch([update,select(key)]);
  if(result[0]?.meta?.changes!==1)return null;
  return decode(result[1]?.results?.[0]);
 }
 async function getPreferences(site,scope){
  if(!targets.includes(site)||typeof scope!=='string'||!scope||scope.length>200)throw new Error('Invalid preference scope');
  const rows=(await db.prepare('SELECT revision,selections_json FROM app_publication_preferences WHERE target_site=? AND scope_key=?').bind(site,scope).all()).results||[];
  return rows[0]?{revision:rows[0].revision,selections:JSON.parse(rows[0].selections_json)}:{revision:0,selections:[]};
 }
 async function setPreferences({site,scope,revision,selections,actorUid}){
  if(!targets.includes(site)||typeof scope!=='string'||!scope||scope.length>200||!Number.isSafeInteger(revision)||revision<0||!Array.isArray(selections)||selections.length>120||typeof actorUid!=='string'||!actorUid)throw new Error('Invalid preferences');
  const json=JSON.stringify(selections);
  const statement=revision===0
   ?db.prepare('INSERT INTO app_publication_preferences(target_site,scope_key,revision,selections_json,changed_by) VALUES(?,?,1,?,?) ON CONFLICT(target_site,scope_key) DO NOTHING').bind(site,scope,json,actorUid)
   :db.prepare('UPDATE app_publication_preferences SET revision=revision+1,selections_json=?,changed_by=?,changed_at=CURRENT_TIMESTAMP WHERE target_site=? AND scope_key=? AND revision=?').bind(json,actorUid,site,scope,revision);
  const result=await db.batch([statement,db.prepare('SELECT revision,selections_json FROM app_publication_preferences WHERE target_site=? AND scope_key=?').bind(site,scope)]);
  if(result[0]?.meta?.changes!==1)return null;
  const row=result[1]?.results?.[0];return row?{revision:row.revision,selections:JSON.parse(row.selections_json)}:null;
 }
 return {createPending,get,list,transition,getPreferences,setPreferences};
}
function createPublicationStore(db){return createPublicationRepository(db).createPending;}
module.exports={createPublicationStore,createPublicationRepository};
