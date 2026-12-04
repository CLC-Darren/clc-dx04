/* Offline browser checks using production CSS and clock markup.
 * No Firebase, auth, remote weather, or account data. LF source may be supplied
 * as LF_INDEX; by default its checks are performed in the LF repository workflow.
 */
const fs = require('node:fs');
const path = require('node:path');
const assert = require('node:assert/strict');
const { chromium } = require('playwright');
const root = path.resolve(__dirname, '../../..');
const read = f => fs.readFileSync(path.join(root,f),'utf8');
const dx = read('index.html');
const lf = process.env.LF_INDEX ? fs.readFileSync(process.env.LF_INDEX,'utf8') : null;
const styles = html => [...html.matchAll(/<style\b[^>]*>([\s\S]*?)<\/style>/gi)].map(m=>m[1]).join('\n');
const tokens = read('shared/desktop/desktop-tokens.v1.css');
const cardCss = read('shared/desktop/desk-cards.v1.css');
const toolbar = read('shared/toolbar/toolbar.v1.css');
const clockSource = read('shared/desktop/desk-cards.v1.js');
const clockExpression = clockSource.match(/const CLOCK_HTML = ([\s\S]*?);\s*\n\s*\/\//);
assert(clockExpression, 'clock markup exists');
const clock = Function('return '+clockExpression[1])();
const fixtures = {
 dx: '<main id="dx-main"><div class="dx-top"><div id="dx-swipe-zone"><p id="dx-date"><span class="desk-brand">CLC Control Panel</span><time>12/4(五) 12:13:00</time></p><h1 id="dx-greeting">A deliberately very long greeting to exercise narrow locked viewports</h1></div><div id="dxToolbar" class="clc-tb"><div class="clc-tb-tabs"><button>Home</button><button>Utilities</button><button>Apps</button></div></div></div><div id="dxCabinetList"><div class="dx-cab-row"><a class="dx-app"><span class="app-tile"></span><span class="dx-name">A deliberately long app name</span></a><button>已在主畫面</button></div></div><div id="dxDesk" class="dk-root"><div class="grid-stack-item" gs-w="5" gs-h="2" style="width:460px;height:222px"><div class="dkc dkc-clock">'+clock+'</div></div></div></main>',
 lf: '<div class="lf-top"><div><p class="lf-date"><span class="desk-brand">Lin Family APP</span><time>12/4(五) 12:13:00</time></p><h1 class="lf-title" id="lfGreeting">A deliberately very long greeting to exercise narrow locked viewports</h1></div><div class="lf-tabbar clc-tb"><div class="clc-tb-tabs"><button>Home</button><button>Family</button><button>Apps</button></div></div><div class="lf-right"><button>🔒</button></div></div><main><div class="lf-all-row"><a><span class="lf-icon"></span><span>A deliberately long app name</span></a><button>已加入</button></div></main>'
};
async function run() {
 const browser = await chromium.launch();
 try {
  for(const [site,html] of [['dx',dx],['lf',lf]]) {
   if(!html) continue;
   const page = await browser.newPage();
   for(const theme of ['','dark']) for(const width of [390,700,1060,1536]) for(const useTokens of [true,false]) {
    await page.setViewportSize({width,height:900});
    await page.setContent('<!doctype html><html class="'+theme+'"><head><style>*,*::before,*::after{box-sizing:border-box}body{margin:0;font:16px Arial}p{margin:0}button{font:inherit}main{width:100%}'+toolbar+cardCss+(useTokens?tokens:'')+styles(html)+'</style></head><body>'+fixtures[site]+'</body></html>');
    const v=await page.evaluate(site=>{
     const q=s=>document.querySelector(s), c=s=>getComputedStyle(q(s)), r=s=>q(s).getBoundingClientRect();
     const heading=site==='dx'?'#dx-greeting':'.lf-title', date=site==='dx'?'#dx-date':'.lf-date', icon=site==='dx'?'#dxCabinetList .app-tile':'.lf-all-row .lf-icon';
     // Force the existing minimum font size, mimicking the long-text fit result.
     q(heading).style.setProperty(site==='dx'?'--dx-greeting-size':'--lf-greeting-size','24px');
     const result={font:parseFloat(c(heading).fontSize),nowrap:c(heading).whiteSpace,ellipsis:c(heading).textOverflow,date:parseFloat(c(date).fontSize),gap:parseFloat(c(date).gap),icon:[r(icon).width,r(icon).height]};
     if(site==='dx'){
      const f=name=>'[data-widget-field="'+name+'"]';
      q(f('clockTime')).textContent='12:34';q(f('clockSec')).textContent=':56';q(f('clockDate')).textContent='12月4日 星期五';q(f('wxTemp')).textContent='22°';q(f('wxDesc')).textContent='陰';q(f('wxMeta')).textContent='板橋 高24° 低18° 降雨20% · 濕度70%';
      result.weather=c(f('wxMeta')).display;result.clockDate=c(f('clockDate')).display;result.shell=c('.dkc-clock').getPropertyValue('--clock-shell').trim().length>0;
     }
     return result;
    },site);
    const label=site+' '+theme+' '+width+' tokens='+useTokens;
    assert.equal(v.font,24,label+' minimum font');assert.equal(v.nowrap,'nowrap',label);assert.equal(v.ellipsis,'ellipsis',label);assert.equal(v.date,13,label);assert.equal(v.gap,10,label);
    assert(Math.abs(v.icon[0]-40)<1 && Math.abs(v.icon[1]-40)<1,label+' cabinet icon '+JSON.stringify(v.icon));
    if(site==='dx'){assert.notEqual(v.weather,'none',label+' full weather');assert.notEqual(v.clockDate,'none',label+' clock date');assert(v.shell,label+' approved shell');}
    console.log('PASS '+label);
   }
   await page.close();
  }
 } finally {await browser.close();}
}
run().catch(e=>{console.error(e);process.exitCode=1;});
