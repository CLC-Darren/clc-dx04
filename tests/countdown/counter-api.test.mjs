import assert from 'node:assert/strict';
import test from 'node:test';
import {handleCountdownAttendance} from '../../events/countdown/counter-api.v1.mjs';
const main='https://clc-dx04.pages.dev', alias='https://countdown-public.clc-dx04.pages.dev';
const a='11111111-1111-4111-8111-111111111111',b='22222222-2222-4222-8222-222222222222';
function mockBucket(){
  let value=null,version=0;
  return {async get(key){assert.equal(key,'events/countdown/2027/attendance-v1.json');const old=value,etag=String(version);return old===null?null:{etag,json:async()=>JSON.parse(old)};},
    async put(key,next,options){assert.equal(key,'events/countdown/2027/attendance-v1.json');
      if(options.onlyIf instanceof Headers){assert.equal(options.onlyIf.get('If-None-Match'),'*');if(value!==null)return null;}
      else if(options.onlyIf.etagMatches!==String(version))return null;
      version++;value=next;return {etag:String(version)};}
  };
}
const req=(method,origin,body,client)=>new Request(main+'/api/countdown-attendance/v1'+(client?'?client='+client:''),{method,headers:{Origin:origin,'Content-Type':'application/json'},...(body?{body:JSON.stringify(body)}:{})});
const change=(env,client,seq,delta,origin=main)=>handleCountdownAttendance(req('POST',origin,{client,seq,kind:'adjust',delta}),env);
const get=(env,client,origin=main)=>handleCountdownAttendance(req('GET',origin,null,client),env);
test('public GET, two devices simultaneous increments and idempotent replay',async()=>{
  const env={DUMP_BUCKET:mockBucket()};
  assert.equal((await (await get(env,a)).json()).count,0);
  const [r1,r2]=await Promise.all([change(env,a,1,100),change(env,b,1,50,alias)]);
  assert.equal(r1.status,200);assert.equal(r2.status,200);
  const replay=await change(env,a,1,100);
  assert.equal((await replay.json()).count,150);
  const response=await get(env,b,alias);assert.equal(response.headers.get('Access-Control-Allow-Origin'),alias);assert.equal((await response.json()).count,150);
  const undo=await handleCountdownAttendance(req('POST',main,{client:a,seq:2,kind:'undo'}),env);
  assert.equal((await undo.json()).count,50);
  assert.equal((await (await get(env,b)).json()).canUndo,true);
  const undoOther=await handleCountdownAttendance(req('POST',alias,{client:b,seq:2,kind:'undo'}),env);
  assert.equal((await undoOther.json()).count,0);
  assert.equal((await change(env,a,3,-1)).status,409);
});
test('reject invalid operation, wrong origin, and unavailable storage',async()=>{
  const env={DUMP_BUCKET:mockBucket()};
  assert.equal((await change(env,a,1,1,'https://example.com')).status,403);
  assert.equal((await change(env,a,1,1000001)).status,400);
  assert.equal((await change({},a,1,1)).status,503);
  assert.equal((await change(env,a,1,1)).status,200);
  assert.equal((await change(env,a,1,2)).status,409);
  assert.equal((await (await get(env,a)).json()).count,1);
});

import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';
import {webcrypto} from 'node:crypto';
const clientSource=readFileSync(new URL('../../events/countdown/counter.js',import.meta.url),'utf8');
const tick=()=>new Promise(r=>setTimeout(r,12));
function device(env,origin){
  const element=()=>({dataset:{},textContent:'',disabled:false,events:{},classList:{contains:()=>false},addEventListener(n,f){this.events[n]=f;},focus(){},blur(){},showModal(){this.open=true;},close(){this.open=false;},click(){if(!this.disabled)this.events.click?.({target:this});}});
  const els=Object.fromEntries(['counterSheet','counterMore','counterClose','counterTotal','counterUndo','counterFeedback','counterCustom','counterAmount'].map(id=>[id,element()]));
  els.counterTotal.id='counterTotal';
  const buttons=[1,10,50,100,-1].map(delta=>Object.assign(element(),{dataset:{counterDelta:String(delta)}}));
  const note=element(), submit=element(), store=new Map(),win=element();
  runInNewContext(clientSource,{crypto:webcrypto,AbortSignal,sessionStorage:{getItem:k=>store.get(k)??null,setItem:(k,v)=>store.set(k,v)},navigator:{},window:win,document:{hidden:false,addEventListener(){},getElementById:id=>els[id],querySelector:()=>submit,querySelectorAll:s=>s==='[data-count-total]'?[els.counterTotal]:s==='[data-counter-delta]'?buttons:[note]},
    fetch:async(url,opts)=>handleCountdownAttendance(new Request(url,{method:opts.method??'GET',headers:{Origin:origin,...opts.headers},body:opts.body}),env),setInterval(){},setTimeout,clearTimeout});
  return {els,buttons,note,refresh:()=>win.events.pageshow(),total:()=>Number(els.counterTotal.textContent)};
}
test('two counter interfaces share a total and undo only their own action',async()=>{
  const env={DUMP_BUCKET:mockBucket()},d1=device(env,main),d2=device(env,alias);
  await tick();assert.equal(d1.total(),0);assert.equal(d2.total(),0);
  d1.buttons[0].click();d1.buttons[0].click();d1.buttons[3].click();d2.buttons[2].click();
  for(let i=0;i<40;i++){await tick();d1.refresh();d2.refresh();if(d1.total()===152&&d2.total()===152&&!d1.els.counterUndo.disabled&&!d2.els.counterUndo.disabled)break;}
  assert.equal(d1.total(),152);assert.equal(d2.total(),152);
  d1.els.counterUndo.click();
  for(let i=0;i<40;i++){await tick();d1.refresh();d2.refresh();if(d1.total()===52&&d2.total()===52)break;}
  assert.equal(d1.total(),52);assert.equal(d2.total(),52);
});
