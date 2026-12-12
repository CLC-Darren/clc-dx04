import {prepareReminder, reminderClient} from './client.mjs'
// A widget reads this canonical record; never copies its due/state into an independent scheduler.
export function linkedReminder({source, recordId, post, digest=async text=>{
 const bytes=await crypto.subtle.digest('SHA-256',new TextEncoder().encode(text))
 return [...new Uint8Array(bytes)].map(b=>b.toString(16).padStart(2,'0')).join('')
}}){
 if(!/^[a-z][a-z0-9_-]{0,40}$/.test(source)||typeof recordId!=='string'||!recordId.trim()||recordId.length>512||typeof post!=='function')throw Error('invalid reminder link')
 const idPromise=Promise.resolve().then(()=>digest(JSON.stringify([source,recordId]))).then(hash=>{
  if(!/^[a-f0-9]{64}$/.test(hash))throw Error('invalid digest')
  return 'linked-'+hash
 })
 const client=reminderClient(post)
 async function read(){
  const id=await idPromise
  const response=await post({action:'get',id})
  if(response.status===404)return null
  if(!response.ok)throw Object.assign(Error('Reminder read failed'),{status:response.status})
  const row=await response.json()
  if(row?.id!==id||row.source!==source||!Number.isSafeInteger(row.rev)||row.rev<1||typeof row.state!=='string'||!Number.isFinite(row.due))throw Error('Unverified linked reminder')
  return row
 }
 function revision(expectedRev){if(!Number.isSafeInteger(expectedRev)||expectedRev<0||expectedRev===Number.MAX_SAFE_INTEGER)throw Error('invalid expected revision');return expectedRev+1}
 async function set({title,at,expectedRev,final=true,ambiguous=false}){
  const id=await idPromise
  const prepared=prepareReminder({id,source,rev:revision(expectedRev),title,at,final,ambiguous})
  if(prepared.state!=='ready')return prepared
  // Use the revision actually displayed to the user. Identical retries are idempotent.
  // The server rejects stale/conflicting revisions; do not automatically overwrite a newer edit.
  const row=await client(prepared.command)
  return {state:row.state,row}
 }
 async function cancel(expectedRev){
  return client({action:'cancel',id:await idPromise,source,rev:revision(expectedRev)})
 }
 return {id:idPromise,read,set,cancel}
}
