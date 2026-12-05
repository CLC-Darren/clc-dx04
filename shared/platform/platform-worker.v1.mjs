import auth from './firebase-access.v1.cjs';
import api from './platform-api.v1.cjs';
import store from './publication-store.v1.cjs';
const identity=auth.createFirebaseAccess();
export async function handlePlatform(request,env){
 const enabled=env.PLATFORM_ENABLED==='1'&&!!env.PLATFORM_DB;
 let repo=null;
 if(enabled)try{repo=store.createPublicationRepository(env.PLATFORM_DB);}catch(_){}
 const ready=async()=>{if(!repo)return false;try{await env.PLATFORM_DB.prepare('SELECT revision FROM app_publications LIMIT 1').all();await env.PLATFORM_DB.prepare('SELECT revision FROM app_publication_events LIMIT 1').all();await env.PLATFORM_DB.prepare('SELECT revision FROM app_publication_preferences LIMIT 1').all();return true;}catch(_){return false;}};
 return api.createPlatformApi({enabled:enabled&&!!repo,pilotOnly:env.PLATFORM_PILOT_ONLY!=='0',repo,ready,authenticate:identity.authenticate,readCatalog:identity.readCatalog})(request);
}
