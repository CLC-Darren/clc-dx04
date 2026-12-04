const {test}=require('node:test'), assert=require('node:assert/strict'), fs=require('node:fs'), path=require('node:path'), vm=require('node:vm');
const root=path.resolve(__dirname,'../..');
const vault=fs.readFileSync(path.join(root,'shared/auth/vault.v1.js'),'utf8');
const track=fs.readFileSync(path.join(root,'sites/track.js'),'utf8');
const entryCode=vault.slice(vault.indexOf('  function findEntry()'),vault.indexOf('  const previousEntry'));
const policyCode=track.slice(track.indexOf('  function authRecovery('),track.indexOf('  var recoveryKey'));
function entry(url, prior, outerLF=false){
  const u=new URL(url,'https://clc-dx04.pages.dev');
  const context={location:u,path:u.pathname,URLSearchParams,ss:{},get:()=>prior??null,PARENT:{lf:'',dx:'lf',ya:'dx',sr:'dx'},pageSite:/^\/lf(?:\/|$)/.test(u.pathname)?'lf':/^\/ya(?:\/|$)/.test(u.pathname)?'ya':/^\/sr(?:\/|$)/.test(u.pathname)?'sr':'dx',within:(site,e)=>{const p={lf:'',dx:'lf',ya:'dx',sr:'dx'};for(let s=site;s;s=p[s])if(s===e)return true;return false;},window:{}};
  context.window.top=outerLF?{CLCVault:{entry:'lf'},location:{pathname:'/lf/'}}:context.window;
  return vm.runInNewContext(entryCode+';findEntry()',context);
}
const policy=vm.runInNewContext(policyCode+';authRecovery');
test('cold track and stale station entry remain DX',()=>{for(const prior of [null,'sr','ya','dx','lf']){assert.equal(entry('/sites/?site=sr',prior),'dx');assert.equal(entry('/sites/index.html?site=ya',prior),'dx');}});
test('LF and standalone visitors stay independent',()=>{assert.equal(entry('/sites/?site=sr&lfhome=https%3A%2F%2Fclc-dx04.pages.dev%2Flf%2F',null),'lf');assert.equal(entry('/sites/?site=sr',null,true),'lf');assert.equal(entry('/sr/',null),'sr');assert.equal(entry('/ya/',null),'ya');});
test('actual DX logout cannot be overridden by SR crown',()=>{assert.equal(policy('denied',false,'superuser',true,'settled',0),'logout');});
test('SSO in progress is not logout',()=>{assert.equal(policy('superuser',true,'denied',false,'pending',10000),'');assert.equal(policy('superuser',true,'denied',false,'settled',7999),'');assert.equal(policy('superuser',true,'denied',false,'settled',8000),'logout');});
test('unknown or insufficient role returns home without clearing a valid session',()=>{assert.equal(policy('pending',null,'superuser',true,'settled',24999),'');assert.equal(policy('pending',null,'superuser',true,'settled',25000),'home');assert.equal(policy('denied',true,'superuser',true,'settled',0),'home');assert.equal(policy('superuser',true,'denied',true,'settled',8000),'home');assert.equal(policy('superuser',true,'superuser',true,'settled',99999),'');});
