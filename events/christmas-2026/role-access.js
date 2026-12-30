// Christmas-only delegated access. The fixed Identity Engine superusers remain immutable.
import {superusers} from './firebase-config.js';
export const emailOf=u=>u?.emailVerified?String(u.email||'').trim().toLowerCase():'';
export const isOwner=u=>superusers.includes(emailOf(u));
export const accountRef=(sdk,db,email)=>sdk.doc(db,'christmas2026','main','admins',email);
const allowed=s=>s.exists()&&s.data().role==='admin'&&s.data().active===true;
export async function hasChristmasAccess(sdk,db,user){
  if(isOwner(user))return true;
  const email=emailOf(user);
  if(!email)return false;
  try{return allowed(await sdk.getDocFromServer(accountRef(sdk,db,email)))}catch{return false}
}
export function watchChristmasAccess(sdk,db,user,callback){
  if(isOwner(user)){callback(true);return ()=>{}}
  const email=emailOf(user);
  if(!email){callback(false);return ()=>{}}
  return sdk.onSnapshot(accountRef(sdk,db,email),{includeMetadataChanges:true},s=>{if(s.metadata.fromCache||s.metadata.hasPendingWrites)return;callback(allowed(s))},()=>callback(false));
}
