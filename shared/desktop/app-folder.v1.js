/* App Folder v1 candidate — Samsung-inspired, no host side effects until mount. */
(function appFolderModule(root){
  "use strict";
  const COLORS=["default","blue","green","pink","purple","yellow"], PAGE_SIZE=16;
  const pageCount=members=>Math.max(1,Math.ceil(members.length/PAGE_SIZE));
  const pageSlice=(members,page)=>members.slice(Math.max(0,Math.min(pageCount(members)-1,page))*PAGE_SIZE,Math.max(0,Math.min(pageCount(members)-1,page))*PAGE_SIZE+PAGE_SIZE);
  function moveMember(members,id,index){const from=members.indexOf(id);if(from<0)return members.slice();const next=members.filter(x=>x!==id);next.splice(Math.max(0,Math.min(next.length,index)),0,id);return next;}
  const isId=x=>typeof x==="string"&&x.length>0&&x.length<=200;
  const title=x=>typeof x==="string"?x.trim().slice(0,40):"";
  function normalize(input){
    const seen=new Set(), ids=new Set(), out=[];
    for(const f of Array.isArray(input)?input:[]){
      if(!f||!isId(f.id)||ids.has(f.id))continue;
      const members=[...new Set((Array.isArray(f.members)?f.members:[]).filter(isId))].filter(id=>!seen.has(id));
      if(members.length<2)continue;
      ids.add(f.id);members.forEach(id=>seen.add(id));
      out.push({id:f.id,name:title(f.name),color:COLORS.includes(f.color)?f.color:"default",members,anchor:members.includes(f.anchor)?f.anchor:members[0]});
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
      case "remove":
        if(f&&permitted(a.member))f.members=f.members.filter(id=>id!==a.member);
        break;
      case "rename": if(f)f.name=title(a.name);break;
      case "color": if(f&&COLORS.includes(a.color))f.color=a.color;break;
      case "reorder":
        if(f&&Array.isArray(a.members)&&a.members.length===f.members.length&&new Set(a.members).size===f.members.length&&a.members.every(id=>f.members.includes(id)))f.members=a.members.slice();
        break;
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
    let dialog=null,opened=null,focusReturn=null,activeDrag=null,page=0,clearGesture=null;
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
    function tile(folderId){
      const f=get(folderId);if(!f)return null;
      const t=button(doc,"af-tile","",()=>open(folderId,t));
      const mini=node(doc,"span","af-mini");mini.dataset.color=f.color;
      const available=apps();f.members.slice(0,9).forEach(id=>{if(available.has(id))mini.append(icon(available.get(id)));});
      t.append(mini,node(doc,"span","af-label",label(f)));
      t.setAttribute("aria-label",label(f));t.dataset.folderId=f.id;return t;
    }
    function close(){
      activeDrag=null;clearGesture?.();clearGesture=null;
      if(dialog){const d=dialog;dialog=null;opened=null;d.close();d.remove();}
      if(focusReturn?.isConnected)focusReturn.focus();focusReturn=null;
    }
    function open(id,trigger,initialPage=0){
      const f=get(id);if(!f)return;
      if(dialog)close();
      opened=id;page=initialPage;focusReturn=trigger||doc.activeElement;
      const d=node(doc,"dialog","af-dialog af-folder-dialog");dialog=d;d.setAttribute("aria-label",label(f));
      d.addEventListener("cancel",e=>{e.preventDefault();close();});
      d.addEventListener("click",e=>{if(e.target===d)close();});
      d.addEventListener("dragover",e=>{if(activeDrag&&!e.target.closest(".af-panel")){e.preventDefault();if(e.dataTransfer)e.dataTransfer.dropEffect="move";}});
      d.addEventListener("drop",e=>{if(activeDrag&&!e.target.closest(".af-panel")){e.preventDefault();const member=activeDrag;activeDrag=null;apply({type:"remove",folderId:id,member});paint();}});
      doc.body.append(d);paint();d.showModal();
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
      if(!canEdit()||!apps().has(sourceId)||folders().some(f=>f.members.includes(sourceId)))return false;
      const available=folders().filter(f=>f.members.filter(id=>apps().has(id)).length>=2);
      if(!available.length)return false;
      if(dialog)close();focusReturn=trigger||doc.activeElement;
      const d=node(doc,"dialog","af-dialog af-picker-dialog");dialog=d;d.setAttribute("aria-label","移至資料夾");
      const wrap=node(doc,"section","af-panel af-picker-panel");wrap.dataset.color="default";
      const header=node(doc,"header","af-picker-header");const cancel=button(doc,"af-picker-cancel","取消",close);cancel.autofocus=true;
      header.append(cancel,node(doc,"h2","af-picker-title","移至資料夾"));wrap.append(header);
      const grid=node(doc,"div","af-picker-grid");
      available.forEach(f=>{const b=button(doc,"af-picker-folder","",()=>{if(!canEdit()||!get(f.id)||!apps().has(sourceId))return close();apply({type:"add",folderId:f.id,members:[sourceId]});if(!get(f.id)?.members.includes(sourceId))return close();const prev=focusReturn;close();open(f.id,o.getTrigger?.(f.id)||prev);});const mini=node(doc,"span","af-mini");mini.dataset.color=f.color;f.members.slice(0,9).forEach(id=>{const a=apps().get(id);if(a)mini.append(icon(a));});b.append(mini,node(doc,"span","af-picker-label",label(f)));grid.append(b);});
      wrap.append(grid);d.append(wrap);d.addEventListener("cancel",e=>{e.preventDefault();close();});d.addEventListener("click",e=>{if(e.target===d)close();});doc.body.append(d);d.showModal();return true;
    }
    function paint(){
      if(!dialog||!opened)return;
      const f=get(opened);if(!f){close();return;}
      clearGesture?.();clearGesture=null;
      const d=dialog,available=apps(),editable=canEdit();
      const members=f.members.filter(id=>available.has(id)),total=pageCount(members);
      page=Math.max(0,Math.min(page,total-1));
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
      const exit=button(doc,"af-close","×",close);exit.setAttribute("aria-label","關閉資料夾");exit.autofocus=true;tools.append(exit);header.append(tools);wrap.append(header,colors);
      const grid=node(doc,"div","af-grid");grid.setAttribute("aria-label","第 "+(page+1)+" 頁，共 "+total+" 頁");
      let gesture=null,suppressUntil=0,menu=null,menuDocHandler=null;
      function dismissMenu(){if(menu){menu.remove();menu=null;}if(menuDocHandler){doc.removeEventListener("pointerdown",menuDocHandler,true);menuDocHandler=null;}}
      function go(next){const target=Math.max(0,Math.min(total-1,next));if(target===page)return;page=target;paint();}
      function reorder(id,targetIndex){if(!canEdit()||!get(f.id)?.members.includes(id))return;const current=get(f.id).members;apply({type:"reorder",folderId:f.id,members:moveMember(current,id,targetIndex)});paint();}
      function moveRelative(id,offset){const current=get(f.id)?.members||[],i=current.indexOf(id);if(i<0)return;const target=Math.max(0,Math.min(current.length-1,i+offset));const visibleIndex=members.indexOf(id);page=Math.floor(Math.max(0,Math.min(members.length-1,visibleIndex+offset))/PAGE_SIZE);reorder(id,target);}
      function moveOut(id){if(!canEdit())return;apply({type:"remove",folderId:f.id,member:id});paint();}
      function memberMenu(id,anchor,expanded=false){
        if(!canEdit())return;dismissMenu();
        const m=node(doc,"div","dk-menu dk-app-menu af-member-menu");menu=m;m.setAttribute("role","menu");m.setAttribute("aria-label",available.get(id)?.name||id);
        const h=node(doc,"div","dk-app-menu-header");h.append(node(doc,"strong","",available.get(id)?.name||id));m.append(h);
        const action=(text,run)=>{const b=button(doc,"",text,e=>{e.stopPropagation();dismissMenu();run();});b.setAttribute("role","menuitem");m.append(b);};
        if(!expanded)action("移動",()=>memberMenu(id,anchor,true));
        else{
          const i=members.indexOf(id);
          if(i>0)action("往前移動",()=>moveRelative(id,-1));
          if(i<members.length-1)action("往後移動",()=>moveRelative(id,1));
          if(page>0)action("移至上一頁",()=>moveRelative(id,-PAGE_SIZE));
          if(page<total-1)action("移至下一頁",()=>moveRelative(id,PAGE_SIZE));
          action("移出資料夾",()=>moveOut(id));
        }
        d.append(m);
        const r=anchor.getBoundingClientRect(),dr=d.getBoundingClientRect(),w=m.offsetWidth||200,hgt=m.offsetHeight||110;
        m.style.left=Math.max(8,Math.min(r.left,(root.innerWidth||dr.right)-w-8))+"px";
        m.style.top=Math.max(8,Math.min(r.bottom+4,(root.innerHeight||dr.bottom)-hgt-8))+"px";
        menuDocHandler=e=>{if(menu&&!menu.contains(e.target))dismissMenu();};
        doc.addEventListener("pointerdown",menuDocHandler,true);
      }
      function stopGesture(){
        if(gesture){clearTimeout(gesture.timer);gesture.cell?.classList.remove("af-moving");gesture=null;}
        activeDrag=null;
      }
      clearGesture=()=>{stopGesture();dismissMenu();};
      grid.addEventListener("click",e=>{if(Date.now()<suppressUntil||activeDrag){e.preventDefault();e.stopImmediatePropagation();}},true);
      for(const id of pageSlice(members,page)){
        const app=available.get(id),cell=node(doc,"div","af-app");cell.dataset.appId=id;
        const real=typeof app.makeTile==="function"?app.makeTile():null;
        if(real){
          cell.append(real);
          cell.addEventListener("click",e=>{const link=e.target.closest("a[href]");if(link&&!link.classList.contains("dk-entry-trigger"))close();},true);
        }else{
          const trigger=button(doc,"af-launch","",()=>{const current=apps().get(id);if(!current)return;close();current.launch?.();});
          trigger.append(icon(app),node(doc,"span","af-label",app.name||id));cell.append(trigger);
        }
        if(editable){
          cell.draggable=true;cell.classList.add("af-editable");
          cell.addEventListener("dragstart",e=>{dismissMenu();activeDrag=id;e.dataTransfer?.setData("text/plain",id);if(e.dataTransfer)e.dataTransfer.effectAllowed="move";});
          cell.addEventListener("dragend",()=>{activeDrag=null;});
          cell.addEventListener("dragover",e=>{if(activeDrag)e.preventDefault();});
          cell.addEventListener("drop",e=>{if(!activeDrag)return;e.preventDefault();e.stopPropagation();const from=activeDrag;activeDrag=null;if(from!==id)reorder(from,get(f.id).members.indexOf(id));});
          cell.addEventListener("contextmenu",e=>{e.preventDefault();e.stopPropagation();if(gesture)return;memberMenu(id,cell);});
          cell.addEventListener("keydown",e=>{if(e.key==="ContextMenu"||(e.shiftKey&&e.key==="F10")){e.preventDefault();memberMenu(id,cell);}});
        }
        grid.append(cell);
      }
      // Empty slots keep the same four rows even when only two apps are present.
      for(let i=pageSlice(members,page).length;i<PAGE_SIZE;i++){
        const empty=node(doc,"div","af-empty");empty.setAttribute("aria-hidden","true");
        if(editable){empty.addEventListener("dragover",e=>{if(activeDrag)e.preventDefault();});empty.addEventListener("drop",e=>{if(!activeDrag)return;e.preventDefault();e.stopPropagation();const id=activeDrag;activeDrag=null;reorder(id,get(f.id).members.length-1);});}
        grid.append(empty);
      }
      grid.addEventListener("pointerdown",e=>{
        if(e.pointerType==="mouse"||e.target.closest(".dk-entry-menu"))return;
        stopGesture();const cell=e.target.closest(".af-app[data-app-id]");
        gesture={id:e.pointerId,x:e.clientX,y:e.clientY,cell,held:false,timer:null};
        if(editable&&cell)gesture.timer=setTimeout(()=>{if(!gesture)return;gesture.held=true;activeDrag=cell.dataset.appId;cell.classList.add("af-moving");root.navigator?.vibrate?.(12);},500);
      });
      grid.addEventListener("pointermove",e=>{
        if(!gesture||gesture.id!==e.pointerId)return;
        if(!gesture.held&&Math.hypot(e.clientX-gesture.x,e.clientY-gesture.y)>12)clearTimeout(gesture.timer);
      });
      grid.addEventListener("pointerup",e=>{
        if(!gesture||gesture.id!==e.pointerId)return;
        const g=gesture,dx=e.clientX-g.x,dy=e.clientY-g.y,held=g.held,id=g.cell?.dataset.appId;
        stopGesture();
        if(held&&id){
          suppressUntil=Date.now()+800;
          const hit=doc.elementFromPoint(e.clientX,e.clientY),target=hit?.closest(".af-app[data-app-id]");
          if(Math.hypot(dx,dy)>20&&target&&target.dataset.appId!==id)reorder(id,get(f.id).members.indexOf(target.dataset.appId));
          else if(Math.hypot(dx,dy)>20&&hit?.closest(".af-empty"))reorder(id,get(f.id).members.length-1);
          else if(Math.hypot(dx,dy)>20&&!hit?.closest(".af-panel"))moveOut(id);
          else memberMenu(id,g.cell);
        }else if(Math.abs(dx)>=42&&Math.abs(dx)>Math.abs(dy)*1.2){
          suppressUntil=Date.now()+500;go(page+(dx<0?1:-1));
        }
      });
      grid.addEventListener("pointercancel",stopGesture);
      grid.addEventListener("keydown",e=>{if(e.key==="ArrowLeft"||e.key==="ArrowRight"){if(total>1){e.preventDefault();go(page+(e.key==="ArrowRight"?1:-1));}}});
      wrap.append(grid);
      const dots=node(doc,"nav","af-pages");dots.setAttribute("aria-label","資料夾分頁");
      for(let i=0;i<total;i++){const dot=button(doc,"af-page-dot","",()=>go(i));dot.setAttribute("aria-label","第 "+(i+1)+" 頁");dot.setAttribute("aria-current",i===page?"page":"false");
        if(editable){dot.addEventListener("dragover",e=>{if(activeDrag)e.preventDefault();});dot.addEventListener("drop",e=>{if(!activeDrag)return;e.preventDefault();const id=activeDrag;activeDrag=null;const dest=members[Math.min(members.length-1,i*PAGE_SIZE)];page=i;reorder(id,get(f.id).members.indexOf(dest));});}
        dots.append(dot);
      }
      if(total===1)dots.classList.add("af-pages-single");
      wrap.append(dots);d.append(wrap);
    }
    return {tile,open,close,refresh:paint,change:apply,opened:()=>opened,openPicker,moveToFolder};
  }
  const api={normalize,change,mount,COLORS,PAGE_SIZE,pageCount,pageSlice,moveMember};
  if(typeof module==="object"&&module.exports)module.exports=api;
  else root.clcAppFolder=api;
  return api;
})(typeof window==='object'?window:globalThis);
