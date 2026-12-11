const {test}=require('node:test'),assert=require('node:assert/strict'),vm=require('node:vm'),fs=require('node:fs'),path=require('node:path');
test('mounted guides list only fresh explicitly public same-origin prepared children without opening new buckets',async()=>{
 const now=Date.now(),buckets=new Map(),base=new URL('https://example.test/');
 const response=(stamp,marker='1')=>new Response('<html><body>guide</body></html>',{headers:{'content-type':'text/html','cache-control':'public, max-age=0','x-clc-offline-public':marker,'x-clc-cached-at':String(stamp)}});
 for(const [p,stamp,marker] of [['dx/',now-1000,'1'],['dx/ya/',now-8*86400000,'1'],['dx/sr/',now-1000,'0'],['dx/hymn/',now-1000,'1']])buckets.set('clc-offline-/'+p+'-5-integration',new Map([[base.href+p+'offline/',response(stamp,marker)]]));
 const cache={keys:async()=>[...buckets.keys()],open:async k=>{assert(buckets.has(k),'must not create child cache');const m=buckets.get(k);return{match:async k=>m.get(k)?.clone(),delete:async k=>m.delete(k)}}};
 const c=vm.createContext({URL,Headers,Response,Date,caches:cache});for(const name of ['public-reading.v1.js','offline-navigation.v2.js'])vm.runInContext(fs.readFileSync(path.join(__dirname,name),'utf8'),c);
 const r=await vm.runInContext("mountedOfflineGuides(new URL('https://example.test/'),[{path:'dx/',label:'DX'},{path:'dx/ya/',label:'YA'},{path:'dx/sr/',label:'SR'},{path:'dx/hymn/',label:'Hymn'},{path:'dx/missing/',label:'missing'},{path:'../private/',label:'private'},{path:'https://evil.test/',label:'evil'}])",c);
 assert.deepEqual(Array.from(r,x=>x.url),[base.href+'dx/offline/',base.href+'dx/hymn/offline/']);assert.equal(buckets.size,4);
});
