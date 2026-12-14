const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),crypto=require('node:crypto'),path=require('node:path');
test('homepage desktop scripts match pinned Shared Engines blobs and versions',()=>{
 const root=path.resolve(__dirname,'../..'), html=fs.readFileSync(path.join(root,'index.html'),'utf8');
 const lock=require('../../migration/shared-engines-lock.json');
 for(const name of ['desktop','desk-cards','desktop.app-folder','desk-cards.app-folder','app-folder','app-entries','dashboard-todos']){
  const file=name+'.v1.js', f=lock.files.find(row=>row.path==='shared/desktop/'+file);
  const bytes=fs.readFileSync(path.join(root,f.path));
  assert.equal(crypto.createHash('sha1').update('blob '+bytes.length+'\0').update(bytes).digest('hex'),f.sha,file);
  assert.ok(html.includes(file+'?v='+f.version),file);
 }
});
