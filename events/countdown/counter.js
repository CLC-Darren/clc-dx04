(() => {
'use strict';
const endpoint='https://clc-dx04.pages.dev/api/countdown-attendance/v1';
const $=id=>document.getElementById(id), max=1000000, sheet=$('counterSheet'), more=$('counterMore'), isCounter=!!sheet;
const valid=n=>Number.isSafeInteger(n)&&n>=0&&n<=max;
const key='clc-dx04-countdown-cloud-client-v1';
const makeId=()=>crypto.randomUUID?.()||'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g,c=>{const r=crypto.getRandomValues(new Uint8Array(1))[0]&15;return (c==='x'?r:(r&3)|8).toString(16);});
let saved=null;try{saved=JSON.parse(sessionStorage.getItem(key));}catch(_){}
let client=/^[0-9a-f-]{36}$/i.test(saved?.client??'')?saved.client:makeId(),
    nextSeq=Number.isSafeInteger(saved?.nextSeq)&&saved.nextSeq>0?saved.nextSeq:1,
    queue=Array.isArray(saved?.queue)?saved.queue.filter(op=>Number.isSafeInteger(op.seq)&&['adjust','undo'].includes(op.kind)&&(op.kind==='undo'||Number.isSafeInteger(op.delta))):[];
let confirmed=null,revision=-1,lastSeq=0,canUndo=false,online=false,sending=false,polling=false,retryTimer=null,initialReady=false;
function persist(){if(isCounter)try{sessionStorage.setItem(key,JSON.stringify({client,nextSeq,queue}));}catch(_){}}
function statusText(){
  if(queue.length)return online?'同步中…':'連線中斷 · '+queue.length+' 筆待同步';
  return online?'已同步 · 多裝置共用':confirmed===null?'正在連線…':'離線 · 最後同步人數';
}
function projected(){
  if(confirmed===null)return null;
  // Pending adjust operations are optimistic; undo reconciles upon confirmation.
  return Math.max(0,Math.min(max,confirmed+queue.reduce((sum,op)=>sum+(op.kind==='adjust'?op.delta:0),0)));
}
function render(){
  const total=projected();
  document.querySelectorAll('[data-count-total]').forEach(el=>{el.textContent=total===null?'—':String(total);if(el.id==='counterTotal')el.dataset.digits=total===null?'1':String(total).length;});
  const undo=$('counterUndo'); if(undo)undo.disabled=!initialReady||queue.length>0||!canUndo;
  document.querySelectorAll('[data-counter-delta]').forEach(el=>{const delta=Number(el.dataset.counterDelta);el.disabled=!initialReady||total===null||!valid(total+delta);});
  const submit=document.querySelector('#counterCustom button');if(submit)submit.disabled=!initialReady;
  document.querySelectorAll('[data-counter-status]').forEach(el=>{el.textContent=el.classList.contains('counter-chip-status')?(online?'同步':'未連線'):statusText();});
}
function accept(data){
  if(!valid(data?.count)||!Number.isSafeInteger(data.revision)||data.revision<0||!Number.isSafeInteger(data.lastSeq)||data.lastSeq<0)throw Error('invalid-response');
  if(data.revision>=revision){
    confirmed=data.count;revision=data.revision;lastSeq=data.lastSeq;canUndo=!!data.canUndo;
    queue=queue.filter(op=>op.seq>lastSeq);
    nextSeq=Math.max(nextSeq,lastSeq+1);persist();
  }
  initialReady=true;online=true;render();
}
const feedback=$('counterFeedback');
function say(msg=''){if(feedback)feedback.textContent=msg;}
function offline(){online=false;render();}
async function refresh(){
  if(polling)return;polling=true;
  try{
    const url=endpoint+(isCounter?'?client='+encodeURIComponent(client):'');
    const r=await fetch(url,{cache:'no-store',credentials:'omit',signal:typeof AbortSignal.timeout==="function"?AbortSignal.timeout(8000):undefined});
    if(!r.ok)throw Error('not-ready');
    accept(await r.json());if(queue.length)drain();
  }catch(_){offline();}finally{polling=false;}
}
function retry(){if(retryTimer)return;retryTimer=setTimeout(()=>{retryTimer=null;drain();},1800);}
async function drain(){
  if(sending||!queue.length||!initialReady)return;sending=true;
  try{
    while(queue.length){
      const op=queue[0];
      try{
        const r=await fetch(endpoint,{method:'POST',credentials:'omit',headers:{'Content-Type':'application/json'},body:JSON.stringify({client,...op}),signal:typeof AbortSignal.timeout==="function"?AbortSignal.timeout(8000):undefined});
        const data=await r.json();
        if(r.ok){accept(data);say(op.kind==='undo'?'已復原':(op.delta>0?'+':'')+op.delta+' 人');}
        else if(r.status===409){
          queue=queue.filter(x=>x.seq!==op.seq);accept(data);persist();
          say(data.error==='count-out-of-range'?'超出可調整人數':data.error==='nothing-to-undo'?'沒有可復原的操作':'操作已失效，請重新操作');
        }else if(r.status>=500)throw Error('temporary');
        else{queue=queue.filter(x=>x.seq!==op.seq);persist();online=false;render();say('操作未成功，請重新整理');break;}
      }catch(_){offline();retry();break;}
    }
  }finally{sending=false;render();}
}
function enqueue(kind,delta){
  if(!initialReady)return false;
  if(kind==='adjust'&&(!Number.isSafeInteger(delta)||!delta||!valid(projected()+delta)))return false;
  if(kind==='undo'&&(!canUndo||queue.length))return false;
  queue.push({seq:nextSeq++,kind,...(kind==='adjust'?{delta}:{})});
  persist();render();
  try{navigator.vibrate?.(18);}catch(_){}
  drain();return true;
}
render();refresh();
setInterval(()=>{if(!document.hidden)refresh();},isCounter?2200:4000);
window.addEventListener('pageshow',refresh);
window.addEventListener('online',()=>{refresh();drain();});
window.addEventListener('offline',offline);
document.addEventListener('visibilitychange',()=>{if(!document.hidden)refresh();});
if(!sheet||!more)return;
function open(){if(!sheet.open){say();sheet.showModal();$('counterClose').focus();}}
function close(){if(sheet.open)sheet.close();}
more.addEventListener('click',open);
$('counterClose').addEventListener('click',close);
sheet.addEventListener('click',e=>{if(e.target===sheet)close();});
sheet.addEventListener('close',()=>{more.focus();say();});
function swipe(el,dir,callback){
  let y=null;
  el.addEventListener('touchstart',e=>{y=e.touches[0]?.clientY??null;},{passive:true});
  el.addEventListener('touchend',e=>{const end=e.changedTouches[0]?.clientY;if(y!==null&&Number.isFinite(end)&&(end-y)*dir>38)callback();y=null;},{passive:true});
  el.addEventListener('touchcancel',()=>{y=null;},{passive:true});
}
swipe(more,-1,open);swipe($('counterClose'),1,close);
document.querySelectorAll('[data-counter-delta]').forEach(el=>el.addEventListener('click',()=>{if(!enqueue('adjust',Number(el.dataset.counterDelta)))say('請等待同步或確認人數範圍');}));
$('counterCustom').addEventListener('submit',e=>{
  e.preventDefault();const input=$('counterAmount'), n=input.valueAsNumber;
  if(!Number.isSafeInteger(n)||n<1||!enqueue('adjust',n)){say('請輸入有效人數，或等待同步');return;}
  input.value='';input.blur();
});
$('counterUndo').addEventListener('click',()=>{if(!enqueue('undo'))say('請等待同步，或沒有可復原的操作');});
})();
