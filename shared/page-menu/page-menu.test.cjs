const test=require('node:test'),assert=require('node:assert/strict'),{icons,bind}=require('./page-menu.v1.js');
test('disclosure outside capture, inside click, Escape, shell hide and cleanup',()=>{
  const listener={},winL={},focused=[];
  const doc={addEventListener(t,f,c){listener[t]=[f,c]},removeEventListener(t){delete listener[t]},defaultView:{addEventListener(t,f){winL[t]=f},removeEventListener(t){delete winL[t]},setTimeout:f=>f()}};
  const icon={dataset:{menuIcon:'admin'},setAttribute(){}};
  const button={ownerDocument:doc,contains:t=>t==='gear',setAttribute(k,v){this[k]=v},focus(){focused.push(true)}};
  const menu={hidden:false,contains:t=>t==='item',querySelectorAll:()=>[icon]};
  const controller=bind(button,menu);assert(menu.hidden);assert.equal(icon.textContent,icons.admin);
  controller.toggle();assert(!menu.hidden);assert.equal(listener.pointerdown[1],true);
  listener.pointerdown[0]({target:'item'});assert(!menu.hidden);
  listener.pointerdown[0]({target:'gear'});assert(!menu.hidden);
  listener.pointerdown[0]({target:'background'});assert(menu.hidden);assert.equal(button['aria-expanded'],'false');
  controller.toggle();listener.click[0]({target:'background'});assert(menu.hidden);
  controller.toggle();listener.keydown[0]({key:'Escape'});assert(menu.hidden);assert.equal(focused.length,1);
  controller.toggle();winL['clc-shell-visibility']({detail:{visible:false}});assert(menu.hidden);
  controller.toggle();doc.activeElement={tagName:'IFRAME'};winL.blur();assert(menu.hidden);
  controller.destroy();assert.deepEqual(Object.keys(listener),[]);assert.deepEqual(Object.keys(winL),[]);
});
test('shared action icons match existing YA/SR semantics',()=>{assert.equal(icons.contacts,'📖');assert.equal(icons.admin,'📋');assert.equal(icons.logout,'🚪');assert.equal(icons.viewer,'🔐');assert.equal(icons.dark,'🌙');assert.equal(icons.light,'☀️');});
