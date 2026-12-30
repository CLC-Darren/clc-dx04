const {chromium,devices}=require('playwright'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),http=require('node:http');
const root=path.resolve(__dirname,'../..'),read=f=>fs.readFileSync(path.join(root,f),'utf8');
const css=read('sites/index.html').match(/<style>[\s\S]*?<\/style>/)[0];
const scripts={'/shared/site-switch/site-switch.v1.js':read('shared/site-switch/site-switch.v1.js'),'/sites/track.js':read('sites/track.js')};
const shell='<!DOCTYPE html><html><meta name="viewport" content="width=device-width,initial-scale=1">'+css+
 '<script>window.CLCVault={entry:"dx",entrySession:()=>true};window.CLCPath={v:p=>p,r:p=>p};</script>'+
 '<body><div id="clcTrack"></div><div id="ptr"></div><script src="/shared/site-switch/site-switch.v1.js"></script><script src="/sites/track.js"></script></body></html>';
const station='<!DOCTYPE html><html><body><header id="clc-header" style="height:40px"><span>Test station</span></header><input id="state" value="original"><script>window.clcSiteRoleState="superuser";window.clcAuthState="signed-in";window.isSuperuser=true;window.auth={currentUser:{emailVerified:true,email:"fixture@example.invalid"}};window.clcSiteSSOState="settled";</script></body></html>';
let counts={};const server=http.createServer((req,res)=>{const url=new URL(req.url,'http://localhost'),u=url.pathname;if(scripts[u]){res.setHeader('Content-Type','application/javascript');return res.end(scripts[u]);}res.setHeader('Content-Type','text/html');if(u==='/sites/')return res.end(shell);if(['/','/ya/','/sr/'].includes(u)){counts[u]=(counts[u]||0)+1;return res.end(station);}res.statusCode=404;res.end('not found');});
(async()=>{await new Promise(r=>server.listen(0,'127.0.0.1',r));const url='http://127.0.0.1:'+server.address().port+'/sites/';
 const browser=await chromium.launch({headless:true});try{
 for(const mode of ['desktop','mobile']){
  counts={};const context=await browser.newContext(mode==='mobile'?devices['Pixel 7']:{viewport:{width:1200,height:800}}),page=await context.newPage();
  const errors=[];page.on('pageerror',e=>errors.push(e.message));await page.goto(url);
  await page.waitForFunction(()=>window.CLCTrack?.status().enabled&&document.querySelectorAll('.slot.ready iframe').length===3,{},{timeout:15000});
  assert.deepEqual(counts,{'/':1,'/ya/':1,'/sr/':1});
  await page.evaluate(()=>{window.framesBefore=['dx','ya','sr'].map(k=>CLCTrack.frame(k));window.windowsBefore=framesBefore.map(f=>f.contentWindow);framesBefore.forEach((f,i)=>f.contentDocument.querySelector('#state').value='saved '+i);});
  const next=()=>page.evaluate(()=>['dx','ya','sr'][(['dx','ya','sr'].indexOf(CLCTrack.current())+1)%3]);
  async function waitStation(target){await page.waitForFunction(k=>CLCTrack.current()===k&&CLCTrack.status().enabled,target,{timeout:7000});}
  if(mode==='desktop'){
    const target=await next();await page.mouse.move(1190,400);await page.waitForFunction(()=>document.querySelector('.site-switch-edge[data-side=right]').tabIndex===0);
    await page.locator('.site-switch-edge[data-side=right]').click();await waitStation(target);
    const prev=await page.evaluate(()=>['dx','ya','sr'][(['dx','ya','sr'].indexOf(CLCTrack.current())+2)%3]);
    await page.keyboard.press('ArrowLeft');await waitStation(prev);
  }
  for(let i=0;i<30;i++){const target=await next();await page.evaluate(()=>{const t=document.querySelector('#clcTrack');t.scrollTo({left:2*t.clientWidth,behavior:'instant'});});await waitStation(target);}
  assert.deepEqual(counts,{'/':1,'/ya/':1,'/sr/':1},'no warm document load');
  assert.equal(await page.evaluate(()=>['dx','ya','sr'].every((k,i)=>CLCTrack.frame(k)===framesBefore[i]&&framesBefore[i].contentWindow===windowsBefore[i]&&framesBefore[i].contentDocument.querySelector('#state').value==='saved '+i)),true);
  assert.deepEqual(errors,[]);console.log('PASS '+mode+': real track, warm document requests = 0; live form state preserved');await context.close();
 }
 }finally{await browser.close();server.close();}
})().catch(e=>{console.error(e);server.close();process.exitCode=1;});
