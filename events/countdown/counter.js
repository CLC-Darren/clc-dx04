(() => {
'use strict';
const key='clc-dx04-countdown-2027-counter';
const $=id=>document.getElementById(id), max=1000000;
const valid=n=>Number.isSafeInteger(n)&&n>=0&&n<=max;
function normalize(raw) {
  try {
    const v=JSON.parse(raw);
    if(v&&valid(v.count)) return {count:v.count,previous:valid(v.previous)?v.previous:null};
  } catch(_) {}
  return {count:0,previous:null};
}
let state={count:0,previous:null}, storageOK=true;
function read(){
  if(storageOK) try {state=normalize(localStorage.getItem(key));} catch(_){storageOK=false;}
  return state;
}
function render(){
  document.querySelectorAll('[data-count-total]').forEach(el=>{el.textContent=String(state.count);if(el.id==='counterTotal')el.dataset.digits=String(state.count).length;});
  const undo=$('counterUndo'); if(undo)undo.disabled=state.previous===null;
  document.querySelectorAll('[data-counter-delta]').forEach(el=>{el.disabled=Number(el.dataset.counterDelta)<0&&state.count===0;});
  const note=document.querySelector('.counter-readout small');
  if(note&&!storageOK)note.textContent='無法儲存，重新整理將清除';
}
function save(next){
  state=next;
  if(storageOK)try{localStorage.setItem(key,JSON.stringify(state));}catch(_){storageOK=false;}
  render();
  try {navigator.vibrate?.(18);} catch(_) {}
}
function adjust(delta){
  read();if(!Number.isSafeInteger(delta)||delta===0)return false;
  const target=state.count+delta;
  if(!valid(target)) {render();return false;}
  save({count:target,previous:state.count});return true;
}
function undo(){
  read();if(state.previous===null){render();return;}
  save({count:state.previous,previous:null});
}
function refresh(){read();render();}
refresh();
window.addEventListener('pageshow',refresh);
window.addEventListener('storage',e=>{if(e.key===key||e.key===null)refresh();});
const sheet=$('counterSheet'), more=$('counterMore');
if(!sheet||!more)return;
const feedback=$('counterFeedback');
function say(msg=''){feedback.textContent=msg;}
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
document.querySelectorAll('[data-counter-delta]').forEach(el=>el.addEventListener('click',()=>{const delta=Number(el.dataset.counterDelta);if(adjust(delta))say((delta>0?'+':'')+delta+' 人');else say('已達計數範圍');}));
$('counterCustom').addEventListener('submit',e=>{
  e.preventDefault();const input=$('counterAmount'), n=input.valueAsNumber;
  if(!Number.isSafeInteger(n)||n<1||!adjust(n)){say('請輸入有效人數（總數上限 1000000）');return;}
  input.value='';say('+'+n+' 人');input.blur();
});
$('counterUndo').addEventListener('click',()=>{undo();say('已復原');});
})();
