import {linkedReminder} from './link.mjs'
export function stableTodoId(id){
 const s=String(id||'')
 return /^~area-[a-f0-9-]+~([^~]+)$/.exec(s)?.[1]||s
}
const fmt=new Intl.DateTimeFormat('zh-TW',{month:'numeric',day:'numeric',hour:'2-digit',minute:'2-digit',hour12:false})
const localInput=ms=>{const d=new Date(ms);return new Date(ms-d.getTimezoneOffset()*60000).toISOString().slice(0,16)}
const node=(tag,text)=>{const el=document.createElement(tag);if(text!=null)el.textContent=text;return el}
const button=(title)=>{const b=node('button',title);b.type='button';return b}
const active=row=>row&&['pending','sending'].includes(row.state)
export function createTodoBridge({source,endpoint,getUser}){
 let account=null,rows=new Map(),inflight=null,last=0,epoch=0,dialog=null
 const buttons=new Set()
 function check(){
  const u=getUser()
  if(u!==account){account=u;epoch++;rows.clear();last=0;inflight=null;dialog?.close();dialog=null;for(const b of buttons)b.el.remove();buttons.clear()}
  return u
 }
 function transport(u,e){
  return async command=>{
   if(!u||u!==getUser()||e!==epoch)throw Error('登入已變更')
   const token=await u.getIdToken()
   if(u!==getUser()||e!==epoch)throw Error('登入已變更')
   const res=await fetch(endpoint,{method:'POST',credentials:'same-origin',cache:'no-store',headers:{'Content-Type':'application/json',Authorization:'Bearer '+token},body:JSON.stringify(command)})
   if(u!==getUser()||e!==epoch)throw Error('登入已變更')
   return res
  }
 }
 function link(id,u=check()){if(!u)throw Error('請先登入');return linkedReminder({source,recordId:stableTodoId(id),post:transport(u,epoch)})}
 function paint(){
  for(const b of buttons){
   if(!b.el.isConnected){buttons.delete(b);continue}
   const r=rows.get(b.id)
   b.el.title=active(r)?'提醒：'+fmt.format(r.due):'設定提醒'
   b.el.setAttribute('aria-label',b.el.title)
   b.el.textContent=active(r)?'🔔 '+fmt.format(r.due):'🔔'
   b.el.dataset.active=active(r)?'1':'0'
  }
 }
 async function refresh(force=false){
  const u=check()
  if(!u)return
  if(inflight)return inflight
  if(!force&&Date.now()-last<15000){paint();return}
  const e=epoch,post=transport(u,e)
  const p=(async()=>{
   const next=new Map()
   for(let offset=0;offset<10000;offset+=100){
    const res=await post({action:'list',limit:100,offset})
    if(!res.ok)throw Error('提醒服務尚未啟用或暫時無法使用')
    const page=await res.json()
    if(!Array.isArray(page)||page.some(r=>typeof r?.id!=='string'||!Number.isFinite(r.due)||typeof r.state!=='string'))throw Error('提醒格式不正確')
    for(const row of page)if(row.source===source)next.set(row.id,row)
    if(page.length<100){if(e===epoch&&u===getUser()){rows=next;last=Date.now();paint()}return}
   }
   throw Error('提醒數量超出可讀取範圍')
  })()
  inflight=p
  try{await p}finally{if(inflight===p)inflight=null}
 }
 function showEditor(todo,linked,original,exists,onError,u,e){
  if(u!==getUser()||e!==epoch)return
  dialog?.close()
  const d=node('dialog');dialog=d;d.className='clc-reminder-editor'
  const h=node('h2','設定提醒'),form=node('form'),title=node('input'),at=node('input'),message=node('p'),actions=node('div')
  title.required=true;title.maxLength=150;title.value=active(original)?original.title:todo.title.slice(0,150)
  at.type='datetime-local';at.required=true;at.value=localInput(active(original)&&original.due>Date.now()?original.due:Date.now()+3600000)
  const titleLabel=node('label','內容'),atLabel=node('label','時間');titleLabel.append(title);atLabel.append(at)
  message.setAttribute('role','status')
  const close=button('關閉'),remove=button('取消提醒'),save=node('button','儲存');save.type='submit'
  remove.hidden=!active(original);actions.append(close,remove,save)
  form.append(titleLabel,atLabel,message,actions);d.append(h,form);document.body.append(d)
  let busy=false
  const locked=v=>{busy=v;close.disabled=remove.disabled=save.disabled=v}
  const cleanup=()=>{if(dialog===d)dialog=null;d.remove()}
  d.addEventListener('close',cleanup,{once:true});d.addEventListener('cancel',ev=>{if(busy)ev.preventDefault()})
  close.onclick=()=>d.close()
  const action=async work=>{
   if(busy||u!==getUser()||e!==epoch)return
   locked(true);message.textContent=''
   try{await work();if(u!==getUser()||e!==epoch)return;d.close();await refresh(true).catch(onError)}
   catch(err){if(d.open)message.textContent=err?.status===409?'提醒已在其他入口修改，請關閉後重新開啟。':err.message||'無法儲存提醒'}
   finally{locked(false)}
  }
  form.onsubmit=ev=>{ev.preventDefault();action(async()=>{
   if(!await exists())throw Error('待辦已移動或刪除，請重新開啟。')
   const due=Date.parse(at.value);if(!Number.isFinite(due)||due<=Date.now())throw Error('提醒時間必須在未來')
   const result=await linked.set({title:title.value.trim(),at:new Date(due).toISOString(),expectedRev:original?.rev||0})
   if(result.state!=='pending')throw Error('未確認排程成功')
  })}
  remove.onclick=()=>action(()=>linked.cancel(original.rev))
  d.showModal()
 }
 async function attach(todo,label,{exists,onError=()=>{},signal}){
  const u=check();if(!u||signal?.aborted||!label.isConnected)return
  const e=epoch,linked=link(todo.id,u),id=await linked.id
  if(u!==getUser()||e!==epoch||signal?.aborted||!label.isConnected)return
  const b=button('🔔');b.className='clc-todo-reminder';b.title='設定提醒';b.setAttribute('aria-label','設定提醒')
  b.addEventListener('pointerdown',ev=>ev.stopPropagation())
  b.addEventListener('click',async ev=>{
   ev.stopPropagation();if(signal?.aborted||u!==getUser())return
   b.disabled=true
   try{const original=await linked.read();if(!signal?.aborted&&u===getUser())showEditor(todo,linked,original,exists,onError,u,e)}
   catch(err){onError(err)}finally{b.disabled=false}
  })
  label.append(b);buttons.add({el:b,id});paint();refresh().catch(()=>{})
 }
 async function cancelForTask(id){
  if(!check())return false
  const linked=link(id),r=await linked.read()
  if(r?.state==='cancelled')return false
  if(r&&!active(r))return false
  // Tombstone even if absent, preventing an already opened stale editor from creating rev 1 after task deletion.
  await linked.cancel(r?.rev||0);refresh(true).catch(()=>{});return true
 }
 function onFocus(){if(document.visibilityState==='visible'&&getUser())refresh(true).catch(()=>{})}
 window.addEventListener('focus',onFocus);document.addEventListener('visibilitychange',onFocus)
 // One poll for the entire dashboard, not per widget or row. No background notification timer.
 const timer=setInterval(()=>{if(document.visibilityState==='visible'&&getUser())refresh().catch(()=>{})},60000)
 function dispose(){clearInterval(timer);window.removeEventListener('focus',onFocus);document.removeEventListener('visibilitychange',onFocus);epoch++;dialog?.close();buttons.clear()}
 return {attach,cancelForTask,refresh,dispose}
}
