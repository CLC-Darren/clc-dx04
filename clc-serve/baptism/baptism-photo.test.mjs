import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import {validatePhotoRoster,comparePhotoRoster} from './baptism-photo.v1.mjs';
const root=new URL('./',import.meta.url);
const code=fs.readFileSync(new URL('baptism-data.v1.js',root),'utf8');
const adapter=vm.createContext({window:{}});vm.runInContext(code,adapter);const data=adapter.window.BaptismData;
const plain=v=>JSON.parse(JSON.stringify(v));
const raw=(name,props={})=>({name,district:'',gender:'姊妹',section:'1. 點水禮',pastor:'測試牧師',uncertain:false,...props});
const source=(rows,opts={})=>({complete:true,warnings:[],rows,...opts});
const entry=(name,props={})=>data.formatEntry(raw(name,props));
const A=entry('測試甲',{district:'分堂｜實例牧區/實例小組'}),B=entry('測試乙'),C=entry('測試丙');
const plan=(old,src,opts)=>comparePhotoRoster(old,src,data.parseEntry,data.formatEntry,opts);
test('exact matches preserve unprinted fields; insertion/renumbering is not a duplicate move',()=>{
  const p=plan([A,B],source([raw('測試甲',{section:'1.點水禮'}),raw('測試丙'),raw('測試乙')]));
  assert.deepEqual(p.values,[A,C,B]);assert.deepEqual(p.additions,['測試丙']);assert.deepEqual(p.moves,[]);assert(p.changed);assert(!p.autoImport);
  assert(!plan(p.values,source([raw('測試甲'),raw('測試丙'),raw('測試乙')])).changed);
});
test('reorder and actual field changes are reported; original district survives',()=>{
  const p=plan([A,B],source([raw('測試乙'),raw('測試甲',{section:'2. 兒主牧區',pastor:'測試長老'})]));
  assert.equal(p.moves.length,2);assert.equal(p.changes.length,2);assert.equal(data.parseEntry(p.values[1]).district,'分堂｜實例牧區/實例小組');
});
test('missing rows stay unless complete source and admin explicitly chooses removal',()=>{
  const src=source([raw('測試乙')]);
  assert.deepEqual(plan([A,B],src).values,[A,B]);
  assert.deepEqual(plan([A,B],src,{removeMissing:true}).values,[B]);
  assert.deepEqual(plan([A,B],{...src,complete:false},{removeMissing:true}).values,[A,B]);
  assert.deepEqual(plan([A,B],{...src,warnings:['裁切']},{removeMissing:true}).values,[A,B]);
});
test('possible spelling correction is shown but not guessed',()=>{
  const p=plan([A,B],source([raw('測試甲'),raw('測試已')]));
  assert.deepEqual(p.suspected,['測試已 ↔ 測試乙']);assert(p.retained.includes('測試乙'));
});
test('empty roster auto-import only for complete and unambiguous fully formed rows',()=>{
  assert(plan([],source([raw('測試甲')])).autoImport);
  assert(!plan([],source([raw('測試甲',{uncertain:true})])).autoImport);
  assert(!plan([],source([raw('測試甲',{pastor:''})])).autoImport);
  assert(!plan([],source([raw('測試甲')],{complete:false})).autoImport);
  assert(!plan([],source([raw('測試甲')],{warnings:['姓名待核']})).autoImport);
  const blank={program:Array(10).fill('程序'),reception:Array(12).fill(''),communion:Array(8).fill(''),names:[]};
  assert.equal(data.validate(blank,{allowEmptyNames:true}).names.length,0);
  assert.throws(()=>data.validate(blank));assert.throws(()=>data.validatePrivateField('names',[]));
});
test('malformed, duplicated, and untrusted HTML fields are rejected',()=>{
  assert.throws(()=>validatePhotoRoster(source([raw('甲'),raw('甲')])));
  assert.throws(()=>validatePhotoRoster(source([raw('<script>')])));
  assert.throws(()=>validatePhotoRoster(source([raw('甲',{gender:'未知'})])));
  assert.throws(()=>validatePhotoRoster({rows:[]}));
});
// Execute the actual Worker handler and existing Gemini engine in an isolated mocked runtime.
const worker=fs.readFileSync(new URL('../../_worker.js',root),'utf8');
const workerSlice=worker.slice(worker.indexOf('const BAPTISM_PHOTO_MIMES'),worker.indexOf('/* ---------- /api/yt-search'));
function workerFixture({allowed=true,model=source([raw('測試甲')]),finish='STOP'}={}){
  const calls=[];
  const fakeFetch=async(url,options)=>{
    calls.push({url,options});
    if(url.includes('firestore.googleapis.com'))return new Response('{}',{status:allowed?200:403});
    return new Response(JSON.stringify({candidates:[{finishReason:finish,content:{parts:[{text:JSON.stringify(model)}]}}]}),{status:200});
  };
  const ctx=vm.createContext({validatePhotoRoster,Request,Response,URL,TextDecoder,AbortController,setTimeout,clearTimeout,fetch:fakeFetch});
  vm.runInContext(workerSlice,ctx);
  const call=async({token='Bearer fake.token',mime='image/jpeg',origin='https://example.org',data='YWJj',method='POST'}={})=>{
    const headers={Authorization:token,Origin:origin,'Content-Type':'application/json'};
    const result=await ctx.handleBaptismPhoto(new Request('https://example.org/api/baptism-photo',{method,headers,...(method==='POST'?{body:JSON.stringify({mimeType:mime,data})}:{})}),{GEMINI_API_KEY:'not-a-real-key'});
    return {status:result.status,body:await result.json()};
  };
  return {call,calls};
}
test('Worker authenticates before sending file, rejects unauthorized and unknown MIME',async()=>{
  const guest=workerFixture({allowed:false});assert.equal((await guest.call()).status,403);assert.equal(guest.calls.length,1);
  const noToken=workerFixture();assert.equal((await noToken.call({token:''})).status,401);assert.equal(noToken.calls.length,0);
  const x=workerFixture();assert.equal((await x.call({mime:'text/html'})).status,400);assert.equal(x.calls.length,1);
  const cross=workerFixture();assert.equal((await cross.call({origin:'https://elsewhere.org'})).status,403);assert.equal(cross.calls.length,0);
});
test('Worker reuses Gemini multimodal API and validates the JSON without forwarding existing roster',async()=>{
  const f=workerFixture();const res=await f.call({mime:'application/pdf'});
  assert.equal(res.status,200);assert.equal(res.body.roster.rows[0].name,'測試甲');
  const payload=JSON.parse(f.calls[1].options.body);
  assert.equal(payload.contents[0].parts[0].inlineData.mimeType,'application/pdf');
  assert.equal(payload.contents[0].parts[0].inlineData.data,'YWJj');
  assert.equal(payload.generationConfig.responseMimeType,'application/json');
  assert.equal(f.calls.length,2);
  const invalid=workerFixture({model:{rows:[]}});assert.equal((await invalid.call()).status,422);
});
const html=fs.readFileSync(new URL('index.html',root),'utf8');
function uiFixture(names,model,{admin=true,onFetch}={}){
  const nodes=new Map();
  const make=()=>({hidden:false,disabled:false,textContent:'',value:'',children:[],dataset:{},classList:{toggle(){}},append(...v){this.children.push(...v)},replaceChildren(){this.children=[]},setAttribute(){},querySelectorAll(){return []},focus(){}});
  const doc={getElementById(id){if(!nodes.has(id))nodes.set(id,make());return nodes.get(id)},createElement(){return make()},querySelectorAll(){return []},querySelector(){return null}};
  let writes=0,calls=0;
  const photo={validatePhotoRoster,comparePhotoRoster};
  class Reader{readAsDataURL(){this.result='data:application/pdf;base64,YWJj';this.onload();}}
  const context={document:doc,window:{BaptismPhoto:photo},BaptismPhoto:photo,FileReader:Reader,AbortController,setTimeout,clearTimeout,BaptismData:{...data,savePrivateField:async(_api,k,v,expected)=>{assert.equal(k,'names');assert.deepEqual(plain(expected),plain(context.privateRecord.names));writes++;}},api:{},baptismAuth:{currentUser:{getIdToken:async()=> 'fake.token'}},fetch:async(url,opts)=>{calls++;assert.equal(url,'/api/baptism-photo');assert.equal(JSON.parse(opts.body).mimeType,'application/pdf');onFetch?.(context);return {ok:true,json:async()=>({ok:true,roster:model})};},privateRecord:{names:[...names],notes:[]},baptismGroups:[{}],privateEdit:null,privateEntries:[...names],baptismReps:[],isBaptismAdmin:admin,viewerMode:false,writing:false,workerEditMode:false,representativesReady:true,generation:1,updateWorkerEditTools(){},renderBaptismList(){},renderPrivate(){},handleSearch(){},updateRollUI(){}};
  vm.createContext(context);vm.runInContext(html.slice(html.indexOf('    function privateNode'),html.indexOf('    // Maintain the existing Firestore')),context);
  const upload=()=>context.importRosterPhoto({files:[{type:'application/pdf',name:'test.pdf',size:3}],value:'x'});
  return {context,upload,writes:()=>writes,calls:()=>calls,nodes};
}
test('existing roster: preview and draft make zero writes until confirmation',async()=>{
  const f=uiFixture([A],source([raw('測試甲'),raw('測試丙')]));
  await f.upload();assert.equal(f.writes(),0);assert.equal(f.context.privateEdit,null);
  assert.match(f.nodes.get('photoRosterSummary').textContent,/線上 1 位 → 更新後 2 位/);
  f.context.applyPhotoReview();assert.equal(f.writes(),0);assert.equal(f.context.privateEdit.rows.length,2);
  await f.context.savePrivateEdit();assert.equal(f.writes(),1);assert.deepEqual(plain(f.context.privateRecord.names),[A,C]);
});
test('empty roster: direct write only when complete; uncertain stays in preview',async()=>{
  const f=uiFixture([],source([raw('測試甲')]));await f.upload();
  assert.equal(f.writes(),1);assert.equal(f.context.privateRecord.names.length,1);
  const uncertain=uiFixture([],source([raw('測試甲',{uncertain:true})]));await uncertain.upload();assert.equal(uncertain.writes(),0);assert.equal(uncertain.context.privateEdit,null);
});
test('live roster changed during inference and guest both prevent writes',async()=>{
  const f=uiFixture([A],source([raw('測試甲'),raw('測試丙')]),{onFetch:ctx=>ctx.privateRecord.names=[A,B]});await f.upload();assert.equal(f.writes(),0);assert.match(f.nodes.get('photoRosterStatus').textContent,/已更新/);
  const g=uiFixture([A],source([raw('測試甲')]),{admin:false});await g.upload();assert.equal(g.calls(),0);assert.equal(g.writes(),0);
});
