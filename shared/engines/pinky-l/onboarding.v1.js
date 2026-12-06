/* Versioned feature introduction: once per app and version on this browser. */
(function(root){'use strict';
function key(app,version){return 'pinky-l:onboarding:'+app+':'+version}
function shouldShow(storage,k){try{return storage.getItem(k)!=='seen'}catch{return true}}
function decide(storage,k,choice){if(choice==='try'||choice==='skip'){try{storage.setItem(k,'seen')}catch{}}return choice}
function show(opts){
 if(!opts||!opts.app||typeof opts.onTry!=='function')throw new TypeError('app and onTry required');
 const k=key(opts.app,opts.version||'1'),storage=opts.storage||localStorage;
 if(!shouldShow(storage,k)||document.querySelector('[data-pinky-intro]'))return false;
 const dlg=document.createElement('dialog');dlg.dataset.pinkyIntro='1';dlg.setAttribute('aria-labelledby','pinky-intro-title');
 dlg.style.cssText='box-sizing:border-box;width:min(420px,calc(100% - 32px));max-height:85dvh;overflow:auto;border:1px solid var(--line,#b5b5b5);border-radius:20px;padding:22px;background:var(--paper,Canvas);color:var(--ink,CanvasText);font:16px/1.6 system-ui,sans-serif;box-shadow:none;color-scheme:light dark';
 const head=document.createElement('div');head.style.cssText='display:flex;align-items:center;gap:12px';
 if(opts.avatarUrl){const img=document.createElement('img');img.src=opts.avatarUrl;img.alt='';img.width=52;img.height=46;img.style.objectFit='contain';head.append(img)}
 const title=document.createElement('h2');title.id='pinky-intro-title';title.style.cssText='font-size:20px;margin:0';title.textContent='新功能開放！';head.append(title);dlg.append(head);
 const p=document.createElement('p');p.textContent='Pinky-L '+(opts.role||'小幫手')+'來了！'+(opts.description||'選取文字，就能請 Pinky-L 解釋、翻譯，或繼續用文字和語音提問。');dlg.append(p);
 const note=document.createElement('p');note.style.cssText='font-size:13px;opacity:.75';note.textContent='AI 回答可能有誤；語音與 AI 需網路及相應權限。';dlg.append(note);
 const actions=document.createElement('div');actions.style.cssText='display:flex;gap:8px;flex-wrap:wrap;justify-content:flex-end';
 for(const [id,label] of [['skip','略過'],['later','下次再提醒'],['try','現在試用']]){const b=document.createElement('button');b.type='button';b.textContent=label;b.style.cssText='min-height:44px;padding:8px 12px;border:1px solid var(--line,#8888);border-radius:11px;font:inherit;background:transparent;color:inherit;cursor:pointer';if(id==='try')b.style.cssText+=';background:#31756b;color:#fff;border-color:#31756b';b.onclick=()=>finish(id);actions.append(b)}dlg.append(actions);
 let done=false;function finish(choice){if(done)return;done=true;decide(storage,k,choice);dlg.close();dlg.remove();if(choice==='try')opts.onTry()}
 dlg.addEventListener('cancel',e=>{e.preventDefault();finish('later')});document.body.append(dlg);try{dlg.showModal()}catch{dlg.remove();return false}return true
}
root.PinkyLIntro=Object.freeze({version:1,key,shouldShow,decide,show});
})(typeof window!=='undefined'?window:globalThis);
