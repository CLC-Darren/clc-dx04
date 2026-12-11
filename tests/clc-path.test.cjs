const test=require('node:test'),assert=require('node:assert/strict'),fs=require('fs'),vm=require('vm');
function load(host){const src=fs.readFileSync(require('path').join(__dirname,'../shared/auth/vault.v1.js'),'utf8');const m=src.match(/if \(!window\.CLCPath\) \{[\s\S]*?\n  \}\n/)[0];const w={};vm.runInNewContext(m,{window:w,location:{hostname:host}});return w.CLCPath;}
test('identity off LF',()=>{for(const h of['clc-dx04.pages.dev','x.clc-dx04.pages.dev','clc-ya-portal.pages.dev']){const P=load(h);assert.equal(P.mount,'');for(const p of['/','/lf/','/ya/x','/?welcome=1'])assert.equal(P.v(p),p),assert.equal(P.r(p),p);}});
test('LF mount mapping',()=>{const P=load('linfamily.pages.dev');assert.equal(P.mount,'/dx');
 const m=[['/dx/','/'],['/dx','/'],['/dx/ya/','/ya/'],['/dx/sr/a.html','/sr/a.html'],['/dx/sites/','/sites/'],['/','/lf/'],['/QT/','/lf/QT/'],['/open.html','/lf/open.html']];
 for(const[real,virt] of m)assert.equal(P.v(real),virt,real);
 const r=[['/','/dx/'],['/?welcome=1','/dx/?welcome=1'],['/ya/','/dx/ya/'],['/sites/','/dx/sites/'],['/lf/','/'],['/lf','/'],['/lf?x=1','/?x=1'],['/lf/QT/','/QT/'],['/lfx','/dx/lfx'],['//evil.com','//evil.com'],['https://a.b/','https://a.b/']];
 for(const[virt,real] of r)assert.equal(P.r(virt),real,virt);
 for(const p of['/dx/','/dx/ya/x','/','/QT/'])assert.equal(P.r(P.v(p)),p,'roundtrip '+p);});
test('preview host mounts',()=>assert.equal(load('feature-x.linfamily.pages.dev').mount,'/dx'));
test('lookalike host does not mount',()=>assert.equal(load('linfamily.pages.dev.evil.com').mount,''));
test('local maps native origins into LF mount',()=>{
  const src=fs.readFileSync(require('path').join(__dirname,'../shared/auth/vault.v1.js'),'utf8');const m=src.match(/if \(!window\.CLCPath\) \{[\s\S]*?\n  \}\n/)[0];
  const run=(host)=>{const w={};vm.runInNewContext(m,{window:w,URL,location:{hostname:host,origin:'https://'+host,href:'https://'+host+'/'}});return w.CLCPath;};
  const P=run('linfamily.pages.dev');
  assert.equal(P.local('https://clc-dx04.pages.dev/'),'https://linfamily.pages.dev/dx/');
  assert.equal(P.local('https://clc-dx04.pages.dev/lf/QT/?a=1#b'),'https://linfamily.pages.dev/QT/?a=1#b');
  assert.equal(P.local('https://clc-ya-portal.pages.dev/hymn-lyrics'),'https://linfamily.pages.dev/dx/ya/hymn-lyrics');
  assert.equal(P.local('https://clc-sr-portal.pages.dev/'),'https://linfamily.pages.dev/dx/sr/');
  assert.equal(P.local('https://example.com/x'),'https://example.com/x');
  assert.equal(P.local('not a url'),'not a url');
  const D=run('clc-dx04.pages.dev');
  assert.equal(D.local('https://clc-ya-portal.pages.dev/x'),'https://clc-ya-portal.pages.dev/x');
});


test('preview station proxy uses same branch only on explicit migration hosts', () => {
  const src=fs.readFileSync(require('path').join(__dirname,'../_worker.js'),'utf8');
  const block=src.slice(src.indexOf('const SITES ='),src.indexOf('function matchSite('));
  const up=vm.runInNewContext(block+';siteUpstream',{URL});
  assert.equal(up('ya','clc-dx04.pages.dev'),'https://clc-ya-portal.pages.dev');
  assert.equal(up('sr','other.clc-dx04.pages.dev'),'https://clc-sr-portal.pages.dev');
  assert.equal(up('lf','lf-mount.clc-dx04.pages.dev'),'https://lf-mount.linfamily.pages.dev');
  assert.equal(up('sr','lf-mount.clc-dx04.pages.dev'),'https://lf-mount.clc-sr-portal.pages.dev');
  assert.equal(up('ya','integration-platform-migration-20261209.clc-dx04.pages.dev'),'https://integration-platform-migration-20261209.clc-ya-portal.pages.dev');
  assert.equal(up('lf','lf-mount.clc-dx04.pages.dev.evil.com'),'https://linfamily.pages.dev');
});
test('legacy LF proxy removes only native mount injection before adding old entry scripts', () => {
  const src=fs.readFileSync(require('path').join(__dirname,'../_worker.js'),'utf8');
  const block=src.slice(src.indexOf('function injectSso('),src.indexOf('// 從 LinFamily 點進來時顯示'));
  const handlers=[];
  class Rewriter {on(selector,handler){handlers.push([selector,handler]);return this;}transform(res){return res;}}
  const fn=vm.runInNewContext(block+';injectSso',{HTMLRewriter:Rewriter,VAULT:'vault',TRACK_GO:'track',LF_BACK:'back'});
  const res={status:200,headers:{get:()=> 'text/html'}};
  fn(res,'lf',null);
  assert.equal(handlers[0][0],'script[data-clc-lf-mount]');
  let removed=false; handlers[0][1].element({remove(){removed=true;}}); assert.equal(removed,true);
  assert.equal(handlers[1][0],'script[src^="/dx/shared/widgets/assist/assist-bubble.v1.js?"]');
  let assistantSrc='/dx/shared/widgets/assist/assist-bubble.v1.js?v=32';
  handlers[1][1].element({getAttribute(name){assert.equal(name,'src');return assistantSrc;},setAttribute(name,value){assert.equal(name,'src');assistantSrc=value;}});
  assert.equal(assistantSrc,'/shared/widgets/assist/assist-bubble.v1.js?v=32');
  assert.equal(handlers[2][0],'head');
  handlers.length=0; fn(res,'sr',null); assert.equal(handlers.length,1); assert.equal(handlers[0][0],'head');
});
