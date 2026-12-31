// Anti-mistouch keypad for the counter page, adapted from Nexus services/nexus/pin-ui.mjs.
// Not access control: the PIN is in this public source and the attendance API stays open.
(() => {
'use strict';
const PIN='1231';
const lock=document.getElementById('counterLock');
if(!lock)return;
const card=lock.querySelector('.np-card'), msg=lock.querySelector('.np-msg'), dots=lock.querySelector('.np-dots');
let pin='', held=false, pending=false;
// Unlock only after the last finger has lifted, plus a beat, so that tap cannot also press +1 underneath.
const openSoon=()=>{if(held){pending=true;return;}setTimeout(open,350);};
const release=()=>{held=false;if(pending){pending=false;openSoon();}};
addEventListener('pointerup',release,true);addEventListener('pointercancel',release,true);
const open=()=>{document.body.classList.remove('is-locked');removeEventListener('keydown',keys,true);};
const show=()=>{dots.textContent='●'.repeat(pin.length)+'○'.repeat(PIN.length-pin.length);};
const clear=()=>{pin='';show();};
function submit(){
  if(pin===PIN){openSoon();return;}
  clear();msg.textContent='密碼不正確';
  card.classList.remove('np-shake');void card.offsetWidth;card.classList.add('np-shake');
}
function add(d){if(pin.length>=PIN.length)return;pin+=d;msg.textContent='';show();if(pin.length===PIN.length)submit();}
function press(b){b.classList.add('np-down');clearTimeout(b.up);b.up=setTimeout(()=>b.classList.remove('np-down'),180);}
// A digit counts when the finger lands, so overlapping thumbs do not lose it.
card.addEventListener('pointerdown',e=>{const b=e.target.closest('button');if(!b)return;e.preventDefault();if(e.button)return;held=true;press(b);if(b.dataset.key){b.counted=true;add(b.dataset.key);}});
card.addEventListener('click',e=>{const b=e.target.closest('button');if(!b)return;if(b.classList.contains('np-reset')){clear();msg.textContent='';}else if(b.classList.contains('np-send'))submit();else if(b.counted)b.counted=false;else add(b.dataset.key);});
function keys(e){
  if(e.ctrlKey||e.metaKey||e.altKey||e.key==='Tab')return;
  if(/^[0-9]$/.test(e.key)){e.preventDefault();if(!e.repeat)add(e.key);}
  else if(e.key==='Backspace'){e.preventDefault();pin=pin.slice(0,-1);show();}
  else if(e.key==='Escape'){e.preventDefault();clear();msg.textContent='';}
}
// Locked on every entry, including a page restored by back/forward.
function relock(){held=pending=false;clear();msg.textContent='';document.getElementById('counterSheet')?.close();document.body.classList.add('is-locked');addEventListener('keydown',keys,true);}
addEventListener('pagehide',relock);
relock();
})();
