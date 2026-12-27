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
  function validate(data,{allowEmptyNames=false}={}){
    const names=allowEmptyNames&&(data.names==null||(Array.isArray(data.names)&&!data.names.length))?[]:list(data.names,null);
    const result={program:list(data.program,10),communion:list(data.communion,8),reception:list(data.reception,12),names};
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
    if(!Array.isArray(notes)||notes.length>30||notes.some(n=>typeof n!=="string"||!n.trim()||n.length>4000)) throw Error("請先填寫施洗須知（每行一項）");
    const {names,...publicData}=clean;
    await api.db.runTransaction(async tx=>{
      const latest=await tx.get(api.event);
      if(!sameValue(latest.exists?latest.data():null,expected))throw Error("其他裝置已修改場次，請重新整理後重試");
      tx.set(api.event,{...clean,notes});
      tx.set(api.publicEvent,publicData);
    });
  }
  function parseEntry(entry){
    const match=entry.match(/^(.+?)（([^）]+)）$/);
    const meta=match?.[2].match(/^(.*?)｜性別:(姊妹|弟兄)｜分段:([^｜]+)｜施洗:([^｜]+)$/);
    return {name:match?match[1]:entry,district:meta?meta[1]:(match?.[2]||""),gender:meta?.[2]||"",section:meta?.[3]||"",pastor:meta?.[4]||""};
  }
  function formatEntry(row){
    const clean=Object.fromEntries(["name","district","gender","section","pastor"].map(k=>[k,String(row[k]||"").trim()]));
    if(row.original&&sameValue(parseEntry(row.original),clean))return row.original;
    const {name,district,gender,section,pastor}=clean;
    if(!name||[name,district,section,pastor].some(v=>/[<>&"\\（）]/.test(v)||v.length>200)||[name,section,pastor].some(v=>v.includes("｜"))||district.includes("｜性別:"))throw Error("請填寫姓名，並確認牧區、分段及施洗者格式");
    if(gender||section||pastor){
      if(!["姊妹","弟兄"].includes(gender)||!section||!pastor)throw Error("分段、施洗者與性別需一併填寫");
      return name+"（"+district+"｜性別:"+gender+"｜分段:"+section+"｜施洗:"+pastor+"）";
    }
    return district?name+"（"+district+"）":name;
  }
  function validatePrivateField(field,values){
    if(field==="names"){
      list(values,null);
      if(values.length>200||new Set(values).size!==values.length||values.some(v=>v.length>800))throw Error("受洗名單需 1–200 位，且不得有完全相同的資料");
    }else if(field==="notes"){
      if(!Array.isArray(values)||values.length>30||values.some(v=>typeof v!=="string"||!v.trim()||v.length>4000))throw Error("施洗須知限 30 項，每項需有內容");
    }else throw Error("無法修改此欄位");
    return values;
  }
  // Only change the selected private field. Preserve latest public/other field values.
  async function savePrivateField(api,field,values,expected){
    validatePrivateField(field,values);
    await api.db.runTransaction(async tx=>{
      const snap=await tx.get(api.event);
      if(!snap.exists)throw Error("場次資料尚未初始化");
      const latest=snap.data(), previous=latest[field]||[];
      if(!sameValue(previous,expected))throw Error("其他裝置已修改此資料，請取消並重新編輯");
      if(field==="names"){
        // Changing/deleting a representative's entry would orphan its document ID.
        // Require explicit deselection first, including concurrent selections.
        const removed=previous.filter(e=>!values.includes(e));
        const refs=removed.map(e=>api.reps.doc(encodeURIComponent(e)));
        const selected=await Promise.all(refs.map(ref=>tx.get(ref)));
        if(selected.some(d=>d.exists))throw Error("有受洗代表的資料被修改或刪除，請先取消該代表再編輯");
      }
      tx.update(api.event,{[field]:values});
    });
  }
  async function saveRepresentatives(api,expected,next,expectedNames){
    const before=new Set(expected),after=new Set(next);
    if([...after].some(e=>!expectedNames.includes(e)))throw Error("代表必須來自受洗名單");
    const changed=[...new Set([...before,...after])].filter(e=>before.has(e)!==after.has(e));
    if(!changed.length)return;
    await api.db.runTransaction(async tx=>{
      const event=await tx.get(api.event);
      if(!event.exists||!sameValue(event.data().names,expectedNames))throw Error("受洗名單已更新，請重新選擇代表");
      const refs=changed.map(e=>api.reps.doc(encodeURIComponent(e)));
      const snaps=await Promise.all(refs.map(ref=>tx.get(ref)));
      if(snaps.some((snap,i)=>snap.exists!==before.has(changed[i])))throw Error("其他裝置已修改代表，請取消後重新選擇");
      changed.forEach((e,i)=>{if(after.has(e))tx.set(refs[i],{selected:true,entry:e});else tx.delete(refs[i]);});
    });
  }
  async function toggle(api,ref,data){
    await api.db.runTransaction(async tx=>{
      const snap=await tx.get(ref);
      if(snap.exists)tx.delete(ref);
      else tx.set(ref,data);
    });
  }
  root.BaptismData={connect,role,validate,sameValue,parseImport,saveEvent,parseEntry,formatEntry,validatePrivateField,savePrivateField,saveRepresentatives,toggle,date,PROGRAM_ITEMS,ceremonyWorkers};
})(window);
