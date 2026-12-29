// Tab-local visitor preview, including navigation to a branch report.
const key='clcChristmas2026VisitorPreview';
let preview=false;
try{preview=sessionStorage.getItem(key)==='1'}catch{}
const listeners=new Set();
export const isVisitorPreview=()=>preview;
export function setVisitorPreview(value){
  const next=Boolean(value);
  if(next===preview)return;
  preview=next;
  try{if(next)sessionStorage.setItem(key,'1');else sessionStorage.removeItem(key)}catch{}
  for(const listener of listeners)listener(preview);
}
export function onVisitorPreviewChange(listener){
  listeners.add(listener);
  return ()=>listeners.delete(listener);
}
