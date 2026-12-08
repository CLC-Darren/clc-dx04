/* Shared Quick Drop — LF / DX adapters, existing Firebase session. */
(() => {
 const endpoint=()=>window.CLC_QUICK_DROP_ENDPOINT || 'https://quick-drop.darren710404.workers.dev';
 let dialog, activeUser, busy=false, controller, adapter, draftOwner='', draftText='', opener;
 const tiles=new Set(); let feedbackTimer, noteTimer, noteEpoch=0, noteLoading=false, noteWrite=false, noteBusy=false, noteSignature='', tab='files';
 function feedback(state,label='',pct=0){clearTimeout(feedbackTimer);for(const t of tiles){if(!t.isConnected){tiles.delete(t);continue;}t.dataset.qdState=state;const s=t.querySelector('.qd-tile-status');if(s)s.textContent=label;const bar=t.querySelector('.qd-tile-bar');if(bar)bar.style.width=pct+'%';}if(state==='done')feedbackTimer=setTimeout(()=>feedback('idle'),3500);}
 function init(options){const user=options?.getUser?.();if(!user||!['lf','dx'].includes(options.site))return false;if(busy)return adapter?.site===options.site&&activeUser===user.uid;const owner=options.site+':'+user.uid;if(draftOwner!==owner){draftOwner=owner;draftText='';if(dialog)q('noteText').value='';}adapter=options;activeUser=user.uid;controller=new AbortController();if(!dialog)mount();return true;}
 const tickets=new Map();
 const fmt=n=>n>=1e9?(n/1e9).toFixed(2)+' GB':n>=1e6?(n/1e6).toFixed(1)+' MB':Math.ceil(n/1024)+' KB';
 function button(label,fn){const b=document.createElement('button');b.type='button';b.textContent=label;b.onclick=fn;return b;}
 async function api(path,method='GET',body){
  if(!endpoint())throw Error('Quick Drop 尚未完成 Cloudflare 設定');
  const user=adapter?.getUser();if(!user||user.uid!==activeUser)throw Error('請重新登入');
  const headers={Authorization:'Bearer '+await user.getIdToken(),'X-Quick-Drop-Site':adapter.site};
  if(body&&!(body instanceof Blob)){headers['Content-Type']='application/json';body=JSON.stringify(body);}
  const send=()=>fetch(endpoint().replace(/\/$/,'')+path,{method,headers,body,signal:controller?.signal,cache:'no-store'});
  let r=await send();
  if(r.status===401&&method==='GET'){headers.Authorization='Bearer '+await user.getIdToken(true);r=await send();}
  const data=await r.json();if(!r.ok)throw Error(data.error||'操作失敗');return data;
 }
 function mount(){
  dialog=document.createElement('dialog');dialog.className=adapter.site==='lf'?'lf-dialog':'clc-quick-drop-dialog';dialog.id='lfQuickDrop';
  dialog.setAttribute('aria-labelledby','lfQDTitle');
  const theme=()=>{const dark=document.documentElement.classList.contains('dark')||document.body.classList.contains('dark')||getComputedStyle(document.documentElement).colorScheme==='dark';for(const [k,v] of Object.entries(dark?{'bg':'#1b2029','fg':'#f1f5f9','muted':'#b8c2cf','btn':'#303844'}:{'bg':'#ffffff','fg':'#17212b','muted':'#52616d','btn':'#edf1f4'}))dialog.style.setProperty('--qd-dialog-'+k,v);};theme();dialog.addEventListener('qd-theme',theme);
  dialog.setAttribute('closedby','closerequest');dialog.addEventListener('cancel',e=>{if(noteBusy)e.preventDefault();});
  let outsideDown=false;
  const outside=e=>{const r=dialog.getBoundingClientRect();return e.target===dialog&&(e.clientX<r.left||e.clientX>=r.right||e.clientY<r.top||e.clientY>=r.bottom);};
  dialog.addEventListener('pointerdown',e=>{outsideDown=outside(e);});
  dialog.addEventListener('click',e=>{if(outsideDown&&outside(e)&&!noteBusy)dialog.close();outsideDown=false;});
  dialog.innerHTML='<style>#lfQuickDrop{width:min(92vw,520px);max-height:calc(100dvh - 24px);overflow:auto;overscroll-behavior:contain;margin:auto;padding:0;border:0;border-radius:20px;background:var(--qd-dialog-bg);color:var(--qd-dialog-fg);font:inherit;box-shadow:var(--shadow,0 12px 60px #0004)}#lfQuickDrop::backdrop{background:rgba(5,15,28,.6)}#lfQuickDrop .qd-body{padding:22px;display:flex;flex-direction:column;gap:12px}#lfQuickDrop h3{margin:0;font-size:18px;font-weight:800}#lfQuickDrop .qd-actions{display:flex;justify-content:flex-end;gap:8px;margin-top:4px;flex-wrap:wrap}#lfQuickDrop .qd-row{display:flex;align-items:center;gap:8px;padding:10px 0;border-bottom:1px solid var(--border,#8fbfb044)}#lfQuickDrop .qd-name{flex:1;min-width:0;overflow-wrap:anywhere}#lfQuickDrop button{font-family:inherit;font-size:15px;font-weight:700;color:inherit;background:var(--qd-dialog-btn);border:0;border-radius:12px;min-height:42px;padding:0 14px;cursor:pointer}#lfQuickDrop button:disabled{opacity:.5;cursor:default}#lfQuickDrop .qd-drop{border:1px dashed var(--teal,#4e8b7e);border-radius:12px;padding:18px;text-align:center}#lfQuickDrop progress{width:100%;accent-color:var(--teal,#4e8b7e)}#lfQuickDrop progress[hidden],#lfQuickDrop input[hidden]{display:none}#lfQuickDrop small{font-size:13px;color:var(--qd-dialog-muted);line-height:1.6}#lfQuickDrop [data-q="status"]{font-size:13px;overflow-wrap:anywhere}#lfQuickDrop [data-q="status"]:empty{display:none}</style><div class="qd-body"><h3 id="lfQDTitle">Quick Drop</h3><div data-q="usage"></div><progress data-q="capacity" max="5000000000" value="0"></progress><div class="qd-drop"><button type="button" data-q="choose">＋ 上傳檔案</button><input type="file" multiple hidden data-q="input"><div><small>拖曳或選取檔案・單檔 2 GB</small></div></div><div data-q="status" role="status"></div><progress data-q="progress" max="100" value="0" hidden></progress><div data-q="list"></div><small>總容量 5 GB・檔案上傳完成滿 30 天自動清除</small><div class="qd-actions"><button type="button" data-q="refresh">重新整理</button><button type="button" data-q="close">關閉</button></div></div>';
  const extra=document.createElement('style');extra.textContent='#lfQuickDrop [hidden]{display:none!important}#lfQuickDrop .qd-tabs{display:flex;gap:6px;border-bottom:1px solid var(--border,#8fbfb044);padding-bottom:8px}#lfQuickDrop .qd-tabs button{flex:1;background:transparent}#lfQuickDrop .qd-tabs button[aria-selected=true]{background:var(--qd-dialog-btn);color:var(--teal,#4e8b7e)}#lfQuickDrop .qd-panel{display:flex;flex-direction:column;gap:10px;min-height:0}#lfQuickDrop .qd-note-list{display:flex;flex-direction:column;gap:10px;max-height:40dvh;overflow:auto;overscroll-behavior:contain;padding:2px}#lfQuickDrop .qd-note{background:var(--qd-dialog-btn);border-radius:14px 14px 4px 14px;padding:12px;min-width:0}#lfQuickDrop .qd-note-text{white-space:pre-wrap;overflow-wrap:anywhere;user-select:text;font-size:15px;line-height:1.55}#lfQuickDrop .qd-note-meta{display:flex;align-items:center;justify-content:space-between;gap:6px;flex-wrap:wrap;margin-top:8px}#lfQuickDrop .qd-note-meta button{font-size:13px;min-height:32px;padding:0 9px;background:var(--qd-dialog-bg)}#lfQuickDrop textarea{box-sizing:border-box;width:100%;resize:vertical;min-height:86px;max-height:30dvh;padding:12px;border:1px solid var(--border,#8fbfb088);border-radius:12px;font:inherit;font-size:16px;color:inherit;background:var(--qd-dialog-bg)}#lfQuickDrop .qd-compose{display:flex;align-items:center;justify-content:space-between;gap:8px}#lfQuickDrop [data-q=noteSend]{background:var(--teal,#4e8b7e);color:white}#lfQuickDrop .qd-actions .qd-clear{color:#c65d56;margin-right:auto;align-self:center}#lfQuickDrop .qd-actions{align-items:center;flex-wrap:nowrap}#lfQuickDrop .qd-actions button{padding-inline:clamp(8px,2vw,14px);white-space:nowrap}';dialog.prepend(extra);
  const layout=document.createElement('style');layout.textContent=`
#lfQuickDrop{box-sizing:border-box;position:fixed;inset:0;width:min(92vw,520px);max-width:calc(100vw - 24px);max-height:calc(100vh - 24px);max-height:min(90dvh,calc(100dvh - 24px));margin:auto;border-radius:20px!important;overflow:hidden}
#lfQuickDrop[open]{display:flex;flex-direction:column}
#lfQuickDrop .qd-body{box-sizing:border-box;flex:1 1 auto;min-height:0;max-height:inherit;padding:16px 22px;overflow:hidden;gap:10px}
#lfQuickDrop .qd-header{display:flex;align-items:center;justify-content:space-between;gap:12px;flex:0 0 auto}
#lfQuickDrop .qd-header h3{min-width:0}
#lfQuickDrop .qd-header button{width:44px;height:44px;min-height:44px;flex:0 0 44px;padding:0;border-radius:50%;display:grid;place-items:center;background:var(--qd-dialog-btn)}
#lfQuickDrop .qd-header button svg{width:20px;height:20px;pointer-events:none}
#lfQuickDrop .qd-tabs,#lfQuickDrop .qd-actions{flex:0 0 auto}
#lfQuickDrop .qd-panel{flex:1 1 auto;min-height:0;overflow:auto;overscroll-behavior:contain;-webkit-overflow-scrolling:touch;padding:1px}
#lfQuickDrop .qd-panel>*{flex-shrink:0}
#lfQuickDrop .qd-actions{align-items:center;flex-wrap:nowrap;border-top:1px solid var(--border,#8fbfb044);padding-top:10px;margin-top:0}
#lfQuickDrop .qd-actions button,#lfQuickDrop .qd-tabs button,#lfQuickDrop .qd-note-meta button{min-height:44px}
@media(max-width:639px){
 #lfQuickDrop{inset:auto 0 0;top:auto;bottom:0;margin:0 auto;width:100%;max-width:100%;max-height:90vh;max-height:min(90dvh,calc(100dvh - env(safe-area-inset-top,0px) - 8px));border-radius:20px 20px 0 0!important}
 #lfQuickDrop .qd-body{padding:14px max(16px,env(safe-area-inset-right,0px)) max(14px,env(safe-area-inset-bottom,0px)) max(16px,env(safe-area-inset-left,0px))}
}
`;dialog.append(layout);
  const body=dialog.querySelector('.qd-body'),heading=body.querySelector('h3'),actions=body.querySelector('.qd-actions');
  const header=document.createElement('div');header.className='qd-header';heading.before(header);header.append(heading);
  const close=actions.querySelector('[data-q=close]');close.textContent='';close.setAttribute('aria-label','關閉 Quick Drop');close.title='關閉 Quick Drop';close.innerHTML='<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18"/></svg>';header.append(close);
  const tabs=document.createElement('div');tabs.className='qd-tabs';tabs.setAttribute('role','tablist');
  for(const [key,label] of [['files','Files'],['notes','Notes']]){const b=button(label,()=>switchTab(key));b.dataset.q=key+'Tab';b.id='qd-'+key+'-tab';b.setAttribute('role','tab');b.setAttribute('aria-controls','qd-'+key+'-panel');tabs.append(b);}
  header.after(tabs);
  const files=document.createElement('div');files.id='qd-files-panel';files.dataset.q='filesPanel';files.className='qd-panel';files.setAttribute('role','tabpanel');files.setAttribute('aria-labelledby','qd-files-tab');
  for(let node=tabs.nextElementSibling;node&&node!==actions;){const next=node.nextElementSibling;files.append(node);node=next;}body.insertBefore(files,actions);
  const clear=button('全部清除',()=>void clearFiles());clear.className='qd-clear';clear.dataset.q='clearFiles';clear.disabled=true;actions.prepend(clear);
  const notes=document.createElement('div');notes.id='qd-notes-panel';notes.dataset.q='notesPanel';notes.className='qd-panel';notes.setAttribute('role','tabpanel');notes.setAttribute('aria-labelledby','qd-notes-tab');notes.hidden=true;
  notes.innerHTML='<div data-q="noteList" class="qd-note-list" aria-label="留言"></div><div data-q="noteStatus" role="status"></div><textarea data-q="noteText" aria-label="輸入留言" placeholder="貼上文字、網址或備忘…" maxlength="16000" disabled></textarea><div class="qd-compose"><small data-q="noteCount">0 / 16000</small><button type="button" data-q="noteSend" disabled>送出</button></div><small>跨裝置同步・留言保留 30 天後自動清除</small><button type="button" class="qd-clear" data-q="clearNotes" disabled>全部清除</button>';
  const notesClear=notes.querySelector('[data-q=clearNotes]');notesClear.hidden=true;actions.prepend(notesClear);body.insertBefore(notes,actions);document.body.append(dialog);
  const draft=notes.querySelector('[data-q=noteText]');draft.oninput=syncDraft;notes.querySelector('[data-q=noteSend]').onclick=()=>void sendNote();notesClear.onclick=()=>void clearNotes();draft.addEventListener('keydown',e=>{if((e.ctrlKey||e.metaKey)&&e.key==='Enter'){e.preventDefault();void sendNote();}});

  const q=k=>dialog.querySelector('[data-q="'+k+'"]');
  q('choose').onclick=()=>q('input').click();q('input').onchange=()=>{const files=[...q('input').files];q('input').value='';void upload(files);};
  const drop=dialog.querySelector('.qd-drop');drop.ondragover=e=>e.preventDefault();drop.ondrop=e=>{e.preventDefault();if(!q('choose').disabled)void upload([...e.dataTransfer.files]);};
  q('refresh').onclick=()=>tab==='notes'?void refreshNotes(true):void refresh();q('close').onclick=()=>{if(!noteBusy)dialog.close();};
  dialog.addEventListener('close',()=>{stopNotes();q('close').disabled=false;q('noteText').value=draftText;q('noteList').replaceChildren();q('noteStatus').textContent='';if(!busy)controller?.abort();tickets.clear();q('list').replaceChildren();q('choose').disabled=true;if(opener?.isConnected&&typeof opener.focus==='function')opener.focus({preventScroll:true});opener=null;});
 }
 const q=k=>dialog.querySelector('[data-q="'+k+'"]');
 const status=t=>q('status').textContent=t;
 function stopNotes(){clearInterval(noteTimer);noteTimer=null;noteEpoch++;noteLoading=false;noteWrite=false;noteBusy=false;noteSignature='';}
 function syncDraft(){const input=q('noteText');draftText=input.value;q('close').disabled=noteBusy;q('noteCount').textContent=input.value.length+' / 16000';input.disabled=!noteWrite||noteBusy;q('noteSend').disabled=!noteWrite||noteBusy||!input.value.trim();q('clearNotes').disabled=!noteWrite||noteBusy||!q('noteList').querySelector('.qd-note');q('filesTab').disabled=noteBusy;}
 function switchTab(key){if(noteBusy)return;stopNotes();tab=key;for(const k of ['files','notes']){q(k+'Tab').setAttribute('aria-selected',String(k===key));q(k+'Panel').hidden=k!==key;q(k==='files'?'clearFiles':'clearNotes').hidden=k!==key;}if(key==='notes'){q('noteList').replaceChildren();q('noteStatus').textContent='讀取留言中…';syncDraft();void refreshNotes();noteTimer=setInterval(()=>{if(!document.hidden)void refreshNotes();},5000);}else{q('filesTab').disabled=false;void refresh();}}
 async function refreshNotes(force=false){
  if(noteLoading||noteBusy||!dialog.open||tab!=='notes')return;const epoch=noteEpoch;noteLoading=true;
  try{
   const d=await api('/notes');if(epoch!==noteEpoch||!dialog.open||tab!=='notes')return;
   if(!Array.isArray(d.notes))throw Error('留言服務尚未完成更新');
   noteWrite=!!d.write;const st=q('noteStatus');if(!d.write)st.textContent='目前為唯讀權限';else if(st.textContent==='讀取留言中…'||st.textContent==='目前為唯讀權限')st.textContent='';
   const signature=JSON.stringify([d.write,d.notes.map(n=>n.id)]);if(!force&&signature===noteSignature){syncDraft();return;}noteSignature=signature;
   const list=q('noteList'),follow=list.scrollHeight-list.scrollTop-list.clientHeight<60||!list.children.length,scroll=list.scrollTop;list.replaceChildren();
   for(const n of d.notes){const card=document.createElement('div');card.className='qd-note';const text=document.createElement('div');text.className='qd-note-text';text.textContent=n.text;const meta=document.createElement('div');meta.className='qd-note-meta';const when=document.createElement('small');when.textContent=new Date(n.created).toLocaleString('zh-TW',{month:'numeric',day:'numeric',hour:'2-digit',minute:'2-digit',hour12:false});const buttons=document.createElement('div');buttons.style.cssText='display:flex;gap:6px';
    buttons.append(button('複製',async()=>{try{await navigator.clipboard.writeText(n.text);st.textContent='已複製';}catch(_){st.textContent='請選取文字後複製';}}));
    if(d.write)buttons.append(button('刪除',()=>{if(confirm('確定刪除這則留言？'))void mutateNotes('/notes/'+encodeURIComponent(n.id),'DELETE',undefined,'已刪除');}));meta.append(when,buttons);card.append(text,meta);list.append(card);}
   if(!d.notes.length)list.textContent='目前沒有留言';if(follow)list.scrollTop=list.scrollHeight;else list.scrollTop=scroll;syncDraft();
  }catch(e){if(epoch===noteEpoch&&dialog.open){noteWrite=false;q('noteList').replaceChildren();noteSignature='';syncDraft();q('noteStatus').textContent=e.message;}}finally{if(epoch===noteEpoch)noteLoading=false;}
 }
 async function mutateNotes(path,method,body,success){if(!noteWrite||noteBusy||tab!=='notes')return;const epoch=++noteEpoch;noteLoading=false;noteBusy=true;syncDraft();q('noteStatus').textContent='處理中…';try{await api(path,method,body);if(epoch!==noteEpoch)return;if(method==='POST'){draftText='';q('noteText').value='';}q('noteStatus').textContent=success;}catch(e){if(epoch===noteEpoch)q('noteStatus').textContent=e.message;}finally{if(epoch===noteEpoch){noteBusy=false;syncDraft();await refreshNotes(true);if(method==='POST')q('noteList').scrollTop=q('noteList').scrollHeight;}}}
 function sendNote(){const text=q('noteText').value;if(text.trim())return mutateNotes('/notes','POST',{text},'已送出');}
 function clearNotes(){if(noteWrite&&!noteBusy&&confirm('確定清除所有留言？LF 與 DX 共用的留言都將永久刪除。'))return mutateNotes('/notes','DELETE',undefined,'已清除所有留言');}
 async function clearFiles(){if(busy||q('clearFiles').disabled||!confirm('確定清除所有檔案？LF 與 DX 共用的已上傳檔案將永久刪除。'))return;busy=true;q('clearFiles').disabled=true;q('choose').disabled=true;try{const d=await api('/clear','DELETE');status('已清除 '+d.count+' 個檔案');tickets.clear();}catch(e){status(e.message);}finally{busy=false;if(dialog.open)await refresh();}}

 async function refresh(){
  q('choose').disabled=true;q('clearFiles').disabled=true;
  try{
   const d=await api('/list');if(!dialog.open)return;
   q('usage').textContent=fmt(d.used)+' / 5 GB';q('capacity').value=d.used;
   q('choose').disabled=busy||!d.write;q('clearFiles').disabled=busy||!d.write||!d.files.length;q('list').replaceChildren();
   for(const f of d.files.sort((a,b)=>b.expires-a.expires)){
    const row=document.createElement('div');row.className='qd-row';
    const name=document.createElement('div');name.className='qd-name';name.textContent=f.name;
    const details=document.createElement('small');details.textContent=fmt(f.size)+' ・ '+Math.ceil((f.expires-Date.now())/86400000)+' 天後清除';name.append(document.createElement('br'),details);
    row.draggable=true;
    // Prefetch short-lived download ticket for Chromium DownloadURL drag; click remains universal.
    const prepare=async()=>{try{const d=await api('/ticket/'+f.id,'POST');tickets.set(f.id,{ticket:d.ticket,at:Date.now()});}catch(_){}};
    row.addEventListener('pointerenter',()=>{const t=tickets.get(f.id);if(!t||Date.now()-t.at>60000)void prepare();});
    row.addEventListener('dragstart',e=>{const t=tickets.get(f.id);if(!t||Date.now()-t.at>90000){e.preventDefault();void prepare();status('正在準備拖曳下載，請再拖一次或點擊下載');return;}e.dataTransfer.effectAllowed='copy';e.dataTransfer.setData('DownloadURL','application/octet-stream:'+f.name.replace(/[:\r\n]/g,'_')+':'+endpoint().replace(/\/$/,'')+'/download/'+t.ticket);});
    const dl=button('下載',async()=>{try{const d=await api('/ticket/'+f.id,'POST');const a=document.createElement('a');a.href=endpoint().replace(/\/$/,'')+'/download/'+d.ticket;a.referrerPolicy='no-referrer';a.click();}catch(e){status(e.message);}});
    const icon=document.createElement('span');icon.className='qd-file-icon';const ext=f.name.split('.').pop().toLowerCase();const image=['jpg','jpeg','png','webp','gif','avif'].includes(ext);icon.textContent=image?'▧':({pdf:'PDF',doc:'W',docx:'W',xls:'X',xlsx:'X',ppt:'P',pptx:'P',zip:'ZIP',mp4:'▶',mp3:'♫'}[ext]||'FILE');icon.style.cssText='flex:0 0 38px;text-align:center;font-size:11px;font-weight:700;color:var(--teal,#548e80);border:1px solid currentColor;border-radius:6px;padding:8px 2px';row.append(icon,name,dl);if(image&&f.size<=25*1024*1024){const preview=button('預覽',async()=>{try{const d=await api('/ticket/'+f.id,'POST');const res=await fetch(endpoint()+'/download/'+d.ticket,{cache:'no-store'});if(!res.ok)throw Error('圖片讀取失敗');const blob=await res.blob();const url=URL.createObjectURL(blob);const view=document.createElement('dialog');const img=document.createElement('img');img.src=url;img.alt=f.name;img.style.cssText='max-width:85vw;max-height:75dvh;object-fit:contain;display:block';view.append(img,button('關閉',()=>view.close()));view.addEventListener('close',()=>{URL.revokeObjectURL(url);view.remove();});document.body.append(view);view.showModal();}catch(e){status(e.message);}});row.append(preview);}
    if(d.write)row.append(button('刪除',async()=>{if(!confirm('確定刪除 '+f.name+'？'))return;try{await api('/delete/'+f.id,'DELETE');await refresh();}catch(e){status(e.message);}}));
    q('list').append(row);
   }
   if(!d.files.length)q('list').textContent='目前沒有檔案';
  }catch(e){if(dialog.open)status(e.message);}
 }
 async function upload(files){
  if(busy||!files.length)return;
  busy=true;q('choose').disabled=true;q('clearFiles').disabled=true;q('progress').hidden=false;feedback('upload','準備上傳',0);let completed=0,failed=false;
  try{
   for(const f of files){
    let id;
    try{
     status('上傳：'+f.name);q('progress').value=0;feedback('upload','上傳中 0%',0);
     const d=await api('/start','POST',{name:f.name,size:f.size});id=d.id;
     for(let offset=0,n=1;offset<f.size;offset+=d.partSize,n++){
      const part=f.slice(offset,offset+d.partSize);
      await api('/part/'+id+'/'+n,'PUT',part);q('progress').value=Math.min(99,(offset+part.size)/f.size*100);feedback('upload','上傳中 '+Math.floor(q('progress').value)+'%',q('progress').value);
     }
     await api('/finish/'+id,'POST');status('已上傳：'+f.name);completed++;
    }catch(e){failed=true;if(id)try{await api('/delete/'+id,'DELETE');}catch(_){}status(e.message);feedback('error',e.message);break;}
   }
  }finally{busy=false;q('progress').hidden=true;if(!failed)feedback('done','✓ 已上傳 '+completed+' 個檔案',100);if(dialog.open)await refresh();}
 }
 const style=document.createElement('style');style.textContent='.qd-tile{container-type:inline-size;position:relative;display:flex!important;align-items:center;justify-content:center;width:100%;height:100%;box-sizing:border-box;padding:7px;border-radius:16px;background:var(--surface,rgba(127,160,150,.12));color:var(--text,CanvasText);overflow:hidden;cursor:pointer}.qd-tile>.qd-tile-art{flex:0 0 39%;width:39%!important;height:85%!important;max-width:39%;min-width:0;display:block;object-fit:contain!important;pointer-events:none}.qd-tile-right{flex:1 1 0;width:auto;height:85%;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:4px;min-width:0}.qd-tile-title{font-size:clamp(11px,6.4cqi,19px);font-weight:700;line-height:1.1;white-space:nowrap;max-width:100%;text-align:center}.qd-tile-zone{position:relative;box-sizing:border-box;width:95%;height:100%;min-height:24px;padding:6px 3px;gap:3px;border:1.5px dashed currentColor;border-radius:8px;display:flex;flex-direction:column;align-items:center;justify-content:center;opacity:.9;font-size:clamp(9px,4.2cqi,12px);overflow:hidden}.qd-tile-status{z-index:1;text-align:center;overflow-wrap:anywhere;padding:2px 3px}.qd-tile-bar{position:absolute;left:0;bottom:0;height:3px;background:#58b99a;width:0;transition:width .2s}.qd-tile[data-qd-state=hover] .qd-tile-zone,.qd-tile[data-qd-state=upload] .qd-tile-zone{color:#52a78e;border-color:#52a78e}.qd-tile[data-qd-state=upload] .qd-tile-art{animation:qd-pulse 1.2s ease-in-out infinite}.qd-tile[data-qd-state=done] .qd-tile-zone{color:#3c9b70;border-style:solid}.qd-tile[data-qd-state=error] .qd-tile-zone{color:#d56c65}.qd-tile-status:empty{display:none}.grid-stack-item:has(.qd-tile)>.ui-resizable-se{right:9px!important;bottom:9px!important}.grid-stack-item:has(.qd-tile):not(.dk-sel)>.ui-resizable-se:after{content:none!important}.grid-stack-item:has(.qd-tile).dk-sel>.ui-resizable-se:after{border:0!important}@keyframes qd-pulse{50%{transform:translateX(3px);opacity:.7}}@media(prefers-reduced-motion:reduce){.qd-tile-art{animation:none!important}}';document.head.append(style);
 window.CLCQuickDrop={bindTile(tile,options){if(!tile||tile.dataset.qdBound)return;tile.dataset.qdBound='1';tile.classList.add('qd-tile');tile.dataset.qdState='idle';tile.replaceChildren();const img=document.createElement('img');img.className='qd-tile-art';img.src='https://clc-dx04.pages.dev/shared/widgets/quick-drop/icon.v2.svg';img.alt='';img.draggable=false;const right=document.createElement('div');right.className='qd-tile-right';right.innerHTML='<span class="qd-tile-zone"><span class="qd-tile-title">Quick Drop</span><span class="qd-tile-status" role="status" aria-live="polite"></span><span class="qd-tile-bar"></span></span>';tile.append(img,right);tiles.add(tile);tile.addEventListener('dragover',e=>{if(e.dataTransfer?.types.includes('Files')){e.preventDefault();e.dataTransfer.dropEffect=busy?'none':'copy';if(!busy)tile.dataset.qdState='hover';}});tile.addEventListener('dragleave',e=>{if(!tile.contains(e.relatedTarget)&&!busy&&tile.dataset.qdState==='hover')tile.dataset.qdState='idle';});tile.addEventListener('drop',e=>{e.preventDefault();e.stopPropagation();const files=[...e.dataTransfer.files];if(!files.length||busy)return;if(!init(options)){feedback('error','請先登入');return;}void upload(files);});},open(options){if(!init(options)||dialog.open)return;status('');opener=document.activeElement;q('noteText').value=draftText;q('choose').disabled=true;dialog.dispatchEvent(new Event('qd-theme'));dialog.showModal();switchTab('files');},close(){const user=adapter?.getUser();if(!user||user.uid!==activeUser){draftText='';draftOwner='';if(dialog)q('noteText').value='';if(busy)controller?.abort();}if(dialog?.open)dialog.close();}};
})();
