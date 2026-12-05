const test=require('node:test'),assert=require('node:assert/strict');
const {webcrypto}=require('node:crypto');
const {createFirebaseAccess}=require('../../shared/platform/firebase-access.v1.cjs');
const cfg={dx:{project:'project-dx',apiKey:'public-dx-key'},lf:{project:'project-lf',apiKey:'public-lf-key'}};
const t=1700000000,email='admin@example.test';
const b64=v=>Buffer.from(JSON.stringify(v)).toString('base64url');
async function fixture(){
 const kp=await webcrypto.subtle.generateKey({name:'RSASSA-PKCS1-v1_5',modulusLength:2048,publicExponent:new Uint8Array([1,0,1]),hash:'SHA-256'},true,['sign','verify']);
 const jwk=await webcrypto.subtle.exportKey('jwk',kp.publicKey);jwk.kid='key1';
 let account={localId:'uid1',email,emailVerified:true,validSince:String(t-100)},role={active:{booleanValue:true},role:{stringValue:'user'}};
 let calls=[];
 const fetcher=async(url,init={})=>{calls.push(url);if(url.includes('/jwk/'))return Response.json({keys:[jwk]},{headers:{'cache-control':'max-age=300'}});if(url.includes('accounts:lookup'))return Response.json({users:[account]});if(url.includes('/admin_users/'))return Response.json({fields:role});throw Error('unexpected request');};
 const access=createFirebaseAccess({fetcher,now:()=>t*1000,cryptoApi:webcrypto,config:cfg,superusers:new Set([email])});
 async function token(site='dx',changes={},header={}){
  const project=cfg[site].project,h=b64({alg:'RS256',kid:'key1',...header}),p=b64({aud:project,iss:'https://securetoken.google.com/'+project,sub:'uid1',email,email_verified:true,iat:t-10,exp:t+300,auth_time:t-50,firebase:{sign_in_provider:'google.com'},...changes});
  const sig=await webcrypto.subtle.sign('RSASSA-PKCS1-v1_5',kp.privateKey,Buffer.from(h+'.'+p));return h+'.'+p+'.'+Buffer.from(sig).toString('base64url');
 }
 return {access,token,calls,setAccount:v=>account=v,setRole:v=>role=v};
}
test('verify signed Firebase identity, exact project and token integrity',async()=>{
 const f=await fixture(),token=await f.token();assert.equal((await f.access.authenticate('dx',token)).role,'superuser');
 assert.equal(await f.access.authenticate('lf',token),null);
 const parts=token.split('.');parts[1]=b64({aud:'project-dx',iss:'https://securetoken.google.com/project-dx',email_verified:true,sub:'uid1',email,iat:t-10,exp:t+300,auth_time:t-50});
 assert.equal(await f.access.authenticate('dx',parts.join('.')),null);
 assert.equal(await f.access.authenticate('dx',await f.token('dx',{exp:t-1})),null);
 assert.equal(await f.access.authenticate('dx',await f.token('dx',{email_verified:false})),null);
 assert.equal(await f.access.authenticate('dx',await f.token('dx',{}, {alg:'none'})),null);
});
test('native account check denies revoked, disabled and mismatched account',async()=>{
 const f=await fixture(),token=await f.token();
 for(const a of [{validSince:String(t-1)},{disabled:true},{localId:'other'},{email:'other@example.test'}]){
  f.setAccount({localId:'uid1',email,emailVerified:true,validSince:String(t-100),...a});
  assert.equal(await f.access.authenticate('dx',token),null);
 }
});
test('destination membership derives from own Firestore role, not token claims',async()=>{
 const f=await fixture();const e='member@example.test';f.setAccount({localId:'uid1',email:e,emailVerified:true,validSince:String(t-100)});
 const token=await f.token('lf',{email:e,role:'superuser'});assert.equal((await f.access.authenticate('lf',token)).role,'user');
 f.setRole({active:{booleanValue:false},role:{stringValue:'admin'}});assert.equal((await f.access.authenticate('lf',token)).role,null);
 f.setRole({active:{booleanValue:true},role:{stringValue:'admin'},forceLogoutAt:{timestampValue:new Date((t-1)*1000).toISOString()}});assert.equal(await f.access.authenticate('lf',token),null);
});
