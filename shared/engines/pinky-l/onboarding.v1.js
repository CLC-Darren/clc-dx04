/* Versioned feature introduction: once per app and version on this browser. */
(function(root){'use strict';
function key(app,version){return 'pinky-l:onboarding:'+app+':'+version}
function shouldShow(storage,k){try{return storage.getItem(k)!=='seen'}catch{return true}}
function decide(storage,k,choice){if(choice==='ack'){try{storage.setItem(k,'seen')}catch{}}return choice}
// Original desktop Pinky-L artwork with its neutral eye coordinates (120×106).
// A static SVG, no timers or animation; the raw WebP intentionally has a blank visor.
function staticFace(url){
 const ns='http://www.w3.org/2000/svg', svg=document.createElementNS(ns,'svg');
 svg.setAttribute('viewBox','0 0 120 106');svg.setAttribute('aria-hidden','true');svg.setAttribute('focusable','false');
 svg.style.cssText='display:block;width:52px;height:46px;flex:0 0 52px';
 const art=document.createElementNS(ns,'image');art.setAttribute('href',url);art.setAttribute('width','120');art.setAttribute('height','106');art.setAttribute('preserveAspectRatio','none');svg.append(art);
 for(const x of [42,79]){const eye=document.createElementNS(ns,'ellipse');eye.setAttribute('cx',x);eye.setAttribute('cy','64');eye.setAttribute('rx','13');eye.setAttribute('ry','10');eye.setAttribute('fill','#ff3b84');svg.append(eye)}
 return svg;
}
// 2026-12-06: globally paused by owner; retain API and assistant integration.
function show(opts){ return false; }
function showDisabledImplementation(opts){
 if(!opts||!opts.app)throw new TypeError('app required');
 const k=key(opts.app,opts.version||'1'),storage=opts.storage||localStorage;
 if(!shouldShow(storage,k)||document.querySelector('[data-pinky-intro]'))return false;
 const dlg=document.createElement('dialog');dlg.dataset.pinkyIntro='1';dlg.setAttribute('aria-labelledby','pinky-intro-title');
 dlg.style.cssText='--pn-surface:var(--pinky-intro-surface,var(--surface,var(--bg-card,var(--card,var(--paper,var(--color-base-100,var(--bg,Canvas)))))));--pn-text:var(--pinky-intro-text,var(--text,var(--text-primary,var(--ink,var(--color-base-content,CanvasText)))));--pn-border:var(--pinky-intro-border,var(--border,var(--border-hairline,var(--line,#8885))));--pn-accent:var(--pinky-intro-accent,var(--pine,var(--brand-primary,var(--main,var(--accent,var(--color-primary,#4e8b7e))))));--pn-muted:var(--muted,var(--text-secondary,var(--sub,var(--pn-text))));box-sizing:border-box;position:fixed;inset:0;margin:auto;width:min(420px,calc(100% - 32px));height:max-content;max-height:85dvh;overflow:auto;border:1px solid var(--pn-border);border-radius:20px;padding:22px;background:var(--pn-surface);color:var(--pn-text);font:400 16px/1.6 system-ui,sans-serif;box-shadow:none';
 const head=document.createElement('div');head.style.cssText='display:flex;align-items:center;gap:12px';
 if(opts.avatarUrl)head.append(staticFace(opts.avatarUrl));
 const title=document.createElement('h2');title.id='pinky-intro-title';title.style.cssText='font-size:20px;margin:0';title.textContent='新功能開放！';head.append(title);dlg.append(head);
 const p=document.createElement('p');p.style.cssText='margin:14px 0 10px;font:400 15px/1.65 system-ui,sans-serif;color:var(--pn-text)';p.textContent='Pinky-L '+(opts.role||'小幫手')+'來了！'+(opts.description||'選取文字，就能請 Pinky-L 解釋、翻譯，或繼續用文字和語音提問。');dlg.append(p);
 const note=document.createElement('p');note.style.cssText='margin:0 0 18px;font:400 12px/1.55 system-ui,sans-serif;color:var(--pn-muted)';note.textContent='AI 回答可能有誤；語音與 AI 需網路及相應權限。';dlg.append(note);
 const actions=document.createElement('div');actions.style.cssText='display:flex;gap:8px;flex-wrap:wrap;justify-content:flex-end;margin:0';
 for(const [id,label] of [['later','下次再提醒'],['ack','我知道了']]){const b=document.createElement('button');b.type='button';b.textContent=label;b.style.cssText='min-height:44px;padding:8px 12px;border:1px solid var(--pn-border);border-radius:11px;font:600 14px/1.3 system-ui,sans-serif;background:var(--btn,transparent);color:var(--pn-text);cursor:pointer;box-shadow:none';if(id==='ack')b.style.cssText+=';background:var(--pn-accent);background:color-mix(in srgb,var(--pn-accent) 24%,var(--pn-surface));color:var(--pn-text);border-color:var(--pn-accent)';b.onclick=()=>finish(id);actions.append(b)}dlg.append(actions);
 let done=false;function finish(choice){if(done)return;done=true;decide(storage,k,choice);dlg.close();dlg.remove()}
 dlg.addEventListener('cancel',e=>{e.preventDefault();finish('later')});document.body.append(dlg);try{dlg.showModal()}catch{dlg.remove();return false}return true
}
root.PinkyLIntro=Object.freeze({version:1,key,shouldShow,decide,show});
})(typeof window!=='undefined'?window:globalThis);
