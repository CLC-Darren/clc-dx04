/* Shared Snapshot Engine v1 — lifecycle only; host owns auth, rendering and persistence scope. */
(function(root,factory){const api=factory();if(typeof module!=='undefined'&&module.exports)module.exports=api;else root.CLCSnapshotEngine=api;})(typeof window!=='undefined'?window:globalThis,function factory(){
  const version='1.0.0', maxAge=24*60*60*1000;
  function inspect(record,{revision,owner,maxAgeMs=maxAge,now=Date.now()}={}){
    let reason='fresh';
    if(!record||typeof record!=='object')reason='missing';
    else if(typeof revision!=='string'||!revision||record.revision!==revision)reason='revision';
    else if(owner!==undefined&&record.owner!==owner)reason='owner';
    else if(!Number.isFinite(record.at)||record.at<=0||record.at>now||now-record.at>maxAgeMs)reason='expired';
    return {valid:reason==='fresh',reason,at:Number.isFinite(record?.at)?record.at:null,revision:record?.revision??null,ageMs:Number.isFinite(record?.at)?now-record.at:null};
  }
  function stamp(payload,revision,owner,now=Date.now()){return {...payload,revision,owner,at:now};}
  function serverConfirmed(metadata){return !!metadata&&!metadata.fromCache&&!metadata.hasPendingWrites;}
  function read(storage,key,options){try{const r=JSON.parse(storage.getItem(key)||'null');return inspect(r,options).valid?r:null;}catch(_){return null;}}
  function write(storage,key,record){try{storage.setItem(key,JSON.stringify(record));return true;}catch(_){return false;}}
  function markUploaded(storage,key,response,now=Date.now()){if(!response?.ok)return false;try{storage.setItem(key,String(now));return true;}catch(_){return false;}}
  return Object.freeze({version,maxAge,inspect,stamp,serverConfirmed,read,write,markUploaded});
});
