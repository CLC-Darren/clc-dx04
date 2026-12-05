'use strict';
// Cloudflare D1 adapter contract. No binding creation or live calls on import.
function createPublicationStore(db) {
 if(!db||typeof db.prepare!=='function')throw new Error('Private publication store unavailable');
 return async function createPending({key,app,publication,actorUid}) {
  if(!app||!publication||publication.status!=='pending'||app.ownerSite!=='dx'||publication.ownerSite!=='dx'||publication.appKey!==app.key||!['lf','ya','sr'].includes(publication.targetSite)||key!==app.key+':'+publication.targetSite||typeof actorUid!=='string'||!actorUid)throw new Error('Invalid pending record');
  const insert=db.prepare("INSERT INTO app_publications (publication_key,app_key,owner_site,target_site,app_json,status,created_by) VALUES (?,?,?,?,?,'pending',?) ON CONFLICT(publication_key) DO NOTHING").bind(key,app.key,'dx',publication.targetSite,JSON.stringify(app),actorUid);
  const select=db.prepare("SELECT publication_key,app_key,owner_site,target_site,app_json,status,created_by,created_at FROM app_publications WHERE publication_key=?").bind(key);
  // D1 batch is transactional; first writer wins, never overwrite existing status.
  const results=await db.batch([insert,select]);
  const row=results[1]?.results?.[0];
  if(!row)throw new Error('Publication record unavailable');
  return {key:row.publication_key,app:JSON.parse(row.app_json),publication:{schemaVersion:1,appKey:row.app_key,ownerSite:row.owner_site,targetSite:row.target_site,status:row.status},createdBy:row.created_by,createdAt:row.created_at};
 };
}
module.exports={createPublicationStore};
