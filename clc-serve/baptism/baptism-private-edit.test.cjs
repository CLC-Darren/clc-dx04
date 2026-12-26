const test=require("node:test"),assert=require("node:assert/strict"),fs=require("node:fs"),vm=require("node:vm");
const context={window:{},console};vm.createContext(context);vm.runInContext(fs.readFileSync(require("node:path").join(__dirname,"baptism-data.v1.js"),"utf8"),context);
const data=context.window.BaptismData;
const A="測試甲（分堂｜牧區/小組｜性別:姊妹｜分段:1. 點水禮｜施洗:測試牧師）",B="測試乙（牧區）",C="測試丙（牧區）";
function fixture(){
 let stored={program:Array(10).fill("服事"),reception:Array(12).fill(""),communion:Array(8).fill(""),names:[A,B],notes:["甲","乙"]},reps=new Map(),writes=[];
 const api={event:"private",publicEvent:"public",reps:{doc:id=>id},db:{runTransaction:async fn=>{const pending=[];const snap=(exists,v)=>({exists,data:()=>v});await fn({get:async ref=>ref==="private"?snap(true,stored):snap(reps.has(ref),reps.get(ref)),update:(ref,patch)=>pending.push(["update",ref,patch]),set:(ref,v)=>pending.push(["set",ref,v]),delete:ref=>pending.push(["delete",ref])});for(const [op,ref,v] of pending){writes.push([op,ref,v]);if(op==="update")stored={...stored,...v};else if(op==="set")reps.set(ref,v);else reps.delete(ref);}}}};
 return {api,reps,writes,record:()=>stored};
}
test("ordered entry editing round trips originals and validates new metadata",()=>{
 let row={...data.parseEntry(A),original:A};assert.equal(data.formatEntry(row),A);
 assert.equal(data.formatEntry({...row,name:"更新姓名"}),A.replace("測試甲","更新姓名"));
 assert.equal(data.formatEntry({...data.parseEntry(B),original:B}),B);
 assert.throws(()=>data.formatEntry({...row,gender:""}));assert.throws(()=>data.formatEntry({...row,name:"<script>"}));
 assert.throws(()=>data.validatePrivateField("names",[A,A]));
});
test("private notes/order save does not write public data or overwrite unrelated data",async()=>{
 const f=fixture();await data.savePrivateField(f.api,"notes",["乙","新增","甲"],["甲","乙"]);
 assert.deepEqual(f.record().notes,["乙","新增","甲"]);assert.deepEqual(f.record().names,[A,B]);
 await data.savePrivateField(f.api,"names",[B,A,C],[A,B]);assert.deepEqual(f.record().names,[B,A,C]);
 assert.deepEqual(f.record().notes,["乙","新增","甲"]);assert.ok(f.writes.every(w=>w[1]==="private"&&Object.keys(w[2]).length===1));
 await assert.rejects(data.savePrivateField(f.api,"notes",["舊編輯"],["甲","乙"]),/其他裝置/);
});
test("representatives saved together, stable on reorder, protected from orphaning",async()=>{
 const f=fixture();await data.saveRepresentatives(f.api,[],[A,B],[A,B]);assert.equal(f.reps.size,2);
 await data.savePrivateField(f.api,"names",[B,A],[A,B]);assert.equal(f.reps.size,2);
 await assert.rejects(data.savePrivateField(f.api,"names",[B,C],[B,A]),/先取消/);
 await assert.rejects(data.saveRepresentatives(f.api,[],[A],[B,A]),/其他裝置/);
 await assert.rejects(data.saveRepresentatives(f.api,[A,B],[A],[A,B]),/名單已更新/);
 await data.saveRepresentatives(f.api,[A,B],[B],[B,A]);assert.equal(f.reps.size,1);
 await data.savePrivateField(f.api,"names",[B,C],[B,A]);assert.deepEqual(f.record().names,[B,C]);
 assert.ok(!f.writes.some(w=>w[1]==="public"));
});

test("front-page private editing and batch selection are guarded and cancellable",async()=>{
 const html=fs.readFileSync(require("node:path").join(__dirname,"index.html"),"utf8");
 assert.ok(html.includes('id="selectRepsBtn"'));assert.ok(!html.includes('onclick="toggleBaptismRep'));
 assert.ok(html.includes('border-radius:999px; font-size:16px;'));
 const nodes=new Map();
 const make=()=>({hidden:false,disabled:false,textContent:"",value:"",children:[],append(...v){this.children.push(...v)},replaceChildren(){this.children=[]},setAttribute(){},focus(){}});
 const doc={getElementById(id){if(!nodes.has(id))nodes.set(id,make());return nodes.get(id)},createElement(){return make()},querySelectorAll(){return []},querySelector(){return null}};
 let written=0,rollUpdates=0;
 const ctx={document:doc,BaptismData:{...data,saveRepresentatives:async(_api,prior,next,expected)=>{written++;assert.deepEqual([...prior],[A]);assert.deepEqual([...next],[A,B]);assert.deepEqual([...expected],[A,B]);},savePrivateField:async()=>{written++;}},api:{},privateRecord:{names:[A,B],notes:["甲","乙"]},privateEdit:null,privateEntries:[A,B],baptismReps:[A],isBaptismAdmin:true,viewerMode:false,writing:false,representativesReady:true,generation:1,renderBaptismList(){},renderPrivate(){},handleSearch(){},updateRollUI(){rollUpdates++;}};
 vm.createContext(ctx);vm.runInContext(html.slice(html.indexOf("    function privateNode"),html.indexOf("    // Maintain the existing Firestore")),ctx);
 ctx.beginPrivateEdit("notes");assert.equal(ctx.privateEdit.kind,"notes");ctx.movePrivateRow(1,-1);assert.deepEqual([...ctx.privateEdit.rows],["乙","甲"]);ctx.addPrivateRow();assert.equal(ctx.privateEdit.rows.length,3);ctx.cancelPrivateEdit();assert.equal(written,0);assert.equal(ctx.privateEdit,null);
 ctx.beginPrivateEdit("names");ctx.movePrivateRow(1,-1);assert.equal(ctx.privateEdit.rows[0].original,B);ctx.cancelPrivateEdit();
 ctx.beginPrivateEdit("reps");ctx.changeRepDraft({checked:true,dataset:{entryIndex:"1"}});await ctx.savePrivateEdit();assert.equal(written,1);assert.equal(ctx.privateEdit,null);assert.equal(ctx.writing,false);assert.equal(rollUpdates,2);
 ctx.viewerMode=true;ctx.beginPrivateEdit("notes");assert.equal(ctx.privateEdit,null);
 ctx.viewerMode=false;ctx.isBaptismAdmin=false;ctx.beginPrivateEdit("names");assert.equal(ctx.privateEdit,null);
});
