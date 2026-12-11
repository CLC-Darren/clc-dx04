const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs'),vm=require('node:vm'),path=require('node:path');
const source=fs.readFileSync(path.join(__dirname,'../../shared/header/site-header.v1.js'),'utf8');
const pick=(a,b)=>source.slice(source.indexOf(a),source.indexOf(b,source.indexOf(a)));
const setup=pick('// The authorized LF mount', '// 將使用者輸入');
const behavior=pick('let clcLogoClickTimer', 'function toggleAdminDropdown');
function fixture(url, role, mount='/dx'){
 const location=new URL(url);
 const window={location,isSuperuser:role,CLCPath:{mount}};
 const listeners={},classes=new Set(['hidden']), admin={classList:{add(){}}};
 const menu={classList:{contains:k=>classes.has(k),remove:k=>classes.delete(k),toggle:k=>{if(classes.has(k))classes.delete(k);else classes.add(k);return classes.has(k)}}};
 const document={addEventListener:(key,fn)=>listeners[key]=fn,getElementById:id=>id==='siteSwitcher'?menu:id==='adminDropdown'?admin:null};
 let callback;vm.runInNewContext(setup+behavior,{window,document,location,setTimeout:f=>{callback=f;return 1},clearTimeout:()=>{callback=null}});
 const link={getAttribute:()=>'/home'}, target={closest:s=>s==='#clcLogoLink'?link:null};
 const event=(target2=target)=>({target:target2,currentTarget:link,clientX:5,clientY:5,pointerType:'touch',preventDefault(){this.prevented=true},stopImmediatePropagation(){}});
 return {window,event,listeners,opened:()=>!classes.has('hidden'), fire:()=>callback?.()};
}
test('original DX and LF-mounted YA and SR Logo context menus preserve navigation scope',()=>{
 for(const [u,scope,mount] of [
 ['https://clc-dx04.pages.dev/ya/','https://clc-dx04.pages.dev/',''],
 ['https://linfamily.pages.dev/dx/ya/','/dx/','/dx'],
 ['https://integration-offline-release.linfamily.pages.dev/dx/sr/','/dx/','/dx']]){
  const f=fixture(u,true,mount),e=f.event();f.listeners.contextmenu(e);
  assert.equal(f.opened(),true,u);assert.equal(e.prevented,true,u);
  assert.ok(f.window.CLC_SITES.every(s=>s.url.startsWith(scope)));
 }
});
test('standalone sites, non-DX paths, lookalike hosts and non-Superusers do not gain switcher',()=>{
 for(const [u,role,mount] of [
 ['https://clc-ya-portal.pages.dev/',true,''],['https://clc-sr-portal.pages.dev/',true,''],
 ['https://linfamily.pages.dev/ya/',true,'/dx'],['https://linfamily.pages.dev/dx-x/ya/',true,'/dx'],
 ['https://linfamily.pages.dev.evil.invalid/dx/ya/',true,'/dx'],
 ['https://integration-offline-release.linfamily.pages.dev/dx/sr/',false,'/dx'],
 ['https://linfamily.pages.dev/dx/ya/',true,'']]){
  const f=fixture(u,role,mount),e=f.event();f.listeners.contextmenu(e);
  assert.equal(f.opened(),false,u);assert.notEqual(e.prevented,true,u);
 }
});
test('LF-mounted Superuser keeps Logo long press; ordinary header right-click is untouched',()=>{
 const f=fixture('https://linfamily.pages.dev/dx/ya/',true);
 const e=f.event({closest:()=>null});f.listeners.contextmenu(e);
 assert.equal(f.opened(),false);assert.notEqual(e.prevented,true);
 f.listeners.pointerdown(f.event());f.fire();assert.equal(f.opened(),true);
});
