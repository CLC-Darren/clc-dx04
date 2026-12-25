const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const DX = 'https://clc-dx04.pages.dev';

test('old LF homepage, app wrapper, manifest and relay are gone', async () => {
 const { default: worker } = await import('../../_worker.js');
 for (const path of ['/lf', '/lf/', '/LF/index.html?app=/lf/open', '/lf/index', '/lf/open.html', '/lf/open?u=test', '/lf/manifest.json']) {
  const response = await worker.fetch(new Request(DX + path), {}, {});
  assert.equal(response.status, 410, path);
  assert.equal(response.headers.get('cache-control'), 'no-store');
  assert.equal(response.headers.get('location'), null);
  assert.match(await response.text(), /https:\/\/linfamily\.pages\.dev\//);
 }
 const head = await worker.fetch(new Request(DX + '/lf/', {method:'HEAD'}), {}, {});
 assert.equal(head.status, 410);
 assert.equal(await head.text(), '');
 const relay = await worker.fetch(new Request(DX + '/lf/api/second-brain/session', {method:'POST'}), {}, {});
 assert.equal(relay.status, 410);
 assert.equal(relay.headers.get('set-cookie'), null);
});

test('legacy worker updates without a fetch handler or shared-origin storage changes', async () => {
 const { default: worker } = await import('../../_worker.js');
 const response = await worker.fetch(new Request(DX + '/lf/sw.js'), {}, {});
 assert.equal(response.status, 200);
 assert.match(response.headers.get('content-type'), /javascript/);
 assert.equal(response.headers.get('cache-control'), 'no-store');

 const listeners = new Map();
 const events = [];
 const self = {
  addEventListener: (type, callback) => listeners.set(type, callback),
  skipWaiting: async () => events.push('skipWaiting'),
  clients: {claim: async () => events.push('claim')}
 };
 vm.runInNewContext(await response.text(), {self});
 assert.deepEqual([...listeners.keys()], ['install', 'activate']);
 for (const listener of listeners.values()) {
  let pending;
  listener({waitUntil: promise => { pending = promise; }});
  await pending;
 }
 assert.deepEqual(events, ['skipWaiting', 'claim']);
});

test('DX Second Brain app opens Nexus directly in a new tab, from the new and the old address',()=>{
 const index=fs.readFileSync(new URL('file://'+__dirname+'/../../index.html'),'utf8');
 const fn=index.slice(index.indexOf('function secondBrainLink('),index.indexOf('function legacyLinkFor('));
 for(const [origin,mount] of [['https://clc-dx04.pages.dev',''],['https://linfamily.pages.dev','/dx']]){
  const link=vm.runInNewContext(fn+';secondBrainLink',{URL,URLSearchParams,location:{href:origin+mount+'/'},window:{CLCPath:{r:p=>mount+p}}});
  for(const path of ['/','/architecture','/management']){for(const from of ['https://nexus.brain2nd.dev','https://second-brain-portal.darren710404.workers.dev']){const r=link(from+path);assert.equal(r.newTab,true);assert.equal(r.href,'https://nexus.brain2nd.dev'+path)}}
  assert.equal(link('https://evil.example/'),null);
  assert.equal(link('https://second-brain-portal.darren710404.workers.dev/api/catalog'),null);
 }
 assert.match(index,/const destination = secondBrainLink\(url\)/);
 const open=fs.readFileSync(new URL('file://'+__dirname+'/../../open.html'),'utf8');assert.ok(open.includes("location.replace('https://nexus.brain2nd.dev'+sb)")&&!open.includes('second-brain-dx-login'));assert.match(open,/id="clc-header"/);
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
