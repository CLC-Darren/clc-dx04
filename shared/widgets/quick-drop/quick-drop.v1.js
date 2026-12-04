/* Shared Quick Drop — LF / DX adapters, existing Firebase session. */
(() => {
 const endpoint=()=>window.CLC_QUICK_DROP_ENDPOINT || 'https://quick-drop.darren710404.workers.dev';
 let dialog, activeUser, busy=false, controller, adapter;
 const tiles=new Set(); let feedbackTimer;
 function feedback(state,label='',pct=0){clearTimeout(feedbackTimer);for(const t of tiles){if(!t.isConnected){tiles.delete(t);continue;}t.dataset.qdState=state;const s=t.querySelector('.qd-tile-status');if(s)s.textContent=label;const bar=t.querySelector('.qd-tile-bar');if(bar)bar.style.width=pct+'%';}if(state==='done')feedbackTimer=setTimeout(()=>feedback('idle'),3500);}
 function init(options){const user=options?.getUser?.();if(!user||!['lf','dx'].includes(options.site))return false;if(busy)return adapter?.site===options.site&&activeUser===user.uid;adapter=options;activeUser=user.uid;controller=new AbortController();if(!dialog)mount();return true;}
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
  dialog.setAttribute('closedby','any');
  let outsideDown=false;
  const outside=e=>{const r=dialog.getBoundingClientRect();return e.target===dialog&&(e.clientX<r.left||e.clientX>=r.right||e.clientY<r.top||e.clientY>=r.bottom);};
  dialog.addEventListener('pointerdown',e=>{outsideDown=outside(e);});
  dialog.addEventListener('click',e=>{if(outsideDown&&outside(e))dialog.close();outsideDown=false;});
  dialog.innerHTML='<style>#lfQuickDrop{width:min(92vw,520px);max-height:calc(100dvh - 24px);overflow:auto;overscroll-behavior:contain;margin:auto;padding:0;border:0;border-radius:20px;background:var(--qd-dialog-bg);color:var(--qd-dialog-fg);font:inherit;box-shadow:var(--shadow,0 12px 60px #0004)}#lfQuickDrop::backdrop{background:rgba(5,15,28,.6)}#lfQuickDrop .qd-body{padding:22px;display:flex;flex-direction:column;gap:12px}#lfQuickDrop h3{margin:0;font-size:18px;font-weight:800}#lfQuickDrop .qd-actions{display:flex;justify-content:flex-end;gap:8px;margin-top:4px;flex-wrap:wrap}#lfQuickDrop .qd-row{display:flex;align-items:center;gap:8px;padding:10px 0;border-bottom:1px solid var(--border,#8fbfb044)}#lfQuickDrop .qd-name{flex:1;min-width:0;overflow-wrap:anywhere}#lfQuickDrop button{font-family:inherit;font-size:15px;font-weight:700;color:inherit;background:var(--qd-dialog-btn);border:0;border-radius:12px;min-height:42px;padding:0 14px;cursor:pointer}#lfQuickDrop button:disabled{opacity:.5;cursor:default}#lfQuickDrop .qd-drop{border:1px dashed var(--teal,#4e8b7e);border-radius:12px;padding:18px;text-align:center}#lfQuickDrop progress{width:100%;accent-color:var(--teal,#4e8b7e)}#lfQuickDrop progress[hidden],#lfQuickDrop input[hidden]{display:none}#lfQuickDrop small{font-size:13px;color:var(--qd-dialog-muted);line-height:1.6}#lfQuickDrop [data-q="status"]{font-size:13px;overflow-wrap:anywhere}#lfQuickDrop [data-q="status"]:empty{display:none}</style><div class="qd-body"><h3 id="lfQDTitle">Quick Drop</h3><div data-q="usage"></div><progress data-q="capacity" max="5000000000" value="0"></progress><div class="qd-drop"><button type="button" data-q="choose">＋ 上傳檔案</button><input type="file" multiple hidden data-q="input"><div><small>拖曳或選取檔案・單檔 2 GB</small></div></div><div data-q="status" role="status"></div><progress data-q="progress" max="100" value="0" hidden></progress><div data-q="list"></div><small>總容量 5 GB・檔案上傳完成滿 7 天自動清除</small><div class="qd-actions"><button type="button" data-q="refresh">重新整理</button><button type="button" data-q="close">關閉</button></div></div>';
  document.body.append(dialog);
  const q=k=>dialog.querySelector('[data-q="'+k+'"]');
  q('choose').onclick=()=>q('input').click();q('input').onchange=()=>{const files=[...q('input').files];q('input').value='';void upload(files);};
  const drop=dialog.querySelector('.qd-drop');drop.ondragover=e=>e.preventDefault();drop.ondrop=e=>{e.preventDefault();if(!q('choose').disabled)void upload([...e.dataTransfer.files]);};
  q('refresh').onclick=()=>void refresh();q('close').onclick=()=>dialog.close();
  dialog.addEventListener('close',()=>{if(!busy)controller?.abort();tickets.clear();q('list').replaceChildren();q('choose').disabled=true;});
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
    const icon=document.createElement('span');icon.className='qd-file-icon';const ext=f.name.split('.').pop().toLowerCase();const image=['jpg','jpeg','png','webp','gif','avif'].includes(ext);icon.textContent=image?'▧':({pdf:'PDF',doc:'W',docx:'W',xls:'X',xlsx:'X',ppt:'P',pptx:'P',zip:'ZIP',mp4:'▶',mp3:'♫'}[ext]||'FILE');icon.style.cssText='flex:0 0 38px;text-align:center;font-size:11px;font-weight:700;color:var(--teal,#548e80);border:1px solid currentColor;border-radius:6px;padding:8px 2px';row.append(icon,name,dl);if(image&&f.size<=25*1024*1024){const preview=button('預覽',async()=>{try{const d=await api('/ticket/'+f.id,'POST');const res=await fetch(endpoint()+'/download/'+d.ticket,{cache:'no-store'});if(!res.ok)throw Error('圖片讀取失敗');const blob=await res.blob();const url=URL.createObjectURL(blob);const view=document.createElement('dialog');const img=document.createElement('img');img.src=url;img.alt=f.name;img.style.cssText='max-width:85vw;max-height:75dvh;object-fit:contain;display:block';view.append(img,button('關閉',()=>view.close()));view.addEventListener('close',()=>{URL.revokeObjectURL(url);view.remove();});document.body.append(view);view.showModal();}catch(e){status(e.message);}});row.append(preview);}
    if(d.write)row.append(button('刪除',async()=>{if(!confirm('確定刪除 '+f.name+'？'))return;try{await api('/delete/'+f.id,'DELETE');await refresh();}catch(e){status(e.message);}}));
    q('list').append(row);
   }
   if(!d.files.length)q('list').textContent='目前沒有檔案';
  }catch(e){if(dialog.open)status(e.message);}
 }
 async function upload(files){
  if(busy||!files.length)return;
  busy=true;q('choose').disabled=true;q('progress').hidden=false;feedback('upload','準備上傳',0);let completed=0,failed=false;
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
 window.CLCQuickDrop={bindTile(tile,options){if(!tile||tile.dataset.qdBound)return;tile.dataset.qdBound='1';tile.classList.add('qd-tile');tile.dataset.qdState='idle';tile.replaceChildren();const img=document.createElement('img');img.className='qd-tile-art';img.src='https://clc-dx04.pages.dev/shared/widgets/quick-drop/icon.v2.svg';img.alt='';img.draggable=false;const right=document.createElement('div');right.className='qd-tile-right';right.innerHTML='<span class="qd-tile-zone"><span class="qd-tile-title">Quick Drop</span><span class="qd-tile-status" role="status" aria-live="polite"></span><span class="qd-tile-bar"></span></span>';tile.append(img,right);tiles.add(tile);tile.addEventListener('dragover',e=>{if(e.dataTransfer?.types.includes('Files')){e.preventDefault();e.dataTransfer.dropEffect=busy?'none':'copy';if(!busy)tile.dataset.qdState='hover';}});tile.addEventListener('dragleave',e=>{if(!tile.contains(e.relatedTarget)&&!busy&&tile.dataset.qdState==='hover')tile.dataset.qdState='idle';});tile.addEventListener('drop',e=>{e.preventDefault();e.stopPropagation();const files=[...e.dataTransfer.files];if(!files.length||busy)return;if(!init(options)){feedback('error','請先登入');return;}void upload(files);});},open(options){if(!init(options)||dialog.open)return;status('');q('choose').disabled=true;dialog.dispatchEvent(new Event('qd-theme'));dialog.showModal();void refresh();},close(){if(dialog?.open)dialog.close();if(busy&&!adapter?.getUser())controller?.abort();}};
})();
