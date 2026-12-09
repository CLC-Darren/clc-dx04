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
