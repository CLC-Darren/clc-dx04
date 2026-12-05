const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const {chromium}=require('playwright');
const script=fs.readFileSync(path.join(__dirname,'../../shared/platform/platform-ui.v1.js'),'utf8');
function mock(site,enabled){
 const listeners=[];let current={getIdToken:async()=>'fake-token'},items=[],preferences={revision:0,selections:[]};
 const auth={get currentUser(){return current;},onAuthStateChanged(fn){listeners.push(fn);fn(current);}};
 window.firebase={auth:()=>auth};
 window.calls=[];window.logout=()=>{current=null;listeners.forEach(fn=>fn(null));};
 window.setItems=rows=>items=rows;
 window.open=()=>({opener:null,location:{replace:url=>{window.launched=url;}},close:()=>{window.popupClosed=true;}});
 const response=b=>new Response(JSON.stringify({ok:true,...b}),{status:200});
 window.fetch=async(url,opt={})=>{
  if(opt.method!=='POST')return response({enabled});
  const body=JSON.parse(opt.body);window.calls.push(body);
  const {action,key}=body;const r=items.find(x=>x.key===key);
  if(action==='list')return response({canManage:true,canArrange:site!=='dx',items,preferences});
  if(action==='publish')items.push({key:'dx:global:'+body.localId+':'+body.targetSite,app:{localId:body.localId,name:'Example App',url:'https://clc-dx04.pages.dev/example/'},publication:{targetSite:body.targetSite,status:'pending'},revision:1,stale:false});
  if(action==='accept'||action==='revoke'){r.publication.status=action==='accept'?'active':'revoked';r.revision++;if(action==='revoke')preferences.selections=preferences.selections.filter(s=>s.key!==key);}
  if(action==='preferences')preferences={revision:preferences.revision+1,selections:body.selections};
  return response({});
 };
}
const record=(id,status='active',revision=2)=>({key:'dx:global:'+id+':lf',app:{localId:id,name:id,url:'https://clc-dx04.pages.dev/'+id+'/'},publication:{targetSite:'lf',status},revision,stale:false});
async function setup(browser,site,enabled=true){
 const p=await browser.newPage();p.on('dialog',d=>d.accept());
 const html=site==='dx'?'<section><div id="dxCabinetList">Original cabinet</div></section>':site==='lf'?'<section><div id="lfApps">Original desktop</div></section><section><div id="lfAll">Original cabinet</div></section>':'<section><nav id="homeApps">Original team grid</nav></section>';
 await p.setContent('<html><head></head><body>'+html+'<script>('+mock.toString()+')('+JSON.stringify(site)+','+JSON.stringify(enabled)+')</script><script data-platform-site="'+site+'">'+script+'</script></body></html>');
 return p;
}
(async()=>{
 const b=await chromium.launch();
 try{
  let p=await setup(b,'dx',false);await p.waitForFunction(()=>!!window.clcPlatformUI);assert.equal(await p.locator('.clc-platform-dialog').count(),0);await p.close();
  p=await setup(b,'dx');await p.getByRole('button',{name:'跨站 App 管理',exact:true}).waitFor();
  assert.equal(await p.evaluate(()=>window.clcPlatformUI.canPublish({id:'a',url:'/a/'})),true);
  assert.equal(await p.evaluate(()=>window.clcPlatformUI.canPublish({id:'a',url:'/a/',menu:[{}]})),false);
  await p.evaluate(()=>window.clcPlatformUI.openForApp({id:'a',name:'Example App',url:'/a/'}));
  await p.getByRole('button',{name:'發布至 Lin Family',exact:true}).click();await p.getByText('Example App · Lin Family · 待核准',{exact:true}).waitFor();
  assert.equal(await p.evaluate(()=>window.calls.find(x=>x.action==='publish').targetSite),'lf');
  await p.getByRole('button',{name:'撤回',exact:true}).click();await p.getByText('Example App · Lin Family · 已撤回',{exact:true}).waitFor();
  assert.equal(await p.locator('#dxCabinetList').textContent(),'Original cabinet');await p.close();
  p=await setup(b,'lf');await p.getByRole('button',{name:'授權 App',exact:true}).waitFor();
  await p.evaluate(rows=>window.setItems(rows),[record('A','pending',1),record('B')]);
  await p.getByRole('button',{name:'授權 App',exact:true}).click();await p.getByRole('button',{name:'核准',exact:true}).click();
  const row=name=>p.locator('.clc-platform-row').filter({has:p.getByText(name+' · 已發布',{exact:true})});
  await row('A').getByRole('button',{name:'加入主畫面',exact:true}).click();
  await row('A').getByRole('button',{name:'從主畫面移除',exact:true}).waitFor();
  await row('B').getByRole('button',{name:'加入主畫面',exact:true}).click();
  await row('B').getByRole('button',{name:'從主畫面移除',exact:true}).waitFor();
  await row('B').getByRole('button',{name:'↑',exact:true}).click();
  await p.waitForFunction(()=>[...document.querySelectorAll('.clc-platform-shortcuts button')].map(x=>x.textContent).join(',')==='B,A');
  assert.equal(await p.locator('#lfApps').textContent(),'Original desktop');
  await row('A').getByRole('button',{name:'從主畫面移除',exact:true}).click();
  await p.waitForFunction(()=>[...document.querySelectorAll('.clc-platform-shortcuts button')].map(x=>x.textContent).join(',')==='B');
  await p.evaluate(()=>window.setItems([]));await p.getByRole('button',{name:'關閉',exact:true}).click();
  await p.locator('.clc-platform-shortcuts button').click();await p.waitForFunction(()=>window.popupClosed===true);
  assert.equal(await p.evaluate(()=>window.launched),undefined);
  await p.evaluate(()=>window.logout());await p.getByRole('button',{name:'授權 App',exact:true}).waitFor({state:'hidden'});assert.equal(await p.locator('dialog[open]').count(),0);await p.close();
  for(const site of ['ya','sr']){p=await setup(b,site);await p.getByRole('button',{name:'授權 App',exact:true}).waitFor();assert.equal(await p.locator('#homeApps').textContent(),'Original team grid');await p.close();}
  console.log('PASS disabled gate, DX publication, LF approval, opt-in/order, stale launch, logout, YA/SR mount');
 }finally{await b.close();}
})().catch(err=>{console.error(err);process.exitCode=1;});
