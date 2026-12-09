/* LF/DX home scroll-chaining regression. No Firebase, no live-site dependency. */
const { chromium } = require('playwright');
const assert = require('node:assert/strict');
const path = require('node:path');
const engine = path.resolve(__dirname, '../scroll-chain.v1.js');
(async () => {
  const browser = await chromium.launch();
  let count = 0;
  const check = (name, ok) => { assert.ok(ok, name); console.log('PASS ' + name); count++; };
  try {
    for (const id of ['lfApps', 'lfFamilyDesk', 'dxDesk', 'dxUtility']) {
      const lf = id.startsWith('lf');
      const page = await browser.newPage({ viewport: { width: 900, height: 700 } });
      const errors = []; page.on('pageerror', e => errors.push(e.message));
      await page.setContent('<style>html,body{margin:0;' + (lf ? 'height:100%;overflow:hidden' : '') +
        '}#outer{' + (lf ? 'height:600px;overflow:auto;overscroll-behavior:contain' : '') +
        '}.pad{height:300px}.tail{height:1600px}.card{width:380px;height:230px;overflow:hidden}.todo-scroll{height:200px;overflow:auto;overscroll-behavior-y:contain}.content{height:1000px}.nested{height:100px;overflow:auto}textarea{height:40px;width:200px}</style>' +
        '<section id="outer"><div class="pad"></div><div id="' + id + '"><div class="card"><div class="todo-scroll" id="inner"><div class="content" id="target">test<textarea id="input">test</textarea><div class="nested" id="nested"><div style="height:400px" id="nesttarget">nested</div></div></div></div></div></div><div class="tail"></div></section>');
      await page.addScriptTag({path:engine});
      await page.evaluate(lf => { window.o=lf?document.querySelector('#outer'):document.scrollingElement; window.i=document.querySelector('#inner');window.n=document.querySelector('#nested'); },lf);
      const reset = async (inner,outer=180) => { await page.evaluate(([a,b])=>{o.scrollTop=b;i.scrollTop=a},[inner,outer]); await page.waitForTimeout(60); };
      const state = () => page.evaluate(()=>[i.scrollTop,o.scrollTop,n.scrollTop]);
      const wheel = async dy => { const box=await page.locator('#inner').boundingBox();await page.mouse.move(box.x+350,box.y+100);await page.mouse.wheel(0,dy);await page.waitForTimeout(180); };
      const event = (target='#target',opts={}) => page.evaluate(([s,k])=>{const e=new WheelEvent('wheel',{bubbles:true,cancelable:true,deltaY:60,...k});document.querySelector(s).dispatchEvent(e);return e.defaultPrevented;},[target,opts]);
      await reset(200); await wheel(70); let s=await state();check(id+' native middle',s[0]>200 && s[1]===180);
      await reset(800); await wheel(80); s=await state();check(id+' down boundary',s[1]>180 && s[0]===800);
      await reset(0); await wheel(-80); s=await state();check(id+' up boundary',s[1]<180 && s[0]===0);
      await reset(800);check(id+' synthetic handoff',await event() && (await state())[1]===240);
      await reset(800);check(id+' zoom excluded',!(await event('#target',{ctrlKey:true})) && (await state())[1]===180);
      check(id+' horizontal excluded',!(await event('#target',{deltaX:100})) && (await state())[1]===180);
      check(id+' text excluded',!(await event('#input')) && (await state())[1]===180);
      check(id+' mouse drag excluded',!(await event('#target',{buttons:1})) && (await state())[1]===180);
      await page.evaluate(()=>document.querySelector('.card').classList.add('ui-draggable-dragging'));
      check(id+' active drag excluded',!(await event()) && (await state())[1]===180);
      await page.evaluate(()=>document.querySelector('.card').classList.remove('ui-draggable-dragging'));
      await reset(800);await page.evaluate(()=>{n.scrollTop=300});check(id+' nested boundary',await event('#nesttarget') && (await state())[1]===240);
      await reset(0);await page.evaluate(()=>{n.scrollTop=300});const nested=await event('#nesttarget');s=await state();check(id+' nested nearest ancestor',nested && s[0]===60 && s[1]===180);
      check(id+' CSS override',await page.evaluate(()=>getComputedStyle(i).overscrollBehaviorY)==='auto');
      check(id+' no script errors',errors.length===0);
      await page.close();
    }
    console.log(count+' checks passed');
  } finally { await browser.close(); }
})().catch(e=>{ console.error(e);process.exitCode=1; });
