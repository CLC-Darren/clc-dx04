/* Vendored File Input: DX04L/shared-engines@c546a5fa9bd3cdc88728e967eed4469e717a410b:engines/file-input/file-input.v1.js */
/* CLC File Input v1 | source: DX04L/shared-engines */
(function (global) {
  'use strict';

  function transferFiles(transfer) {
    const files = Array.from(transfer?.files ?? []);
    if (files.length) return files;
    return Array.from(transfer?.items ?? [])
      .filter(item => item.kind === 'file')
      .map(item => item.getAsFile())
      .filter(Boolean);
  }

  function mount({
    input, dropZone, pasteTarget = dropZone, cameraInput, chooseButton, cameraButton,
    isEnabled = () => true, accept = input?.accept, maxBytes = Infinity,
    maxFiles = input && !input.multiple ? 1 : Infinity,
    onFiles, onRejected = () => {}, onDragChange = () => {}
  }) {
    const types = String(accept ?? '').toLowerCase().split(',').map(type => type.trim()).filter(Boolean);
    const listeners = new AbortController();
    const listen = (element, event, handler) =>
      element?.addEventListener(event, handler, { signal: listeners.signal });

    function submit(files, source) {
      if (!isEnabled(source)) return;
      const accepted = [];
      const rejected = [];
      for (const file of files) {
        const mime = file.type.toLowerCase();
        const name = file.name.toLowerCase();
        if (file.size > maxBytes) rejected.push({ file, reason: 'size' });
        else if (types.length && !types.some(type => {
          if (type.startsWith('.')) return name.endsWith(type);
          if (type.endsWith('/*')) return mime.startsWith(type.slice(0, -1));
          return mime === type;
        })) rejected.push({ file, reason: 'type' });
        else if (accepted.length >= maxFiles) rejected.push({ file, reason: 'count' });
        else accepted.push(file);
      }
      if (rejected.length) onRejected(rejected, source);
      if (accepted.length) return onFiles(accepted, source);
    }

    function bindPicker(picker, button, source) {
      listen(button, 'click', () => { if (isEnabled(source)) picker?.click(); });
      listen(picker, 'change', () => {
        const files = Array.from(picker.files);
        picker.value = '';
        submit(files, source);
      });
    }

    bindPicker(input, chooseButton, 'picker');
    bindPicker(cameraInput, cameraButton, 'camera');
    listen(dropZone, 'dragover', event => {
      const transfer = event.dataTransfer;
      if (!Array.from(transfer?.types ?? []).includes('Files')) return;
      event.preventDefault();
      const allowed = isEnabled('drop');
      transfer.dropEffect = allowed ? 'copy' : 'none';
      onDragChange(allowed);
    });
    listen(dropZone, 'dragleave', event => {
      if (!event.relatedTarget || !dropZone.contains(event.relatedTarget)) onDragChange(false);
    });
    listen(dropZone, 'drop', event => {
      const files = transferFiles(event.dataTransfer);
      if (files.length || Array.from(event.dataTransfer?.types ?? []).includes('Files')) {
        event.preventDefault();
        event.stopPropagation();
      }
      onDragChange(false);
      submit(files, 'drop');
    });
    listen(pasteTarget, 'paste', event => {
      if (event.defaultPrevented || event.target?.isContentEditable ||
          event.target?.closest?.('input, textarea') || !isEnabled('paste')) return;
      const files = transferFiles(event.clipboardData);
      if (!files.length) return;
      event.preventDefault();
      submit(files, 'paste');
    });
    return () => listeners.abort();
  }

  const api = Object.freeze({ mount, transferFiles });
  if (typeof module === 'object' && module.exports) module.exports = api;
  else global.CLCFileInputV1 = api;
})(globalThis);

/* Shared Quick Drop — LF / DX adapters, existing Firebase session. */
(() => {
 const endpoint=()=>window.CLC_QUICK_DROP_ENDPOINT || 'https://quick-drop.darren710404.workers.dev';
 let dialog, activeUser, busy=false, controller, adapter, draftOwner='', draftText='', opener;
 let fileSelecting=false,fileDeleting=false,fileWrite=false,fileLoading=false,fileEpoch=0,fileRows=[],renameMenu=null,renameEditor=null;const fileSelected=new Set();
 let noteSelecting=false,noteRows=[];const noteSelected=new Set();
 const tiles=new Set(); let feedbackTimer, noteTimer, noteEpoch=0, noteLoading=false, noteWrite=false, noteBusy=false, noteSignature='', tab='files';
 function feedback(state,label='',pct=0){clearTimeout(feedbackTimer);for(const t of tiles){if(!t.isConnected){tiles.delete(t);continue;}t.dataset.qdState=state;const s=t.querySelector('.qd-tile-status');if(s)s.textContent=label;const bar=t.querySelector('.qd-tile-bar');if(bar)bar.style.width=pct+'%';}if(state==='done')feedbackTimer=setTimeout(()=>feedback('idle'),3500);}
 function init(options){const user=options?.getUser?.();if(!user||!['lf','dx'].includes(options.site))return false;if(busy)return adapter?.site===options.site&&activeUser===user.uid;const owner=options.site+':'+user.uid;if(draftOwner!==owner){draftOwner=owner;draftText='';if(dialog)q('noteText').value='';}adapter=options;activeUser=user.uid;controller=new AbortController();if(!dialog)mount();return true;}
 const tickets=new Map();
 const scriptURL=document.currentScript?.src||'https://clc-dx04.pages.dev/shared/widgets/quick-drop/quick-drop.v1.js';
 let confirmLoad, thumbObserver, thumbEpoch=0;const thumbURLs=new Set(), backfilled=new Set();let activeThumbJobs=0;const thumbQueue=[];
 const iconPaths={pin:'<path d="M16 3l5 5-4 1-4 4v4l-2 2-3-3-5 5 5-5-3-3 2-2h4l4-4 1-4z"/>',download:'<path d="M12 3v12m-5-5 5 5 5-5M4 16v5h16v-5"/>',trash:'<path d="M4 7h16M9 7V4h6v3M6 7l1 14h10l1-14M10 11v6m4-6v6"/>',copy:'<rect x="8" y="8" width="12" height="12" rx="2"/><path d="M16 8V4H4v12h4"/>'};
 function iconButton(kind,label,fn,pressed){const b=button(label,fn);b.className='qd-icon-button'+(kind==='pin'?' qd-pin':'');b.title=label;b.setAttribute('aria-label',label);if(pressed!==undefined)b.setAttribute('aria-pressed',String(pressed));b.innerHTML='<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">'+iconPaths[kind]+'</svg>';return b;}
 async function ask(message,title,ok='刪除'){const owner=draftOwner,initialTab=tab;try{if(!window.CLCDialog){if(!confirmLoad)confirmLoad=new Promise((resolve,reject)=>{const js=document.createElement('script');js.src=new URL('../../dialog/confirm.v1.js?v=1',scriptURL).href;js.onload=()=>resolve();js.onerror=()=>{confirmLoad=null;js.remove();reject(Error('確認視窗載入失敗，請重新整理'));};document.head.append(js);});await confirmLoad;}if(!window.CLCDialog)throw Error('確認視窗尚未載入');if(!dialog.open||draftOwner!==owner||tab!==initialTab)return false;const yes=await window.CLCDialog.confirm(message,{title,ok,danger:true});return !!yes&&dialog.open&&draftOwner===owner&&tab===initialTab;}catch(e){if(dialog?.open)(tab==='notes'?q('noteStatus'):q('status')).textContent=e.message;return false;}}
 const isImage=f=>/\.(jpe?g|png|webp|gif|avif|heic|heif)$/i.test(f.name);
 function clearThumbs(){thumbEpoch++;thumbObserver?.disconnect();thumbObserver=null;thumbQueue.length=0;for(const url of thumbURLs)URL.revokeObjectURL(url);thumbURLs.clear();}
 async function makeThumb(blob){let image,url;try{url=URL.createObjectURL(blob);image=new Image();image.src=url;await image.decode();if(!image.naturalWidth||!image.naturalHeight)return null;const scale=Math.min(1,160/Math.max(image.naturalWidth,image.naturalHeight));const canvas=document.createElement('canvas');canvas.width=Math.max(1,Math.round(image.naturalWidth*scale));canvas.height=Math.max(1,Math.round(image.naturalHeight*scale));canvas.getContext('2d').drawImage(image,0,0,canvas.width,canvas.height);const small=await new Promise(resolve=>canvas.toBlob(resolve,'image/webp',.76));return small?.type==='image/webp'&&small.size<=65536?small:null;}catch(_){return null;}finally{if(url)URL.revokeObjectURL(url);}}
 async function original(f){const d=await api('/ticket/'+f.id,'POST');const res=await fetch(endpoint().replace(/\/$/,'')+'/download/'+d.ticket,{cache:'no-store',signal:controller?.signal});if(!res.ok)throw Error('圖片讀取失敗');return res.blob();}
 function showThumb(target,blob,epoch){if(epoch!==thumbEpoch||!dialog.open||!target.isConnected)return;const url=URL.createObjectURL(blob);thumbURLs.add(url);const img=document.createElement('img');img.alt='';img.draggable=false;img.src=url;img.onerror=()=>{URL.revokeObjectURL(url);thumbURLs.delete(url);img.remove();};target.append(img);}
 function pumpThumbs(){while(activeThumbJobs<2&&thumbQueue.length){const job=thumbQueue.shift();if(job.epoch!==thumbEpoch)continue;activeThumbJobs++;void(async()=>{const {f,target,epoch,write}=job;try{if(f.thumb){const response=await api('/thumb/'+f.id,'GET',undefined,true);showThumb(target,await response.blob(),epoch);}else if(write&&f.size<=8*1024*1024&&!backfilled.has(f.id)){backfilled.add(f.id);const small=await makeThumb(await original(f));if(small&&epoch===thumbEpoch&&dialog.open){await api('/thumb/'+f.id,'PUT',small);showThumb(target,small,epoch);}else if(epoch!==thumbEpoch)backfilled.delete(f.id);}}catch(_){backfilled.delete(f.id);}finally{activeThumbJobs--;pumpThumbs();}})();}}
 function queueThumb(f,target,write){if(!f.thumb&&(!write||f.size>8*1024*1024||backfilled.has(f.id)))return;const job={f,target,write,epoch:thumbEpoch};if(!('IntersectionObserver'in window)){thumbQueue.push(job);pumpThumbs();return;}if(!thumbObserver)thumbObserver=new IntersectionObserver(entries=>{for(const e of entries)if(e.isIntersecting){thumbObserver?.unobserve(e.target);if(e.target.qdThumbJob){thumbQueue.push(e.target.qdThumbJob);pumpThumbs();}}},{root:q('filesPanel'),rootMargin:'80px'});target.qdThumbJob=job;thumbObserver.observe(target);}
 function headingRow(label){const el=document.createElement('div');el.className='qd-group';el.textContent=label;return el;}
 const fmt=n=>n>=1e9?(n/1e9).toFixed(2)+' GB':n>=1e6?(n/1e6).toFixed(1)+' MB':Math.ceil(n/1024)+' KB';
 function button(label,fn){const b=document.createElement('button');b.type='button';b.textContent=label;b.onclick=fn;return b;}
 async function api(path,method='GET',body,raw=false){
  if(!endpoint())throw Error('Quick Drop 尚未完成 Cloudflare 設定');
  const user=adapter?.getUser();if(!user||user.uid!==activeUser)throw Error('請重新登入');
  const site=adapter.site,owner=draftOwner,token=await user.getIdToken();if(draftOwner!==owner||adapter?.getUser()?.uid!==user.uid)throw Error('請重新登入');const headers={Authorization:'Bearer '+token,'X-Quick-Drop-Site':site};
  if(body instanceof Blob){if(body.type)headers['Content-Type']=body.type;}else if(body){headers['Content-Type']='application/json';body=JSON.stringify(body);}
  const send=()=>fetch(endpoint().replace(/\/$/,'')+path,{method,headers,body,signal:controller?.signal,cache:'no-store'});
  let r=await send();
  if(r.status===401&&method==='GET'){headers.Authorization='Bearer '+await user.getIdToken(true);r=await send();}
  if(raw&&r.ok)return r;const data=await r.json();if(!r.ok)throw Error(data.error||'操作失敗');return data;
 }
 function mount(){
  dialog=document.createElement('dialog');dialog.className=adapter.site==='lf'?'lf-dialog':'clc-quick-drop-dialog';dialog.id='lfQuickDrop';
  dialog.setAttribute('aria-labelledby','lfQDTitle');
  const theme=()=>{const dark=document.documentElement.classList.contains('dark')||document.body.classList.contains('dark')||getComputedStyle(document.documentElement).colorScheme==='dark';for(const [k,v] of Object.entries(dark?{'bg':'#1b2029','fg':'#f1f5f9','muted':'#b8c2cf','btn':'#303844'}:{'bg':'#ffffff','fg':'#17212b','muted':'#52616d','btn':'#edf1f4'}))dialog.style.setProperty('--qd-dialog-'+k,v);};theme();dialog.addEventListener('qd-theme',theme);
  dialog.setAttribute('closedby','closerequest');dialog.addEventListener('cancel',e=>{if(renameMenu){e.preventDefault();closeRenameMenu(true);}else if(renameEditor){e.preventDefault();cancelRename(true);}else if(noteBusy||fileDeleting)e.preventDefault();});
  dialog.addEventListener('pointerdown',e=>{if(renameMenu&&!renameMenu.contains(e.target))closeRenameMenu();},true);
  dialog.addEventListener('scroll',()=>closeRenameMenu(),true);
  let outsideDown=false;
  const outside=e=>{const r=dialog.getBoundingClientRect();return e.target===dialog&&(e.clientX<r.left||e.clientX>=r.right||e.clientY<r.top||e.clientY>=r.bottom);};
  dialog.addEventListener('pointerdown',e=>{outsideDown=outside(e);});
  dialog.addEventListener('click',e=>{if(outsideDown&&outside(e)&&!noteBusy&&!fileDeleting&&!renameEditor?.saving)dialog.close();outsideDown=false;});
  dialog.innerHTML='<style>#lfQuickDrop{width:min(92vw,520px);max-height:calc(100dvh - 24px);overflow:auto;overscroll-behavior:contain;margin:auto;padding:0;border:0;border-radius:20px;background:var(--qd-dialog-bg);color:var(--qd-dialog-fg);font:inherit;box-shadow:var(--shadow,0 12px 60px #0004)}#lfQuickDrop::backdrop{background:rgba(5,15,28,.6)}#lfQuickDrop .qd-body{padding:22px;display:flex;flex-direction:column;gap:12px}#lfQuickDrop h3{margin:0;font-size:18px;font-weight:800}#lfQuickDrop .qd-actions{display:flex;justify-content:flex-end;gap:8px;margin-top:4px;flex-wrap:wrap}#lfQuickDrop .qd-row{display:flex;align-items:center;gap:8px;padding:10px 0;border-bottom:1px solid var(--border,#8fbfb044)}#lfQuickDrop .qd-name{flex:1;min-width:0;overflow-wrap:anywhere}#lfQuickDrop button{font-family:inherit;font-size:15px;font-weight:700;color:inherit;background:var(--qd-dialog-btn);border:0;border-radius:12px;min-height:42px;padding:0 14px;cursor:pointer}#lfQuickDrop button:disabled{opacity:.5;cursor:default}#lfQuickDrop .qd-drop{border:1px dashed var(--teal,#4e8b7e);border-radius:12px;padding:18px;text-align:center}#lfQuickDrop progress{width:100%;accent-color:var(--teal,#4e8b7e)}#lfQuickDrop progress[hidden],#lfQuickDrop input[hidden]{display:none}#lfQuickDrop small{font-size:13px;color:var(--qd-dialog-muted);line-height:1.6}#lfQuickDrop [data-q="status"]{font-size:13px;overflow-wrap:anywhere}#lfQuickDrop [data-q="status"]:empty{display:none}</style><div class="qd-body"><h3 id="lfQDTitle">Quick Drop</h3><div data-q="usage"></div><progress data-q="capacity" max="5000000000" value="0"></progress><div class="qd-drop"><button type="button" data-q="choose">＋ 上傳檔案</button><input type="file" multiple hidden data-q="input"><div><small>拖曳、貼上或選取檔案・單檔 2 GB</small></div></div><div data-q="status" role="status"></div><progress data-q="progress" max="100" value="0" hidden></progress><div data-q="list"></div><small>總容量 5 GB・一般檔案保留 30 天・Keep 不自動清除</small><div class="qd-actions"><button type="button" data-q="refresh">重新整理</button><button type="button" data-q="close">關閉</button></div></div>';
  const extra=document.createElement('style');extra.textContent='#lfQuickDrop [hidden]{display:none!important}#lfQuickDrop .qd-tabs{display:flex;gap:6px;border-bottom:1px solid var(--border,#8fbfb044);padding-bottom:8px}#lfQuickDrop .qd-tabs button{flex:1;background:transparent}#lfQuickDrop .qd-tabs button[aria-selected=true]{background:var(--qd-dialog-btn);color:var(--teal,#4e8b7e)}#lfQuickDrop .qd-panel{display:flex;flex-direction:column;gap:10px;min-height:0}#lfQuickDrop .qd-note-list{display:flex;flex-direction:column;gap:10px;max-height:40dvh;overflow:auto;overscroll-behavior:contain;padding:2px}#lfQuickDrop .qd-note{background:var(--qd-dialog-btn);border-radius:14px 14px 4px 14px;padding:12px;min-width:0}#lfQuickDrop .qd-note-text{white-space:pre-wrap;overflow-wrap:anywhere;user-select:text;font-size:15px;line-height:1.55}#lfQuickDrop .qd-note-meta{display:flex;align-items:center;justify-content:space-between;gap:6px;flex-wrap:wrap;margin-top:8px}#lfQuickDrop .qd-note-meta button{font-size:13px;min-height:32px;padding:0 9px;background:var(--qd-dialog-bg)}#lfQuickDrop textarea{box-sizing:border-box;width:100%;resize:vertical;min-height:86px;max-height:30dvh;padding:12px;border:1px solid var(--border,#8fbfb088);border-radius:12px;font:inherit;font-size:16px;color:inherit;background:var(--qd-dialog-bg)}#lfQuickDrop .qd-compose{display:flex;align-items:center;justify-content:space-between;gap:8px}#lfQuickDrop [data-q=noteSend]{background:var(--teal,#4e8b7e);color:white}#lfQuickDrop .qd-actions .qd-clear{color:#c65d56;margin-right:auto;align-self:center}#lfQuickDrop .qd-actions{align-items:center;flex-wrap:nowrap}#lfQuickDrop .qd-actions button{padding-inline:clamp(8px,2vw,14px);white-space:nowrap}';dialog.prepend(extra);
  const layout=document.createElement('style');layout.textContent=`
#lfQuickDrop{box-sizing:border-box;position:fixed;inset:0;width:min(92vw,520px);max-width:calc(100vw - 24px);height:min(90dvh,calc(100dvh - 24px));max-height:min(90dvh,calc(100dvh - 24px));margin:auto;border-radius:20px!important;overflow:hidden}
#lfQuickDrop[open]{display:flex;flex-direction:column}
#lfQuickDrop .qd-body{box-sizing:border-box;flex:1 1 auto;min-height:0;max-height:inherit;padding:16px 22px;overflow:hidden;gap:10px}
#lfQuickDrop .qd-header{display:flex;align-items:center;justify-content:space-between;gap:12px;flex:0 0 auto}
#lfQuickDrop .qd-header h3{min-width:0}
#lfQuickDrop .qd-header button{width:44px;height:44px;min-height:44px;flex:0 0 44px;padding:0;border-radius:50%;display:grid;place-items:center;background:var(--qd-dialog-btn)}
#lfQuickDrop .qd-header button svg{width:20px;height:20px;pointer-events:none}
#lfQuickDrop .qd-tabs,#lfQuickDrop .qd-actions{flex:0 0 auto}
#lfQuickDrop .qd-panel{flex:1 1 auto;min-height:0;overflow:auto;overscroll-behavior:contain;-webkit-overflow-scrolling:touch;padding:1px}
#lfQuickDrop .qd-panel>*{flex-shrink:0}
#lfQuickDrop #qd-notes-panel{gap:6px}
#lfQuickDrop #qd-notes-panel .qd-compose{position:relative;display:block;flex:0 0 auto}
#lfQuickDrop #qd-notes-panel textarea{display:block;resize:none;min-height:72px;height:80px;max-height:30dvh;padding:12px 62px 12px 12px;line-height:1.45}
#lfQuickDrop #qd-notes-panel textarea:focus-visible{outline:2px solid var(--teal,#4e8b7e);outline-offset:-2px}
#lfQuickDrop #qd-notes-panel [data-q=noteSend]{position:absolute;right:8px;bottom:8px;width:44px;height:44px;min-height:44px;padding:0;display:grid;place-items:center;border-radius:50%;background:var(--teal,#4e8b7e);color:#fff}
#lfQuickDrop #qd-notes-panel [data-q=noteSend] svg{width:22px;height:22px;pointer-events:none}
#lfQuickDrop #qd-notes-panel [data-q=noteSend]:focus-visible{outline:2px solid var(--qd-dialog-fg);outline-offset:2px}
#lfQuickDrop #qd-notes-panel .qd-note-info{display:flex;align-items:baseline;justify-content:space-between;gap:8px;min-width:0}
#lfQuickDrop #qd-notes-panel [data-q=noteCount]{white-space:nowrap}
#lfQuickDrop #qd-notes-panel [data-q=noteStatus]{font-size:13px;color:var(--qd-dialog-muted);overflow-wrap:anywhere;text-align:right;min-width:0}
#lfQuickDrop #qd-notes-panel .qd-note-list{flex:1 1 auto;min-height:0;max-height:none;overflow:auto}
#lfQuickDrop #qd-notes-panel .qd-note-list>*{flex-shrink:0}
#lfQuickDrop #qd-notes-panel:has(.qd-compose:focus-within)>small{display:none}
@media(max-width:639px),(max-height:480px){#lfQuickDrop:has(#qd-notes-panel:not([hidden]) .qd-compose:focus-within) .qd-actions{display:none}}

#lfQuickDrop .qd-actions{align-items:center;flex-wrap:nowrap;border-top:1px solid var(--border,#8fbfb044);padding-top:10px;margin-top:0}
#lfQuickDrop .qd-actions button,#lfQuickDrop .qd-tabs button,#lfQuickDrop .qd-note-meta button{min-height:44px}
#lfQuickDrop button.qd-icon-button{width:44px;height:44px;min-height:44px;padding:0;flex:0 0 44px;border-radius:10px;display:grid;place-items:center;background:transparent;color:inherit}#lfQuickDrop button.qd-icon-button svg{width:21px;height:21px;pointer-events:none}#lfQuickDrop button.qd-icon-button:focus-visible{outline:2px solid var(--teal,#4e8b7e)}#lfQuickDrop button.qd-icon-button[aria-pressed=true]{color:var(--teal,#4e8b7e)}#lfQuickDrop button.qd-icon-button[aria-pressed=true] svg{fill:currentColor;fill-opacity:.18}#lfQuickDrop .qd-group{font-size:13px;font-weight:700;color:var(--qd-dialog-muted);padding:8px 0 2px}#lfQuickDrop .qd-file-icon{position:relative;flex:0 0 48px;width:48px;height:48px;display:grid;place-items:center;box-sizing:border-box;overflow:hidden;font-size:11px;font-weight:700;color:var(--teal,#548e80);border:1px solid currentColor;border-radius:8px}#lfQuickDrop .qd-file-icon img{position:absolute;inset:0;width:100%;height:100%;object-fit:cover;background:var(--qd-dialog-bg)}#lfQuickDrop .qd-file-meta{display:flex;align-items:center;gap:0;flex-wrap:wrap}#lfQuickDrop .qd-file-meta small{flex:1 1 65px}#lfQuickDrop .qd-row{gap:3px}#lfQuickDrop .qd-row .qd-name{font-size:14px}#lfQuickDrop .qd-row .qd-pin{width:44px;flex:0 0 44px}#lfQuickDrop .qd-row-actions{display:flex;flex:0 0 auto;align-items:center;gap:0}#lfQuickDrop .qd-note[data-keep=true]{border:1px solid var(--teal,#4e8b7e)}
@media(max-width:1024px){
 #lfQuickDrop{height:min(90dvh,calc(100dvh - env(safe-area-inset-top,0px) - 8px));max-height:min(90dvh,calc(100dvh - env(safe-area-inset-top,0px) - 8px))}
}
@media(max-width:639px){
 #lfQuickDrop{inset:auto 0 0;top:auto;bottom:0;margin:0 auto;width:100%;max-width:100%;height:min(90dvh,calc(100dvh - env(safe-area-inset-top,0px) - 8px));max-height:min(90dvh,calc(100dvh - env(safe-area-inset-top,0px) - 8px));border-radius:20px 20px 0 0!important}
 #lfQuickDrop .qd-body{padding:14px max(16px,env(safe-area-inset-right,0px)) max(14px,env(safe-area-inset-bottom,0px)) max(16px,env(safe-area-inset-left,0px))}
}
`;dialog.append(layout);
  const selectionStyle=document.createElement('style');selectionStyle.textContent=`
#lfQuickDrop button.qd-file-icon{position:relative;flex:0 0 48px;width:48px;height:48px;min-height:48px;padding:0;border:1px solid currentColor;border-radius:8px;background:transparent;color:var(--teal,#548e80);font-size:11px}
#lfQuickDrop button.qd-file-icon:focus-visible{outline:2px solid var(--teal,#4e8b7e);outline-offset:2px}
#lfQuickDrop .qd-file-icon img{pointer-events:none}
#lfQuickDrop .qd-row-actions{align-items:center}
#lfQuickDrop .qd-select-all{display:flex;align-items:center;gap:10px;min-height:44px;padding:0 4px;border-bottom:1px solid var(--border,#8fbfb044);font-size:14px;cursor:pointer}
#lfQuickDrop .qd-select-all small{margin-left:auto;white-space:nowrap}
#lfQuickDrop .qd-file-check{display:grid;place-items:center;width:44px;height:44px;flex:0 0 44px;cursor:pointer}
#lfQuickDrop input[type=checkbox]{appearance:auto;accent-color:var(--teal,#4e8b7e);width:20px;height:20px;margin:0;cursor:pointer}
#lfQuickDrop .qd-note.qd-note-selecting{display:flex;align-items:flex-start;gap:6px}#lfQuickDrop .qd-note-content{flex:1;min-width:0}#lfQuickDrop .qd-actions .qd-clear[data-q=clearFiles],#lfQuickDrop .qd-actions .qd-clear[data-q=clearNotes]{background:var(--qd-dialog-btn);color:var(--qd-dialog-fg)}
#lfQuickDrop .qd-actions .qd-clear[data-q=fileCancel],#lfQuickDrop .qd-actions .qd-clear[data-q=noteCancel]{color:inherit}
#lfQuickDrop .qd-actions .qd-delete-selected{color:#fff;background:#b63b35}
#lfQuickDrop .qd-row[data-renameable]{user-select:none;-webkit-touch-callout:none;touch-action:pan-y}
#lfQuickDrop .qd-row[data-renameable]:focus-visible{outline:2px solid var(--teal,#4e8b7e);outline-offset:-2px;border-radius:8px}
#lfQuickDrop .qd-context-menu{position:absolute;z-index:10;min-width:148px;max-width:calc(100% - 16px);padding:5px;border:1px solid var(--border,#8190a366);border-radius:10px;background:var(--qd-dialog-bg);box-shadow:0 6px 24px #0003;box-sizing:border-box}
#lfQuickDrop .qd-context-menu button{display:block;width:100%;text-align:left;background:transparent;min-height:44px}
#lfQuickDrop .qd-context-menu button:hover,#lfQuickDrop .qd-context-menu button:focus-visible{background:var(--qd-dialog-btn);outline:0}
#lfQuickDrop .qd-rename-form{display:flex;flex-direction:column;gap:5px;min-width:0}
#lfQuickDrop .qd-rename-field{display:flex;align-items:center;gap:4px;min-width:0}
#lfQuickDrop .qd-rename-form input{width:0;flex:1;min-width:0;box-sizing:border-box;padding:7px 8px;border:1px solid var(--teal,#4e8b7e);border-radius:6px;background:var(--qd-dialog-bg);color:inherit;font:inherit;font-size:16px;user-select:text}
#lfQuickDrop .qd-rename-field span{max-width:45%;overflow-wrap:anywhere}
#lfQuickDrop .qd-rename-actions{display:flex;gap:6px;justify-content:flex-end}
#lfQuickDrop .qd-rename-actions button{min-height:44px;font-size:13px;padding:0 10px}
#lfQuickDrop .qd-rename-actions button[type=submit]{background:var(--teal,#4e8b7e);color:white}
#lfQuickDrop .qd-rename-error{color:#c65d56;overflow-wrap:anywhere;font-size:13px}
#lfQuickDrop .qd-row[data-renaming] .qd-row-actions{display:none}
`;dialog.append(selectionStyle);
  const body=dialog.querySelector('.qd-body'),heading=body.querySelector('h3'),actions=body.querySelector('.qd-actions');
  const header=document.createElement('div');header.className='qd-header';heading.before(header);header.append(heading);
  const close=actions.querySelector('[data-q=close]');close.textContent='';close.setAttribute('aria-label','關閉 Quick Drop');close.title='關閉 Quick Drop';close.innerHTML='<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18"/></svg>';header.append(close);
  const tabs=document.createElement('div');tabs.className='qd-tabs';tabs.setAttribute('role','tablist');
  for(const [key,label] of [['files','Files'],['notes','Notes']]){const b=button(label,()=>switchTab(key));b.dataset.q=key+'Tab';b.id='qd-'+key+'-tab';b.setAttribute('role','tab');b.setAttribute('aria-controls','qd-'+key+'-panel');tabs.append(b);}
  header.after(tabs);
  const files=document.createElement('div');files.id='qd-files-panel';files.dataset.q='filesPanel';files.className='qd-panel';files.setAttribute('role','tabpanel');files.setAttribute('aria-labelledby','qd-files-tab');
  for(let node=tabs.nextElementSibling;node&&node!==actions;){const next=node.nextElementSibling;files.append(node);node=next;}body.insertBefore(files,actions);
  const clear=iconButton('trash','選取要刪除的檔案',()=>setFileSelecting(true));clear.classList.add('qd-clear');clear.dataset.q='clearFiles';clear.disabled=true;
  const cancel=button('取消',()=>setFileSelecting(false));cancel.dataset.q='fileCancel';cancel.className='qd-clear';cancel.hidden=true;
  const remove=button('刪除所選',()=>void deleteSelectedFiles());remove.dataset.q='fileDelete';remove.className='qd-delete-selected';remove.hidden=true;
  actions.prepend(clear,cancel);actions.append(remove);
  const all=document.createElement('label');all.className='qd-select-all';all.dataset.q='fileSelectBar';all.hidden=true;
  const allBox=document.createElement('input');allBox.type='checkbox';allBox.dataset.q='fileSelectAll';allBox.setAttribute('aria-label','全選一般檔案');
  const allText=document.createElement('span');allText.textContent='全選（不含 Keep）';const count=document.createElement('small');count.dataset.q='fileSelectedCount';
  all.append(allBox,allText,count);files.querySelector('[data-q=list]').before(all);
  allBox.onchange=()=>{if(!fileSelecting||fileDeleting)return;for(const x of fileRows)if(!x.keep){if(allBox.checked)fileSelected.add(x.id);else fileSelected.delete(x.id);}syncFileSelection();};
  const notes=document.createElement('div');notes.id='qd-notes-panel';notes.dataset.q='notesPanel';notes.className='qd-panel';notes.setAttribute('role','tabpanel');notes.setAttribute('aria-labelledby','qd-notes-tab');notes.hidden=true;
  notes.innerHTML='<div class="qd-compose"><textarea data-q="noteText" aria-label="輸入留言" placeholder="貼上文字、網址或備忘…" maxlength="16000" disabled></textarea><button type="button" data-q="noteSend" aria-label="送出" title="送出" disabled><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m22 2-7 20-4-9-9-4 20-7ZM22 2 11 13"/></svg></button></div><div class="qd-note-info"><small data-q="noteCount">0 / 16000</small><div data-q="noteStatus" role="status"></div></div><div data-q="noteList" class="qd-note-list" aria-label="留言"></div><small>跨裝置同步・一般留言保留 30 天・Keep 不自動清除</small>';
  const notesClear=iconButton('trash','選取要刪除的留言',()=>setNoteSelecting(true));notesClear.classList.add('qd-clear');notesClear.dataset.q='clearNotes';notesClear.disabled=true;notesClear.hidden=true;
   const noteCancel=button('取消',()=>setNoteSelecting(false));noteCancel.dataset.q='noteCancel';noteCancel.className='qd-clear';noteCancel.hidden=true;
   const noteRemove=button('刪除所選',()=>void deleteSelectedNotes());noteRemove.dataset.q='noteDelete';noteRemove.className='qd-delete-selected';noteRemove.hidden=true;
   actions.prepend(notesClear,noteCancel);actions.append(noteRemove);
   const noteAll=all.cloneNode(true);noteAll.dataset.q='noteSelectBar';const noteAllBox=noteAll.querySelector('input');noteAllBox.dataset.q='noteSelectAll';noteAllBox.setAttribute('aria-label','全選一般留言');noteAll.querySelector('small').dataset.q='noteSelectedCount';notes.querySelector('[data-q=noteList]').before(noteAll);
   noteAllBox.onchange=()=>{if(!noteSelecting||noteBusy||!noteWrite)return;for(const n of noteRows)if(!n.keep){if(noteAllBox.checked)noteSelected.add(n.id);else noteSelected.delete(n.id);}syncNoteSelection();};
   body.insertBefore(notes,actions);document.body.append(dialog);
  const draft=notes.querySelector('[data-q=noteText]');draft.oninput=syncDraft;notes.querySelector('[data-q=noteSend]').onclick=()=>void sendNote();draft.addEventListener('keydown',e=>{if((e.ctrlKey||e.metaKey)&&e.key==='Enter'){e.preventDefault();void sendNote();}});

  const q=k=>dialog.querySelector('[data-q="'+k+'"]');
  CLCFileInputV1.mount({
   input:q('input'), chooseButton:q('choose'), dropZone:dialog.querySelector('.qd-drop'), pasteTarget:dialog,
   isEnabled:()=>dialog.open&&tab==='files'&&!q('choose').disabled,
   onFiles:files=>void upload(files)
  });
  q('refresh').onclick=()=>tab==='notes'?void refreshNotes(true):void refresh();q('close').onclick=()=>{if(!noteBusy&&!fileDeleting&&!renameEditor?.saving)dialog.close();};
  dialog.addEventListener('close',()=>{closeRenameMenu();cancelRename(false,true);fileEpoch++;fileLoading=false;fileWrite=false;fileSelecting=false;fileRows=[];fileSelected.clear();stopNotes();clearThumbs();backfilled.clear();q('close').disabled=false;q('noteText').value=draftText;q('noteList').replaceChildren();q('notesPanel').scrollTop=0;q('noteStatus').textContent='';if(!busy)controller?.abort();tickets.clear();q('list').replaceChildren();q('choose').disabled=true;if(opener?.isConnected&&typeof opener.focus==='function')opener.focus({preventScroll:true});opener=null;});
 }
 const q=k=>dialog.querySelector('[data-q="'+k+'"]');
 const status=t=>q('status').textContent=t;
 function stopNotes(){clearInterval(noteTimer);noteTimer=null;noteEpoch++;noteLoading=false;noteWrite=false;noteBusy=false;noteSignature='';noteSelecting=false;noteRows=[];noteSelected.clear();}
 function syncDraft(){const input=q('noteText');draftText=input.value;q('close').disabled=noteBusy||fileDeleting;q('noteCount').textContent=input.value.length+' / 16000';input.disabled=!noteWrite||noteBusy||noteSelecting;q('noteSend').disabled=!noteWrite||noteBusy||noteSelecting||!input.value.trim();q('filesTab').disabled=noteBusy;syncNoteSelection();}
 function switchTab(key){if(noteBusy||fileDeleting||renameEditor?.saving)return;closeRenameMenu();cancelRename();fileSelecting=false;fileSelected.clear();stopNotes();tab=key;syncFileSelection();for(const k of ['files','notes']){q(k+'Tab').setAttribute('aria-selected',String(k===key));q(k+'Panel').hidden=k!==key;}syncNoteSelection();if(key==='notes'){q('notesPanel').scrollTop=0;q('noteList').replaceChildren();q('noteStatus').textContent='讀取留言中…';syncDraft();void refreshNotes();noteTimer=setInterval(()=>{if(!document.hidden)void refreshNotes();},5000);}else{q('filesTab').disabled=false;void refresh();}}
 async function refreshNotes(force=false){
  if(noteLoading||noteBusy||!dialog.open||tab!=='notes')return;const epoch=noteEpoch;noteLoading=true;syncNoteSelection();
  try{
   const d=await api('/notes');if(epoch!==noteEpoch||!dialog.open||tab!=='notes')return;
   if(!Array.isArray(d.notes))throw Error('留言服務尚未完成更新');
   noteWrite=!!d.write;if(!noteWrite){noteSelecting=false;noteSelected.clear();}const st=q('noteStatus');if(!d.write)st.textContent='目前為唯讀權限';else if(st.textContent==='讀取留言中…'||st.textContent==='目前為唯讀權限')st.textContent='';
   const notes=[...d.notes].sort((a,b)=>Number(!!b.keep)-Number(!!a.keep)||(a.keep&&b.keep?(b.keptAt||0)-(a.keptAt||0):b.created-a.created)||b.created-a.created||a.id.localeCompare(b.id));
   const available=new Set(notes.map(n=>n.id));for(const id of noteSelected)if(!available.has(id))noteSelected.delete(id);
    const signature=JSON.stringify([d.write,notes.map(n=>[n.id,!!n.keep,n.keptAt,n.created,n.text])]);if(!force&&signature===noteSignature){syncDraft();return;}noteSignature=signature;
   const list=q('noteList'),follow=list.scrollTop<60||!list.children.length,scroll=list.scrollTop;list.replaceChildren();noteRows=[];
   let group=null;for(const n of notes){const next=n.keep?'Keep':'Recent';if(group!==next){group=next;list.append(headingRow(group));}const card=document.createElement('div');card.className='qd-note';card.dataset.keep=String(!!n.keep);const text=document.createElement('div');text.className='qd-note-text';text.textContent=n.text;const meta=document.createElement('div');meta.className='qd-note-meta';const when=document.createElement('small');when.textContent=new Date(n.created).toLocaleString('zh-TW',{month:'numeric',day:'numeric',hour:'2-digit',minute:'2-digit',hour12:false});const buttons=document.createElement('div');buttons.style.cssText='display:flex;gap:6px';
    buttons.append(iconButton('copy','複製',async()=>{try{await navigator.clipboard.writeText(n.text);st.textContent='已複製';}catch(_){st.textContent='請選取文字後複製';}}));
     if(d.write)buttons.prepend(iconButton('pin',n.keep?'取消 Keep':'Keep',()=>void mutateNotes('/keep-note/'+encodeURIComponent(n.id)+'/'+(n.keep?'0':'1'),'PUT',undefined,n.keep?'已取消 Keep':'已保留'),!!n.keep));
     const checkWrap=document.createElement('label');checkWrap.className='qd-file-check';checkWrap.hidden=true;const check=document.createElement('input');check.type='checkbox';check.setAttribute('aria-label','選取 '+n.text.slice(0,80));checkWrap.append(check);check.onchange=()=>{if(!noteSelecting||noteBusy||!noteWrite)return;if(check.checked)noteSelected.add(n.id);else noteSelected.delete(n.id);syncNoteSelection();};
     const content=document.createElement('div');content.className='qd-note-content';meta.append(when,buttons);content.append(text,meta);card.append(checkWrap,content);list.append(card);noteRows.push({id:n.id,keep:!!n.keep,card,checkWrap,check,buttons});}
   if(!notes.length)list.textContent='目前沒有留言';list.scrollTop=follow?0:scroll;syncDraft();
  }catch(e){if(epoch===noteEpoch&&dialog.open){noteWrite=false;noteSelecting=false;noteRows=[];noteSelected.clear();q('noteList').replaceChildren();noteSignature='';syncDraft();q('noteStatus').textContent=e.message;}}finally{if(epoch===noteEpoch){noteLoading=false;syncNoteSelection();}}
 }
 async function mutateNotes(path,method,body,success){if(!noteWrite||noteBusy||noteSelecting||tab!=='notes')return;const epoch=++noteEpoch;noteLoading=false;noteBusy=true;syncDraft();q('noteStatus').textContent='處理中…';try{await api(path,method,body);if(epoch!==noteEpoch)return;if(method==='POST'){draftText='';q('noteText').value='';}q('noteStatus').textContent=success;}catch(e){if(epoch===noteEpoch)q('noteStatus').textContent=e.message;}finally{if(epoch===noteEpoch){noteBusy=false;syncDraft();await refreshNotes(true);if(method==='POST'||method==='PUT'){q('noteList').scrollTop=0;q('notesPanel').scrollTop=0;}}}}
 function sendNote(){const text=q('noteText').value;if(text.trim())return mutateNotes('/notes','POST',{text},'已送出');}
 function setNoteSelecting(value){
   if(noteBusy||tab!=='notes'||(value&&(!noteWrite||!noteRows.length)))return;
   noteSelecting=value;noteSelected.clear();syncDraft();(value?q('noteSelectAll'):q('clearNotes')).focus({preventScroll:true});
 }
 function syncNoteSelection(){
   const visible=tab==='notes',mode=visible&&noteSelecting,recent=noteRows.filter(n=>!n.keep),count=noteSelected.size;
   q('noteSelectBar').hidden=!mode;q('noteCancel').hidden=!mode;q('noteDelete').hidden=!mode;q('clearNotes').hidden=!visible||mode;
   if(visible)q('refresh').hidden=mode;
   q('clearNotes').disabled=!noteWrite||noteBusy||!noteRows.length;q('noteCancel').disabled=noteBusy;
   q('noteDelete').disabled=!count||!noteWrite||noteBusy||noteLoading;q('noteDelete').textContent=count?'刪除所選 ('+count+')':'刪除所選';
   const all=q('noteSelectAll'),selectedRecent=recent.filter(n=>noteSelected.has(n.id)).length;
   all.checked=recent.length>0&&selectedRecent===recent.length;all.indeterminate=selectedRecent>0&&selectedRecent<recent.length;all.disabled=noteBusy||!noteWrite||!recent.length;
   q('noteSelectedCount').textContent='已選 '+count+' 項';
   for(const n of noteRows){if(!n.card.isConnected)continue;n.card.classList.toggle('qd-note-selecting',mode);n.checkWrap.hidden=!mode||!noteWrite;n.check.checked=noteSelected.has(n.id);n.check.disabled=noteBusy;n.buttons.hidden=mode;}
 }
 async function deleteSelectedNotes(){
   if(tab!=='notes'||!noteSelecting||!noteWrite||noteBusy||noteLoading||!noteSelected.size)return;
   const targets=noteRows.filter(n=>noteSelected.has(n.id)),kept=targets.filter(n=>n.keep).length,owner=draftOwner;
   if(!targets.length||!await ask('將永久刪除 LF 與 DX 共用的 '+targets.length+' 則留言'+(kept?'（含 '+kept+' 則 Keep 留言）':'')+'，無法復原。','刪除所選留言？','刪除'))return;
   if(!dialog.open||draftOwner!==owner||tab!=='notes'||!noteSelecting||!noteWrite||noteBusy)return;
   if(targets.some(n=>!noteSelected.has(n.id)||!noteRows.some(x=>x.id===n.id&&x.keep===n.keep))){q('noteStatus').textContent='留言已變更，請重新確認選取項目';return;}
   const epoch=++noteEpoch;noteLoading=false;noteBusy=true;syncDraft();q('noteStatus').textContent='處理中…';let deleted=0,failed=0;
   try{for(const n of targets){if(epoch!==noteEpoch||draftOwner!==owner||!dialog.open||adapter?.getUser()?.uid!==activeUser)break;try{await api('/notes/'+encodeURIComponent(n.id),'DELETE');noteSelected.delete(n.id);deleted++;}catch(_){failed++;}}}
   finally{if(epoch===noteEpoch&&dialog.open&&draftOwner===owner){noteBusy=false;if(!failed){noteSelecting=false;noteSelected.clear();}syncDraft();await refreshNotes(true);if(epoch===noteEpoch)q('noteStatus').textContent='已刪除 '+deleted+' 則留言'+(failed?'，'+failed+' 則失敗，請重試':'');}}
 }
 function setFileSelecting(value){
  if(fileDeleting||renameEditor?.saving||tab!=='files'||(value&&(!fileWrite||busy||fileLoading||!fileRows.length)))return;
  closeRenameMenu();cancelRename();fileSelecting=value;fileSelected.clear();syncFileSelection();(value?q('fileSelectAll'):q('clearFiles')).focus({preventScroll:true});
 }
 function syncFileSelection(){
  const mode=tab==='files'&&fileSelecting,visible=tab==='files',recent=fileRows.filter(x=>!x.keep),n=fileSelected.size;
  q('fileSelectBar').hidden=!mode;q('fileCancel').hidden=!mode;q('fileDelete').hidden=!mode;q('clearFiles').hidden=!visible||mode;if(visible)q('refresh').hidden=mode;
  q('clearFiles').disabled=!fileWrite||busy||fileLoading||!!renameEditor||!fileRows.length;
  q('choose').disabled=!fileWrite||busy||fileLoading||!!renameEditor||mode;
  q('fileCancel').disabled=fileDeleting;q('fileDelete').disabled=!n||busy||fileLoading||!fileWrite;q('fileDelete').textContent=n?'刪除所選 ('+n+')':'刪除所選';
  const all=q('fileSelectAll'),selectedRecent=recent.filter(x=>fileSelected.has(x.id)).length;
  all.checked=recent.length>0&&selectedRecent===recent.length;all.indeterminate=selectedRecent>0&&selectedRecent<recent.length;all.disabled=fileDeleting||!recent.length;
  q('fileSelectedCount').textContent='已選 '+n+' 項';q('notesTab').disabled=fileDeleting||!!renameEditor?.saving;q('close').disabled=fileDeleting||noteBusy||!!renameEditor?.saving;q('refresh').disabled=!!renameEditor?.saving;
  for(const x of fileRows){if(!x.row.isConnected)continue;x.checkWrap.hidden=!mode||!fileWrite;x.check.checked=fileSelected.has(x.id);x.check.disabled=fileDeleting;x.actions.hidden=mode;x.row.draggable=!mode&&!renameEditor;x.icon.disabled=fileDeleting||!!renameEditor;}
 }
 async function deleteSelectedFiles(){
  if(tab!=='files'||!fileSelecting||!fileWrite||busy||fileLoading||!fileSelected.size)return;
  const targets=fileRows.filter(x=>fileSelected.has(x.id));const kept=targets.filter(x=>x.keep).length;
  if(!targets.length||!await ask('將永久刪除 LF 與 DX 共用的 '+targets.length+' 個檔案'+(kept?'（含 '+kept+' 個 Keep 檔案）':'')+'，無法復原。','刪除所選檔案？','刪除'))return;
  if(!dialog.open||tab!=='files'||!fileSelecting||!fileWrite||busy||fileLoading)return;
  const owner=draftOwner;busy=true;fileDeleting=true;syncFileSelection();let deleted=0,failed=0;
  try{for(const x of targets){if(draftOwner!==owner||!dialog.open||adapter?.getUser()?.uid!==activeUser)break;try{await api('/delete/'+encodeURIComponent(x.id),'DELETE');fileSelected.delete(x.id);tickets.delete(x.id);deleted++;}catch(_){failed++;}}}
  finally{busy=false;fileDeleting=false;if(dialog.open&&draftOwner===owner){if(!failed){fileSelecting=false;fileSelected.clear();}await refresh();status('已刪除 '+deleted+' 個檔案'+(failed?'，'+failed+' 個失敗，請重試':''));syncFileSelection();}}
 }

 // The file ID stays fixed: only the Worker metadata changes, so existing bytes and Keep survive.
 const fileExtension=value=>{const i=value.lastIndexOf('.');return i>0?value.slice(i):'';};
 const canRename=()=>dialog?.open&&tab==='files'&&fileWrite&&!fileSelecting&&!fileDeleting&&!fileLoading&&!busy&&!renameEditor;
 function closeRenameMenu(restore=false){
  if(!renameMenu)return;const menu=renameMenu;renameMenu=null;menu.remove();if(restore&&menu.qdRow.isConnected)menu.qdRow.focus({preventScroll:true});
 }
 function openRenameMenu(f,row,filename,x,y){
  if(!canRename()||!row.isConnected)return;closeRenameMenu();row.focus({preventScroll:true});
  const menu=document.createElement('div');menu.className='qd-context-menu';menu.qdRow=row;menu.setAttribute('role','menu');menu.setAttribute('aria-label','檔案操作');
  const action=button('重新命名',()=>{closeRenameMenu();beginRename(f,row,filename);});action.setAttribute('role','menuitem');menu.append(action);dialog.append(menu);renameMenu=menu;
  const r=dialog.getBoundingClientRect();menu.style.left=Math.max(8,Math.min(x-r.left,dialog.clientWidth-menu.offsetWidth-8))+'px';menu.style.top=Math.max(8,Math.min(y-r.top,dialog.clientHeight-menu.offsetHeight-8))+'px';
  action.addEventListener('keydown',e=>{if(e.key==='Escape'){e.preventDefault();e.stopPropagation();closeRenameMenu(true);}});action.focus({preventScroll:true});
 }
 function bindFileRename(f,row,filename){
  row.tabIndex=0;row.dataset.renameable='';row.setAttribute('aria-label',f.name+'，按 F2 重新命名');
  let holdTimer=null,start=null,suppressClick=false;
  const clearHold=()=>{clearTimeout(holdTimer);holdTimer=null;start=null;};
  const otherAction=e=>e.target.closest('.qd-row-actions,.qd-file-check,.qd-rename-form');
  row.addEventListener('pointerdown',e=>{
   clearHold();suppressClick=false;if(!canRename()||otherAction(e)||e.pointerType==='mouse'||!e.isPrimary)return;
   row.draggable=false;start={x:e.clientX,y:e.clientY,id:e.pointerId};holdTimer=setTimeout(()=>{
    const point=start;clearHold();if(!point||!canRename()||!row.isConnected)return;suppressClick=true;openRenameMenu(f,row,filename,point.x,point.y);
   },550);
  });
  row.addEventListener('pointermove',e=>{if(start&&e.pointerId===start.id&&Math.hypot(e.clientX-start.x,e.clientY-start.y)>10)clearHold();});
  for(const event of ['pointerup','pointercancel','pointerleave','dragstart'])row.addEventListener(event,()=>{clearHold();row.draggable=!fileSelecting&&!renameEditor;});
  row.addEventListener('contextmenu',e=>{
   if(!canRename()||otherAction(e))return;e.preventDefault();clearHold();if(suppressClick&&renameMenu)return;
   // Native long-press contextmenu can arrive before the touch timer.
   if(e.pointerType==='touch'||e.pointerType==='pen'||matchMedia('(pointer:coarse)').matches)suppressClick=true;
   const r=row.getBoundingClientRect();openRenameMenu(f,row,filename,e.clientX||r.left+12,e.clientY||r.top+12);
  });
  row.addEventListener('click',e=>{
   if(suppressClick){suppressClick=false;e.preventDefault();e.stopImmediatePropagation();return;}
   if(canRename()&&!e.target.closest('button,input,form'))row.focus({preventScroll:true});
  },true);
  row.addEventListener('keydown',e=>{
   if(!canRename()||e.target.closest('input,form'))return;
   if(e.key==='F2'){e.preventDefault();closeRenameMenu();beginRename(f,row,filename);}
   else if(e.key==='ContextMenu'||(e.shiftKey&&e.key==='F10')){e.preventDefault();const r=row.getBoundingClientRect();openRenameMenu(f,row,filename,r.left+12,r.top+12);}
  });
 }
 function cancelRename(restore=false,force=false){
  const editor=renameEditor;if(!editor||(editor.saving&&!force))return;
  renameEditor=null;editor.form.remove();editor.filename.hidden=false;delete editor.row.dataset.renaming;
  if(restore&&editor.row.isConnected)editor.row.focus({preventScroll:true});
  if(dialog?.open)syncFileSelection();
 }
 function beginRename(f,row,filename){
  if(!canRename()||!row.isConnected)return;closeRenameMenu();
  const suffix=fileExtension(f.name),base=f.name.slice(0,f.name.length-suffix.length);
  const form=document.createElement('form');form.className='qd-rename-form';form.noValidate=true;
  const field=document.createElement('div');field.className='qd-rename-field';
  const input=document.createElement('input');input.type='text';input.value=base;input.maxLength=Math.max(1,240-suffix.length);input.setAttribute('aria-label','新檔名');input.autocomplete='off';input.spellcheck=false;field.append(input);
  if(suffix){const ext=document.createElement('span');ext.textContent=suffix;ext.title='原副檔名';field.append(ext);}
  const error=document.createElement('div');error.className='qd-rename-error';error.setAttribute('role','alert');error.hidden=true;
  const actions=document.createElement('div');actions.className='qd-rename-actions';
  const cancel=button('取消',()=>cancelRename(true)),save=button('儲存',null);save.type='submit';actions.append(cancel,save);form.append(field,error,actions);
  const editor={row,filename,form,saving:false};renameEditor=editor;filename.hidden=true;filename.after(form);row.dataset.renaming='';syncFileSelection();
  const showError=message=>{error.textContent=message;error.hidden=false;input.focus();};
  input.addEventListener('input',()=>{error.hidden=true;});
  form.addEventListener('keydown',e=>{if(e.key==='Escape'){e.preventDefault();e.stopPropagation();cancelRename(true);}});
  form.addEventListener('submit',async e=>{
   e.preventDefault();if(renameEditor!==editor||editor.saving)return;
   const value=input.value.trim()+suffix;
   if(!input.value.trim()||value.length>240||/[<>:"/\\|?*\u0000-\u001f\u007f\uD800-\uDFFF]/u.test(value)||/[. ]$/.test(value)||fileExtension(value)!==suffix){showError('請輸入有效檔名，保留原副檔名');return;}
   if(value===f.name){cancelRename(true);return;}
   editor.saving=true;input.disabled=save.disabled=cancel.disabled=true;syncFileSelection();
   const owner=draftOwner;
   try{
    await api('/rename/'+encodeURIComponent(f.id),'PUT',{name:value,expectedName:f.name});
    if(renameEditor!==editor||!dialog.open||draftOwner!==owner)return;
    editor.saving=false;cancelRename();tickets.delete(f.id);await refresh();if(dialog.open&&draftOwner===owner){status('已重新命名');fileRows.find(x=>x.id===f.id)?.row.focus({preventScroll:true});}
   }catch(e){if(renameEditor===editor&&dialog.open&&draftOwner===owner){editor.saving=false;input.disabled=save.disabled=cancel.disabled=false;syncFileSelection();showError(e.message);}}
  });
  input.focus({preventScroll:true});input.select();
 }
 async function refresh(){
  if(renameEditor?.saving)return;closeRenameMenu();cancelRename();
  const epoch=++fileEpoch;fileLoading=true;syncFileSelection();
  try{
   const d=await api('/list');if(!dialog.open||epoch!==fileEpoch)return;
   fileWrite=!!d.write;if(!fileWrite){fileSelecting=false;fileSelected.clear();}
   const available=new Set(d.files.map(f=>f.id));for(const id of fileSelected)if(!available.has(id))fileSelected.delete(id);
   fileRows=[];
   q('usage').textContent=fmt(d.used)+' / 5 GB';q('capacity').value=d.used;
   clearThumbs();q('list').replaceChildren();
   let group=null;for(const f of d.files.sort((a,b)=>Number(!!b.keep)-Number(!!a.keep)||(a.keep&&b.keep?(b.keptAt||0)-(a.keptAt||0):b.expires-a.expires))){const next=f.keep?'Keep':'Recent';if(group!==next){group=next;q('list').append(headingRow(group));}
    const row=document.createElement('div');row.className='qd-row';
    const name=document.createElement('div');name.className='qd-name';const filename=document.createElement('div');filename.className='qd-filename';filename.textContent=f.name;name.append(filename);
    const details=document.createElement('small');details.textContent=fmt(f.size)+' ・ '+(f.keep?'永久保留':Math.max(0,Math.ceil((f.expires-Date.now())/86400000))+' 天後清除');const meta=document.createElement('div');meta.className='qd-file-meta';meta.append(details);const pin=d.write?iconButton('pin',f.keep?'取消 Keep':'Keep',async()=>{if(renameEditor)return;try{await api('/keep-file/'+f.id+'/'+(f.keep?'0':'1'),'PUT');status(f.keep?'已取消 Keep':'已保留');await refresh();}catch(e){status(e.message);}},!!f.keep):null;name.append(meta);
    row.draggable=true;
    // Prefetch short-lived download ticket for Chromium DownloadURL drag; click remains universal.
    const prepare=async()=>{try{const d=await api('/ticket/'+f.id,'POST');tickets.set(f.id,{ticket:d.ticket,at:Date.now()});}catch(_){}};
    row.addEventListener('pointerenter',()=>{if(fileSelecting)return;const t=tickets.get(f.id);if(!t||Date.now()-t.at>60000)void prepare();});
    row.addEventListener('dragstart',e=>{if(fileSelecting||renameEditor){e.preventDefault();return;}const t=tickets.get(f.id);if(!t||Date.now()-t.at>90000){e.preventDefault();void prepare();status('正在準備拖曳下載，請再拖一次或點擊下載');return;}e.dataTransfer.effectAllowed='copy';e.dataTransfer.setData('DownloadURL','application/octet-stream:'+f.name.replace(/[:\r\n]/g,'_')+':'+endpoint().replace(/\/$/,'')+'/download/'+t.ticket);});
    const dl=iconButton('download','下載',async()=>{if(renameEditor)return;try{const d=await api('/ticket/'+f.id,'POST');const a=document.createElement('a');a.href=endpoint().replace(/\/$/,'')+'/download/'+d.ticket;a.referrerPolicy='no-referrer';a.click();}catch(e){status(e.message);}});
    const image=isImage(f),canPreview=image&&f.size<=25*1024*1024;const icon=document.createElement(canPreview?'button':'span');icon.className='qd-file-icon';const ext=f.name.split('.').pop().toLowerCase();icon.textContent=image?'▧':({pdf:'PDF',doc:'W',docx:'W',xls:'X',xlsx:'X',ppt:'P',pptx:'P',zip:'ZIP',mp4:'▶',mp3:'♫'}[ext]||'FILE');
    const actions=document.createElement('div');actions.className='qd-row-actions';
    const checkWrap=document.createElement('label');checkWrap.className='qd-file-check';checkWrap.hidden=true;
    const check=document.createElement('input');check.type='checkbox';check.setAttribute('aria-label','選取 '+f.name);checkWrap.append(check);check.onchange=()=>{if(!fileSelecting||fileDeleting)return;if(check.checked)fileSelected.add(f.id);else fileSelected.delete(f.id);syncFileSelection();};
    row.append(checkWrap,icon,name,actions);fileRows.push({id:f.id,keep:!!f.keep,row,check,checkWrap,actions,icon});if(d.write)bindFileRename(f,row,filename);
    if(canPreview){const preview=icon;preview.type='button';preview.setAttribute('aria-label','預覽 '+f.name);preview.title='預覽 '+f.name;preview.onclick=async()=>{if(renameEditor)return;if(fileSelecting){if(!fileDeleting){check.checked=!check.checked;check.onchange();}return;}const owner=draftOwner;try{const blob=await original(f);if(!dialog.open||draftOwner!==owner||tab!=='files'||fileSelecting)return;const url=URL.createObjectURL(blob);const view=document.createElement('dialog');view.dataset.stack='';view.className='qd-image-preview';view.setAttribute('aria-label','圖片預覽');view.innerHTML='<button type="button" class="qd-preview-close" aria-label="返回 Quick Drop" title="返回">×</button><div class="qd-preview-stage"><img alt=""></div>';const img=view.querySelector('img');img.src=url;img.alt=f.name;img.onerror=()=>{img.alt='此格式無法直接預覽，請下載原圖';};const close=()=>{if(view.open)view.close();};view.querySelector('.qd-preview-close').onclick=close;let startDistance=0,startScale=1,scale=1,dragOrigin=null,translateX=0,translateY=0;const pointers=new Map();const applyScale=()=>{img.style.transform='translate('+translateX+'px,'+translateY+'px) scale('+scale+')';};view.addEventListener('wheel',e=>{if(e.target!==img&&e.target!==view.querySelector('.qd-preview-stage'))return;e.preventDefault();scale=Math.max(1,Math.min(5,scale*(e.deltaY<0?1.15:.87)));if(scale===1){translateX=0;translateY=0;}applyScale();},{passive:false});view.addEventListener('pointerdown',e=>{pointers.set(e.pointerId,{x:e.clientX,y:e.clientY});if(pointers.size===2){const pts=[...pointers.values()];startDistance=Math.hypot(pts[0].x-pts[1].x,pts[0].y-pts[1].y);startScale=scale;dragOrigin=null;}else if(pointers.size===1&&scale>1){dragOrigin={x:e.clientX,y:e.clientY,tx:translateX,ty:translateY};view.setPointerCapture?.(e.pointerId);}});view.addEventListener('pointermove',e=>{if(!pointers.has(e.pointerId))return;pointers.set(e.pointerId,{x:e.clientX,y:e.clientY});if(pointers.size===2){const pts=[...pointers.values()],distance=Math.hypot(pts[0].x-pts[1].x,pts[0].y-pts[1].y);if(startDistance>0){scale=Math.max(1,Math.min(5,startScale*distance/startDistance));if(scale===1){translateX=0;translateY=0;}applyScale();}}else if(dragOrigin&&pointers.size===1){translateX=dragOrigin.tx+e.clientX-dragOrigin.x;translateY=dragOrigin.ty+e.clientY-dragOrigin.y;applyScale();}});const release=e=>{pointers.delete(e.pointerId);if(pointers.size<2)startDistance=0;if(!pointers.size)dragOrigin=null;};view.addEventListener('pointerup',release);view.addEventListener('pointercancel',release);img.addEventListener('dblclick',()=>{scale=scale>1?1:2;if(scale===1){translateX=0;translateY=0;}applyScale();});view.addEventListener('click',e=>{if(e.target===view||e.target.classList.contains('qd-preview-stage'))close();});view.addEventListener('close',()=>{URL.revokeObjectURL(url);view.remove();if(preview.isConnected)preview.focus({preventScroll:true});});const style=document.createElement('style');style.textContent='dialog.qd-image-preview{position:fixed;inset:0;margin:0;width:100vw;height:100vh;height:100dvh;max-width:none;max-height:none;box-sizing:border-box;padding:0;border:0;border-radius:0;background:#05070b;color:#fff;overflow:hidden}dialog.qd-image-preview::backdrop{background:#05070b}.qd-preview-stage{position:absolute;inset:0;display:grid;place-items:center;overflow:hidden;touch-action:none}.qd-preview-stage img{display:block;max-width:100vw;max-height:100vh;max-height:100dvh;width:auto;height:auto;object-fit:contain;transform-origin:center;touch-action:none;user-select:none;-webkit-user-drag:none}.qd-preview-close{position:absolute;z-index:2;top:max(12px,env(safe-area-inset-top));right:max(12px,env(safe-area-inset-right));width:48px;height:48px;min-height:48px;padding:0;border-radius:50%;font-size:30px;line-height:1;background:#ffffff26;color:#fff;backdrop-filter:blur(12px)}@media(min-width:640px){dialog.qd-image-preview{background:rgba(0,0,0,.84)}dialog.qd-image-preview::backdrop{background:rgba(0,0,0,.84)}.qd-preview-stage img{max-width:90vw;max-height:88dvh}.qd-preview-close{top:20px;right:20px;background:#ffffff22}.qd-preview-stage{cursor:zoom-in}.qd-preview-stage img[style*=scale]{cursor:grab}}';view.append(style);document.body.append(view);view.showModal();if(d.write&&!f.thumb){const owner=draftOwner;void(async()=>{try{const small=await makeThumb(blob);if(small&&dialog.open&&draftOwner===owner){await api('/thumb/'+f.id,'PUT',small);if(dialog.open&&draftOwner===owner)await refresh();}}catch(_){}})();}}catch(e){status(e.message);}};}
    if(pin)actions.append(pin);actions.append(dl);
    if(image)queueThumb(f,icon,d.write);
    q('list').append(row);
   }
   if(!d.files.length)q('list').textContent='目前沒有檔案';
  }catch(e){if(dialog.open&&epoch===fileEpoch){fileWrite=false;fileSelecting=false;fileSelected.clear();status(e.message);}}finally{if(epoch===fileEpoch){fileLoading=false;syncFileSelection();}}
 }
 async function upload(files){
  if(busy||fileSelecting||renameEditor||!files.length)return;
  busy=true;syncFileSelection();q('progress').hidden=false;feedback('upload','準備上傳',0);let completed=0,failed=false;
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
     await api('/finish/'+id,'POST');status('已上傳：'+f.name);completed++;if(isImage(f)){try{const small=await makeThumb(f);if(small)await api('/thumb/'+id,'PUT',small);}catch(_){/* Original already committed; thumbnail is optional. */}}
    }catch(e){failed=true;if(id)try{await api('/delete/'+id,'DELETE');}catch(_){}status(e.message);feedback('error',e.message);break;}
   }
  }finally{busy=false;q('progress').hidden=true;if(!failed)feedback('done','✓ 已上傳 '+completed+' 個檔案',100);if(dialog.open)await refresh();}
 }
 const style=document.createElement('style');style.textContent='.qd-tile{container-type:inline-size;position:relative;display:flex!important;align-items:center;justify-content:center;width:100%;height:100%;box-sizing:border-box;padding:7px;border-radius:16px;background:var(--surface,rgba(127,160,150,.12));color:var(--text,CanvasText);overflow:hidden;cursor:pointer}.qd-tile>.qd-tile-art{flex:0 0 39%;width:39%!important;height:85%!important;max-width:39%;min-width:0;display:block;object-fit:contain!important;pointer-events:none}.qd-tile-right{flex:1 1 0;width:auto;height:85%;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:4px;min-width:0}.qd-tile-title{font-size:clamp(11px,6.4cqi,19px);font-weight:700;line-height:1.1;white-space:nowrap;max-width:100%;text-align:center}.qd-tile-zone{position:relative;box-sizing:border-box;width:95%;height:100%;min-height:24px;padding:6px 3px;gap:3px;border:1.5px dashed currentColor;border-radius:8px;display:flex;flex-direction:column;align-items:center;justify-content:center;opacity:.9;font-size:clamp(9px,4.2cqi,12px);overflow:hidden}.qd-tile-status{z-index:1;text-align:center;overflow-wrap:anywhere;padding:2px 3px}.qd-tile-bar{position:absolute;left:0;bottom:0;height:3px;background:#58b99a;width:0;transition:width .2s}.qd-tile[data-qd-state=hover] .qd-tile-zone,.qd-tile[data-qd-state=upload] .qd-tile-zone{color:#52a78e;border-color:#52a78e}.qd-tile[data-qd-state=upload] .qd-tile-art{animation:qd-pulse 1.2s ease-in-out infinite}.qd-tile[data-qd-state=done] .qd-tile-zone{color:#3c9b70;border-style:solid}.qd-tile[data-qd-state=error] .qd-tile-zone{color:#d56c65}.qd-tile-status:empty{display:none}.grid-stack-item:has(.qd-tile)>.ui-resizable-se{right:9px!important;bottom:9px!important}.grid-stack-item:has(.qd-tile):not(.dk-sel)>.ui-resizable-se:after{content:none!important}.grid-stack-item:has(.qd-tile).dk-sel>.ui-resizable-se:after{border:0!important}@keyframes qd-pulse{50%{transform:translateX(3px);opacity:.7}}@media(prefers-reduced-motion:reduce){.qd-tile-art{animation:none!important}}';document.head.append(style);
 window.CLCQuickDrop={bindTile(tile,options){if(!tile||tile.dataset.qdBound)return;tile.dataset.qdBound='1';tile.classList.add('qd-tile');tile.dataset.qdState='idle';tile.replaceChildren();const img=document.createElement('img');img.className='qd-tile-art';img.src='https://clc-dx04.pages.dev/shared/widgets/quick-drop/icon.v2.svg';img.alt='';img.draggable=false;const right=document.createElement('div');right.className='qd-tile-right';right.innerHTML='<span class="qd-tile-zone"><span class="qd-tile-title">Quick Drop</span><span class="qd-tile-status" role="status" aria-live="polite"></span><span class="qd-tile-bar"></span></span>';tile.append(img,right);tiles.add(tile);tile.addEventListener('dragover',e=>{if(e.dataTransfer?.types.includes('Files')){e.preventDefault();e.dataTransfer.dropEffect=busy?'none':'copy';if(!busy)tile.dataset.qdState='hover';}});tile.addEventListener('dragleave',e=>{if(!tile.contains(e.relatedTarget)&&!busy&&tile.dataset.qdState==='hover')tile.dataset.qdState='idle';});tile.addEventListener('drop',e=>{e.preventDefault();e.stopPropagation();const files=[...e.dataTransfer.files];if(!files.length||busy)return;if(!init(options)){feedback('error','請先登入');return;}void upload(files);});},open(options){if(!init(options)||dialog.open)return;status('');opener=document.activeElement;q('noteText').value=draftText;q('choose').disabled=true;dialog.dispatchEvent(new Event('qd-theme'));dialog.showModal();switchTab('files');},close(){const user=adapter?.getUser();if(!user||user.uid!==activeUser){draftText='';draftOwner='';if(dialog)q('noteText').value='';if(busy)controller?.abort();}if(dialog?.open)dialog.close();}};
})();

