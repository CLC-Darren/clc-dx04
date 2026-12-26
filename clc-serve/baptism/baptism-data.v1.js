/* Baptism app adapter, shares existing named Firebase auth, never grants DX-wide role. */
(function(root){
  const config={apiKey:"AIzaSyDbLv-XgOD7Q3J_wl81eXOuK9rqNAdzxM8",authDomain:"clc-dx04.firebaseapp.com",projectId:"clc-dx04"};
  const appName="clc-baptism", date="2026-12-27";
  function connect(){
    try {
      const source="firebase:authUser:"+config.apiKey+":[DEFAULT]", target="firebase:authUser:"+config.apiKey+":"+appName;
      const record=sessionStorage.getItem(source);
      if(record&&!sessionStorage.getItem(target)){
        const copy=JSON.parse(record); copy.appName=appName; sessionStorage.setItem(target,JSON.stringify(copy));
      }
    } catch (_) {}
    const app=firebase.apps.find(a=>a.name===appName)||firebase.initializeApp(config,appName);
    // Restricted roster is deliberately memory-only (shared devices must not retain private data).
    const db=app.firestore(), auth=app.auth();
    const event=db.doc("baptism_events/"+date), publicEvent=db.doc("baptism_public/"+date);
    return {db,auth,event,publicEvent,arrivals:publicEvent.collection("arrivals"),reps:event.collection("representatives")};
  }
  async function role(api,user){
    if(!user?.emailVerified)return {admin:false,super:false};
    const email=user.email.toLowerCase();
    const superuser=CLCRoles.isSuperuser({email});
    if(superuser)return {admin:true,super:true};
    const site=await api.db.doc("admin_users/"+email).get({source:"server"});
    if(site.exists&&CLCRoles.isAdmin({email,...site.data()}))return {admin:true,super:false};
    const local=await api.db.doc("baptism_admins/"+email).get({source:"server"});
    return {admin:local.exists?local.data().active===true:email==="andy.chuang@twclc.org",super:false};
  }
  function list(value,length){
    if(!Array.isArray(value)||(length!=null?value.length!==length:!value.length)
       ||value.some(v=>typeof v!=="string"||(length==null&&!v.trim())||/[<>&"\\]/.test(v))) throw Error("場次資料格式有誤");
    return value;
  }
  // 12/27 source program, ordered as the existing Firestore 10-item array.
  const PROGRAM_ITEMS=Object.freeze([
    {label:"程序報到"},{label:"司會"},
    {label:"1. 敬拜",detail:"不停湧出來、揀選、奇異恩典不再有捆綁、你愛永不變（聖餐）、讓讚美飛揚（結束送禮物）"},
    {label:"2. 讀經",detail:"羅馬書 6:3–14"},
    {label:"3. 禱告"},{label:"4. 勉勵"},{label:"5. 受洗典禮"},
    {label:"6. 領聖餐",detail:"敬拜團、聖餐人員"},
    {label:"7. 見證分享"},{label:"8. 禮物拍照",detail:"讓讚美飛揚"}
  ]);
  // Keep these five indices aligned with baptismWorker() in Firestore rules.
  const CEREMONY_ROLES=[[6,"主禮"],[1,"司會"],[4,"禱告"],[3,"讀經"],[7,"聖餐"]];
  function ceremonyWorkers(program){
    return CEREMONY_ROLES.map(([index,position])=>({name:program[index],position})).filter(w=>w.name);
  }
  function validate(data){
    const result={program:list(data.program,10),communion:list(data.communion,8),reception:list(data.reception,12),names:list(data.names,null)};
    if([...result.communion,...result.reception,...ceremonyWorkers(result.program).map(w=>w.name)].some(n=>n.includes("/"))) throw Error("服事姓名不能包含斜線");
    return result;
  }
  function parseImport(doc){
    const fields=doc?.fields;
    if(!fields) throw Error("請選擇 Firestore JSON 場次匯入檔");
    return validate(Object.fromEntries(["program","communion","reception","names"].map(k=>[k,fields[k]?.arrayValue?.values?.map(v=>v.stringValue)])));
  }
  // Firestore maps do not guarantee insertion order across get() / transaction.get().
  // Compare keys and values structurally; array order (including baptism sequence) remains significant.
  function sameValue(a,b){
    if(a===b)return true;
    if(a==null||b==null||typeof a!=="object"||typeof b!=="object")return false;
    if(Array.isArray(a)||Array.isArray(b)){
      return Array.isArray(a)&&Array.isArray(b)&&a.length===b.length&&a.every((v,i)=>sameValue(v,b[i]));
    }
    const keys=Object.keys(a);
    return keys.length===Object.keys(b).length&&keys.every(k=>Object.prototype.hasOwnProperty.call(b,k)&&sameValue(a[k],b[k]));
  }
  async function saveEvent(api,data,notes,expected){
    const clean=validate(data);
    if(!Array.isArray(notes)||!notes.length||notes.length>30||notes.some(n=>typeof n!=="string"||!n.trim()||n.length>4000)) throw Error("請先填寫施洗須知（每行一項）");
    const {names,...publicData}=clean;
    await api.db.runTransaction(async tx=>{
      const latest=await tx.get(api.event);
      if(!sameValue(latest.exists?latest.data():null,expected))throw Error("其他裝置已修改場次，請重新整理後重試");
      tx.set(api.event,{...clean,notes});
      tx.set(api.publicEvent,publicData);
    });
  }
  async function toggle(api,ref,data){
    await api.db.runTransaction(async tx=>{
      const snap=await tx.get(ref);
      if(snap.exists)tx.delete(ref);
      else tx.set(ref,data);
    });
  }
  root.BaptismData={connect,role,validate,parseImport,saveEvent,toggle,date,PROGRAM_ITEMS,ceremonyWorkers};
})(window);
