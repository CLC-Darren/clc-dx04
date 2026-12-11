/* Cross-site App pilot. No writes to existing app catalogs or desktop layouts. */
(function(){
 'use strict';
 const script=document.currentScript,site=script?.dataset.platformSite;
 const labels={dx:'DX',lf:'Lin Family',ya:'CLC YA',sr:'CLC SR'};
 if(!Object.hasOwn(labels,site)||window.clcPlatformUI)return;
 const endpoint=(site==='dx'||location.origin==='https://clc-dx04.pages.dev')?location.origin+(window.CLCPath?window.CLCPath.r('/api/platform/v1'):'/api/platform/v1'):'https://clc-dx04.pages.dev/api/platform/v1';
 const names={pending:'待核准',active:'已發布',revoked:'已撤回'};
 const el=(tag,text,cls)=>{const e=document.createElement(tag);if(text!=null)e.textContent=text;if(cls)e.className=cls;return e;};
 const makeBtn=(text,fn)=>{const b=el('button',text,'clc-platform-button');b.type='button';b.addEventListener('click',fn);return b;};
 let auth=null,user=null,state=null,enabled=false,button=null,home=null,dialog=null,content=null,feedback=null,focusApp=null,busy=false,epoch=0,seq=0,refreshing=null;
 function style(){
  const s=el('style');s.textContent='.clc-platform[hidden],.clc-platform-button[hidden]{display:none!important}.clc-platform{font:inherit;color:inherit;margin:14px 0}.clc-platform-button{font:inherit;font-size:14px;font-weight:700;color:inherit;border:1px solid var(--border,#94a3b855);background:var(--btn,#94a3b81c);border-radius:10px;padding:8px 12px;cursor:pointer}.clc-platform-button:disabled{opacity:.45;cursor:default}.clc-platform-dialog{box-sizing:border-box;width:min(560px,calc(100% - 24px));max-height:85dvh;overflow:auto;border:1px solid var(--border,#94a3b855);border-radius:18px;padding:18px;background:var(--bg,#fff);color:var(--text,#0f172a);font:inherit;z-index:9999}.dark .clc-platform-dialog{background:var(--bg,#161924);color:var(--text,#f1f5f9)}.clc-platform-dialog::backdrop{background:rgba(0,0,0,.45)}.clc-platform-title{display:flex;align-items:center;justify-content:space-between;gap:10px;font-size:18px;font-weight:800;margin-bottom:12px}.clc-platform-row{display:flex;flex-direction:column;gap:6px;padding:10px 0;border-bottom:1px solid var(--border,#94a3b840)}.clc-platform-actions{display:flex;flex-wrap:wrap;gap:6px}.clc-platform-note{font-size:12px;opacity:.8;overflow-wrap:anywhere}.clc-platform-shortcuts{display:flex;gap:8px;flex-wrap:wrap;align-items:center}.clc-platform-message{font-size:13px;min-height:1.4em;margin:6px 0;overflow-wrap:anywhere}';
  document.head.append(s);
 }
 function current(){try{return auth?.currentUser||null;}catch(_){return null;}}
 function still(u){return !!u&&current()===u&&user===u;}
 function safeUrl(v){try{const u=new URL(v);return u.protocol==='https:'&&!u.username&&!u.password?u.href:null;}catch(_){return null;}}
 function reset(){state=null;busy=false;epoch++;seq++;if(dialog?.open)dialog.close();if(content)content.replaceChildren();render();}
 async function request(action,data={},u=user){
  if(!enabled||!still(u))throw new Error('請先登入本站');
  const token=await u.getIdToken();
  if(!still(u))throw new Error('登入狀態已變更');
  const r=await fetch(endpoint,{method:'POST',headers:{Authorization:'Bearer '+token,'Content-Type':'application/json'},body:JSON.stringify({site,action,...data}),cache:'no-store'});
  const b=await r.json();
  if(!still(u))throw new Error('登入狀態已變更');
  if(!r.ok||!b.ok)throw new Error(b.error||'目前無法連線');
  return b;
 }
 function message(s){if(feedback)feedback.textContent=s||'';}
 async function refresh(force=false){
  const u=user;if(!enabled||!still(u)){state=null;render();return null;}
  const mark=epoch;
  if(!force&&refreshing&&refreshing.mark===mark)return refreshing.promise;
  const id=++seq;
  const promise=(async()=>{
   try{const b=await request('list',{},u);if(mark!==epoch||id!==seq||!still(u))return null;state=b;render();return b;}
   catch(err){if(mark===epoch&&id===seq){state=null;render();message(err.message);}return null;}
   finally{if(refreshing?.id===id)refreshing=null;}
  })();
  refreshing={mark,id,promise};return promise;
 }
 function selected(record){return !!state?.preferences?.selections?.some(s=>s.key===record.key&&s.revision===record.revision);}
 function active(record){return record?.publication?.status==='active'&&!record.stale&&!!safeUrl(record.app?.url);}
 function getRecord(key){return state?.items?.find(r=>r.key===key);}
 async function mutate(action,data){
  if(busy||!state||!still(user))return;
  const u=user,mark=epoch;busy=true;render();message('處理中…');
  try{await request(action,data,u);if(mark!==epoch||!still(u))return;await refresh(true);if(mark===epoch)message('已更新');}
  catch(err){if(mark===epoch){await refresh(true);message(err.message);}}
  finally{if(mark===epoch){busy=false;render();}}
 }
 function arrange(record,move){
  if(!state?.canArrange||!active(record))return;
  const p=state.preferences||{revision:0,selections:[]},list=p.selections.map(x=>({...x}));
  const at=list.findIndex(x=>x.key===record.key);
  if(move===0){if(at>=0)list.splice(at,1);else list.push({key:record.key,revision:record.revision});}
  else{const next=at+move;if(at<0||next<0||next>=list.length)return;[list[at],list[next]]=[list[next],list[at]];}
  return mutate('preferences',{revision:p.revision,selections:list});
 }
 async function launch(key){
  if(!active(getRecord(key))||!still(user))return;
  const old=getRecord(key),u=user,mark=epoch;
  const pop=window.open('about:blank','_blank');
  if(!pop){message('請允許彈出視窗後重試');return;}
  try{pop.opener=null;}catch(_){}
  const b=await refresh(true),next=b?.items?.find(r=>r.key===key);
  if(!still(u)||mark!==epoch||!active(next)||next.revision!==old.revision||next.app.url!==old.app.url){pop.close();message('App 已更新或撤回，請重新選擇');return;}
  try{pop.location.replace(safeUrl(next.app.url));}catch(_){pop.close();}
 }
 function actionBtn(row,text,fn){const b=makeBtn(text,fn);b.disabled=busy;row.append(b);return b;}
 function renderRecord(record){
  const row=el('div',null,'clc-platform-row'),target=record.publication.targetSite;
  row.append(el('strong',record.app.name+' · '+(site==='dx'?labels[target]+' · ':'')+(record.stale?'來源已變更':names[record.publication.status]||'未知狀態')));
  if(record.app.url)row.append(el('div',record.app.url,'clc-platform-note'));
  const actions=el('div',null,'clc-platform-actions');row.append(actions);
  if(site==='dx'&&state.canManage){
   if(record.publication.status!=='revoked')actionBtn(actions,'撤回',()=>{if(confirm('撤回此站的 App 發布？'))mutate('revoke',{key:record.key,revision:record.revision});});
   if(record.stale||record.publication.status==='revoked')actionBtn(actions,'重新發布',()=>{if(confirm('重新發布後須由子站核准，原主畫面選取不會自動恢復。'))mutate('refresh',{key:record.key,revision:record.revision});});
  }else if(site!=='dx'){
   if(state.canManage&&record.publication.status==='pending'&&!record.stale)actionBtn(actions,'核准',()=>{if(confirm('核准此 App 供本站使用？'))mutate('accept',{key:record.key,revision:record.revision});});
   if(state.canManage&&record.publication.status!=='revoked')actionBtn(actions,'撤回本站',()=>{if(confirm('撤回此 App 在本站的發布？'))mutate('revoke',{key:record.key,revision:record.revision});});
   if(active(record)){
    actionBtn(actions,'開啟',()=>launch(record.key));
    if(state.canArrange){
     const chosen=selected(record);actionBtn(actions,chosen?'從主畫面移除':'加入主畫面',()=>arrange(record,0));
     if(chosen){const list=state.preferences.selections,i=list.findIndex(x=>x.key===record.key);const up=actionBtn(actions,'↑',()=>arrange(record,-1)),down=actionBtn(actions,'↓',()=>arrange(record,1));up.disabled=busy||i===0;down.disabled=busy||i===list.length-1;}
    }
   }
  }
  return row;
 }
 function render(){
  if(button)button.hidden=!state||!still(user);
  if(home){
   home.replaceChildren();home.hidden=true;
   if(state&&still(user)&&site!=='dx'){
    const rows=(state.preferences?.selections||[]).map(s=>getRecord(s.key)).filter(active);
    if(rows.length){home.hidden=false;home.append(el('div','授權 App','clc-platform-note'));const line=el('div',null,'clc-platform-shortcuts');for(const r of rows)line.append(makeBtn(r.app.name,()=>launch(r.key)));home.append(line);}
   }
  }
  if(!dialog?.open||!content)return;
  content.replaceChildren();if(!state||!still(user)){content.append(el('p','目前無法讀取授權 App'));return;}
  if(site==='dx'&&focusApp){
   content.append(el('strong',focusApp.name));
   const targets=el('div',null,'clc-platform-actions');
   for(const targetSite of ['lf','ya','sr']){
    const existing=state.items.some(r=>r.app.localId===focusApp.id&&r.publication.targetSite===targetSite);
    const b=actionBtn(targets,'發布至 '+labels[targetSite],()=>{if(confirm('將此 App 的名稱與網址發布給 '+labels[targetSite]+' 管理者？'))mutate('publish',{localId:focusApp.id,targetSite});});b.disabled=busy||existing;
   }
   content.append(targets);
  }
  const rows=state.items.filter(r=>!focusApp||r.app.localId===focusApp.id);
  if(!rows.length)content.append(el('p','目前沒有發布紀錄','clc-platform-note'));
  for(const r of rows)content.append(renderRecord(r));
 }
 function open(app=null){
  if(!state||!still(user)||site==='dx'&&!state.canManage)return;
  focusApp=site==='dx'?app:null;message('');if(!dialog.open)dialog.showModal();render();refresh();
 }
 function setup(){
  if(button)return;
  const target=site==='dx'?document.getElementById('dxCabinetList'):site==='lf'?document.getElementById('lfAll'):document.getElementById('homeApps');
  if(!target)return;
  style();button=makeBtn(site==='dx'?'跨站 App 管理':'授權 App',()=>open());button.classList.add('clc-platform');button.hidden=true;
  target.before(button);
  if(site!=='dx'){home=el('section',null,'clc-platform');home.hidden=true;const h=site==='lf'?document.getElementById('lfApps'):target;h?.after(home);}
  dialog=el('dialog',null,'clc-platform-dialog');dialog.setAttribute('aria-label','跨站 App 管理');
  const title=el('div',null,'clc-platform-title');title.append(el('span',site==='dx'?'跨站 App 管理':'本站授權 App'),makeBtn('關閉',()=>dialog.close()));
  feedback=el('div',null,'clc-platform-message');feedback.setAttribute('role','status');content=el('div');
  dialog.append(title,el('p','發布只提供捷徑，不會授予 App 內部資料的存取權限。','clc-platform-note'),feedback,content);document.body.append(dialog);
  dialog.addEventListener('close',()=>{content.replaceChildren();focusApp=null;message('');});
  const sync=u=>{if(user!==u){user=u;reset();}if(u)refresh();};
  function connect(){if(auth)return;try{auth=window.firebase?.auth?.();if(!auth)return;auth.onAuthStateChanged(sync);sync(auth.currentUser);}catch(_){auth=null;}}
  window.addEventListener('clc-admin-changed',()=>{connect();refresh();});window.addEventListener('lf-role-settled',()=>{connect();refresh();});
  window.addEventListener('focus',()=>refresh());document.addEventListener('visibilitychange',()=>{if(!document.hidden)refresh();});
  connect();
 }
 function eligible(a){if(!a||typeof a.id!=='string'||!a.id||typeof a.url!=='string'||!a.url.trim()||Array.isArray(a.menu)&&a.menu.length)return false;try{const u=new URL(a.url,'https://clc-dx04.pages.dev/');return !!safeUrl(u.href);}catch(_){return false;}}
 function boot(){fetch(endpoint,{cache:'no-store'}).then(r=>r.ok?r.json():null).then(b=>{enabled=b?.enabled===true;if(enabled)setup();}).catch(()=>{});}
 window.clcPlatformUI=Object.freeze({canPublish:a=>site==='dx'&&!!state?.canManage&&still(user)&&eligible(a),openForApp:a=>{if(eligible(a))open({id:a.id,name:String(a.name||a.id)});}});
 if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',boot,{once:true});else boot();
})();
