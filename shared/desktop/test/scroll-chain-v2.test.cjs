/* Browser regression for v2. Run: npm i --no-save playwright && npx playwright install chromium && node scroll-chain.test.cjs */
const { chromium } = require('playwright');
const assert = require('node:assert/strict');
const path = require('node:path');
(async () => {
  const browser = await chromium.launch();
  let count = 0;
  const check = (label, ok) => { assert.ok(ok, label); count++; console.log('PASS ' + label); };
  try {
    for (const id of ['lfApps', 'lfFamilyDesk', 'dxDesk', 'dxUtility']) {
      const lf = id.startsWith('lf');
      const page = await browser.newPage({viewport:{width:390,height:700},hasTouch:true,isMobile:true});
      const errors = []; page.on('pageerror', e => errors.push(e.message));
      await page.setContent('<meta name="viewport" content="width=device-width,initial-scale=1"><style>html,body{margin:0;' +
        (lf?'height:100%;overflow:hidden':'')+'}#outer{'+(lf?'height:600px;overflow:auto;overscroll-behavior:contain':'')+
        '}.pad{height:300px}.tail{height:1600px}.card{height:230px;overflow:hidden}.todo-scroll{height:200px;overflow:auto;overscroll-behavior-y:contain}.content{height:1000px}.todo-row{touch-action:pan-y}</style>'+
        '<section id="outer"><div class="pad"></div><div id="'+id+'"><div class="card"><div class="todo-scroll" id="inner"><div class="content todo-row" id="target"><textarea id="input">text</textarea></div></div></div></div><div class="tail"></div></section>');
      await page.addScriptTag({path:path.resolve(__dirname,'../scroll-chain.v2.js')});
      await page.evaluate(id=>ClcScrollChain.install({roots:'#'+id}),id);
      await page.evaluate(lf=>{window.o=lf?document.querySelector('#outer'):document.scrollingElement;window.i=document.querySelector('#inner')},lf);
      const cdp = await page.context().newCDPSession(page);
      const reset=async(inner,outer=180)=>{await page.evaluate(([a,b])=>{o.scrollTop=b;i.scrollTop=a},[inner,outer]);await page.waitForTimeout(60)};
      const state=()=>page.evaluate(()=>[i.scrollTop,o.scrollTop]);
      const equal=async(expected)=>{const s=await state();return s.every((v,j)=>Math.abs(v-expected[j])<=2)};
      const swipe=async(dy,dx=0)=>{
        const box=await page.locator('#inner').boundingBox(), x=box.x+250,y=box.y+100;
        await cdp.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{x,y}]});
        for(let k=1;k<=6;k++)await cdp.send('Input.dispatchTouchEvent',{type:'touchMove',touchPoints:[{x:x+dx*k/6,y:y+dy*k/6}]});
        await cdp.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});await page.waitForTimeout(120);
      };
      for(const [label,inner,dy,expected] of [['middle',200,-90,[290,180]],['cross bottom',770,-90,[800,240]],['bottom',800,-90,[800,270]],['cross top',30,90,[0,120]],['top',0,90,[0,90]]]){
        await reset(inner);await swipe(dy);check(id+' touch '+label,await equal(expected));
      }
      await reset(200);await swipe(0,70);check(id+' horizontal',await equal([200,180]));
      const wheel=async(target='#target',opts={})=>page.evaluate(([s,k])=>{const e=new WheelEvent('wheel',{bubbles:true,cancelable:true,deltaY:60,...k});document.querySelector(s).dispatchEvent(e);return e.defaultPrevented},[target,opts]);
      await reset(780);check(id+' wheel remainder',await wheel() && await equal([800,220]));
      await reset(800);check(id+' zoom excluded',!(await wheel('#target',{ctrlKey:true})) && await equal([800,180]));
      check(id+' input excluded',!(await wheel('#input')) && await equal([800,180]));
      await page.evaluate(()=>document.querySelector('.card').classList.add('ui-draggable-dragging'));
      check(id+' active drag excluded',!(await wheel()) && await equal([800,180]));
      await page.evaluate(()=>document.querySelector('.card').classList.remove('ui-draggable-dragging'));
      await page.evaluate(()=>i.firstElementChild.style.height='30px');await reset(0);await swipe(-90);
      check(id+' empty',await equal([0,270]));
      check(id+' no errors',errors.length===0);
      await page.close();
    }
    console.log(count+' checks passed');
  } finally { await browser.close(); }
})().catch(e=>{console.error(e);process.exitCode=1});
