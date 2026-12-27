const test=require("node:test"),assert=require("node:assert/strict"),fs=require("node:fs"),vm=require("node:vm");
const context={window:{},console};vm.createContext(context);vm.runInContext(fs.readFileSync(require("node:path").join(__dirname,"baptism-data.v1.js"),"utf8"),context);
const data=context.window.BaptismData;
const commands=require("./baptism-commands.v1.js");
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
 const make=()=>({hidden:false,disabled:false,textContent:"",value:"",children:[],dataset:{},classList:{toggle(){}},append(...v){this.children.push(...v)},replaceChildren(){this.children=[]},setAttribute(){},querySelectorAll(){return []},focus(){}});
 const doc={getElementById(id){if(!nodes.has(id))nodes.set(id,make());return nodes.get(id)},createElement(){return make()},querySelectorAll(){return []},querySelector(){return null}};
 let written=0,rollUpdates=0;const bindings=[];const reorder=(host,opts)=>bindings.push({host,opts});
 const ctx={document:doc,window:{clcReorder:reorder},clcReorder:reorder,BaptismCommands:commands,BaptismData:{...data,saveRepresentatives:async(_api,prior,next,expected)=>{written++;assert.deepEqual([...prior],[A]);assert.deepEqual([...next],[A,B]);assert.deepEqual([...expected],[A,B]);},savePrivateField:async()=>{written++;}},api:{},privateRecord:{names:[A,B],notes:["甲","乙"]},baptismGroups:[{}],privateEdit:null,privateEntries:[A,B],baptismReps:[A],isBaptismAdmin:true,viewerMode:false,writing:false,workerEditMode:false,representativesReady:true,generation:1,updateWorkerEditTools(){},renderBaptismList(){},renderPrivate(){},handleSearch(){},updateRollUI(){rollUpdates++;}};
 vm.createContext(ctx);vm.runInContext(html.slice(html.indexOf("    function privateNode"),html.indexOf("    // Maintain the existing Firestore")),ctx);
 ctx.beginPrivateEdit("notes");assert.equal(ctx.privateEdit.kind,"notes");ctx.movePrivateRow(ctx.privateEdit.ids[1],ctx.privateEdit.ids[0],false);assert.deepEqual([...ctx.privateEdit.rows],["乙","甲"]);ctx.addPrivateRow();assert.equal(ctx.privateEdit.rows.length,3);nodes.get("notesCommand").value="把1 和二對調";ctx.applyPrivateCommand("notes");assert.deepEqual([...ctx.privateEdit.rows].slice(0,2),["甲","乙"]);ctx.cancelPrivateEdit();assert.equal(written,0);assert.equal(ctx.privateEdit,null);
 ctx.beginPrivateEdit("names");assert.equal(bindings.length,2);assert(bindings[1].opts.allowed());bindings[1].opts.move(ctx.privateEdit.ids[1],ctx.privateEdit.ids[0],false);assert.equal(ctx.privateEdit.rows[0].original,B);nodes.get("namesCommand").value="第1號移到第2號後面";ctx.applyPrivateCommand("names");assert.equal(ctx.privateEdit.rows[0].original,A);ctx.cancelPrivateEdit();assert(!bindings[1].opts.allowed());
 ctx.beginPrivateEdit("notes");let aiCalls=0;ctx.baptismAuth={currentUser:{getIdToken:async()=>"fake.token"}};ctx.fetch=async(url,opts)=>{aiCalls++;assert.equal(url,"/api/baptism-command");assert.deepEqual(JSON.parse(opts.body),{kind:"notes",text:"第二點和第一點請互相交換一下"});return {ok:true,json:async()=>({ok:true,action:{type:"swap",from:2,to:1}})};};nodes.get("notesCommand").value="第二點和第一點請互相交換一下";await ctx.applyPrivateCommand("notes");assert.equal(aiCalls,1);assert.deepEqual([...ctx.privateEdit.rows],["乙","甲"]);assert.equal(written,0);ctx.cancelPrivateEdit();
 ctx.beginPrivateEdit("reps");ctx.changeRepDraft({checked:true,dataset:{entryIndex:"1"}});await ctx.savePrivateEdit();assert.equal(written,1);assert.equal(ctx.privateEdit,null);assert.equal(ctx.writing,false);assert.equal(rollUpdates,2);
 ctx.viewerMode=true;ctx.beginPrivateEdit("notes");assert.equal(ctx.privateEdit,null);
 ctx.viewerMode=false;ctx.isBaptismAdmin=false;ctx.beginPrivateEdit("names");assert.equal(ctx.privateEdit,null);
});

test("explicit command dry-run, stable ordering, Chinese speech variants, ambiguous group rejection",()=>{
 const rows=Array.from({length:46},(_,i)=>({name:"person"+i,section:i<6?"1. 點水禮":"2. 兒主牧區",pastor:i<6?"pastorA":"pastorB"})),ids=rows.map((_,i)=>"r"+i);
 const result=commands.apply("3 號牌到 41號後面","names",rows,ids);
 assert.equal(result.ids[40],"r2");assert.equal(result.ids[39],"r40");assert.equal(rows[2].name,"person2");assert.equal(ids[2],"r2");
 assert.deepEqual(commands.parse("請三號排到四十一號後面。","names"),{type:"move",from:3,to:41,after:true});
 const change=commands.apply("第8號換成點水里","names",rows,ids);
 assert.equal(change.rows[6].section,"1. 點水禮");assert.equal(change.rows[6].pastor,"pastorA");assert.equal(change.ids[6],"r7");
 assert.equal(rows[7].section,"2. 兒主牧區");
 assert.throws(()=>commands.apply("183號移到41號後面","names",rows,ids),/找不到/);
 assert.throws(()=>commands.apply("第8號換成點水禮","names",rows.map((r,i)=>i===1?{...r,pastor:"different"}:r),ids),/多個/);
 assert.deepEqual(commands.apply("第3項移到第1項前面","notes",["a","b","c"],["x","y","z"]).rows,["c","a","b"]);
 assert.deepEqual(commands.apply("把1 和二對調","notes",["a","b","c"],["x","y","z"]).rows,["b","a","c"]);
 assert.deepEqual(commands.applyAction({type:"swap",from:1,to:3},"notes",["a","b","c"],["x","y","z"]).ids,["z","y","x"]);
 assert.throws(()=>commands.applyAction({type:"group",from:1,group:"點水禮"},"notes",["a"],["x"]),/無效/);
 assert.throws(()=>commands.applyAction({type:"move",from:1,to:2},"notes",["a","b"],["x","y"]),/前後/);
 assert.throws(()=>commands.apply("刪掉所有名單","names",rows,ids),/未能辨識/);
});
