// Shared LFAdmin interface, backed by Christmas-only delegated accounts (not DX admin_users).
import {firebaseConfig,firebaseAppName,superusers} from './firebase-config.js';
import {isOwner,accountRef} from './role-access.js?v=1';
import {isVisitorPreview} from './visitor-preview.js?v=20261229-branch';
import {getApps,initializeApp} from 'https://www.gstatic.com/firebasejs/12.4.0/firebase-app.js';
import {getAuth,onAuthStateChanged} from 'https://www.gstatic.com/firebasejs/12.4.0/firebase-auth.js';
import * as sdk from 'https://www.gstatic.com/firebasejs/12.4.0/firebase-firestore.js';
const app=getApps().find(a=>a.name===firebaseAppName)||initializeApp(firebaseConfig,firebaseAppName);
const db=sdk.getFirestore(app),auth=getAuth(app);
const accounts=()=>sdk.collection(db,'christmas2026','main','admins');
const ref=e=>accountRef(sdk,db,e);
const ownerEmail=e=>superusers.includes(String(e).trim().toLowerCase());
function authorize(email){
  if(!isOwner(auth.currentUser)||isVisitorPreview())throw Error('沒有權限管理帳號。');
  if(email&&ownerEmail(email))throw Error('固定 Superuser 不能變更。');
}
const mount=document.getElementById('permissionAdmin');
const ui=window.LFAdmin.mount(mount,{brand:'Christmas',title:'權限管理',backHref:'./',underHeader:true,themeToggle:false,categories:[{
  id:'users',icon:'👤',title:'權限管理',type:'users',
  desc:'僅授權本次聖誕季管理功能。請使用對方的 Google Email；不授予 DX 其他站台權限。固定 Superuser 不可修改。',
  superusers,roles:[{value:'admin',label:'聖誕季管理員',short:'Admin'}],
  async load(){
    authorize();
    const snap=await sdk.getDocsFromServer(accounts());
    const list=snap.docs.filter(d=>!ownerEmail(d.id)).map(d=>({...d.data(),email:d.id}));
    return [...superusers.map(email=>({email,role:'admin',active:true,name:''})),...list];
  },
  async add(d){
    authorize(d.email);
    const email=String(d.email).trim().toLowerCase(),target=ref(email);
    await sdk.runTransaction(db,async tx=>{
      if((await tx.get(target)).exists())throw Error('此帳號已存在。');
      tx.set(target,{role:'admin',active:d.active!==false,name:String(d.name||'').trim().slice(0,100),updatedAt:sdk.serverTimestamp()});
    });
  },
  async update(email,p){
    authorize(email);
    const patch={updatedAt:sdk.serverTimestamp()};
    if('name' in p)patch.name=String(p.name||'').trim().slice(0,100);
    if('active' in p)patch.active=!!p.active;
    await sdk.updateDoc(ref(email),patch);
  },
  async remove(email){authorize(email);await sdk.deleteDoc(ref(email))}
}]});
ui.setAccess(false,'正在驗證管理者身分…');
onAuthStateChanged(auth,user=>{
  const allowed=isOwner(user)&&!isVisitorPreview();
  ui.setAccess(allowed,allowed?'':'僅 Superuser 可以管理聖誕季授權帳號。請返回聖誕季登入。');
});
