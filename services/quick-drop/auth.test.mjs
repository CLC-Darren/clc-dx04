import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
const code=await readFile(new URL('./worker.js',import.meta.url),'utf8');
const {default:worker,QuickDropQuota}=await import('data:text/javascript;base64,'+Buffer.from(code).toString('base64'));
const pair=await crypto.subtle.generateKey({name:'RSASSA-PKCS1-v1_5',modulusLength:2048,publicExponent:new Uint8Array([1,0,1]),hash:'SHA-256'},true,['sign','verify']);
const jwk={...await crypto.subtle.exportKey('jwk',pair.publicKey),kid:'test-key'};
const enc=x=>Buffer.from(JSON.stringify(x)).toString('base64url');
const now=Math.floor(Date.now()/1000);
const base={aud:'linfamily-31cb6',iss:'https://securetoken.google.com/linfamily-31cb6',sub:'test-uid',iat:now-1,auth_time:now-10,exp:now+3600,email:'member@example.test',email_verified:true};
async function token(overrides={},header={}){
 const h=enc({alg:'RS256',kid:'test-key',...header}),p=enc({...base,...overrides});
 const sig=await crypto.subtle.sign('RSASSA-PKCS1-v1_5',pair.privateKey,new TextEncoder().encode(h+'.'+p));
 return h+'.'+p+'.'+Buffer.from(sig).toString('base64url');
}
let role='viewer',active=true,forceLogoutAt,lookup=0,forward=0;
globalThis.fetch=async url=>{
 if(String(url).includes('/jwk/'))return Response.json({keys:[jwk]},{headers:{'Cache-Control':'public,max-age=300'}});
 if(String(url).includes('/admin_users/')){lookup++;return Response.json({fields:{role:{stringValue:role},active:{booleanValue:active},...(forceLogoutAt?{forceLogoutAt:{timestampValue:forceLogoutAt}}:{})}});}
 throw Error('Unexpected network call');
};
const env={QUOTA:{idFromName:()=>1,get:()=>({fetch:async req=>{forward++;return Response.json({uid:req.headers.get('X-QD-UID'),write:req.headers.get('X-QD-Write')});}})}};
const call=(t,site='lf',origin='https://linfamily.pages.dev')=>worker.fetch(new Request('https://quick-drop.example/list',{headers:{Origin:origin,'X-Quick-Drop-Site':site,...(t?{Authorization:'Bearer '+t}:{}),'X-QD-UID':'spoof','X-QD-Write':'true'}}),env);
test('LF viewer and writer, server overrides spoofed headers',async()=>{let r=await call(await token());assert.equal(r.status,200);assert.deepEqual(await r.json(),{uid:'lf:test-uid',write:'false'});role='user';r=await call(await token());assert.equal((await r.json()).write,'true');});
test('reject unauthorized requests before reaching quota',async()=>{const n=forward;for(const t of [null,await token({exp:now-10}),await token({aud:'other'}),await token({email_verified:false}),await token({}, {alg:'none'}),await token({}, {kid:'missing'})])assert.equal((await call(t)).status,401);const t=await token();const [h,p,s]=t.split('.');assert.equal((await call(h+'.'+p+'.'+(s[0]==='A'?'B':'A')+s.slice(1))).status,401);assert.equal((await call(t,'dx')).status,401);assert.equal((await call(t,'lf','https://evil.example')).status,403);assert.equal(forward,n);});
test('role disabled and forced logout rejected',async()=>{active=false;assert.equal((await call(await token())).status,401);active=true;forceLogoutAt=new Date((now+5)*1000).toISOString();assert.equal((await call(await token())).status,401);forceLogoutAt=null;});
test('DX does not accept an ordinary user even with correct project',async()=>{const n=lookup;const r=await call(await token({aud:'clc-dx04',iss:'https://securetoken.google.com/clc-dx04'}),'dx','https://clc-dx04.pages.dev');assert.equal(r.status,401);assert.equal(lookup,n);});

test('existing superuser can use LF and DX without accounts lookup',async()=>{const email=code.match(/const SUPER=new Set\((?:\/\*@identity [^*]+\*\/)?\['([^']+)'/)[1];const n=lookup;for(const [site,project,origin] of [['lf','linfamily-31cb6','https://linfamily.pages.dev'],['dx','clc-dx04','https://clc-dx04.pages.dev']]){const r=await call(await token({email,aud:project,iss:'https://securetoken.google.com/'+project}),site,origin);assert.equal(r.status,200);assert.equal((await r.json()).write,'true');}assert.equal(lookup,n);});

test('Quick Drop messages and 30-day legacy file retention, clear all, write permission',async()=>{
 const data=new Map(), removed=[];let alarm;
 const storage={get:async k=>data.get(k),put:async(k,v)=>data.set(k,v),delete:async k=>data.delete(k),list:async({prefix})=>new Map([...data].filter(([k])=>k.startsWith(prefix))),getAlarm:async()=>alarm,setAlarm:async n=>{alarm=n;}};
 const q=new QuickDropQuota({storage},{FILES:{delete:async id=>removed.push(id)}});
 const call=(path,method='GET',write=true,body,uid='lf:test')=>q.fetch(new Request('https://test/'+path,{method,headers:{...(uid?{'X-QD-UID':uid}:{}),'X-QD-Write':String(write)},...(body===undefined?{}:{body:JSON.stringify(body)})}));
 assert.equal((await call('notes','GET',true,undefined,'')).status,401);
 assert.equal((await call('notes','POST',false,{text:'a'})).status,403);
 assert.equal((await call('notes','POST',true,{text:'  '})).status,400);
 const message='第一行\n<script>文字</script>\n https://example.com';
 const r=await call('notes','POST',true,{text:message});assert.equal(r.status,201);
 const {note}=await r.json();assert.equal(note.text,message);assert.equal(note.expires-note.created,30*86400000);
 for(let n=0;n<12;n++)assert.equal((await call('notes','POST',true,{text:'test'+n})).status,201);
 const list=await (await call('notes','GET',false,undefined,'dx:test')).json();assert.equal(list.write,false);assert.equal(list.notes.length,13);assert.ok(list.notes.some(n=>n.text===message));
 assert.equal((await call('notes/'+note.id,'DELETE',false)).status,403);
 assert.equal((await call('notes','DELETE',false)).status,403);
 data.set('m:expired',{id:'expired',text:'old',created:0,expires:0});
 const legacy=Date.now()-1000;data.set('f:old',{id:'old',name:'old',size:1,done:true,expires:legacy});
 data.set('f:expired',{id:'expired',name:'expired',size:1,done:true,retentionDays:30,expires:Date.now()-100});
 data.set('f:upload',{id:'upload',name:'upload',size:1,done:false,expires:Date.now()+100000});
 const files=await (await call('list')).json();assert.equal(files.files.length,1);assert.equal(files.files[0].expires,legacy+23*86400000);
 await q.alarm();assert.equal(data.has('m:expired'),false);assert.equal(data.has('f:old'),true);assert.equal(data.has('f:expired'),false);
 assert.equal((await call('clear','DELETE',false)).status,403);
 assert.equal((await call('clear','DELETE')).status,200);assert.deepEqual(removed,['expired','old']);assert.equal(data.has('f:upload'),true);
 assert.equal((await call('notes/'+note.id,'DELETE')).status,200);
 assert.equal((await call('notes','DELETE')).status,200);assert.equal((await (await call('notes')).json()).notes.length,0);
});

test('Keep protects files and notes across expiry, bulk clear and ticket; unkeep restarts retention',async()=>{
 const data=new Map(), objects=new Map(), removed=[];let alarm;
 const storage={get:async k=>data.get(k),put:async(k,v)=>data.set(k,v),delete:async k=>data.delete(k),list:async({prefix})=>new Map([...data].filter(([k])=>k.startsWith(prefix))),getAlarm:async()=>alarm,setAlarm:async n=>{alarm=n;}};
 const bucket={put:async(k,b)=>objects.set(k,b),delete:async k=>{removed.push(k);objects.delete(k);},get:async k=>objects.has(k)?{body:objects.get(k),size:objects.get(k).byteLength}:null};
 const q=new QuickDropQuota({storage},{FILES:bucket});
 const call=(path,method='GET',write=true,body,uid='lf:test')=>q.fetch(new Request('https://test/'+path,{method,headers:{...(uid?{'X-QD-UID':uid}:{}),'X-QD-Write':String(write)},...(body===undefined?{}:{body:body instanceof Uint8Array?body:JSON.stringify(body)})}));
 const future=Date.now()+86400000;data.set('f:photo',{id:'photo',name:'photo.jpg',size:100,done:true,retentionDays:30,expires:future});data.set('f:other',{id:'other',name:'other.pdf',size:20,done:true,retentionDays:30,expires:future});
 objects.set('photo',new Uint8Array(100));objects.set('other',new Uint8Array(20));
 const note=(await (await call('notes','POST',true,{text:'keep me'})).json()).note;
 assert.equal((await call('keep-file/photo/1','PUT',false)).status,403);
 assert.equal((await call('keep-note/'+note.id+'/1','PUT',false)).status,403);
 assert.equal((await call('keep-file/photo/1','PUT')).status,200);
 assert.equal((await call('keep-note/'+note.id+'/1','PUT')).status,200);
 const thumb=new Uint8Array([82,73,70,70,8,0,0,0,87,69,66,80,86,80,56,32]);
 assert.equal((await call('thumb/photo','PUT',false,thumb)).status,403);
 assert.equal((await call('thumb/photo','PUT',true,new Uint8Array(20))).status,400);
 assert.equal((await call('thumb/photo','PUT',true,new Uint8Array(65537))).status,413);
 assert.equal((await call('thumb/photo','PUT',true,thumb)).status,200);
 assert.equal((await call('thumb/other','PUT',true,thumb)).status,400);
 assert.equal((await call('thumb/photo','GET',false,undefined,'')).status,401);
 assert.equal((await call('thumb/photo','GET',false)).headers.get('Content-Type'),'image/webp');
 assert.equal((await (await call('list')).json()).used,136);
 data.get('f:photo').expires=0;data.get('m:'+note.id).expires=0;
 await q.alarm();assert.ok(data.has('f:photo'));assert.ok(data.has('m:'+note.id));assert.ok(objects.has('thumb/photo'));
 const list=await (await call('list','GET',false,undefined,'dx:test')).json();assert.equal(list.files.find(f=>f.id==='photo').keep,true);assert.equal(list.files.find(f=>f.id==='photo').expires,null);
 assert.equal((await call('ticket/photo','POST',false)).status,200);
 assert.equal((await (await call('clear','DELETE')).json()).count,1);
 await call('notes','POST',true,{text:'temporary'});assert.equal((await (await call('notes','DELETE')).json()).count,1);
 const notes=await (await call('notes')).json();assert.equal(notes.notes.length,1);assert.equal(notes.notes[0].keep,true);
 assert.equal((await call('keep-file/photo/0','PUT')).status,200);assert.ok(data.get('f:photo').expires>=Date.now()+29*86400000);
 assert.equal((await call('keep-note/'+note.id+'/0','PUT')).status,200);assert.ok(data.get('m:'+note.id).expires>=Date.now()+29*86400000);
 assert.equal((await call('delete/photo','DELETE')).status,200);assert.equal(objects.has('thumb/photo'),false);assert.equal((await call('thumb/photo')).status,404);
 assert.equal((await call('notes/'+note.id,'DELETE')).status,200);
});


test('rename changes only completed live file metadata, respects writer permissions and original extension',async()=>{
 const original={id:'photo',name:'photo.jpg',size:100,done:true,uid:'lf:original',retentionDays:30,expires:Date.now()+86400000,keep:true,keptAt:Date.now(),thumbSize:16};
 const data=new Map([['f:photo',structuredClone(original)],['f:expired',{...original,id:'expired',keep:false,expires:0}],['f:upload',{...original,id:'upload',done:false}],['f:noext',{...original,id:'noext',name:'README'}]]);
 let alarm;
 const storage={get:async k=>structuredClone(data.get(k)),put:async(k,v)=>data.set(k,structuredClone(v)),list:async({prefix})=>new Map([...data].filter(([k])=>k.startsWith(prefix))),getAlarm:async()=>alarm,setAlarm:async n=>{alarm=n;}};
 const q=new QuickDropQuota({storage},{FILES:{get:async()=>({body:new Uint8Array(100),size:100}),put:()=>{throw Error('must not rewrite objects');},delete:()=>{throw Error('must not delete objects');}}});
 const call=(path,method='GET',write=true,body,uid='dx:writer')=>q.fetch(new Request('https://test/'+path,{method,headers:{...(uid?{'X-QD-UID':uid}:{}),'X-QD-Write':String(write)},...(body===undefined?{}:{body:typeof body==='string'?body:JSON.stringify(body)})}));
 const rename=(id,name,expectedName='photo.jpg',write=true)=>call('rename/'+id,'PUT',write,{name,expectedName});
 assert.equal((await rename('photo','renamed.jpg','photo.jpg',false)).status,403);
 assert.equal((await call('rename/photo','PUT',true,{name:'renamed.jpg',expectedName:'photo.jpg'},'')).status,401);
 for(const name of ['',' .jpg','bad/name.jpg','bad:name.jpg','bad\\name.jpg','bad\nname.jpg','bad\uD800.jpg','x'.repeat(241)+'.jpg','photo.png'])assert.equal((await rename('photo',name)).status,400,name);
 assert.equal((await rename('missing','new.jpg')).status,404);
 assert.equal((await rename('expired','new.jpg')).status,404);
 assert.equal((await rename('upload','new.jpg')).status,404);
 assert.equal((await call('rename/photo','PUT',true,'{')).status,400);
 assert.equal((await call('rename/photo','PUT',true,'x'.repeat(5000))).status,413);
 assert.equal((await rename('photo','new.jpg','old.jpg')).status,409);
 const ticket=(await (await call('ticket/photo','POST')).json()).ticket;
 assert.equal((await rename('photo','旅行 照片.jpg')).status,200);
 assert.deepEqual(data.get('f:photo'),{...original,name:'旅行 照片.jpg'});
 const list=await (await call('list','GET',false,undefined,'lf:reader')).json();
 assert.equal(list.files.find(f=>f.id==='photo').name,'旅行 照片.jpg');
 assert.equal(list.files.find(f=>f.id==='photo').thumb,true);
 const downloaded=await call('download/'+ticket,'GET',false,undefined,'');
 assert.equal(downloaded.headers.get('Content-Disposition'),"attachment; filename*=UTF-8''"+encodeURIComponent('旅行 照片.jpg'));
 assert.equal((await rename('noext','README2','README')).status,200);
 assert.equal((await rename('noext','README2.txt','README2')).status,400);
});
