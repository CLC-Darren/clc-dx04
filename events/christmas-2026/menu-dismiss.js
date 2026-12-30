// Native details disclosure adapter; do not close inline content or multi-select on internal clicks.
export function bindMenuDismiss(doc,selector){
  const menus=()=>[...doc.querySelectorAll(selector)].filter(m=>m.open);
  const outside=e=>{for(const m of menus())if(!e.composedPath().includes(m))m.open=false};
  const key=e=>{if(e.key!=='Escape')return;const opened=menus();if(!opened.length)return;const focused=opened.find(m=>m.contains(doc.activeElement))||opened.at(-1);opened.forEach(m=>m.open=false);focused.querySelector('summary')?.focus({preventScroll:true})};
  doc.addEventListener('pointerdown',outside,true);
  doc.addEventListener('click',outside,true);
  doc.addEventListener('keydown',key,true);
  return ()=>{doc.removeEventListener('pointerdown',outside,true);doc.removeEventListener('click',outside,true);doc.removeEventListener('keydown',key,true)};
}
