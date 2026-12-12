/* App Folder v1 candidate — Samsung-inspired, no host side effects until mount. */
(function appFolderModule(root){
  "use strict";
  const COLORS=["default","blue","green","pink","purple","yellow"];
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
    let dialog=null,opened=null,focusReturn=null,activeDrag=null;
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
      activeDrag=null;
      if(dialog){const d=dialog;dialog=null;opened=null;d.close();d.remove();}
      if(focusReturn?.isConnected)focusReturn.focus();focusReturn=null;
    }
    function open(id,trigger){
      const f=get(id);if(!f)return;
      if(dialog)close();
      opened=id;focusReturn=trigger||doc.activeElement;
      const d=node(doc,"dialog","af-dialog");dialog=d;d.setAttribute("aria-label",label(f));
      d.addEventListener("cancel",e=>{e.preventDefault();close();});
      d.addEventListener("click",e=>{if(e.target===d)close();});
      d.addEventListener("dragover",e=>{if(activeDrag&&!e.target.closest(".af-panel")){e.preventDefault();if(e.dataTransfer)e.dataTransfer.dropEffect="move";}});
      d.addEventListener("drop",e=>{if(activeDrag&&!e.target.closest(".af-panel")){e.preventDefault();const member=activeDrag;activeDrag=null;apply({type:"remove",folderId:id,member});paint();}});
      doc.body.append(d);paint();d.showModal();
    }
    // Both create and add use the same icon-grid picker. Nothing is saved until Done.
    function openPicker(config,trigger){
      if(!canEdit())return false;
      const source=config.sourceId,folderId=config.folderId;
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
        if(folderId&&get(folderId))open(folderId,o.getTrigger?.(folderId)||prev);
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
        const prev=focusReturn;close();open(id,o.getTrigger?.(id)||prev);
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
      if(!dialog)return;
      const f=get(opened);if(!f){close();return;}
      const d=dialog,available=apps(),editable=canEdit();d.replaceChildren();
      const wrap=node(doc,"section","af-panel");wrap.dataset.color=f.color;
      const header=node(doc,"header","af-header"),name=node(doc,"input","af-name");name.value=f.name;name.placeholder="資料夾名稱";name.maxLength=40;name.readOnly=!editable;name.setAttribute("aria-label","資料夾名稱");
      name.addEventListener("change",()=>{apply({type:"rename",folderId:f.id,name:name.value});d.setAttribute("aria-label",name.value.trim()||"資料夾");});
      name.addEventListener("keydown",e=>{if(e.key==="Enter"){e.preventDefault();name.blur();}});
      header.append(name);
      if(editable){
        const palette=button(doc,"af-palette","●",()=>{colors.hidden=!colors.hidden;});palette.setAttribute("aria-label","資料夾顏色");header.append(palette);
      }
      header.append(button(doc,"af-close","×",close));header.lastChild.setAttribute("aria-label","關閉資料夾");wrap.append(header);
      const colors=node(doc,"div","af-colors");colors.hidden=true;
      for(const color of COLORS){const b=button(doc,"af-swatch","",()=>{apply({type:"color",folderId:f.id,color});paint();});b.dataset.color=color;b.setAttribute("aria-label",color);b.setAttribute("aria-pressed",String(color===f.color));colors.append(b);}
      wrap.append(colors);
      const grid=node(doc,"div","af-grid");
      for(const id of f.members){
        const app=available.get(id);if(!app)continue;
        const b=node(doc,"div","af-app");
        let suppressUntil=0;
        b.dataset.appId=id;
        const real=typeof app.makeTile==="function"?app.makeTile():null;
        if(real){
          b.append(real);
          b.addEventListener("click",e=>{
            const link=e.target.closest("a[href]");
            if(activeDrag){e.preventDefault();e.stopPropagation();return;}
            if(link && !link.classList.contains("dk-entry-trigger") && Date.now()>=suppressUntil)close();
          },true);
        }else{
          const trigger=button(doc,"af-launch","",()=>{if(activeDrag)return;const current=apps().get(id);if(!current)return;close();current.launch?.();});
          trigger.append(icon(app),node(doc,"span","af-label",app.name||id));b.append(trigger);
        }
        if(editable){
          b.draggable=true;b.classList.add("af-editable");
          b.addEventListener("dragstart",e=>{activeDrag=id;e.dataTransfer?.setData("text/plain",id);if(e.dataTransfer)e.dataTransfer.effectAllowed="move";});
          b.addEventListener("dragend",()=>{activeDrag=null;});
          b.addEventListener("dragover",e=>{if(activeDrag)e.preventDefault();});
          b.addEventListener("drop",e=>{if(!activeDrag)return;e.preventDefault();if(activeDrag===id){activeDrag=null;return;}const next=f.members.filter(x=>x!==activeDrag);next.splice(f.members.indexOf(id),0,activeDrag);activeDrag=null;apply({type:"reorder",folderId:f.id,members:next});paint();});
          const memberMenu=()=>{
            d.querySelectorAll(".af-member-menu").forEach(m=>m.remove());
            const menu=node(doc,"div","af-member-menu"),pos=f.members.indexOf(id);
            const move=offset=>{const next=f.members.slice(),j=pos+offset;[next[pos],next[j]]=[next[j],next[pos]];apply({type:"reorder",folderId:f.id,members:next});paint();};
            if(pos>0)menu.append(button(doc,"","往前移動",()=>move(-1)));
            if(pos<f.members.length-1)menu.append(button(doc,"","往後移動",()=>move(1)));
            menu.append(button(doc,"","移出資料夾",()=>{apply({type:"remove",folderId:f.id,member:id});paint();}),button(doc,"","取消",()=>menu.remove()));b.after(menu);
          };
          b.addEventListener("contextmenu",e=>{e.preventDefault();memberMenu();});
          let hold=null,touch=null;
          b.addEventListener("pointerdown",e=>{if(e.pointerType==="mouse"||e.target.closest(".af-member-control,.af-member-menu,.dk-entry-menu"))return;touch={x:e.clientX,y:e.clientY};hold=setTimeout(()=>{activeDrag=id;suppressUntil=Date.now()+1000;root.navigator?.vibrate?.(12);b.classList.add("af-moving");},500);});
          b.addEventListener("pointermove",e=>{if(touch&&!activeDrag&&Math.hypot(e.clientX-touch.x,e.clientY-touch.y)>12){clearTimeout(hold);touch=null;}});
          b.addEventListener("pointerup",e=>{clearTimeout(hold);if(activeDrag===id&&touch){const hit=doc.elementFromPoint(e.clientX,e.clientY),target=hit?.closest(".af-app[data-app-id]");const far=Math.hypot(e.clientX-touch.x,e.clientY-touch.y)>20;activeDrag=null;b.classList.remove("af-moving");suppressUntil=Date.now()+700;if(far&&target&&target.dataset.appId!==id){const next=f.members.filter(x=>x!==id);next.splice(f.members.indexOf(target.dataset.appId),0,id);apply({type:"reorder",folderId:f.id,members:next});paint();}else if(far&&!hit?.closest(".af-panel")){apply({type:"remove",folderId:f.id,member:id});paint();}else memberMenu();}touch=null;});
          b.addEventListener("pointercancel",()=>{clearTimeout(hold);touch=null;activeDrag=null;b.classList.remove("af-moving");});
          b.addEventListener("click",e=>{if(Date.now()<suppressUntil&&!e.target.closest(".af-member-menu,.af-member-control")){e.preventDefault();e.stopImmediatePropagation();}},true);
          const manage=button(doc,"af-member-control","⋮",e=>{e.stopPropagation();memberMenu();});manage.setAttribute("aria-label","管理 "+(app.name||id));b.append(manage);
        }
        grid.append(b);
      }
      if(editable){
        const plus=button(doc,"af-app af-add","",()=>openPicker({folderId:f.id},o.getTrigger?.(f.id)||focusReturn));plus.append(node(doc,"span","af-icon","+"),node(doc,"span","af-label","新增"));grid.append(plus);
      }
      wrap.append(grid);
      if(editable)wrap.append(button(doc,"af-dissolve","解除資料夾",()=>{apply({type:"dissolve",folderId:f.id});close();}));d.append(wrap);
    }
    return {tile,open,close,refresh:paint,change:apply,opened:()=>opened,openPicker,moveToFolder};
  }
  const api={normalize,change,mount,COLORS};
  if(typeof module==="object"&&module.exports)module.exports=api;
  else root.clcAppFolder=api;
  return api;
})(typeof window==='object'?window:globalThis);
