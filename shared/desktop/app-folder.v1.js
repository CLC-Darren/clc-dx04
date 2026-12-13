/* App Folder v1 candidate — Samsung-inspired, no host side effects until mount. */
(function appFolderModule(root){
  "use strict";
  const COLORS=["default","blue","green","pink","purple","yellow"], PAGE_SIZE=16;
  // Tunable web defaults inspired by Apple US11500516B2, NOT iOS measurements.
  const dragTuning=Object.freeze({appCore:.60,folderCore:.82,approach:1.6,appDwell:500,folderDwell:400,edgeDelay:220,jitter:.10});
  function dragIntent(previous,point,targets,now,tuning=dragTuning){
    if(!point||!Number.isFinite(point.x)||!Number.isFinite(point.y))return {target:null,guard:false,ready:false};
    const ranked=targets.map(t=>{
      const r=t.rect,w=r.right-r.left,h=r.bottom-r.top;
      if(!(w>0&&h>0))return null;
      const dx=Math.abs(point.x-(r.left+r.right)/2)/w,dy=Math.abs(point.y-(r.top+r.bottom)/2)/h;
      const ratio=t.folder?tuning.folderCore:tuning.appCore;
      return {id:t.id,folder:!!t.folder,w,h,core:Math.max(dx,dy)<=ratio/2,near:Math.max(dx,dy)<=tuning.approach/2,score:Math.hypot(dx,dy)};
    }).filter(t=>t&&t.near).sort((a,b)=>Number(b.core)-Number(a.core)||a.score-b.score);
    const t=ranked[0];if(!t)return {target:null,guard:false,ready:false};
    const same=previous?.target===t.id&&previous.core===t.core;
    const stationary=same&&Math.hypot((point.x-previous.x)/t.w,(point.y-previous.y)/t.h)<=tuning.jitter;
    const since=stationary?previous.since:now,delay=t.core?(t.folder?tuning.folderDwell:tuning.appDwell):tuning.edgeDelay;
    return {target:t.id,core:t.core,since,x:stationary?previous.x:point.x,y:stationary?previous.y:point.y,guard:t.core||now-since<delay,ready:t.core&&now-since>=delay,delay};
  }
  const pageCount=members=>Math.max(1,Math.ceil(members.length/PAGE_SIZE));
  const pageSlice=(members,page)=>members.slice(Math.max(0,Math.min(pageCount(members)-1,page))*PAGE_SIZE,Math.max(0,Math.min(pageCount(members)-1,page))*PAGE_SIZE+PAGE_SIZE);
  function moveMember(members,id,index){const from=members.indexOf(id);if(from<0)return members.slice();const next=members.filter(x=>x!==id);next.splice(Math.max(0,Math.min(next.length,index)),0,id);return next;}
  // Preserve real cell coordinates, including empty slots. Legacy folders migrate from order on first move.
  function slotMap(members,previous){
    const pairs=[],used=new Set(),limit=pageCount(members)*PAGE_SIZE,assigned=new Set();
    for(const id of members){const n=previous&&Object.hasOwn(previous,id)?previous[id]:-1;if(Number.isInteger(n)&&n>=0&&n<limit&&!used.has(n)){pairs.push([id,n]);used.add(n);assigned.add(id);}}
    let i=0;for(const id of members)if(!assigned.has(id)){while(used.has(i))i++;pairs.push([id,i]);used.add(i);}
    return Object.fromEntries(pairs);
  }
  // Same nearest-free-cell recovery as desktop GridStack after a collision.
  function settlePushed(nodes,before,moving,cols,update){
    const overlap=(n,x,y)=>nodes.some(o=>o!==n&&x<o.x+o.w&&x+n.w>o.x&&y<o.y+o.h&&y+n.h>o.y);
    nodes.filter(n=>n!==moving&&before.has(n.id)&&n.y>before.get(n.id).y).sort((a,b)=>before.get(a.id).y-before.get(b.id).y).forEach(n=>{
      const p=before.get(n.id);let best=null,bd=Infinity;
      for(let y=p.y;y>=0;y--)for(let x=0;x+n.w<=cols;x++){const dist=(p.y-y)*cols+Math.abs(x-p.x);if(dist<bd&&!overlap(n,x,y)){best={x,y};bd=dist;}}
      if(best)update(n,best);
    });
  }
  function pushSlots(Engine,members,previous,id,target){
    const base=slotMap(members,previous),from=base[id],limit=pageCount(members)*PAGE_SIZE;
    if(!Object.hasOwn(base,id)||!Number.isInteger(target)||target<0||target>=limit||from===target)return base;
    const destPage=Math.floor(target/PAGE_SIZE),start=destPage*PAGE_SIZE,sourcePage=Math.floor(from/PAGE_SIZE);
    const other=members.find(m=>m!==id&&base[m]===target);
    const fallback=()=>{const next={...base};next[id]=target;if(other)next[other]=from;return next;};
    // Cross-page moves cannot create a seventeenth cell. Swap with occupied destination.
    if(destPage!==sourcePage||typeof Engine!=="function")return fallback();
    const nodes=members.filter(m=>Math.floor(base[m]/PAGE_SIZE)===destPage).map((m,i)=>({id:m,_id:i+1,x:(base[m]-start)%4,y:Math.floor((base[m]-start)/4),w:1,h:1}));
    const moving=nodes.find(n=>n.id===id),before=new Map(nodes.map(n=>[n.id,{x:n.x,y:n.y}]));
    try{
      const engine=new Engine({column:4,float:true,nodes});
      engine.beginUpdate(moving);engine.moveNode(moving,{x:(target-start)%4,y:Math.floor((target-start)/4),w:1,h:1,pack:true});
      settlePushed(engine.nodes,before,moving,4,(n,pos)=>Object.assign(n,pos));
      engine.endUpdate();
      const next={...base},used=new Set(),overflow=[];
      for(const n of engine.nodes){const pos=n.y*4+n.x;if(n.x<0||n.x>=4||n.y<0||n.y>=4||used.has(pos))overflow.push(n);else{used.add(pos);next[n.id]=start+pos;}}
      // The desktop can expand downwards; a folder page cannot. Rehome overflow into closest free cell.
      for(const n of overflow){const p=before.get(n.id);let best=-1,dist=Infinity;for(let i=0;i<PAGE_SIZE;i++)if(!used.has(i)){const d=Math.abs(i%4-p.x)+4*Math.abs(Math.floor(i/4)-p.y);if(d<dist){best=i;dist=d;}}if(best<0)return fallback();used.add(best);next[n.id]=start+best;}
      if(next[id]!==target||new Set(Object.values(next)).size!==members.length)return fallback();
      return next;
    }catch(_){return fallback();}
  }
  const isId=x=>typeof x==="string"&&x.length>0&&x.length<=200;
  const title=x=>typeof x==="string"?x.trim().slice(0,40):"";
  function normalize(input){
    const seen=new Set(), ids=new Set(), out=[];
    for(const f of Array.isArray(input)?input:[]){
      if(!f||!isId(f.id)||ids.has(f.id))continue;
      const members=[...new Set((Array.isArray(f.members)?f.members:[]).filter(isId))].filter(id=>!seen.has(id));
      if(members.length<2)continue;
      ids.add(f.id);members.forEach(id=>seen.add(id));
      const anchor=members.includes(f.anchor)?f.anchor:members[0],record={id:f.id,name:title(f.name),color:COLORS.includes(f.color)?f.color:"default",members,anchor};
      if(f.slots&&typeof f.slots==="object"){record.slots=slotMap(members,f.slots);record.members=members.slice().sort((a,b)=>record.slots[a]-record.slots[b]);}
      out.push(record);
    }
    return out;
  }
  function change(input,action,allowed){
    const folders=normalize(input), a=action||{}, f=folders.find(x=>x.id===a.folderId);
    const permitted=id=>isId(id)&&(!allowed||allowed.has(id));
    const owner=id=>folders.find(x=>x.members.includes(id));
    switch(a.type){
      case "create":
        if(!isId(a.id)||folders.some(x=>x.id===a.id)||a.source===a.target||!permitted(a.source)||!permitted(a.target)||owner(a.source)||owner(a.target))return folders;
        return [...folders,{id:a.id,name:"",color:"default",members:[a.target,a.source],anchor:a.target}];
      case "createMany": {
        const anchor=a.source;
        if(!isId(a.id)||folders.some(x=>x.id===a.id)||!permitted(anchor)||owner(anchor))return folders;
        const picked=[...new Set(Array.isArray(a.members)?a.members:[])].filter(id=>id!==anchor&&permitted(id)&&!owner(id));
        if(!picked.length)return folders;
        return [...folders,{id:a.id,name:"",color:"default",members:[anchor,...picked],anchor}];
      }
      case "add":
        if(!f)return folders;
        for(const id of Array.isArray(a.members)?a.members:[])if(permitted(id)&&!owner(id))f.members.push(id);
        break;
      case "addExternal": {
        const member=a.member;
        if(!f||!permitted(member)||owner(member))return folders;
        const occupied=slotMap(f.members,f.slots),used=new Set(Object.values(occupied));
        const limit=pageCount(f.members.concat(member))*PAGE_SIZE;
        const wanted=Number.isInteger(a.slot)?Math.max(0,Math.min(limit-1,a.slot)):0;
        const preferred=Math.floor(wanted/PAGE_SIZE);
        const free=Array.from({length:limit},(_,i)=>i).filter(i=>!used.has(i));
        free.sort((x,y)=>Number(Math.floor(x/PAGE_SIZE)!==preferred)-Number(Math.floor(y/PAGE_SIZE)!==preferred)||Math.abs(x-wanted)-Math.abs(y-wanted)||x-y);
        f.members.push(member);f.slots=Object.fromEntries([...Object.entries(occupied),[member,free[0]]]);
        f.members.sort((x,y)=>f.slots[x]-f.slots[y]);break;
      }
      case "transfer": {
        const member=a.member,old=owner(member);
        if(!f||!old||old.id===f.id||!permitted(member))return folders;
        old.members=old.members.filter(id=>id!==member);f.members.push(member);break;
      }
      case "remove":
        if(f&&permitted(a.member))f.members=f.members.filter(id=>id!==a.member);
        break;
      case "rename": if(f)f.name=title(a.name);break;
      case "color": if(f&&COLORS.includes(a.color))f.color=a.color;break;
      case "reorder":
        if(f&&Array.isArray(a.members)&&a.members.length===f.members.length&&new Set(a.members).size===f.members.length&&a.members.every(id=>f.members.includes(id))){f.members=a.members.slice();delete f.slots;}
        break;
      case "position": {
        if(!f||!a.slots||typeof a.slots!=="object")return folders;
        const base=slotMap(f.members,f.slots),next=Object.fromEntries(f.members.map(id=>[id,permitted(id)&&Object.hasOwn(a.slots,id)?a.slots[id]:base[id]]));
        const nums=f.members.map(id=>next[id]);if(nums.some(n=>!Number.isInteger(n)||n<0||n>=pageCount(f.members)*PAGE_SIZE)||new Set(nums).size!==nums.length)return folders;
        f.slots=next;break;
      }
      case "dissolve": return folders.filter(x=>x.id!==a.folderId);
      case "prune":
        if(allowed)for(const x of folders)x.members=x.members.filter(id=>allowed.has(id));
        break;
    }
    return normalize(folders);
  }
  function node(doc,tag,cls,txt){
    const e=doc.createElement(tag);if(cls)e.className=cls;if(txt!==undefined)e.textContent=txt;return e;
  }
  function button(doc,cls,txt,fn){
    const b=node(doc,"button",cls,txt);b.type="button";b.addEventListener("click",fn);return b;
  }
  // Host owns authorization, persistence and original app launching. No app records are mutated.
  function mount(options){
    const o=options,doc=o.document||root.document;
    let dialog=null,opened=null,focusReturn=null,activeDrag=null,page=0,clearGesture=null,clearExternal=null,externalSlot=null;
    const canEdit=()=>!!o.canEdit();
    const folders=()=>normalize(o.getFolders());
    const apps=()=>new Map(o.getApps().filter(x=>x&&isId(x.id)).map(x=>[x.id,x]));
    const get=id=>folders().find(f=>f.id===id);
    const label=f=>f.name||"資料夾";
    const apply=a=>{if(!canEdit())return;const allowed=new Set(apps().keys()),current=folders(),next=change(current,a,allowed);if(JSON.stringify(current)!==JSON.stringify(next))return o.onChange(next,a);};
    function icon(app){
      const e=node(doc,"span","af-icon");
      if(app&&typeof app.makeIcon==="function"){const i=app.makeIcon();if(i)e.append(i);}
      if(!e.childNodes.length)e.textContent=(app?.name||"?").slice(0,1);
      return e;
    }
    function renderTile(f,preview=false){
      const t=preview?node(doc,"span","af-tile af-live-preview"):button(doc,"af-tile","",()=>open(f.id,t));
      const mini=node(doc,"span","af-mini");mini.dataset.color=f.color;
      const available=apps();f.members.slice(0,9).forEach(id=>{if(available.has(id))mini.append(icon(available.get(id)));});
      t.append(mini,node(doc,"span","af-label",label(f)));
      if(preview){t.inert=true;t.setAttribute("aria-hidden","true");}
      else{t.setAttribute("aria-label",label(f));t.dataset.folderId=f.id;}
      return t;
    }
    function tile(folderId){const f=get(folderId);return f?renderTile(f):null;}
    // A visual-only hypothetical result; no writes and no mutation of original App nodes.
    function previewMerge(sourceId,targetId,targetEl,sourceEl){
      if(!canEdit()||sourceId===targetId||!targetEl||!sourceEl)return null;
      const current=folders(),available=apps();
      if(!available.has(sourceId)||!available.has(targetId)||current.some(f=>f.members.includes(sourceId)))return null;
      const existing=current.find(f=>f.members.includes(targetId));
      let future;
      if(existing){
        future=change(current,{type:"add",folderId:existing.id,members:[sourceId]},new Set(available.keys())).find(f=>f.id===existing.id);
      }else{
        future={name:"",color:"default",members:[targetId,sourceId]};
      }
      if(!future?.members.includes(sourceId))return null;
      const content=targetEl.firstElementChild,sourceContent=sourceEl.firstElementChild;
      if(!content||!sourceContent)return null;
      const preview=renderTile(future,true);
      content.append(preview);content.classList.add("af-live-preview-target");sourceContent.classList.add("af-live-preview-source");
      return {element:preview,clear(){preview.remove();content.classList.remove("af-live-preview-target");sourceContent.classList.remove("af-live-preview-source");}};
    }
    function close(options){
      const launch=options?.launch===true,d=dialog,trigger=focusReturn;
      const cleanExternal=clearExternal,cleanGesture=clearGesture;
      // Invalidate state and release the modal immediately, before any cleanup or
      // application navigation can run. Keep the link alive for its current click.
      dialog=null;opened=null;focusReturn=null;activeDrag=null;
      clearExternal=null;externalSlot=null;clearGesture=null;
      if(d){
        if(launch)d.style.setProperty("display","none","important");
        if(d.open)d.close();
        if(launch)setTimeout(()=>d.remove(),0);else d.remove();
      }
      cleanExternal?.();cleanGesture?.();
      if(!launch&&trigger?.isConnected)trigger.focus({preventScroll:true});
    }
    function open(id,trigger,initialPage=0){
      const f=get(id);if(!f)return;
      if(dialog)close();
      opened=id;page=initialPage;focusReturn=trigger||doc.activeElement;
      const d=node(doc,"dialog","af-dialog af-folder-dialog");dialog=d;d.setAttribute("aria-label",label(f));d.tabIndex=-1;d.autofocus=true;
      d.addEventListener("close",()=>{if(dialog===d)close();});
      // The shared App Entries iframe launcher also calls this at actual launch,
      // independently of the folder's click handler.
      d.addEventListener("clc-folder-launch",()=>{if(dialog===d)close({launch:true});});
      d.addEventListener("cancel",e=>{e.preventDefault();close();});
      // Resolve the App behind the native modal backdrop using the host's visible tile geometry.
      let outside=null,ignoreClickUntil=0;
      const insidePanel=(x,y)=>{const r=d.querySelector(".af-folder-panel")?.getBoundingClientRect();return !!r&&x>=r.left&&x<=r.right&&y>=r.top&&y<=r.bottom;};
      function clearOutside(){
        const g=outside;outside=null;if(!g)return;
        g.ghost?.remove();g.source?.element?.classList.remove("af-external-source");
        try{if(d.hasPointerCapture?.(g.pointerId))d.releasePointerCapture(g.pointerId);}catch(_){}
      }
      clearExternal=clearOutside;
      d.addEventListener("pointerdown",e=>{
        if(e.target!==d||e.button!==0||e.isPrimary===false||insidePanel(e.clientX,e.clientY))return;
        clearOutside();
        const source=canEdit()?o.externalAppAt?.(e.clientX,e.clientY):null;
        outside={pointerId:e.pointerId,x:e.clientX,y:e.clientY,source,dragging:false,ghost:null,moved:false};
        try{d.setPointerCapture?.(e.pointerId);}catch(_){}
        if(source)e.preventDefault();
      });
      d.addEventListener("pointermove",e=>{
        const g=outside;if(!g||g.pointerId!==e.pointerId)return;
        if(Math.hypot(e.clientX-g.x,e.clientY-g.y)>7)g.moved=true;
        if(!g.source||!g.moved||!canEdit())return;
        if(!g.dragging){
          const app=apps().get(g.source.id);if(!app||folders().some(f=>f.members.includes(g.source.id)))return;
          const r=g.source.rect,ghost=node(doc,"div","af-external-ghost");
          const real=app.makeTile?.();if(real)ghost.append(real);else{ghost.append(icon(app),node(doc,"span","af-label",app.name||app.id));}
          ghost.inert=true;ghost.setAttribute("aria-hidden","true");ghost.style.width=r.width+"px";
          g.ox=g.x-r.left;g.oy=g.y-r.top;g.ghost=ghost;g.dragging=true;
          d.append(ghost);g.source.element?.classList.add("af-external-source");
        }
        e.preventDefault();g.ghost.style.left=(e.clientX-g.ox)+"px";g.ghost.style.top=(e.clientY-g.oy)+"px";
      });
      d.addEventListener("pointerup",e=>{
        const g=outside;if(!g||g.pointerId!==e.pointerId)return;
        const inside=insidePanel(e.clientX,e.clientY),moved=g.moved||Math.hypot(e.clientX-g.x,e.clientY-g.y)>7;
        const target=externalSlot?.(e.clientX,e.clientY);
        clearOutside();ignoreClickUntil=Date.now()+450;e.preventDefault();
        if(g.dragging&&inside&&canEdit()&&get(id)&&!folders().some(f=>f.members.includes(g.source.id))){
          apply({type:"addExternal",folderId:id,member:g.source.id,slot:Number.isInteger(target)&&target>=0?target:page*PAGE_SIZE});
          const updated=get(id);
          if(updated?.members.includes(g.source.id)){page=Math.floor(slotMap(updated.members,updated.slots)[g.source.id]/PAGE_SIZE);paint();}
        }else if(!g.source&&!moved&&!inside){close();}
      });
      d.addEventListener("pointercancel",()=>{clearOutside();ignoreClickUntil=Date.now()+450;});
      d.addEventListener("lostpointercapture",()=>{if(outside){clearOutside();ignoreClickUntil=Date.now()+450;}});
      d.addEventListener("click",e=>{if(e.target===d&&Date.now()>=ignoreClickUntil&&!outside)close();});
      d.addEventListener("dragover",e=>{if(activeDrag&&!e.target.closest(".af-panel")){e.preventDefault();if(e.dataTransfer)e.dataTransfer.dropEffect="move";}});
      d.addEventListener("drop",e=>{if(activeDrag&&!e.target.closest(".af-panel")){e.preventDefault();const member=activeDrag;activeDrag=null;apply({type:"remove",folderId:id,member});paint();}});
      doc.body.append(d);paint();d.showModal();d.focus({preventScroll:true});
    }
    // Both create and add use the same icon-grid picker. Nothing is saved until Done.
    function openPicker(config,trigger){
      if(!canEdit())return false;
      const source=config.sourceId,folderId=config.folderId,returnPage=page;
      const initial=apps(),taken=new Set(folders().flatMap(f=>f.members));
      if(source&&(!initial.has(source)||taken.has(source)))return false;
      if(folderId&&!get(folderId))return false;
      if(!source&&!folderId)return false;
      if(dialog)close();
      focusReturn=trigger||doc.activeElement;
      const d=node(doc,"dialog","af-dialog af-picker-dialog");dialog=d;
      const heading=source?"建立資料夾":"新增 App";
      d.setAttribute("aria-label",heading);
      const wrap=node(doc,"section","af-panel af-picker-panel");wrap.dataset.color="default";
      const header=node(doc,"header","af-picker-header");
      const cancel=button(doc,"af-picker-cancel","取消",cancelPicker);cancel.autofocus=true;
      header.append(cancel,node(doc,"h2","af-picker-title",heading));
      const count=node(doc,"span","af-picker-count");count.setAttribute("aria-live","polite");header.append(count);
      const search=node(doc,"input","af-picker-search");search.type="search";search.placeholder="搜尋 App";search.setAttribute("aria-label","搜尋 App");
      const grid=node(doc,"div","af-picker-grid"),chosen=new Set(),footer=node(doc,"footer","af-picker-footer");
      const done=button(doc,"af-picker-done","完成",submit);
      const hint=node(doc,"p","af-picker-hint");
      footer.append(done);wrap.append(header,search,grid,hint,footer);d.append(wrap);
      function cancelPicker(){
        const prev=focusReturn;close();
        if(folderId&&get(folderId))open(folderId,o.getTrigger?.(folderId)||prev,returnPage);
      }
      function eligible(){
        const current=apps(),used=new Set(folders().flatMap(f=>f.members));
        return [...current.values()].filter(a=>a.id!==source&&!used.has(a.id));
      }
      function updateCount(){
        count.textContent="已選取 "+(chosen.size+(source?1:0))+" 個";
        done.disabled=!chosen.size;
        done.textContent="完成"+(chosen.size?"（"+(chosen.size+(source?1:0))+"）":"");
      }
      function render(){
        const entries=eligible(),valid=new Set(entries.map(a=>a.id));
        chosen.forEach(id=>{if(!valid.has(id))chosen.delete(id);});
        const q=search.value.trim().toLocaleLowerCase();grid.replaceChildren();
        const current=apps();
        function row(app,locked){
          const item=node(doc,"label","af-picker-option"),c=node(doc,"input");
          c.type="checkbox";c.checked=locked||chosen.has(app.id);c.disabled=locked;
          c.setAttribute("aria-label",app.name||app.id);
          item.dataset.appId=app.id;item.dataset.selected=String(c.checked);
          c.addEventListener("change",()=>{if(c.checked)chosen.add(app.id);else chosen.delete(app.id);item.dataset.selected=String(c.checked);updateCount();});
          item.append(icon(app),node(doc,"span","af-picker-label",app.name||app.id),c);
          grid.append(item);
        }
        if(source&&current.has(source))row(current.get(source),true);
        const visible=entries.filter(a=>String(a.name||a.id).toLocaleLowerCase().includes(q));
        visible.forEach(a=>row(a,false));
        hint.textContent=visible.length?"":q?"沒有符合的 App":"沒有其他可加入的 App";
        hint.hidden=!!visible.length;updateCount();
      }
      function submit(){
        if(!canEdit())return cancelPicker();
        const valid=new Set(eligible().map(a=>a.id)),members=[...chosen].filter(id=>valid.has(id));
        if(!members.length){render();return;}
        const id=folderId||("af-"+root.crypto.randomUUID());
        if(source)apply({type:"createMany",id,source,members});
        else apply({type:"add",folderId:id,members});
        const f=get(id);
        if(!f||!members.some(m=>f.members.includes(m))){render();return;}
        const prev=focusReturn;close();open(id,o.getTrigger?.(id)||prev,folderId?returnPage:0);
      }
      d.addEventListener("cancel",e=>{e.preventDefault();cancelPicker();});
      d.addEventListener("click",e=>{if(e.target===d)cancelPicker();});
      search.addEventListener("input",render);doc.body.append(d);render();d.showModal();
      return true;
    }
    function moveToFolder(sourceId,trigger){
      if(!canEdit()||!apps().has(sourceId))return false;
      const origin=folders().find(f=>f.members.includes(sourceId)),returnPage=page;
      const available=folders().filter(f=>f.id!==origin?.id&&f.members.filter(id=>apps().has(id)).length>=2);
      if(!available.length)return false;
      if(dialog)close();focusReturn=trigger||doc.activeElement;
      const d=node(doc,"dialog","af-dialog af-picker-dialog");dialog=d;d.setAttribute("aria-label","移至資料夾");
      const wrap=node(doc,"section","af-panel af-picker-panel");wrap.dataset.color="default";
      const header=node(doc,"header","af-picker-header");const cancelMove=()=>{const prev=focusReturn;close();if(origin&&get(origin.id))open(origin.id,o.getTrigger?.(origin.id)||prev,returnPage);};
      const cancel=button(doc,"af-picker-cancel","取消",cancelMove);cancel.autofocus=true;
      header.append(cancel,node(doc,"h2","af-picker-title","移至資料夾"));wrap.append(header);
      const grid=node(doc,"div","af-picker-grid");
      available.forEach(f=>{const b=button(doc,"af-picker-folder","",()=>{if(!canEdit()||!get(f.id)||!apps().has(sourceId))return close();const current=folders().find(g=>g.members.includes(sourceId));
        if(current?.id!==origin?.id)return cancelMove();
        apply(origin?{type:"transfer",folderId:f.id,member:sourceId}:{type:"add",folderId:f.id,members:[sourceId]});if(!get(f.id)?.members.includes(sourceId))return cancelMove();const prev=focusReturn;close();open(f.id,o.getTrigger?.(f.id)||prev);});const mini=node(doc,"span","af-mini");mini.dataset.color=f.color;f.members.slice(0,9).forEach(id=>{const a=apps().get(id);if(a)mini.append(icon(a));});b.append(mini,node(doc,"span","af-picker-label",label(f)));grid.append(b);});
      wrap.append(grid);d.append(wrap);d.addEventListener("cancel",e=>{e.preventDefault();cancelMove();});d.addEventListener("click",e=>{if(e.target===d)cancelMove();});doc.body.append(d);d.showModal();return true;
    }
    function paint(){
      if(!dialog||!opened)return;
      const f=get(opened);if(!f){close();return;}
      clearGesture?.();clearGesture=null;
      const d=dialog,available=apps(),editable=canEdit();
      const members=f.members,slots=slotMap(members,f.slots),total=pageCount(members);
      page=Math.max(0,Math.min(page,total-1));const visible=members.filter(id=>available.has(id)&&Math.floor(slots[id]/PAGE_SIZE)===page);
      d.replaceChildren();
      const wrap=node(doc,"section","af-panel af-folder-panel");wrap.dataset.color=f.color;
      const metrics=o.getMetrics?.()||{};
      if(Number.isFinite(metrics.icon)&&metrics.icon>0)wrap.style.setProperty("--af-app-size",Math.round(metrics.icon)+"px");
      const header=node(doc,"header","af-header"),name=node(doc,"input","af-name");name.value=f.name;name.placeholder="資料夾名稱";name.maxLength=40;name.readOnly=!editable;name.setAttribute("aria-label","資料夾名稱");
      name.addEventListener("change",()=>{apply({type:"rename",folderId:f.id,name:name.value});d.setAttribute("aria-label",name.value.trim()||"資料夾");});
      name.addEventListener("keydown",e=>{if(e.key==="Enter"){e.preventDefault();name.blur();}});
      header.append(name);
      const tools=node(doc,"div","af-header-tools"),colors=node(doc,"div","af-colors");colors.hidden=true;
      if(editable){
        const plus=button(doc,"af-header-add","+",()=>openPicker({folderId:f.id},o.getTrigger?.(f.id)||focusReturn));plus.setAttribute("aria-label","新增 App");tools.append(plus);
        const palette=button(doc,"af-palette","",()=>{colors.hidden=!colors.hidden;palette.setAttribute("aria-expanded",String(!colors.hidden));});palette.setAttribute("aria-label","資料夾顏色");palette.setAttribute("aria-expanded","false");palette.dataset.color=f.color;tools.append(palette);
        for(const color of COLORS){const swatch=button(doc,"af-swatch","",()=>{apply({type:"color",folderId:f.id,color});paint();});swatch.dataset.color=color;swatch.setAttribute("aria-label",color);swatch.setAttribute("aria-pressed",String(color===f.color));colors.append(swatch);}
      }
      header.append(tools);wrap.append(header,colors);
      const grid=node(doc,"div","af-grid");grid.setAttribute("aria-label","第 "+(page+1)+" 頁，共 "+total+" 頁");
      let gesture=null,suppressUntil=0,menu=null,menuDocHandler=null;
      // LF's document-capture shell runs before the grid click guard. Give it
      // the same suppression state without relying on event propagation.
      d.clcAllowAppLaunch=()=>!activeDrag&&Date.now()>=suppressUntil;
      const cells=new Map(),slotEls=[],Engine=root.GridStack?.Engine;
      function dismissMenu(){root.clcAppEntries?.closeManagement?.();if(menu){menu.remove();menu=null;}if(menuDocHandler){doc.removeEventListener("pointerdown",menuDocHandler,true);menuDocHandler=null;}}
      function go(next){const target=Math.max(0,Math.min(total-1,next));if(target===page)return;page=target;paint();}
      function moveAt(id,target){
        if(!canEdit()||!get(f.id)?.members.includes(id))return;
        const current=get(f.id),next=pushSlots(Engine,current.members,current.slots,id,target);
        page=Math.floor(next[id]/PAGE_SIZE);apply({type:"position",folderId:f.id,slots:next});paint();
      }
      function moveOut(id,x,y){
        if(!canEdit())return;
        const target=o.desktopDropTarget?.(id,x,y,f.id);
        if(target?.folderId&&target.folderId!==f.id){
          apply({type:"transfer",folderId:target.folderId,member:id});
          if(get(target.folderId)?.members.includes(id)){close();return;}
          paint();return;
        }
        apply({type:"remove",folderId:f.id,member:id});
        if(get(f.id)?.members.includes(id)){paint();return;}
        close();o.placeDroppedApp?.(id,x,y);
      }
      function memberMenu(id,anchor,touch=false){
        if(!canEdit())return;dismissMenu();
        const manager=root.clcAppEntries;
        if(!manager?.manage)return;
        const actions=(o.memberActions?.(id)||[]).filter(action=>action&&typeof action.run==="function").map(action=>({...action,run:()=>{if(canEdit()){close();action.run();}}}));
        const face=anchor.querySelector("[data-dk-app-icon],.af-icon")||anchor;
        const remove=typeof o.removeApp==="function"?()=>{if(canEdit()){close();o.removeApp(id);}}:null;
        const m=manager.manage({name:available.get(id)?.name||id,icon:face,touch,actions,remove});
        // Existing desktop menu manager mounts in body; move the same node into the modal top layer.
        const placed=m||Array.from(doc.body.querySelectorAll(".dk-app-menu")).at(-1);
        if(placed){if(placed.parentElement!==d)d.append(placed);menu=placed;}
      }
      function place(cell,slot){cell.style.gridColumn=String(slot%4+1);cell.style.gridRow=String(Math.floor(slot%PAGE_SIZE/4)+1);}
      function showPositions(next,animate=true){
        const oldRects=new Map();if(animate)for(const [id,cell] of cells)if(id!==activeDrag){oldRects.set(id,cell.getBoundingClientRect());cell.getAnimations?.().forEach(a=>a.cancel());}
        for(const [id,cell] of cells)place(cell,next[id]);
        if(animate&&!root.matchMedia?.("(prefers-reduced-motion: reduce)").matches)for(const [id,cell] of cells){if(!oldRects.has(id))continue;const a=oldRects.get(id),b=cell.getBoundingClientRect(),dx=a.left-b.left,dy=a.top-b.top;if((dx||dy)&&cell.animate){cell.animate([{transform:"translate("+dx+"px,"+dy+"px)"},{transform:"translate(0,0)"}],{duration:145,easing:"ease-out"});}}
      }
      function hitSlot(x,y){const rects=slotEls.map(e=>e.getBoundingClientRect());const inside=grid.getBoundingClientRect();if(x<inside.left||x>inside.right||y<inside.top||y>inside.bottom)return -1;let best=-1,bd=Infinity;rects.forEach((r,i)=>{const dx=x-(r.left+r.right)/2,dy=y-(r.top+r.bottom)/2,dist=dx*dx+dy*dy;if(dist<bd){best=i;bd=dist;}});return best<0?-1:page*PAGE_SIZE+best;}
      externalSlot=hitSlot;
      function stopGesture(restore=true){
        const g=gesture;gesture=null;
        if(g){clearTimeout(g.timer);if(g.ghost)g.ghost.remove();g.cell?.classList.remove("af-drag-source");try{if(grid.hasPointerCapture?.(g.pointerId))grid.releasePointerCapture(g.pointerId);}catch(_){}}
        activeDrag=null;if(restore)showPositions(slots,false);
      }
      clearGesture=()=>{stopGesture(false);dismissMenu();};
      function beginDrag(g,e){
        dismissMenu();const id=g.cell?.dataset.appId;if(!id||!canEdit())return;
        activeDrag=id;g.dragging=true;g.target=slots[id];g.next=slots;
        const r=g.cell.getBoundingClientRect();g.ox=g.x-r.left;g.oy=g.y-r.top;
        const ghost=g.cell.cloneNode(true);ghost.classList.remove("af-drag-source");ghost.classList.add("af-drag-ghost");ghost.setAttribute("aria-hidden","true");ghost.inert=true;
        ghost.style.width=r.width+"px";ghost.style.height=r.height+"px";wrap.append(ghost);g.ghost=ghost;
        g.cell.classList.add("af-drag-source");try{grid.setPointerCapture?.(g.pointerId);}catch(_){}updateDrag(g,e);
      }
      function updateDrag(g,e){
        if(!g.dragging)return;g.ghost.style.left=(e.clientX-g.ox)+"px";g.ghost.style.top=(e.clientY-g.oy)+"px";
        const hit=hitSlot(e.clientX,e.clientY);if(hit<0||hit===g.target)return;
        g.target=hit;g.next=pushSlots(Engine,members,slots,activeDrag,hit);showPositions(g.next);
      }
      grid.addEventListener("click",e=>{if(Date.now()<suppressUntil||activeDrag){e.preventDefault();e.stopImmediatePropagation();}},true);
      for(let i=0;i<PAGE_SIZE;i++){const slot=node(doc,"div","af-slot");slot.setAttribute("aria-hidden","true");place(slot,i);grid.append(slot);slotEls.push(slot);}
      for(const id of visible){
        const app=available.get(id),cell=node(doc,"div","af-app");cell.dataset.appId=id;place(cell,slots[id]);
        const real=typeof app.makeTile==="function"?app.makeTile():null;
        if(real){
          cell.append(real);
          cell.addEventListener("click",e=>{
            if(e.defaultPrevented||e.button>0||Date.now()<suppressUntil||activeDrag)return;
            const link=e.target.closest?.("a[href]");
            // Multi-entry App's first click opens its chooser, not an App.
            // The selected entry is itself a link and closes the folder.
            if(link?.classList.contains("dk-entry-trigger"))return;
            if((link&&cell.contains(link))||(real.contains(e.target)&&!real.classList.contains("dk-entry-trigger")))close({launch:true});
          },true);
        }else{
          const trigger=button(doc,"af-launch","",()=>{const current=apps().get(id);if(!current)return;close({launch:true});current.launch?.();});
          trigger.append(icon(app),node(doc,"span","af-label",app.name||id));cell.append(trigger);
        }
        cell.addEventListener("dragstart",e=>e.preventDefault());
        if(editable){
          cell.classList.add("af-editable");
          cell.addEventListener("contextmenu",e=>{e.preventDefault();e.stopPropagation();if(gesture?.touch||Date.now()<suppressUntil)return;memberMenu(id,cell);});
          cell.addEventListener("keydown",e=>{if(e.key==="ContextMenu"||(e.shiftKey&&e.key==="F10")){e.preventDefault();memberMenu(id,cell);}});
        }
        cells.set(id,cell);grid.append(cell);
      }
      grid.addEventListener("pointerdown",e=>{
        if(e.button!==0||e.target.closest(".dk-entry-menu")||!e.isPrimary)return;
        if(gesture)stopGesture();const cell=e.target.closest(".af-app[data-app-id]"),touch=e.pointerType!=="mouse";
        if(!touch&&(!editable||!cell))return;
        const g={pointerId:e.pointerId,x:e.clientX,y:e.clientY,cell,touch,held:false,dragging:false,timer:null};gesture=g;
        if(touch&&editable&&cell)g.timer=setTimeout(()=>{if(gesture!==g)return;g.held=true;suppressUntil=Date.now()+900;root.navigator?.vibrate?.(12);memberMenu(cell.dataset.appId,cell,true);},500);
      });
      grid.addEventListener("pointermove",e=>{
        const g=gesture;if(!g||g.pointerId!==e.pointerId)return;
        const moved=Math.abs(e.clientX-g.x)+Math.abs(e.clientY-g.y);
        if(g.dragging){e.preventDefault();updateDrag(g,e);return;}
        if(g.touch&&!g.held&&moved>10)clearTimeout(g.timer);
        if(editable&&g.cell&&((g.touch&&g.held&&moved>12)||(!g.touch&&moved>6))){e.preventDefault();beginDrag(g,e);}
      });
      grid.addEventListener("pointerup",e=>{
        const g=gesture;if(!g||g.pointerId!==e.pointerId)return;
        const dx=e.clientX-g.x,dy=e.clientY-g.y,id=g.cell?.dataset.appId;
        if(g.dragging){
          const hit=doc.elementFromPoint(e.clientX,e.clientY),dot=hit?.closest(".af-page-dot");
          const outside=!hit?.closest(".af-panel"),target=hitSlot(e.clientX,e.clientY),next=g.next;
          stopGesture(false);suppressUntil=Date.now()+450;e.preventDefault();
          if(!canEdit()){showPositions(slots,false);return;}
          if(outside){moveOut(id,e.clientX,e.clientY);return;}
          if(dot&&Number.isInteger(Number(dot.dataset.page))){moveAt(id,Number(dot.dataset.page)*PAGE_SIZE);return;}
          if(target>=0){const current=get(f.id);if(current){const final=target===g.target?next:pushSlots(Engine,current.members,current.slots,id,target);apply({type:"position",folderId:f.id,slots:final});}paint();}
          else showPositions(slots,false);
        }else{
          stopGesture(false);
          if(g.held){suppressUntil=Date.now()+600;e.preventDefault();}
          else if(g.touch&&Math.abs(dx)>=42&&Math.abs(dx)>Math.abs(dy)*1.2){suppressUntil=Date.now()+500;go(page+(dx<0?1:-1));}
        }
      });
      grid.addEventListener("pointercancel",()=>stopGesture());
      grid.addEventListener("pointerleave",e=>{if(gesture&&!gesture.dragging&&gesture.pointerId===e.pointerId&&!gesture.touch)stopGesture(false);});
      grid.addEventListener("keydown",e=>{if(e.key==="ArrowLeft"||e.key==="ArrowRight"){if(total>1){e.preventDefault();go(page+(e.key==="ArrowRight"?1:-1));}}});
      wrap.append(grid);
      const dots=node(doc,"nav","af-pages");dots.setAttribute("aria-label","資料夾分頁");
      for(let i=0;i<total;i++){const dot=button(doc,"af-page-dot","",()=>go(i));dot.setAttribute("aria-label","第 "+(i+1)+" 頁");dot.setAttribute("aria-current",i===page?"page":"false");dot.dataset.page=String(i);
        dots.append(dot);
      }
      if(total===1)dots.classList.add("af-pages-single");
      wrap.append(dots);d.append(wrap);
    }
    return {tile,previewMerge,open,close,refresh:paint,change:apply,opened:()=>opened,openPicker,moveToFolder};
  }
  const api={normalize,change,mount,COLORS,PAGE_SIZE,pageCount,pageSlice,moveMember,slotMap,pushSlots,settlePushed,dragIntent,dragTuning};
  if(typeof module==="object"&&module.exports)module.exports=api;
  else root.clcAppFolder=api;
  return api;
})(typeof window==='object'?window:globalThis);
