const {test}=require("node:test"),assert=require("node:assert/strict"),fs=require("node:fs"),vm=require("node:vm"),path=require("node:path");
const code=fs.readFileSync(path.join(__dirname,"voice-input.v1.js"),"utf8");
function harness(native=true){
 let latest,recordings=0,tracks=0,requests=0,resolveMedia;
 class Speech{constructor(){latest=this;}start(){}stop(){this.onend?.();}abort(){this.onend?.();}}
 const win={SpeechRecognition:native?Speech:undefined,mediaDevices:{},MediaRecorder:class{},navigator:{mediaDevices:{getUserMedia(){recordings++;return new Promise(r=>resolveMedia=r);}}}};
 const button={hidden:true,setAttribute(){},addEventListener(){}},input={value:"",dispatchEvent(){}};
 const ctx={clearTimeout,setTimeout,window:win,navigator:win.navigator,location:{hostname:"clc-dx04.pages.dev"},localStorage:{getItem(){return null},setItem(){}},Event:class{},fetch(){requests++;throw Error("unexpected fetch");}};
 vm.runInNewContext(code,ctx);
 const attached=win.CLCVoice.attach({button,input,kind:"command"});return {attached,input,latest:()=>latest,recordings:()=>recordings,requests:()=>requests,tracks:()=>tracks,resolve:()=>resolveMedia({getTracks:()=>[{stop(){tracks++;}}]})};
}
test("native first, transcript fills input, no external call",()=>{const h=harness();h.attached.toggle();h.latest().onresult({results:[[{transcript:"把1和二對調"}]]});assert.equal(h.input.value,"把1和二對調");assert.equal(h.recordings(),0);h.attached.stop();assert.equal(h.attached.active(),false);});
test("native network error falls back, cancelling pending permission stops stream",async()=>{const h=harness();h.attached.toggle();h.latest().onerror({error:"network"});h.latest().onend();assert.equal(h.recordings(),1);h.attached.cancel();h.resolve();await new Promise(setImmediate);assert.equal(h.tracks(),1);assert.equal(h.requests(),0);assert.equal(h.attached.active(),false);});
test("missing native API starts AI recorder path and cancels safely",async()=>{const h=harness(false);h.attached.toggle();assert.equal(h.recordings(),1);h.attached.cancel();h.resolve();await new Promise(setImmediate);assert.equal(h.tracks(),1);});
test("AI command endpoint requires Firestore admin read and forwards instruction only",async()=>{
 const worker=fs.readFileSync(path.join(__dirname,"../../_worker.js"),"utf8");
 const body=worker.slice(worker.indexOf("async function handleBaptismCommand"),worker.indexOf("/* Gemini 聽錄音"));
 let allowed=false,seen=null,fetches=0;
 const ctx={Response,URL,fetch:async(url,options)=>{fetches++;assert.ok(url.includes("mask.fieldPaths=assistantAccessCheck"));assert.equal(options.headers.Authorization,"Bearer test.token.id");return {ok:allowed};},geminiAudio:async(key,audio,mime,prompt,opts)=>{assert.equal(audio,null);assert.equal(opts.json,true);seen=prompt;return {ok:true,text:'{"type":"swap","from":1,"to":2}'};}};
 vm.runInNewContext(body,ctx);
 const req=(token)=>({url:"https://clc-dx04.pages.dev/api/baptism-command",method:"POST",headers:new Headers(token?{Authorization:"Bearer test.token.id"}:{}),json:async()=>({kind:"notes",text:"把1和二對調"})});
 assert.equal((await ctx.handleBaptismCommand(req(false),{})).status,401);assert.equal(fetches,0);
 assert.equal((await ctx.handleBaptismCommand(req(true),{})).status,403);assert.equal(seen,null);
 allowed=true;const res=await ctx.handleBaptismCommand(req(true),{GEMINI_API_KEY:"fake"});assert.equal(res.status,200);assert.deepEqual(await res.json(),{ok:true,action:{type:"swap",from:1,to:2}});assert.match(seen,/把1和二對調/);
});
