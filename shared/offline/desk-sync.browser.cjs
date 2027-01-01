// Real browser storage and connectivity events, deterministic Firebase adapter, no live account.
const { chromium } = require('playwright');
const assert = require('node:assert/strict');
const path = require('node:path');
const root = path.resolve(__dirname,'../..');
const dx = require('node:fs').existsSync(path.join(root,'js/offline-config.js'));
(async()=>{
  const browser=await chromium.launch(process.env.CHROMIUM ? {executablePath:process.env.CHROMIUM} : {});
  try {
    const ctx=await browser.newContext();
    let p;
    ctx.setDefaultTimeout(8000);
    const errors=[];

    await ctx.route('https://desk.test/**',r=>r.fulfill({contentType:'text/html',body:'<button id="desk-sync-open">離線桌面</button>'}));
    async function boot(shell=false) {
      if (p) await p.close();
      p=await ctx.newPage();
      p.on('pageerror',e=>errors.push(e.message));
      await p.goto('https://desk.test/');
      if (shell) await p.waitForFunction(()=>!navigator.onLine);
      await p.evaluate(({dx,shell})=>{
        if (dx) window.dxOfflineConfig={};
        if (shell) document.body.innerHTML='<section hidden id="offline-desktop"><ul id="offline-apps"></ul></section>';
        const user={uid:'test',emailVerified:true,email:'fixture@example.test',getIdToken:async()=>true};
        const auth=window.auth={currentUser:user,onAuthStateChanged:cb=>cb(user)};
        window.canViewAdmin=true;
        window.data={home:{cards:[{type:'todo',id:'todo',title:'清單'}]},first:{title:shell?'另一台裝置':'初始',done:false}};
        const cell=x=>({x,y:0,w:1,h:1});
        data.desktop={layout:{a:cell(0),b:cell(1)}};
        window.CLCLFOfflineDesk={read:()=>({items:[{id:'a',name:'Alpha'},{id:'b',name:'Beta'}]})};
        const docs=()=>Object.keys(data).filter(k=>k!=='home' && k!=='desktop').map(id=>({id,data:()=>data[id]}));
        const ref=id=>({id,collection:ref,doc:ref,onSnapshot:(_,fn)=>{
          fn({metadata:{},data:()=>data[id],docs:docs()});return ()=>{};
        }});
        const db=window.db={collection:ref,runTransaction:async fn=>fn({
          get:async r=>({data:()=>data[r.id]}),
          set:(r,v)=>data[r.id]=v,update:(r,v)=>Object.assign(data[r.id],v),delete:r=>delete data[r.id]
        })};
        window.firebase={apps:[{}],auth:()=>auth,firestore:Object.assign(()=>db,{FieldValue:{serverTimestamp:()=>1}})};
      },{dx,shell});
      for (const name of ['desk-merge','desk-sync']) await p.addScriptTag({path:path.join(root,'js',name+'.js')});
      if (!shell) await p.evaluate(dx=>{
        DeskSync.start(auth,db,auth.currentUser,dx?'dx':'darren',Date.now());
        if (dx) DeskSync.saveApps(auth.currentUser,[{id:'a',name:'OK',href:'/ok'},{id:'b',name:'Test',href:'/test'},{name:'Bad',href:'javascript:alert(1)'},{name:'Session',href:'/x?token=private'}],Date.now());
        DeskSync.open();
      },dx);
    }
    const click=name=>p.getByRole('button',{name,exact:true}).click();
    await boot();
    await click('在這台裝置啟用');
    await ctx.setOffline(true);
    await p.waitForFunction(()=>!navigator.onLine);
    await p.locator('summary').click();
    await click('交換位置');
    await p.locator('article').filter({hasText:'初始'}).getByText('編輯').click();
    await p.locator('form input').first().fill('離線修改');
    await click('儲存');
    await click('＋ 清單');
    await p.locator('form input').first().fill('離線新增');
    await click('儲存');
    assert.equal(await p.evaluate(()=>Object.keys(localStorage).filter(k=>k.includes(':job:')).length),3);
    await boot(true);
    if (dx) assert.equal(await p.locator('#offline-apps').textContent(),'OKTest');
    await p.getByText('離線修改',{exact:true}).waitFor();
    assert.equal(await p.evaluate(()=>data.first.title),'另一台裝置');
    await ctx.setOffline(false);
    await p.getByText(/雲端已變更/).waitFor().catch(async err=>{console.log(errors,await p.evaluate(()=>[document.body.innerText,data,Object.keys(localStorage)]));throw err;});
    await click('保留我的修改');
    await p.waitForFunction(()=>data.first.title==='離線修改' && Object.values(data).some(x=>x.title==='離線新增'));
    await p.waitForFunction(()=>!Object.keys(localStorage).some(k=>k.includes(':job:')));
    assert.equal(await p.evaluate(()=>data.desktop.layout.a.x),1);
    await p.evaluate(()=>window.dispatchEvent(new Event('clc-entry-logout')));
    assert.equal(await p.locator('dialog').isVisible(),false);
    assert.equal(await p.evaluate(()=>localStorage.length),0);
    assert.deepEqual(errors,[]);
    console.log(dx?'DX':'LF','offline edits, reload, conflict, reconnect and logout passed');
  } finally {await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
