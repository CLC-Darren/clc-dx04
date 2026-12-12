// Real Chromium station-card regression using the existing isolated fixture routes.
const {chromium,devices,setup}=require('../../tests/assist/h');
const assert=require('node:assert/strict');
(async()=>{
 const browser=await chromium.launch();
 try{
  for(const mobile of [false,true]){
   const ctx=await browser.newContext(mobile?devices['iPhone 13']:{viewport:{width:1200,height:800}});
   await setup(ctx);
   const page=await ctx.newPage();
   await page.addInitScript(()=>{
    if(!/^\/(sr|ya)\//.test(location.pathname))return;
    window.CLCVault={entry:'sr'};
    window.auth={currentUser:{email:'snapshot@example.test',emailVerified:true}};
   });
   const base='https://clc-dx04.pages.dev';
   await page.goto(base+'/sr/');
   assert.equal(await page.evaluate(()=>CLCSiteEnter.card(2)),null);
   await page.evaluate(()=>localStorage.setItem('clc_card_sr',JSON.stringify([{w:innerWidth,h:innerHeight,at:Date.now(),revision:'old',owner:'sr:snapshot@example.test',bg:'#112233',img:'data:image/gif;base64,R0lGODlhAQABAIAAAAUEBAAAACwAAAAAAQABAAACAkQBADs='}])));
   await page.reload();
   assert.equal(await page.evaluate(()=>CLCSiteEnter.card(2)),null);
   await page.addScriptTag({url:base+'/clc-site-snap.js'});
   const result=await page.evaluate(async()=>{
    CLCSiteSnap.save(2);
    const local=CLCSiteEnter.card(2);
    // Compare identical geometry: different glyph metrics may otherwise change the public layout.
    const heading=document.querySelector('h1');Object.assign(heading.style,{height:'48px',lineHeight:'48px',width:'100%',overflow:'hidden',margin:'0'});
    const p1=CLCSiteSnap.paint(true,true);
    heading.textContent='SECRET fixture text';
    const p2=CLCSiteSnap.paint(true,true);
    const key='clc_card_up_2_'+(innerWidth<768?'phone':'desktop')+'_'+CLCSiteEnter.revision;
    window.isSuperuser=true;
    localStorage.setItem('clc_sso_google',JSON.stringify({t:'fixture-only',exp:Date.now()+3600000}));
    const orig=window.fetch;
    let ok=false,calls=0,sent=null;
    window.fetch=async(u,o)=>{if(String(u).includes('/api/site-card')){calls++;sent=JSON.parse(o.body);return {ok}}return orig(u,o)};
    CLCSiteSnap.save(2);await new Promise(r=>setTimeout(r,0));
    const failedMark=localStorage.getItem(key);
    ok=true;CLCSiteSnap.save(2);await new Promise(r=>setTimeout(r,0));
    const successMark=localStorage.getItem(key);
    window.fetch=orig;localStorage.removeItem('clc_sso_google');
    return {local:!!local&&local.img.startsWith('data:image/jpeg'),fresh:CLCSiteEnter.status(2).valid,publicTextIndependent:p1.img===p2.img,failedMark,successMark,calls,version:sent?.revision===CLCSiteEnter.revision,publicDiffers:sent?.img!==CLCSiteEnter.card(2)?.img};
   });
   assert.equal(result.local,true);assert.equal(result.fresh,true);assert.equal(result.publicTextIndependent,true,'fixed-geometry public card must not render changed text');assert.equal(result.failedMark,null);assert.ok(result.successMark);assert.equal(result.calls,2);assert.equal(result.version,true);assert.equal(result.publicDiffers,true);
   await page.reload({waitUntil:'commit'});
   await page.waitForSelector('#clc-site-enter',{state:'attached',timeout:4000});
   assert.equal(await page.evaluate(()=>document.querySelector('#clc-site-enter').style.backgroundImage.includes('data:image/jpeg')),true);
   await page.waitForSelector('#clc-site-enter',{state:'detached',timeout:8000});
   await page.evaluate(()=>{CLCSiteEnter.clearCards();});
   await page.goto(base+'/ya/index.html',{waitUntil:'commit'});
   await page.waitForSelector('#clc-site-enter',{state:'attached',timeout:4000});
   assert.equal(await page.evaluate(()=>document.querySelector('#clc-site-enter').style.backgroundImage.includes('data:image/gif')),true);
   await page.waitForSelector('#clc-site-enter',{state:'detached',timeout:8000});
   await ctx.close();console.log('PASS '+(mobile?'mobile':'desktop')+' snapshot lifecycle, canvas and upload retry');
  }
 }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
