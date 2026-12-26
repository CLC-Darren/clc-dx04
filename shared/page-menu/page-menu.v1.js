/* CLC page menu: shared icons and disclosure behavior, not an auth engine. */
(function (root) {
  "use strict";
  const icons=Object.freeze({
    contacts:"📖", newcomers:"🌱", groups:"🗺️", admin:"📋",
    permission:"👤", login:"🔑", logout:"🚪", viewer:"🔐",
    dark:"🌙", light:"☀️", search:"🔍", edit:"✏️", notice:"📣",
    calendar:"📅", review:"📋", presets:"🗂️", hymns:"🎵"
  });
  function bind(button,menu){
    const doc=button.ownerDocument;
    const win=doc.defaultView;
    const isOpen=()=>!menu.hidden;
    const setOpen=(open,restore=false)=>{
      menu.hidden=!open;
      button.setAttribute("aria-expanded",String(!!open));
      if(!open&&restore)button.focus({preventScroll:true});
    };
    const outside=e=>{
      if(isOpen()&&!button.contains(e.target)&&!menu.contains(e.target))setOpen(false);
    };
    const key=e=>{if(e.key==="Escape"&&isOpen())setOpen(false,true);};
    const blur=()=>win.setTimeout(()=>{if(isOpen()&&doc.activeElement?.tagName==="IFRAME")setOpen(false);},0);
    const visibility=e=>{if(e.detail?.visible===false)setOpen(false);};
    // Capture even when a card, map or interactive control stops propagation.
    doc.addEventListener("pointerdown",outside,true);
    doc.addEventListener("click",outside,true);
    doc.addEventListener("keydown",key,true);
    win.addEventListener("blur",blur);
    win.addEventListener("clc-shell-visibility",visibility);
    menu.querySelectorAll("[data-menu-icon]").forEach(el=>{
      el.textContent=icons[el.dataset.menuIcon]||"";
      el.setAttribute("aria-hidden","true");
    });
    setOpen(false);
    return {setOpen,toggle:()=>setOpen(!isOpen()),destroy(){
      doc.removeEventListener("pointerdown",outside,true);
      doc.removeEventListener("click",outside,true);
      doc.removeEventListener("keydown",key,true);
      win.removeEventListener("blur",blur);
      win.removeEventListener("clc-shell-visibility",visibility);
    }};
  }
  const api={icons,bind};
  if(typeof module==="object"&&module.exports)module.exports=api;
  else root.CLCPageMenu=api;
})(typeof window==="undefined"?globalThis:window);
