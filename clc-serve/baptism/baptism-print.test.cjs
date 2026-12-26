const test=require("node:test"),assert=require("node:assert/strict"),fs=require("node:fs"),vm=require("node:vm"),path=require("node:path");
const html=fs.readFileSync(path.join(__dirname,"index.html"),"utf8");
const source=html.slice(html.indexOf("    function closeBaptismPrint("),html.indexOf("    function renderBaptismList("));
function fixture(){
 let frames=[],prints=0,focuses=0,events={},written="",image,canvasCalls=0,overlayCalls=0;
 const timers=new Map();let id=0;
 const doc={open(){},write(s){written=s;},close(){},body:{appendChild(){}},createElement(tag){assert.equal(tag,"img");image={complete:false,naturalWidth:0,src:""};return image;}};
 const win={document:doc,focus(){focuses++;},print(){prints++;},addEventListener(type,cb){events[type]=cb;}};
 const parent={getElementById(id){if(id==="baptismProgramHost"||id==="baptismSequenceCount")return {textContent:"test"};return frames.find(f=>f.id===id&&f.isConnected);},createElement(tag){if(tag!=="iframe"){overlayCalls++;throw Error("unexpected modal");}return {style:{},isConnected:false,contentWindow:win,setAttribute(){},remove(){this.isConnected=false;}};},body:{appendChild(f){f.isConnected=true;frames.push(f);}}};
 const ctx={document:parent,isBaptismAdmin:true,viewerMode:false,privateRecord:{},privateEdit:null,writing:false,baptismGroups:[{}],privateStatus(){},console,setTimeout(fn,ms){timers.set(++id,{fn,ms});return id;},clearTimeout(id){timers.delete(id);}};
 vm.createContext(ctx);vm.runInContext(source,ctx);
 ctx.baptismPrintCanvas=()=>{canvasCalls++;return {toDataURL:()=>"data:image/png;base64,synthetic"};};
 const run=ms=>{for(const [id,t] of [...timers])if(t.ms===ms){timers.delete(id);t.fn();}};
 return {ctx,frames,run,load(){image.complete=true;image.naturalWidth=100;image.onload();},counts:()=>({prints,focuses,canvasCalls,overlayCalls}),written:()=>written,after:()=>events.afterprint?.()};
}
test("main action opens native iframe print only; one A4 page and cleanup",()=>{
 const f=fixture();f.ctx.printBaptismNames();assert.equal(f.frames.length,1);assert.match(f.written(),/@page\{size:A4 portrait;margin:0\}/);assert.equal(f.counts().prints,0);f.load();f.run(100);assert.deepEqual(f.counts(),{prints:1,focuses:1,canvasCalls:1,overlayCalls:0});f.run(4000);assert.equal(f.counts().prints,1);f.after();f.run(1000);assert.equal(f.frames[0].isConnected,false);
});
test("viewer, editor, and cancelled or revoked access never print",()=>{
 const f=fixture();f.ctx.viewerMode=true;f.ctx.printBaptismNames();assert.equal(f.frames.length,0);f.ctx.viewerMode=false;f.ctx.privateEdit={};f.ctx.printBaptismNames();assert.equal(f.frames.length,0);f.ctx.privateEdit=null;f.ctx.printBaptismNames();f.load();f.ctx.closeBaptismPrint();f.run(100);assert.equal(f.counts().prints,0);
});
test("separate PDF backup does not auto-open preview from main print",()=>{
 assert.match(html,/id="printNamesBtn" onclick="printBaptismNames\(\)"/);
 assert.match(html,/id="pdfNamesBtn" onclick="openBaptismPrintPdf\(\)"/);
 assert.match(source,/win\.focus\(\);win\.print\(\)/);
 assert.doesNotMatch(source,/window\.print\(\)/);
});
