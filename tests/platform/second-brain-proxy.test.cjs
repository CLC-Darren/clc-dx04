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