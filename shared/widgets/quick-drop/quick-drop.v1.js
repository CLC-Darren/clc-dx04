/* Shared Quick Drop — LF / DX adapters, existing Firebase session. */
(() => {
 const endpoint=()=>window.CLC_QUICK_DROP_ENDPOINT || 'https://quick-drop.darren710404.workers.dev';
 let dialog, activeUser, busy=false, controller, adapter;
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
  dialog.setAttribute('closedby','any');
  let outsideDown=false;
  const outside=e=>{const r=dialog.getBoundingClientRect();return e.target===dialog&&(e.clientX<r.left||e.clientX>=r.right||e.clientY<r.top||e.clientY>=r.bottom);};
  dialog.addEventListener('pointerdown',e=>{outsideDown=outside(e);});
  dialog.addEventListener('click',e=>{if(outsideDown&&outside(e))dialog.close();outsideDown=false;});
  dialog.innerHTML='<style>#lfQuickDrop{width:min(92vw,520px);max-height:calc(100dvh - 24px);overflow:auto;overscroll-behavior:contain;margin:auto;padding:0;border:0;border-radius:20px;background:var(--surface,Canvas);color:var(--text,CanvasText);font:inherit;box-shadow:var(--shadow,0 12px 60px #0004)}#lfQuickDrop::backdrop{background:rgba(5,15,28,.6)}#lfQuickDrop .qd-body{padding:22px;display:flex;flex-direction:column;gap:12px}#lfQuickDrop h3{margin:0;font-size:18px;font-weight:800}#lfQuickDrop .qd-actions{display:flex;justify-content:flex-end;gap:8px;margin-top:4px;flex-wrap:wrap}#lfQuickDrop .qd-row{display:flex;align-items:center;gap:8px;padding:10px 0;border-bottom:1px solid var(--border,#8fbfb044)}#lfQuickDrop .qd-name{flex:1;min-width:0;overflow-wrap:anywhere}#lfQuickDrop button{font-family:inherit;font-size:15px;font-weight:700;color:inherit;background:var(--btn,ButtonFace);border:0;border-radius:12px;min-height:42px;padding:0 14px;cursor:pointer}#lfQuickDrop button:disabled{opacity:.5;cursor:default}#lfQuickDrop .qd-drop{border:1px dashed var(--teal,#4e8b7e);border-radius:12px;padding:18px;text-align:center}#lfQuickDrop progress{width:100%;accent-color:var(--teal,#4e8b7e)}#lfQuickDrop progress[hidden],#lfQuickDrop input[hidden]{display:none}#lfQuickDrop small{font-size:13px;color:var(--muted,inherit);line-height:1.6}#lfQuickDrop [data-q="status"]{font-size:13px;overflow-wrap:anywhere}#lfQuickDrop [data-q="status"]:empty{display:none}</style><div class="qd-body"><h3 id="lfQDTitle">Quick Drop</h3><div data-q="usage"></div><progress data-q="capacity" max="5000000000" value="0"></progress><div class="qd-drop"><button type="button" data-q="choose">＋ 上傳檔案</button><input type="file" multiple hidden data-q="input"><div><small>拖曳或選取檔案・單檔 2 GB</small></div></div><div data-q="status" role="status"></div><progress data-q="progress" max="100" value="0" hidden></progress><div data-q="list"></div><small>總容量 5 GB・檔案上傳完成滿 7 天自動清除</small><div class="qd-actions"><button type="button" data-q="refresh">重新整理</button><button type="button" data-q="close">關閉</button></div></div>';
  document.body.append(dialog);
  const q=k=>dialog.querySelector('[data-q="'+k+'"]');
  q('choose').onclick=()=>q('input').click();q('input').onchange=()=>{const files=[...q('input').files];q('input').value='';void upload(files);};
  const drop=dialog.querySelector('.qd-drop');drop.ondragover=e=>e.preventDefault();drop.ondrop=e=>{e.preventDefault();if(!q('choose').disabled)void upload([...e.dataTransfer.files]);};
  q('refresh').onclick=()=>void refresh();q('close').onclick=()=>dialog.close();
  dialog.addEventListener('close',()=>{controller?.abort();tickets.clear();q('list').replaceChildren();q('choose').disabled=true;});
 }
 const q=k=>dialog.querySelector('[data-q="'+k+'"]');
 const status=t=>q('status').textContent=t;
 async function refresh(){
  q('choose').disabled=true;
  try{
   const d=await api('/list');if(!dialog.open)return;
   q('usage').textContent=fmt(d.used)+' / 5 GB';q('capacity').value=d.used;
   q('choose').disabled=busy||!d.write;q('list').replaceChildren();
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
    row.append(name,dl);
    if(d.write)row.append(button('刪除',async()=>{if(!confirm('確定刪除 '+f.name+'？'))return;try{await api('/delete/'+f.id,'DELETE');await refresh();}catch(e){status(e.message);}}));
    q('list').append(row);
   }
   if(!d.files.length)q('list').textContent='目前沒有檔案';
  }catch(e){if(dialog.open)status(e.message);}
 }
 async function upload(files){
  if(busy||!dialog.open||q('choose').disabled)return;
  busy=true;q('choose').disabled=true;q('progress').hidden=false;
  try{
   for(const f of files){
    let id;
    try{
     status('上傳：'+f.name);q('progress').value=0;
     const d=await api('/start','POST',{name:f.name,size:f.size});id=d.id;
     for(let offset=0,n=1;offset<f.size;offset+=d.partSize,n++){
      const part=f.slice(offset,offset+d.partSize);
      await api('/part/'+id+'/'+n,'PUT',part);q('progress').value=Math.min(100,(offset+part.size)/f.size*100);
     }
     await api('/finish/'+id,'POST');status('已上傳：'+f.name);
    }catch(e){if(id&&dialog.open)try{await api('/delete/'+id,'DELETE');}catch(_){}if(dialog.open)status(e.message);break;}
   }
  }finally{busy=false;q('progress').hidden=true;if(dialog.open)await refresh();}
 }
 window.CLCQuickDrop={bindTile(tile,options){if(!tile||tile.dataset.qdBound)return;tile.dataset.qdBound='1';tile.addEventListener('dragover',e=>{if(e.dataTransfer?.types.includes('Files')){e.preventDefault();e.dataTransfer.dropEffect='copy';tile.style.outline='2px dashed #568e80';}});tile.addEventListener('dragleave',()=>{tile.style.outline='';});tile.addEventListener('drop',async e=>{e.preventDefault();tile.style.outline='';const files=[...e.dataTransfer.files];if(!files.length||busy)return;window.CLCQuickDrop.open(options);if(!dialog?.open)return;await refresh();if(!q('choose').disabled)await upload(files);});},open(options){const user=options?.getUser?.();if(!user||!['lf','dx'].includes(options.site))return;adapter=options;if(!dialog)mount();if(dialog.open||busy)return;activeUser=user.uid;controller=new AbortController();status('');q('choose').disabled=true;dialog.showModal();void refresh();},close(){if(dialog?.open)dialog.close();}};
})();
