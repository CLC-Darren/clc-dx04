const {test}=require('node:test');
const assert=require('node:assert/strict');
const path=require('node:path');
const {pathToFileURL}=require('node:url');
const root=path.resolve(__dirname,'../..');
// Cloudflare reported this actual truncated alias in PR #118.
const alias='integration-offline-entry-20';
const host=alias+'.clc-dx04.pages.dev';
const upstream=alias+'.clc-sr-portal.pages.dev';
const prefix='/sr';
async function invoke(route,headers={}) {
 const request=new Request('https://'+host+route,{headers});
 const m=await import(pathToFileURL(path.join(root,'_worker.js')).href);
 return m.default.fetch(request,{}, {});
}
test('mounted SW and imports follow the same preview alias; exact public marker retained',async()=>{
 const original=global.fetch;const requests=[];
 try{
  global.fetch=async(url,init)=>{
    requests.push({url:String(url),headers:new Headers(init.headers)});
    if(String(url).endsWith('/offline/'))return new Response('<html><head></head><body>Guide</body></html>',{headers:{'content-type':'text/html','x-clc-offline-public':'1','cache-control':'public, max-age=0'}});
    return new Response('/* pinned worker */',{headers:{'content-type':'application/javascript'}});
  };
  for(const route of ['/sw.js','/shared/offline/public-reading.v1.js','/offline/']){
    const res=await invoke(prefix+route,{'cookie':'lf-test=local-only'});
    assert.equal(res.status,200);
    assert.equal(requests.at(-1).url,'https://'+upstream+''+route);
    
    if(route==='/offline/')assert.equal(res.headers.get('x-clc-offline-public'),'1');
    else assert.match(res.headers.get('content-type'),/javascript/);
  }
 }finally{global.fetch=original;}
});
test('mounted proxy does not turn upstream denial into public content',async()=>{
 const original=global.fetch;try{
 global.fetch=async()=>new Response('Forbidden',{status:403,headers:{'cache-control':'no-store'}});
 const res=await invoke(prefix+'/offline/');assert.equal(res.status,403);assert.equal(res.headers.get('x-clc-offline-public'),null);assert.equal(res.headers.get('cache-control'),'no-store');
 }finally{global.fetch=original;}
});

test('only coordinated DX preview mounts the separate Hymn offline pilot; normal upstream unchanged',async()=>{
 const original=global.fetch,seen=[];
 try{
  global.fetch=async(url)=>{seen.push(String(url));return new Response('<html><head></head><body>Guide</body></html>',{headers:{'content-type':'text/html','x-clc-offline-public':'1','cache-control':'public, max-age=0'}})};
  for(const path of ['/hymn/sw.js','/hymn/shared/offline/text-snapshots.v1.js','/hymn/offline/']){
    const r=await invoke(path);assert.equal(r.status,200);assert.equal(seen.at(-1),'https://pilot-offline-shared-2026120.hymn-system.pages.dev'+path.slice(5));
  }
  const m=await import(pathToFileURL(path.join(root,'_worker.js')).href);
  await m.default.fetch(new Request('https://clc-dx04.pages.dev/hymn/offline/'),{},{});
  assert.equal(seen.at(-1),'https://hymn-system.pages.dev/offline/');
 }finally{global.fetch=original}
});
