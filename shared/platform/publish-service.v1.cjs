'use strict';
// Server-only domain service. No client role, URL or source metadata is trusted.
// Dependencies must be installed by trusted server composition, never request data.
const registry = require('./app-registry.v1.js');
class PublicationError extends Error {
  constructor(status, message) { super(message); this.status=status; }
}
function reject(status,message){throw new PublicationError(status,message);}
function createPublishService(deps={}) {
  return async function requestPublication({idToken,localId,targetSite}={}) {
    if(deps.enabled!==true)reject(503,'Publication disabled');
    for(const k of ['verifyIdentity','isDxSuperuser','readDxApp','createPending'])if(typeof deps[k]!=='function')reject(503,'Publication unavailable');
    if(typeof idToken!=='string'||!idToken||idToken.length>16000)reject(401,'Authentication required');
    const actor=await deps.verifyIdentity(idToken);
    if(!actor||typeof actor.uid!=='string'||!actor.uid||actor.emailVerified!==true)reject(401,'Authentication required');
    if(await deps.isDxSuperuser(actor)!==true)reject(403,'Not authorized');
    if(!['lf','ya','sr'].includes(targetSite))reject(400,'Invalid destination');
    if(typeof localId!=='string'||!localId.trim()||localId.length>200)reject(400,'Invalid app ID');
    // Only the trusted DX global catalog is in scope for this pilot.
    // Personal LF entries and other source catalogs cannot be exported here.
    const source=await deps.readDxApp(localId);
    if(!source||source.id!==localId)reject(404,'App not found');
    let app,record;
    try {app=registry.describe('dx','global',source);record=registry.publication(app,targetSite);}
    catch(_){reject(422,'Unsupported source app');}
    // Repository adapter must atomically create-or-return a pending/existing
    // record; it must never reactivate a revoked record on duplicate requests.
    const key=app.key+':'+targetSite;
    return deps.createPending({key,app,publication:record,actorUid:actor.uid});
  };
}
module.exports={createPublishService,PublicationError};
