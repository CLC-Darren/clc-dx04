const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const src=fs.readFileSync(new URL('file://'+__dirname+'/../../_worker.js'),'utf8');
const upstream=src.slice(src.indexOf('function siteUpstream('),src.indexOf('function matchSite('));
assert.match(upstream,/function siteUpstream\(/);
const fn=upstream+'\n'+src.slice(src.indexOf('async function proxy(request,'),src.indexOf('// 分站的 HTML 頁面自動插入'));
test('only LF Second Brain scope rewrites cookie and skips SSO injection for protected HTML',async()=>{
 let injects=0,call;const ctx={URL,Headers,Response,Request,SITES:{lf:'https://linfamily.pages.dev'},fetch:async(url,opt)=>{call={url,opt};return new Response('<html>protected</html>',{headers:{'content-type':'text/html','set-cookie':'__Secure-sb-lf=abc; Path=/api/second-brain/; HttpOnly; Secure; SameSite=Strict','content-security-policy':"default-src 'none'; frame-ancestors 'self'"}})},injectSso:()=>{injects++},CARD_SITES:[]};
 const proxy=vm.runInNewContext(fn+';proxy',ctx);const url=new URL('https://clc-dx04.pages.dev/lf/api/second-brain/session');const r=await proxy(new Request(url,{method:'POST',headers:{origin:url.origin,'content-type':'application/json'},body:'{}'}),{key:'lf',rest:'/api/second-brain/session',prefix:'/lf'},url,{});
 assert.equal(call.url,'https://linfamily.pages.dev/api/second-brain/session');assert.equal(call.opt.headers.get('origin'),'https://linfamily.pages.dev');assert.match(r.headers.get('set-cookie'),/Path=\/lf\/api\/second-brain\//);assert.match(r.headers.get('content-security-policy'),/frame-ancestors 'self'/);assert.equal(injects,0);assert.equal(await r.text(),'<html>protected</html>');
});
test('DX legacy Second Brain app always resolves to a same-window DX header page',()=>{
 const index=fs.readFileSync(new URL('file://'+__dirname+'/../../index.html'),'utf8');
 const fn=index.slice(index.indexOf('function secondBrainLink('),index.indexOf('function legacyLinkFor('));
 for(const [origin,mount] of [['https://clc-dx04.pages.dev',''],['https://linfamily.pages.dev','/dx']]){
  const link=vm.runInNewContext(fn+';secondBrainLink',{URL,URLSearchParams,location:{href:origin+mount+'/'},window:{CLCPath:{r:p=>mount+p}}});
  for(const path of ['/','/architecture','/management']){const r=link('https://second-brain-portal.darren710404.workers.dev'+path);assert.equal(r.newTab,false);assert.equal(r.href,mount+'/open.html?secondBrain='+encodeURIComponent(path))}
  assert.equal(link('https://evil.example/'),null);
  assert.equal(link('https://second-brain-portal.darren710404.workers.dev/api/catalog'),null);
 }
 assert.match(index,/const destination = secondBrainLink\(url\)/);
 const open=fs.readFileSync(new URL('file://'+__dirname+'/../../open.html'),'utf8');assert.match(open,/second-brain-dx-login\.v1\.js/);assert.match(open,/id="clc-header"/);
});
test('native DX relay uses separate cookie, rejects anonymous and refuses untrusted origin',async()=>{
 const {relay}=await import('../../shared/auth/second-brain-relay.v1.mjs');
 const base='https://clc-dx04.pages.dev/api/second-brain',token='header.payload.signature';
 const f=async(url,opt)=>{assert.equal(opt.headers.authorization,'Bearer '+token);assert.match(url,/^https:\/\/second-brain-portal\.darren710404\.workers\.dev\//);if(url.endsWith('/api/session'))return Response.json({ok:true});return new Response('<a href="/management">Manage</a>',{headers:{'content-type':'text/html','content-security-policy':"default-src 'none'; script-src 'nonce-x'; frame-ancestors 'none'"}})};
 const post=origin=>new Request(base+'/session',{method:'POST',headers:{origin,'content-type':'application/json'},body:JSON.stringify({token})});
 assert.equal((await relay(new Request(base+'/'),f)).status,403);
 assert.equal((await relay(new Request(base+'/',{headers:{cookie:'__Secure-sb-lf='+token}}),f)).status,403);
 assert.equal((await relay(post('https://evil.example'),f)).status,403);
 const s=await relay(post('https://clc-dx04.pages.dev'),f);assert.equal(s.status,200);assert.match(s.headers.get('set-cookie'),/__Secure-sb-dx=.*HttpOnly; Secure; SameSite=Strict/);
 const page=await relay(new Request(base+'/',{headers:{cookie:'__Secure-sb-dx='+token}}),f);assert.equal(page.status,200);assert.match(await page.text(),/\/api\/second-brain\/management/);
});
