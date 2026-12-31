import test from 'node:test';
import assert from 'node:assert/strict';
import worker from '../../_worker.js';
import {handleCountdownSite} from '../../events/countdown/site-api.v1.mjs';

const bucket=()=>{const m=new Map();return {get:async k=>m.has(k)?{json:async()=>JSON.parse(m.get(k))}:null,put:async(k,v)=>{m.set(k,v);return {};}};};
const origin='https://clc-dx04.pages.dev';
const env={DUMP_BUCKET:bucket(),ASSETS:{fetch:async()=>new Response('<meta name="clc-public-event" content="countdown">ROSTER')}};
const get=path=>worker.fetch(new Request(origin+path),env,{});
const request=(closed,headers={})=>new Request(origin+'/api/countdown-site/v1',{method:'POST',headers:{Origin:origin,'Content-Type':'application/json',...headers},body:JSON.stringify({closed})});
const as=(role,closed)=>handleCountdownSite(request(closed,{Authorization:'Bearer t'}),env,{authenticate:async()=>({role})});

test('closed by default, only a Superuser can switch, roster withheld while closed',async()=>{
  for(const path of ['/events/countdown/','/events/countdown/program/','/event/countdown/counter/']){
    const text=await (await get(path)).text();
    assert.match(text,/站台已關閉/);assert.doesNotMatch(text,/ROSTER/);
  }
  assert.equal((await get('/events/countdown/data.js')).status,404);
  assert.equal((await get('/events/countdown/theme.js')).status,200);
  assert.equal((await worker.fetch(request(false),env,{})).status,403);
  assert.equal((await worker.fetch(request(false,{Authorization:'Bearer forged.to.ken'}),env,{})).status,403);
  assert.equal((await as('admin',false)).status,403);
  assert.equal((await as('superuser',false)).status,200);
  assert.match(await (await get('/events/countdown/')).text(),/ROSTER/);
  assert.equal((await as('superuser',true)).status,200);
  assert.match(await (await get('/events/countdown/')).text(),/站台已關閉/);
});
