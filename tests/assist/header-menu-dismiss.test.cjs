// Standalone DOM fixture; no live Firebase, credentials, or network.
const { chromium, devices } = require('playwright');
const fs = require('node:fs'), path = require('node:path'), assert = require('node:assert/strict');
const src = fs.readFileSync(path.join(__dirname, '../../shared/header/menu-dismiss.v1.js'), 'utf8');
const child = '<button id="child" onclick="window.hits=(window.hits||0)+1" onpointerdown="event.stopPropagation()">Child</button><div id="blank" style="height:40px">Blank</div>';
const html = '<!doctype html><style>.hidden{display:none} #adminDropdown{position:absolute;top:50px;left:0;z-index:10} body{padding-bottom:80px} iframe{width:250px;height:100px} button{padding:8px}</style>'
  + '<button id="adminLoginBtn" onclick="if(!document.getElementById(\'adminDropdown\').classList.toggle(\'hidden\'))this.focus({preventScroll:true})">Crown</button>'
  + '<div id="adminDropdown" class="hidden"><button id="inside" onclick="window.hits=(window.hits||0)+1">Inside</button></div>'
  + '<button id="outside" onclick="window.hits=(window.hits||0)+1" onpointerdown="event.stopPropagation()">Outside</button>'
  + '<iframe id="same"></iframe><iframe id="other" sandbox="allow-scripts"></iframe><script>' + src + '</script>';
(async () => {
  const b = await chromium.launch();
  try {
    for (const mobile of [false, true]) {
      const ctx = await b.newContext(mobile ? devices['iPhone 13'] : {});
      try {
        const p = await ctx.newPage(); await p.setContent(html);
        for (const id of ['same', 'other']) await p.locator('#' + id).evaluate((e, v) => e.srcdoc = v, child);
        const menu = p.locator('#adminDropdown'), crown = p.locator('#adminLoginBtn');
        const tap = l => mobile ? l.tap() : l.click();
        const show = async () => { await tap(crown); assert(await menu.isVisible()); };
        const closed = () => menu.waitFor({ state: 'hidden', timeout: 2000 });
        await show(); await tap(p.locator('#inside')); assert(await menu.isVisible()); await tap(crown); await closed();
        await show(); await tap(p.locator('#outside')); await closed(); assert.equal(await p.evaluate(() => window.hits), 2);
        for (const id of ['same', 'other']) for (const target of ['#child', '#blank']) {
          await show(); await tap(p.frameLocator('#' + id).locator(target)); await closed();
          if (target === '#child') assert.equal(await p.frameLocator('#' + id).locator('body').evaluate(e => e.ownerDocument.defaultView.hits), 1);
        }
        await p.evaluate(v => { const f = document.createElement('iframe'); f.id='late'; f.srcdoc=v; document.body.append(f); }, child);
        await show(); await tap(p.frameLocator('#late').locator('#child')); await closed();
        await show(); await p.keyboard.press('Escape'); await closed();
        console.log('PASS', mobile ? 'mobile' : 'desktop', '8 cases');
      } finally { await ctx.close(); }
    }
  } finally { await b.close(); }
})().catch(e => { console.error(e); process.exitCode=1; });
