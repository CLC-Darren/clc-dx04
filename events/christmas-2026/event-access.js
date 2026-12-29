// Shared access state for the Christmas page, meal editor and branch-report pages.
let state={ready:false,available:false,siteOpen:true,submissionsOpen:true,error:''};
let started=false;
const listeners=new Set();
export const accessState=()=>state;
export const canViewEvent=admin=>!!admin||(state.ready&&state.siteOpen);
export const canSubmitEvent=admin=>!!admin||(state.ready&&state.siteOpen&&state.submissionsOpen);
export function onAccessChange(listener){listeners.add(listener);return ()=>listeners.delete(listener)}
function publish(next){const previous=state;state=next;for(const listener of listeners)listener(state,previous)}
export function startEventAccess(db,sdk){
  if(started)return;
  started=true;
  const ref=sdk.doc(db,'christmas2026','main','eventSettings','access');
  sdk.onSnapshot(ref,{includeMetadataChanges:true},snap=>{
    if(snap.metadata?.fromCache&&!state.ready)return;
    const data=snap.data()||{};
    const next={ready:true,available:true,siteOpen:data.siteOpen!==false,submissionsOpen:data.submissionsOpen!==false,error:''};
    if(JSON.stringify(next)!==JSON.stringify(state))publish(next);
  },error=>{
    // Before new rules are published, preserve existing public operation; disable management switches.
    // Other connection failures hide public data until the availability state can be confirmed.
    if(error.code==='permission-denied')publish({ready:true,available:false,siteOpen:true,submissionsOpen:true,error:error.code});
    else publish({...state,ready:false,available:false,error:error.code||'unknown'});
  });
}
export async function setEventAccess(db,sdk,next){
  if(!state.available)throw new Error('請先發布新版 Firestore Rules');
  await sdk.setDoc(sdk.doc(db,'christmas2026','main','eventSettings','access'),{siteOpen:!!next.siteOpen,submissionsOpen:!!next.submissionsOpen,updatedAt:sdk.serverTimestamp()});
}
