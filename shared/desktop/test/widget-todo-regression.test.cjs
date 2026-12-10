// CHANGE-STD-001: actual shared Todo DOM + reorder + scroll v2, synthetic Firestore only.
const {chromium}=require('playwright');
const assert=require('node:assert/strict');
const path=require('node:path');
(async()=>{
 const browser=await chromium.launch(); let checks=0;
 const check=(name,ok)=>{assert.ok(ok,name);checks++;console.log('PASS '+name)};
 try {
 for(const root of ['lfApps','dxDesk']) for(const mobile of [false,true]){
  const label=root+(mobile?' touch':' mouse');
  const page=await browser.newPage({viewport:{width:mobile?390:900,height:720},hasTouch:mobile,isMobile:mobile});
  const errors=[];page.on('pageerror',e=>errors.push(e.message));
  await page.route('https://widget-fixture.test/**',r=>r.fulfill({contentType:'text/html',body:'<!doctype html><meta name="viewport" content="width=device-width,initial-scale=1"><style>.hidden{display:none}.todo-scroll{height:240px;overflow:auto} .todo-item{width:100%} .todo-add-input{width:220px}</style><main id="'+root+'"><div id="host"><section id="card" data-widget="todo" data-widget-id="todo"></section></div></main>'}));
  await page.goto('https://widget-fixture.test/');
  await page.addStyleTag({path:path.resolve(__dirname,'../dashboard-todos.v1.css')});
  for(const file of ['../../../reorder.js','../dashboard-todos.v1.js','../scroll-chain.v2.js'])await page.addScriptTag({path:path.resolve(__dirname,file)});
  await page.evaluate(root=>{
   let seq=0, access=true, fail=false;const docs=new Map(), watches=new Set();
   const stamp=()=>({toMillis:()=>Date.now()});
   const snapshot=()=>({docs:[...docs].map(([id,data])=>({id,data:()=>({...data})})),docChanges:()=>[]});
   const notify=()=>{for(const cb of watches)queueMicrotask(()=>cb(snapshot()))};
   const query={orderBy:()=>query,startAt:()=>query,endBefore:()=>query,limit:()=>query,onSnapshot(cb){watches.add(cb);queueMicrotask(()=>cb(snapshot()));return()=>watches.delete(cb)},doc(id='id'+(++seq)){return{id,set:async v=>{docs.set(id,{...v});notify()},update:async v=>{docs.set(id,{...docs.get(id),...v});notify()},delete:async()=>{if(fail)throw {code:'permission-denied'};docs.delete(id);notify()}}}};
   window.firebase={firestore:{FieldPath:{documentId:()=> 'id'},FieldValue:{serverTimestamp:stamp}}};
   window.fixture={docs,denyDelete:v=>fail=v,setAccess:v=>{access=v;window.dispatchEvent(new Event('clc-admin-changed'))}};
   const card=document.querySelector('#card');card.append(clcBuildTodoFields());
   clcMountTodos({find:(w,id)=>w.querySelector('#'+id),register:(_,init)=>init(card,'todo')},{collection:()=>query,access:()=>access,account:()=> 'fixture',orderNamespace:'test_'+root});
   ClcScrollChain.install({roots:'#'+root});
  },root);
  const input=page.locator('#todoAddInput');
  const row=name=>page.locator('.todo-row').filter({has:page.locator('.todo-title',{hasText:name})});
  const edit=async name=>{const el=row(name).locator('.todo-text');if(mobile)await el.tap();else await el.dblclick();await page.locator('.todo-edit').waitFor({state:'visible',timeout:3000})};
  const add=async text=>{await input.fill(text);if(mobile)await page.locator('#todoSendBtn').tap();else await input.press('Enter')};
  await add('Synthetic Alpha');await row('Synthetic Alpha').waitFor();check(label+' add',await row('Synthetic Alpha').count()===1);
  await add('Synthetic Beta');await row('Synthetic Beta').waitFor();check(label+' newest first',(await page.locator('#todoBody .todo-title').first().textContent())==='Synthetic Beta');
  await edit('Synthetic Alpha');check(label+' edit opens delete',await page.locator('.todo-del').isVisible());
  await page.locator('.todo-edit').fill('Synthetic Edited');await page.locator('.todo-edit').press('Enter');await row('Synthetic Edited').waitFor();check(label+' edit save',await row('Synthetic Alpha').count()===0);
  await edit('Synthetic Edited');await page.locator('.todo-edit').fill('Synthetic Cancel');await page.locator('.todo-edit').press('Escape');await row('Synthetic Edited').waitFor();check(label+' edit cancel',await row('Synthetic Cancel').count()===0);
  await edit('Synthetic Edited');if(mobile)await page.locator('.todo-del').tap();else await page.locator('.todo-del').click();await row('Synthetic Edited').waitFor({state:'detached'});check(label+' delete',await page.evaluate(()=>fixture.docs.size)===1);
  await page.getByRole('button',{name:'復原（Undo）'}).click();await row('Synthetic Edited').waitFor();check(label+' delete Undo',await page.evaluate(()=>fixture.docs.size)===2);
  await row('Synthetic Beta').locator('.todo-ck').check();await page.waitForFunction(()=>document.querySelector('#todoDoneCount').textContent==='1');await page.locator('#todoDoneToggle').click();check(label+' completed expands',await page.locator('#todoDoneList .todo-title').isVisible());
  await page.locator('#todoDoneList .todo-ck').click();await page.locator('#todoBody .todo-title',{hasText:'Synthetic Beta'}).waitFor();check(label+' uncheck restores',await page.locator('#todoBody .todo-title').count()===2);
  await page.evaluate(()=>fixture.denyDelete(true));await edit('Synthetic Edited');if(mobile)await page.locator('.todo-del').tap();else await page.locator('.todo-del').click();await page.waitForFunction(()=>document.querySelector('#todoStatus').textContent.includes('權限不足'));check(label+' failed delete retains data',await page.evaluate(()=>fixture.docs.size)===2);
  await page.evaluate(()=>fixture.setAccess(false));check(label+' read-only guard',await input.isDisabled());check(label+' no JS errors',errors.length===0);
  await page.close();
 }
 console.log(checks+' todo checks passed');
 }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
