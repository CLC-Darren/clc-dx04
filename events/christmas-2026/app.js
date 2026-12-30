// 2026 CLC Christmas：所有表單免登入，新增即公開；只有兩位 Superuser 可刪除。
import {renderPhotoSocial,sharedPhoto} from './photo-social.js?v=20261120-reaction-hold';
import {firebaseConfig,firebaseAppName} from './firebase-config.js';
import {emailOf,isOwner,hasChristmasAccess,watchChristmasAccess} from './role-access.js?v=1';
import {bindMenuDismiss} from './menu-dismiss.js?v=1';
import {isVisitorPreview,setVisitorPreview} from './visitor-preview.js?v=20261229-branch';
import {accessState,canViewEvent,canSubmitEvent,onAccessChange,startEventAccess,setEventAccess} from './event-access.js?v=20261229';
import {createFeedbackController} from './feedback.js?v=20261230-name';
import {countReportBranches,countServicesByBranch,missingCountServices,schedule} from './count-services.js';
const configured=!Object.values(firebaseConfig).some(v=>!v||String(v).includes('PASTE_'));
const [appSDK,authSDK,dbSDK]=configured?await Promise.all([
  import('https://www.gstatic.com/firebasejs/12.4.0/firebase-app.js'),
  import('https://www.gstatic.com/firebasejs/12.4.0/firebase-auth.js'),
  import('https://www.gstatic.com/firebasejs/12.4.0/firebase-firestore.js')
]):[{},{},{}];
const {initializeApp,getApps}=appSDK;
const {getAuth,GoogleAuthProvider,signInWithPopup,signInWithRedirect,getRedirectResult,signOut,onAuthStateChanged}=authSDK;
const {getFirestore,collection,doc,addDoc,setDoc,deleteDoc,onSnapshot,getDocFromServer,serverTimestamp,runTransaction,updateDoc}=dbSDK;
const $=id=>document.getElementById(id);
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const localPrefix='clc_christmas_2026_public_';
const seed=[
  {id:'central',type:'central',title:'中央統一提供',owner:'中央統籌',description:'餐點兌換券原則兌換至 12 月底；各分堂可彈性評估延長。',couponStatus:'待確認',stickerStatus:'待確認',notes:''},
  {id:'honghui-kit',type:'supplies',title:'宏匯｜禮物與茶點',owner:'中央統籌',description:'預估 600 位新朋友；接待桌提供小點心、飲料。',giftCount:'600',giftStatus:'待確認',refreshmentStatus:'待確認',notes:''},
  {id:'honghui-sa1',type:'session',title:'12/19（六）下午｜學青',owner:'立元牧師',description:'第一場；學青窗口尚待確認。',leader:'待確認',team:'學青',people:'',notes:''},
  {id:'honghui-sa2',type:'session',title:'12/19（六）晚上｜社青',owner:'立元牧師',description:'第二場；社青欣芳配搭。',leader:'欣芳',team:'社青',people:'',notes:''},
  {id:'honghui-su1',type:'session',title:'12/20（日）早上',owner:'惠卿姊妹',description:'第三場；江翠 4 位＋新莊 4 位。江翠坤岳協調，新莊窗口待確認。',leader:'江翠坤岳／新莊待確認',team:'江翠4＋新莊4',people:'8',notes:''},
  {id:'honghui-su2',type:'session',title:'12/20（日）下午',owner:'惠卿姊妹',description:'第四場；江翠 4 位＋林口 4 位。江翠坤岳協調，林口窗口待確認。',leader:'江翠坤岳／林口待確認',team:'江翠4＋林口4',people:'8',notes:''}
];
const fields={
  central:[['couponStatus','餐點兌換券狀態','select',['待確認','準備中','已完成']],['stickerStatus','聖誕季貼紙狀態','select',['待確認','準備中','已完成']],['notes','補充說明','textarea']],
  supplies:[['giftCount','預估禮物份數','number'],['giftStatus','小禮物準備狀態','select',['待確認','準備中','已完成']],['refreshmentStatus','點心／飲料狀態','select',['待確認','準備中','已完成']],['notes','補充說明','textarea']],
  session:[['leader','現場 Leader／配搭窗口','text'],['team','接待人力分配','text'],['people','預計同工人數','number'],['notes','待確認事項／備註','textarea']]
};
const state={db:null,auth:null,authReady:false,authBusy:false,user:null,sections:new Map(),updates:new Map(),counts:new Map(),countsReady:false,centralAssets:new Map(),current:null,sending:false};
let feedbackController=null,analyticsController=null;
let delegatedEmail='',stopRoleWatch=()=>{},roleEpoch=0;
const isAdminUser=user=>isOwner(user)||!!(emailOf(user)&&emailOf(user)===delegatedEmail);
const admin=()=>isAdminUser(state.user)&&!isVisitorPreview();
const collectionRef=name=>collection(state.db,'christmas2026','main',name);
const docRef=(name,id)=>doc(state.db,'christmas2026','main',name,id);
const sortTime=r=>r?.submittedAt?.seconds??r?.createdAt?.seconds??0;
// Voucher notes reuse the admin-protected central update schema without changing work progress.
const voucherNotePrefix='voucher-note-';
const isVoucherNote=record=>record.sectionId==='central'&&record.id.startsWith(voucherNotePrefix);
const sortedUpdates=()=>[...state.updates.entries()].map(([id,v])=>({...v,id})).filter(record=>!isVoucherNote(record)).sort((a,b)=>sortTime(b)-sortTime(a));
const latestFor=id=>sortedUpdates().find(r=>r.sectionId===id);
const baseFor=id=>seed.find(s=>s.id===id);
function getSection(id){const s=baseFor(id);if(!s)return null;const old=state.sections.get(id)||{},latest=latestFor(id);return {...s,...old,...(latest?.fields||{}),lastUpdateId:latest?.id,hasContent:!!latest||!!state.sections.has(id),reporter:latest?.reporter||''}}
const prettyTime=t=>{try{const d=t?.toDate?t.toDate():t?new Date(t):null;return d&&!Number.isNaN(d.getTime())?new Intl.DateTimeFormat('zh-TW',{month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit',timeZone:'Asia/Taipei'}).format(d):''}catch{return ''}};
let timer;
function toast(msg){const el=$('toast');el.textContent=msg;el.classList.add('show');clearTimeout(timer);timer=setTimeout(()=>el.classList.remove('show'),5500)}
function notice(msg,warning=false){const el=$('connectionNotice');el.textContent=msg;el.classList.toggle('warn',warning)}
const safeMsg=e=>String(e?.code||e?.message||'未知錯誤').slice(0,180);
function card(item){let content='';if(item.type==='session')content=`<p>主責：${esc(item.owner)}　|　現場：${esc(item.leader||'待確認')}</p><p class="smallmeta">${esc(item.team||item.description)}${item.people?' · 同工 '+esc(item.people)+' 人':''}</p>`;
  else if(item.type==='central')content=`<p>餐點券：${esc(item.couponStatus||'待確認')} · 貼紙：${esc(item.stickerStatus||'待確認')}</p><p class="smallmeta">${esc(item.description)}</p>`;
  else content=`<p>禮物：${esc(item.giftStatus||'待確認')} · 點心／飲料：${esc(item.refreshmentStatus||'待確認')}</p><p class="smallmeta">${esc(item.description)}</p>`;
  if(item.notes)content+=`<p class="smallmeta">備註：${esc(item.notes)}</p>`;
  const when=item.lastUpdateId?prettyTime(state.updates.get(item.lastUpdateId)?.submittedAt):'';
  const centralLocked=(item.type==='central'&&!admin())||!canSubmitEvent(admin());
  return `<article class="item-card"><div class="item-top"><span class="kicker">${item.type==='session'?'SESSION':'SUPPORT'}</span><span class="status ${item.hasContent?'confirmed':'draft'}">${item.hasContent?'已公開':'待補資料'}</span></div><h4>${esc(item.title)}</h4>${content}<div class="item-bottom"><small class="smallmeta">${centralLocked?(!canSubmitEvent(admin())?'填報已關閉':'僅管理者可更新'):when?'最近更新 '+esc(when):'開放免登入填寫'}</small>${centralLocked?'':`<button class="card-button" type="button" data-edit="${esc(item.id)}">填寫／更新</button>`}</div>${admin()&&(item.lastUpdateId||state.sections.has(item.id))?`<div class="admin-actions"><button type="button" class="admin-remove" data-remove-section="${esc(item.id)}">管理者刪除${item.lastUpdateId?'最新填報':'舊資料'}</button></div>`:''}</article>`;
}
function renderSections(){for(const id of ['centralCards','honghuiCards'])$(id).innerHTML='';for(const s of seed){const item=getSection(s.id);$(s.type==='central'?'centralCards':'honghuiCards').insertAdjacentHTML('beforeend',card(item))}document.querySelectorAll('[data-edit]').forEach(b=>b.addEventListener('click',()=>openEditor(b.dataset.edit)));document.querySelectorAll('[data-remove-section]').forEach(b=>b.addEventListener('click',()=>removeSection(b.dataset.removeSection)));renderRecent()}
function renderCountReminders(){
  const missing=state.countsReady?missingCountServices([...state.counts.values()]):{};
  for(const link of $('heroCountBreakdown').querySelectorAll('[data-count-branch]')){
    const services=missing[link.dataset.countBranch]||[];
    const description=services.length?'本週尚未回報：'+services.join('、'):'';
    link.classList.toggle('count-overdue',!!description);
    link.title=description;
    const label=link.dataset.countBranch+'，'+link.dataset.countTotal+' 人，查看回報紀錄';
    link.setAttribute('aria-label',description?label+'。'+description:label);
  }
}
function renderCounts(){const reports=[...state.counts.entries()].map(([id,v])=>({...v,id})).sort((a,b)=>sortTime(b)-sortTime(a));const total=reports.reduce((n,r)=>n+Math.max(0,Number(r.count)||0),0);
  $('totalPeople').textContent=total.toLocaleString('zh-TW');
  $('heroPeople').textContent=total.toLocaleString('zh-TW');
  $('heroCountMeta').hidden=!reports.length;
  $('heroCountMeta').textContent=reports.length?`最近回報：${reports[0].branch} · ${reports[0]['service']} · ${prettyTime(reports[0].createdAt)}`:'';
  const groups=['江翠','新莊','林口','宏匯聖誕'];
  $('heroCountBreakdown').innerHTML=groups.map(branch=>{
    const key=Object.keys(countReportBranches).find(id=>countReportBranches[id]===branch);
    const total=reports.filter(row=>row.branch===branch).reduce((sum,row)=>sum+Math.max(0,Number(row.count)||0),0).toLocaleString('zh-TW');
    const label=`<b>${esc(branch)}</b> ${total}`;
    return key?`<a href="./count-reports?branch=${key}" data-count-branch="${esc(branch)}" data-count-total="${total}" aria-label="${esc(branch)}，${total} 人，查看回報紀錄">${label} ↗</a>`:`<span>${label}</span>`;
  }).join('');
  renderRecent();
}
function renderRecent(){
  const canView=admin();
  document.querySelectorAll('[data-admin-activity]').forEach(el=>{el.hidden=!canView});
  if(!canView){
    $('pendingList').replaceChildren();
    $('logList').replaceChildren();
    return;
  }
  const latest=seed.map(s=>latestFor(s.id)).filter(Boolean).sort((a,b)=>sortTime(b)-sortTime(a));$('pendingList').innerHTML=latest.length?latest.map(r=>`<div class="activity-item"><div><b>${esc(baseFor(r.sectionId)?.title||r.sectionId)}</b><small>${esc(r.reporter||'未署名')} · ${esc(prettyTime(r.submittedAt))} · 已公開</small></div></div>`).join(''):'<p class="empty">目前尚無工作項目更新。</p>';
  const history=[...sortedUpdates().map(r=>({...r,kind:'update',label:baseFor(r.sectionId)?.title||r.sectionId})),...[...state.counts.entries()].map(([id,r])=>({...r,id,kind:'count',label:`${r.branch||''} · ${r.date||''} · ${r.count||0} 人`}))].sort((a,b)=>sortTime(b)-sortTime(a)).slice(0,30);
  $('logList').innerHTML=history.length?history.map(r=>`<div class="activity-item"><div><b>${esc(r.label)}</b><small>${esc(r.reporter||'未署名')} · ${esc(prettyTime(r.submittedAt||r.createdAt))}</small></div>${admin()?`<button type="button" class="admin-remove" data-delete-record="${esc(r.kind+'|'+r.id)}">刪除</button>`:''}</div>`).join(''):'<p class="empty">目前尚無提交紀錄。</p>';
  document.querySelectorAll('[data-delete-record]').forEach(b=>b.addEventListener('click',()=>{const [kind,id]=b.dataset.deleteRecord.split('|');kind==='count'?removeCount(id):removeUpdate(id)}));
}
function renderAccountButton(){
  const button=$('authButton');
  const authenticatedAdmin=isAdminUser(state.user),preview=authenticatedAdmin&&isVisitorPreview();
  const previewButton=$('visitorPreviewButton'),summary=$('accountMenu').querySelector('summary');
  button.disabled=!configured||!state.authReady||state.authBusy;
  button.hidden=preview;
  $('permissionButton').hidden=!(isOwner(state.user)&&!preview);
  $('permissionButton').disabled=state.authBusy;
  $('authButtonLabel').textContent=!configured?'待設定 Firebase':authenticatedAdmin?'管理者登出':'管理者登入';
  button.dataset.signedIn=String(authenticatedAdmin);
  previewButton.hidden=!authenticatedAdmin;
  previewButton.disabled=state.authBusy;
  const exportButton=$('exportAllButton');
  exportButton.hidden=!admin();exportButton.disabled=!!state.exportBusy||state.authBusy;
  $('visitorPreviewLabel').textContent=preview?'返回管理員模式':'檢視模式';
  previewButton.setAttribute('aria-pressed',String(preview));
  summary.setAttribute('aria-label',preview?'帳號選單（訪客檢視中）':'帳號選單');
  summary.title=preview?'訪客檢視中 · 開啟選單返回管理員':'帳號選單';
  $('accountMenu').classList.toggle('visitor-preview',preview);
  $('accountMenu').classList.toggle('analytics-login-required',configured&&state.authReady&&!state.authBusy&&!authenticatedAdmin&&location.hash==='#analytics');
}
function renderLogin(){renderAccountButton();renderAccessUI();syncLineSummary();$('countSubmit').disabled=!configured||!canSubmitEvent(admin());$('formRole').textContent='免登入 · 直接公開';if(!configured)notice('目前尚未設定 Firebase，請先完成 firebase-config.js 與 Firestore Rules。',true);else notice('一般填報免登入，送出後立即公開；活動回饋需經管理員審核。');renderSections();renderCounts();renderCentralAssets();feedbackController?.sync();analyticsController?.sync();if(admin()&&state.db&&location.hash==='#analytics')openAnalytics()}
function formField([name,label,type,options],value){const v=esc(value??'');if(type==='select')return `<label>${esc(label)}<select name="${name}">${options.map(s=>`<option ${s===String(value)?'selected':''}>${esc(s)}</option>`).join('')}</select></label>`;if(type==='textarea')return `<label class="full">${esc(label)}<textarea name="${name}" maxlength="1200">${v}</textarea></label>`;return `<label>${esc(label)}<input name="${name}" type="${type}" ${type==='number'?'min="0" max="5000" step="1"':'maxlength="250"'} value="${v}"></label>`}
function readEditor(){const s=baseFor(state.current);if(!s)return null;const form=new FormData($('editForm'));const obj={};for(const [name] of fields[s.type])obj[name]=String(form.get(name)||'').trim();return obj}
function saveLocal(){if(!state.current)return;try{localStorage.setItem(localPrefix+state.current,JSON.stringify({fields:readEditor(),reporter:$('editReporter').value.trim()}))}catch{}}
function openEditor(id){if(!canSubmitEvent(admin()))return toast('填報已關閉');if(id==='central'&&!admin())return toast('中央提供只允許管理者登入後更新。');const item=getSection(id);if(!item)return;state.current=id;$('editTitle').textContent=item.title;$('editKicker').textContent=item.type==='session'?'HONGHUI SESSION':'PROJECT UPDATE';let cached=null;try{cached=JSON.parse(localStorage.getItem(localPrefix+id)||'null')}catch{}
  const actual={...item,...(cached?.fields||{})};$('editFields').innerHTML=`<div class="read-only" style="grid-column:1/-1">${esc(item.description)}<br>負責／窗口：${esc(item.owner)}</div>`+fields[item.type].map(f=>formField(f,actual[f[0]])).join('');$('editReporter').value=cached?.reporter||'';
  $('editFields').querySelectorAll('input,textarea,select').forEach(el=>{el.disabled=false;el.addEventListener('input',saveLocal);el.addEventListener('change',saveLocal)});$('editReporter').oninput=saveLocal;$('submitReview').disabled=!configured;$('saveInfo').textContent='免登入填寫。尚未送出的內容會保存在此瀏覽器；按「送出並公開」後立即顯示。';$('editDialog').showModal()}
async function submitSection(){if(!canSubmitEvent(admin()))return toast('填報已關閉');if(!state.db||!state.current||state.sending)return;if(state.current==='central'&&!admin())return toast('中央提供必須由管理者登入後提交。');const id=state.current,entry=readEditor(),reporter=$('editReporter').value.trim();if(reporter.length>50){toast('填報人最多 50 字');return}state.sending=true;$('submitReview').disabled=true;
  try{const ref=await addDoc(collectionRef('publicUpdates'),{sectionId:id,fields:entry,reporter,submittedAt:serverTimestamp()});localStorage.removeItem(localPrefix+id);$('editDialog').close();toast('已送出！資訊已公開。');try{const result=await getDocFromServer(ref);if(result.exists()){state.updates.set(ref.id,result.data());renderSections()}}catch(e){console.warn('published but readback failed',e);toast('已儲存 Firebase，但讀取同步稍慢，請稍後重新整理；不要重複送出。')}}catch(e){toast('送出失敗：'+safeMsg(e))}finally{state.sending=false;$('submitReview').disabled=false}}
async function submitCount(e){e.preventDefault();if(!canSubmitEvent(admin()))return toast('填報已關閉');if(!state.db)return toast('Firebase 尚未設定');const f=new FormData(e.currentTarget),date=String(f.get('date')||''),branch=String(f.get('branch')||''),service=String(f.get('service')||''),reporter=String(f.get('reporter')||'').trim(),note=String(f.get('note')||'').trim(),count=Number(f.get('count'));
  if(!schedule.some(d=>d[0]===date)||!branch||!service||!reporter||reporter.length>50||!Number.isInteger(count)||count<0||count>5000)return toast('請填寫完整且有效的人數資料');
  if(['2026-12-19','2026-12-20'].includes(date)!==(branch==='宏匯聖誕'))return toast('宏匯聖誕僅適用 12/19–12/20，其他日期請選分堂');
  const allowedServices=branch==='宏匯聖誕'?(countHonghuiServices[date]||[]):(countServicesByBranch[branch]||[]);
  if(!allowedServices.includes(service))return toast('所選場次與分堂不符，請重新選擇');
  const button=$('countSubmit');button.disabled=true;try{const ref=await addDoc(collectionRef('counts'),{date,branch,service,reporter,note,count,createdAt:serverTimestamp()});$('countForm').reset();refreshCountBranch();document.getElementById('countDialog')?.close();toast('人數回報已儲存，正在同步首頁總數…');try{const result=await getDocFromServer(ref);if(result.exists()){state.counts.set(ref.id,result.data());renderCounts();toast('人數回報完成！首頁新朋友總數已更新。');$('heroPeople').scrollIntoView({behavior:'smooth',block:'center'})}}catch(err){console.warn('count readback',err);toast('已儲存 Firebase，但讀取同步稍慢；請勿重複送出。')}}catch(err){toast('回報失敗：'+safeMsg(err))}finally{button.disabled=false}}
// In-page confirmation works even when native window.confirm is blocked in an embedded app.
const recordDeleteDialog=$('recordDeleteDialog'),recordDeleteConfirm=$('recordDeleteConfirm'),recordDeleteCancel=$('recordDeleteCancel'),recordDeleteStatus=$('recordDeleteStatus');
let deleteTarget=null,deleteBusy=false;
const deleteSources={counts:()=>state.counts,publicUpdates:()=>state.updates,sections:()=>state.sections};
function requestRecordDelete(source,id,message){
  if(!admin()){toast('僅管理員可刪除資料');return}
  if(!state.db||!(source==='feedback'?feedbackController?.hasRecord(id):deleteSources[source]?.().has(id))){toast('找不到此筆紀錄，請重新整理後再試。');return}
  if(deleteBusy)return;
  deleteTarget={source,id};
  $('recordDeleteMessage').textContent=message;
  recordDeleteStatus.textContent='';
  if(!recordDeleteDialog.open)recordDeleteDialog.showModal();
}
recordDeleteCancel.addEventListener('click',()=>{if(!deleteBusy)recordDeleteDialog.close()});
recordDeleteDialog.addEventListener('cancel',event=>{if(deleteBusy)event.preventDefault()});
recordDeleteDialog.addEventListener('close',()=>{deleteTarget=null;recordDeleteStatus.textContent=''});
recordDeleteConfirm.addEventListener('click',async()=>{
  if(deleteBusy||!deleteTarget||!admin())return;
  const {source,id}=deleteTarget;
  deleteBusy=true;recordDeleteConfirm.disabled=true;recordDeleteCancel.disabled=true;
  recordDeleteStatus.textContent='正在刪除…';
  try{
    await deleteDoc(docRef(source,id));
    if(source==='feedback')feedbackController?.removedRecord(id);
    else{
      deleteSources[source]().delete(id);
      if(source==='counts')renderCounts();else{renderSections();renderVoucherNote()}
    }
    recordDeleteDialog.close();toast('已刪除此筆紀錄');
  }catch(error){
    recordDeleteStatus.textContent='刪除失敗：'+(error.code==='permission-denied'?'Firebase 權限不足，請確認管理員登入及線上規則。':safeMsg(error));
  }finally{deleteBusy=false;recordDeleteConfirm.disabled=false;recordDeleteCancel.disabled=false}
});
function removeUpdate(id){requestRecordDelete('publicUpdates',id,'確定刪除此筆工作填報？刪除後無法復原。')}
function removeSection(sectionId){const latest=latestFor(sectionId);if(latest)return removeUpdate(latest.id);requestRecordDelete('sections',sectionId,'確定刪除此項原有資料？刪除後無法復原。')}
function removeCount(id){requestRecordDelete('counts',id,'確定刪除此筆人數回報？刪除後總數會同步更新，且無法復原。')}
// 新人人數回報：場次依分堂切換；宏匯聖誕保留原本的四場安排。
const countHonghuiServices={
  '2026-12-19':['週六下午（學青）','週六晚上（社青）'],
  '2026-12-20':['週日早上','週日下午']
};
function refreshCountService(){
  const branch=$('countBranch').value,date=$('countDate').value,sel=$('countService'),previous=sel.value;
  const options=branch==='宏匯聖誕'?(countHonghuiServices[date]||[]):(countServicesByBranch[branch]||[]);
  sel.innerHTML='<option value="">選擇場次</option>'+options.map(s=>`<option value="${esc(s)}">${esc(s)}</option>`).join('');
  if(options.includes(previous))sel.value=previous;
  sel.disabled=!options.length;
}
function refreshCountBranch(){
  const date=$('countDate').value,sel=$('countBranch'),previous=sel.value;
  const options=!date?[]:countHonghuiServices[date]?['宏匯聖誕']:['江翠','新莊','林口'];
  sel.innerHTML='<option value="">選擇分堂</option>'+options.map(s=>`<option value="${esc(s)}">${esc(s)}</option>`).join('');
  if(options.length===1)sel.value=options[0];
  else if(options.includes(previous))sel.value=previous;
  sel.disabled=!options.length;
  refreshCountService();
}
function setupForm(){
  const sel=$('countDate');
  for(const [id,label] of schedule){const opt=document.createElement('option');opt.value=id;opt.textContent=label;sel.appendChild(opt)}
  sel.addEventListener('change',refreshCountBranch);
  $('countBranch').addEventListener('change',refreshCountService);
  refreshCountBranch();
  $('countForm').addEventListener('submit',submitCount);
  $('closeDialog').addEventListener('click',()=>$('editDialog').close());
  $('editDialog').addEventListener('close',()=>{state.current=null});
  $('editForm').addEventListener('submit',e=>e.preventDefault());
  $('submitReview').addEventListener('click',submitSection)
}

// Central supplies: independent photo documents allow albums without the Firestore 1 MiB document limit.
// Previous one-photo records are read as legacy items so no existing uploads are lost.
let centralShare=sharedPhoto('supply');
const centralAssetIds=['sticker','voucher'];
const MAX_CENTRAL_IMAGE_LENGTH=180000;
const albumState={photos:new Map(),activeId:null,index:0,busy:new Set()};
const validCentralImage=data=>typeof data==='string'&&data.length<=220000&&/^data:image\/jpeg;base64,[A-Za-z0-9+/=]+$/.test(data);
const centralPhotoRef=(albumId,photoId)=>doc(state.db,'christmas2026','main','centralAssets',albumId,'photos',photoId);
function getAlbum(id){
  const result=[];
  const legacy=state.centralAssets.get(id);
  if(validCentralImage(legacy?.imageData))result.push({id:'legacy',legacy:true,imageData:legacy.imageData,createdAt:legacy.updatedAt});
  const photos=albumState.photos.get(id)||new Map();
  for(const [photoId,p] of photos){if(validCentralImage(p.imageData))result.push({id:photoId,legacy:false,imageData:p.imageData,createdAt:p.createdAt})}
  // Stable order: older first; legacy always first. New uploads append on the right.
  return result.sort((a,b)=>a.legacy?-1:b.legacy?1:((a.createdAt?.seconds||0)-(b.createdAt?.seconds||0)) || a.id.localeCompare(b.id));
}
function renderCentralAssets(){
  for(const id of centralAssetIds){
    const pictures=getAlbum(id),cover=pictures[0],count=pictures.length;
    const image=$('centralAssetImg-'+id),empty=$('centralAssetEmpty-'+id),open=$('centralAssetOpen-'+id);
    renderPhotoSocial($('centralPhotoSocial-'+id),cover&&{
      kind:'supply',album:id,src:cover.imageData
    });
    if(cover)image.src=cover.imageData;else image.removeAttribute('src');
    image.hidden=!cover;empty.hidden=!!cover;open.disabled=!cover;
    open.classList.toggle('has-multiple',count>1);
    $('centralAssetCount-'+id).hidden=!count;
    $('centralAssetCount-'+id).textContent=count+' 張照片';
    $('centralAssetHint-'+id).hidden=!count;
    $('centralAssetMeta-'+id).textContent=count?('已提供 '+count+' 張 · 點擊翻閱'):'尚未提供';
    $('centralAssetControls-'+id).hidden=!admin();
    $('centralAssetDrop-'+id).classList.toggle('uploading',albumState.busy.has(id));
  }
  if(albumState.activeId)renderCentralGallery();
  if(centralShare&&centralAssetIds.includes(centralShare.album)){
    const index=getAlbum(centralShare.album).findIndex(photo=>photo.id===centralShare.photo);
    if(index!==-1){
      const {album}=centralShare;
      centralShare=null;
      openCentralGallery(album,index);
    }
  }
}
async function compressCentralAsset(file){
  if(!['image/jpeg','image/png','image/webp'].includes(file.type))throw Error('僅支援 JPG、PNG、WebP 照片');
  if(file.size>12*1024*1024)throw Error('單張照片請勿超過 12 MB');
  const blob=URL.createObjectURL(file);
  try{
    const image=await new Promise((resolve,reject)=>{const im=new Image();im.onload=()=>resolve(im);im.onerror=()=>reject(Error('圖片無法開啟'));im.src=blob});
    let side=960,quality=.80;
    for(let attempt=0;attempt<12;attempt++){
      const ratio=Math.min(1,side/Math.max(image.naturalWidth,image.naturalHeight));
      const canvas=document.createElement('canvas');
      canvas.width=Math.max(1,Math.round(image.naturalWidth*ratio));
      canvas.height=Math.max(1,Math.round(image.naturalHeight*ratio));
      const ctx=canvas.getContext('2d');if(!ctx)throw Error('瀏覽器無法壓縮圖片');
      ctx.fillStyle='#ffffff';ctx.fillRect(0,0,canvas.width,canvas.height);
      ctx.drawImage(image,0,0,canvas.width,canvas.height);
      const result=canvas.toDataURL('image/jpeg',quality);
      if(result.length<=MAX_CENTRAL_IMAGE_LENGTH)return result;
      quality=Math.max(.36,quality-.065);side=Math.max(360,Math.round(side*.84));
    }
    throw Error('這張照片壓縮後仍過大，請選擇較小的圖片');
  }finally{URL.revokeObjectURL(blob)}
}
async function uploadCentralAssets(id,files){
  if(!files?.length)return;
  if(!admin()||!state.db){toast('只有管理者登入後才能上傳照片');return}
  if(albumState.busy.has(id)){toast('目前還在上傳，請稍候');return}
  albumState.busy.add(id);renderCentralAssets();
  const progress=$('centralAssetProgress-'+id),input=$('centralAssetInput-'+id),drop=$('centralAssetDrop-'+id);
  input.disabled=true;drop.setAttribute('aria-busy','true');
  let uploaded=0;const failed=[];
  try{
    for(let i=0;i<files.length;i++){
      progress.textContent=`正在上傳第 ${i+1} / ${files.length} 張…`;
      try{
        const imageData=await compressCentralAsset(files[i]);
        await addDoc(collection(state.db,'christmas2026','main','centralAssets',id,'photos'),{
          imageData,createdAt:serverTimestamp(),createdBy:state.user.email
        });
        uploaded++;
      }catch(e){failed.push((files[i].name||`第 ${i+1} 張`)+'：'+safeMsg(e))}
    }
    progress.textContent=failed.length?`已加入 ${uploaded} 張；有 ${failed.length} 張失敗。`: `完成！新增 ${uploaded} 張照片。`;
    if(uploaded)toast(`已新增 ${uploaded} 張照片，訪客現在可以翻閱。`);
    if(failed.length){console.warn('中央照片上傳失敗',failed);toast(failed.slice(0,2).join('；'))}
  }finally{albumState.busy.delete(id);input.disabled=false;input.value='';drop.removeAttribute('aria-busy');renderCentralAssets()}
}
function renderCentralGallery(){
  const id=albumState.activeId;if(!id)return;
  const images=getAlbum(id),dlg=$('centralGalleryDialog');
  if(!images.length){dlg.close();albumState.activeId=null;return}
  albumState.index=Math.min(Math.max(albumState.index,0),images.length-1);
  const photo=images[albumState.index];
  $('centralGalleryTitle').textContent=id==='sticker'?'聖誕季貼紙':'餐點兌換券';
  $('centralGalleryImage').src=photo.imageData;
  renderPhotoSocial($('centralGallerySocial'),{
    kind:'supply',album:id,src:photo.imageData
  });
  $('centralGalleryImage').alt=`${$('centralGalleryTitle').textContent}　第 ${albumState.index+1} 張`;
  $('centralGalleryPosition').textContent=`${albumState.index+1} / ${images.length}`;
  $('centralGalleryPrev').disabled=images.length<=1;
  $('centralGalleryNext').disabled=images.length<=1;
  $('centralGalleryDelete').hidden=!admin();
  $('centralGalleryThumbs').innerHTML=images.map((p,i)=>`<button type="button" class="gallery-thumb ${i===albumState.index?'active':''}" data-gallery-index="${i}" aria-label="查看第 ${i+1} 張照片" aria-pressed="${i===albumState.index}"><img src="${p.imageData}" alt="第 ${i+1} 張照片"></button>`).join('');
  for(const button of $('centralGalleryThumbs').querySelectorAll('[data-gallery-index]'))button.addEventListener('click',()=>{albumState.index=Number(button.dataset.galleryIndex);renderCentralGallery()});
  const active=$('centralGalleryThumbs').querySelector('.active');active?.scrollIntoView({block:'nearest',inline:'nearest'});
}
function openCentralGallery(id,index=0){
  if(!getAlbum(id).length)return;
  albumState.activeId=id;albumState.index=index;
  const dlg=$('centralGalleryDialog');if(!dlg.open)dlg.showModal();renderCentralGallery();
}
function moveCentralGallery(delta){
  if(!albumState.activeId)return;
  const len=getAlbum(albumState.activeId).length;
  if(len<2)return;
  albumState.index=(albumState.index+delta+len)%len;
  renderCentralGallery();
}
async function deleteCentralGalleryPhoto(){
  const id=albumState.activeId,photos=id?getAlbum(id):[];
  const photo=photos[albumState.index];
  if(!admin()||!state.db||!photo)return;
  if(!confirm('確定刪除這張照片？其他已上傳的照片會保留。'))return;
  const button=$('centralGalleryDelete');button.disabled=true;
  try{
    if(photo.legacy)await deleteDoc(docRef('centralAssets',id));
    else await deleteDoc(centralPhotoRef(id,photo.id));
    toast('已刪除這張照片。');
  }catch(e){toast('刪除失敗：'+safeMsg(e))}
  finally{button.disabled=false}
}
for(const id of centralAssetIds){
  const drop=$('centralAssetDrop-'+id),input=$('centralAssetInput-'+id);
  $('centralAssetOpen-'+id).addEventListener('click',()=>openCentralGallery(id));
  input.addEventListener('change',e=>uploadCentralAssets(id,Array.from(e.currentTarget.files||[])));
  drop.addEventListener('click',e=>{if(e.target!==input && admin()&&!albumState.busy.has(id))input.click()});
  drop.addEventListener('keydown',e=>{if((e.key==='Enter'||e.key===' ') && admin()){e.preventDefault();input.click()}});
  for(const kind of ['dragenter','dragover'])drop.addEventListener(kind,e=>{e.preventDefault();if(admin())drop.classList.add('drag-over')});
  drop.addEventListener('dragleave',e=>{e.preventDefault();if(!drop.contains(e.relatedTarget))drop.classList.remove('drag-over')});
  drop.addEventListener('drop',e=>{e.preventDefault();drop.classList.remove('drag-over');if(admin())uploadCentralAssets(id,Array.from(e.dataTransfer?.files||[]))});
}
$('centralGalleryClose').addEventListener('click',()=>$('centralGalleryDialog').close());
$('centralGalleryPrev').addEventListener('click',()=>moveCentralGallery(-1));
$('centralGalleryNext').addEventListener('click',()=>moveCentralGallery(1));
$('centralGalleryDelete').addEventListener('click',deleteCentralGalleryPhoto);
$('centralGalleryDialog').addEventListener('close',()=>{albumState.activeId=null;$('centralGalleryImage').removeAttribute('src')});
$('centralGalleryDialog').addEventListener('click',e=>{if(e.target===$('centralGalleryDialog'))$('centralGalleryDialog').close()});
$('centralGalleryDialog').addEventListener('keydown',e=>{if(e.key==='ArrowLeft'){e.preventDefault();moveCentralGallery(-1)}else if(e.key==='ArrowRight'){e.preventDefault();moveCentralGallery(1)}});
let galleryTouchX=null;
$('centralGalleryImage').addEventListener('touchstart',e=>{galleryTouchX=e.changedTouches[0]?.screenX??null},{passive:true});
$('centralGalleryImage').addEventListener('touchend',e=>{if(galleryTouchX===null)return;const delta=e.changedTouches[0].screenX-galleryTouchX;if(Math.abs(delta)>50)moveCentralGallery(delta<0?1:-1);galleryTouchX=null},{passive:true});

const checklist=$('receptionChecklist');
const checklistForm=$('receptionChecklistForm');
const checklistStatus=$('receptionChecklistStatus');
const checklistCollection='receptionChecklist';
let stopChecklist;
let checklistSession=0;

async function loadChecklist(){
  const session=++checklistSession;
  stopChecklist?.();
  stopChecklist=null;
  checklist.hidden=!admin();
  $('receptionChecklistItems').replaceChildren();
  $('receptionChecklistProgress').textContent='';
  checklistForm.reset();
  for(const control of checklistForm.elements)control.disabled=true;
  if(!admin())return;
  checklistStatus.textContent='讀取中…';
  try{
    const marker=docRef(checklistCollection,'initialized');
    await runTransaction(state.db,async transaction=>{
      if((await transaction.get(marker)).exists())return;
      const defaults=[
        ['setup','確認各分堂新接待點的設置與營運安排'],
        ['venue','完成各分堂新接待場地的場布']
      ];
      for(const [id,title] of defaults){
        transaction.set(docRef(checklistCollection,id),{title,done:false,createdAt:serverTimestamp()});
      }
      transaction.set(marker,{ready:true});
    });
    if(session!==checklistSession)return;
    stopChecklist=onSnapshot(collectionRef(checklistCollection),snapshot=>{
      if(session!==checklistSession)return;
      const items=snapshot.docs.filter(record=>record.id!=='initialized')
        .map(record=>({...record.data(),id:record.id}))
        .sort((first,second)=>sortTime(first)-sortTime(second));
      $('receptionChecklistProgress').textContent=`${items.filter(item=>item.done).length} / ${items.length} 完成`;
      $('receptionChecklistItems').innerHTML=items.map(item=>`
        <div class="reception-checklist-row">
          <label><input type="checkbox" data-checklist-id="${esc(item.id)}"${item.done?' checked':''}><span>${esc(item.title)}</span></label>
          <button type="button" class="card-button" data-checklist-delete="${esc(item.id)}" aria-label="刪除 ${esc(item.title)}">刪除</button>
        </div>`).join('');
      if($('receptionChecklistTitleInput').disabled){
        for(const control of checklistForm.elements)control.disabled=false;
        checklistStatus.textContent='';
      }
    },error=>showChecklistError(error,session));
  }catch(error){showChecklistError(error,session)}
}
function showChecklistError(error,session){
  if(session!==checklistSession)return;
  checklistStatus.textContent=error.code==='permission-denied'?'清單權限不足，請確認新版 Firestore 規則已發布。':'無法同步清單，請稍後再試。';
}
checklistForm.addEventListener('submit',async event=>{
  event.preventDefault();
  const input=$('receptionChecklistTitleInput');
  const title=input.value.trim();
  const submit=checklistForm.querySelector('button');
  if(!admin()||submit.disabled||!title)return;
  const session=checklistSession;
  submit.disabled=true;
  checklistStatus.textContent='';
  try{
    await addDoc(collectionRef(checklistCollection),{title,done:false,createdAt:serverTimestamp()});
    if(session===checklistSession&&input.value.trim()===title)input.value='';
  }catch(error){showChecklistError(error,session)}
  finally{if(session===checklistSession)submit.disabled=false}
});
checklist.addEventListener('change',async event=>{
  const input=event.target;
  const id=input.dataset.checklistId;
  if(!id||!admin())return;
  const session=checklistSession;
  const done=input.checked;
  input.disabled=true;
  checklistStatus.textContent='';
  try{await updateDoc(docRef(checklistCollection,id),{done})}
  catch(error){input.checked=!done;showChecklistError(error,session)}
  finally{input.disabled=false}
});
checklist.addEventListener('click',async event=>{
  const button=event.target.closest('[data-checklist-delete]');
  if(!button||!admin()||!confirm('確定刪除此檢查項目？'))return;
  const session=checklistSession;
  button.disabled=true;
  checklistStatus.textContent='';
  try{await deleteDoc(docRef(checklistCollection,button.dataset.checklistDelete))}
  catch(error){showChecklistError(error,session)}
  finally{button.disabled=false}
});

// One shared, private reminder document for the Christmas event.
const remindersEditor=$('remindersEditor'),remindersSave=$('remindersSave'),remindersStatus=$('remindersStatus'),remindersRetry=$('remindersRetry');
let stopReminders=null,remindersSession=0,remindersReady=false,remindersBusy=false,remindersBaseline='';
const remindersRef=()=>docRef('adminNotes','reminders');
function renderRemindersControls(){
  $('remindersForm').hidden=!admin();
  $('remindersReadOnly').hidden=admin();
  remindersEditor.disabled=!admin()||!remindersReady||remindersBusy;
  remindersSave.disabled=remindersEditor.disabled||remindersEditor.value===remindersBaseline;
}
async function loadReminders(){
  const session=++remindersSession;
  stopReminders?.();stopReminders=null;
  remindersReady=false;remindersBusy=false;remindersBaseline='';remindersEditor.value='';$('remindersReadOnly').textContent='讀取中…';
  remindersRetry.hidden=true;
  renderRemindersControls();
  if(!canViewEvent(admin())||!state.db){remindersStatus.textContent='';$('remindersReadOnly').textContent='';return}
  remindersStatus.textContent='讀取中…';
  function acceptSnapshot(snap){
    if(session!==remindersSession||!canViewEvent(admin()))return;
    const next=snap.data()?.text??'';
    $('remindersReadOnly').textContent=next||'目前沒有提醒備註。';
    if(!remindersReady||remindersEditor.value===remindersBaseline){remindersBaseline=next;remindersEditor.value=next;remindersStatus.textContent='已同步'}
    else if(next!==remindersBaseline&&!remindersBusy){remindersStatus.textContent='其他管理員已更新，為避免覆寫，請先保留編輯內容再重新整理。'}
    remindersReady=true;renderRemindersControls();
  }
  try{
    const snap=await getDocFromServer(remindersRef());
    if(session!==remindersSession||!canViewEvent(admin()))return;
    acceptSnapshot(snap);
    stopReminders=onSnapshot(remindersRef(),acceptSnapshot,error=>{
      if(session!==remindersSession||!canViewEvent(admin()))return;
      remindersStatus.textContent='即時同步中斷，儲存時將重新檢查資料。';
      console.warn('Reminder listener',error.code);
    });
  }catch(error){
    if(session!==remindersSession||!canViewEvent(admin()))return;
    remindersReady=false;renderRemindersControls();remindersRetry.hidden=!admin();$('remindersReadOnly').textContent='暫時無法讀取提醒備註。';
    remindersStatus.textContent=error.code==='permission-denied'
      ?'讀取權限不足（permission-denied）：請發布 DX04 最新 Firestore Rules，再按重新讀取。'
      :'讀取失敗：'+safeMsg(error);
  }
}
remindersRetry.addEventListener('click',()=>{if(admin()&&!remindersBusy&&!remindersReady)loadReminders()});
remindersEditor.addEventListener('input',()=>{renderRemindersControls();remindersStatus.textContent=remindersEditor.value===remindersBaseline?'已同步':'尚未儲存'});
remindersEditor.addEventListener('keydown',event=>{
  if(event.key==='Enter'&&!event.shiftKey&&!event.isComposing&&event.keyCode!==229){event.preventDefault();if(!remindersSave.disabled)$('remindersForm').requestSubmit()}
});
$('remindersForm').addEventListener('submit',async event=>{
  event.preventDefault();
  if(!admin()||!remindersReady||remindersBusy||remindersEditor.value===remindersBaseline)return;
  const session=remindersSession,value=remindersEditor.value,baseline=remindersBaseline;
  remindersBusy=true;renderRemindersControls();remindersStatus.textContent='儲存中…';
  try{
    await runTransaction(state.db,async transaction=>{
      const ref=remindersRef(),snap=await transaction.get(ref);
      if((snap.data()?.text??'')!==baseline)throw new Error('備註已由其他管理員更新。請先保留目前文字，再重新整理。');
      transaction.set(ref,{text:value,updatedAt:serverTimestamp()});
    });
    if(session!==remindersSession)return;
    remindersBaseline=value;remindersStatus.textContent='已儲存';
  }catch(error){
    if(session!==remindersSession)return;
    remindersStatus.textContent='儲存失敗：'+(error.code==='permission-denied'?'請確認 Firestore 規則已發布。':safeMsg(error));
  }finally{if(session===remindersSession){remindersBusy=false;renderRemindersControls();if(admin())remindersEditor.focus()}}
});

const siteSwitch=$('siteOpenSwitch'),fillSwitch=$('submissionsOpenSwitch'),eventAccessStatus=$('eventAccessStatus');
let accessSaving=false;
function renderAccessUI(){
  const current=accessState(),isAdmin=admin(),visible=canViewEvent(isAdmin),fillable=canSubmitEvent(isAdmin);
  document.documentElement.toggleAttribute('data-event-pending',!current.ready&&!isAdmin);
  document.documentElement.toggleAttribute('data-event-closed',current.ready&&!visible);
  document.documentElement.toggleAttribute('data-fill-closed',!fillable);
  $('closedMessage').hidden=!(current.ready&&!visible);
  $('openCountFromHero').disabled=!fillable;
  $('openCountFromHero').textContent=fillable?'＋ 回報新人人數 ↗':'填報已關閉';
  $('publicFillNotice').hidden=fillable||!visible;
  $('eventAccessSettings').hidden=!isAdmin;
  siteSwitch.checked=current.siteOpen;fillSwitch.checked=current.submissionsOpen;
  siteSwitch.disabled=fillSwitch.disabled=!isAdmin||!current.available||accessSaving;
  eventAccessStatus.textContent=accessSaving?'儲存中…':current.error?'請發布新版 Firestore Rules 後重新整理。':'';
  if(!visible){for(const dialog of document.querySelectorAll('dialog[open]'))dialog.close()}
  else if(!fillable){for(const id of ['countDialog','editDialog']){const dialog=$(id);if(dialog.open)dialog.close()}}
}
async function changeAccess(field,value){
  if(!admin()||accessSaving)return;
  const current=accessState(),next={siteOpen:current.siteOpen,submissionsOpen:current.submissionsOpen,[field]:value};
  accessSaving=true;renderAccessUI();
  try{await setEventAccess(state.db,dbSDK,next);toast('站台設定已更新。')}
  catch(error){toast('設定失敗：'+safeMsg(error))}
  finally{accessSaving=false;renderAccessUI()}
}
siteSwitch.addEventListener('change',()=>changeAccess('siteOpen',siteSwitch.checked));
fillSwitch.addEventListener('change',()=>changeAccess('submissionsOpen',fillSwitch.checked));
onAccessChange((current,previous)=>{
  if(!admin()&&previous.ready&&!previous.siteOpen&&current.siteOpen){location.reload();return}
  renderLogin();
  if(current.siteOpen!==previous.siteOpen||current.ready!==previous.ready)loadReminders();
});

const accountMenu=$('accountMenu');
// Admin-only LINE draft and shared editable template.
const linePanel=$('lineSummary'),lineText=$('lineSummaryText'),lineStatus=$('lineSummaryStatus'),lineRefresh=$('lineSummaryRefresh'),lineCopy=$('lineSummaryCopy');
const lineEditTemplate=$('lineTemplateEdit'),lineTemplateForm=$('lineTemplateForm'),lineTemplateHint=$('lineTemplateHint'),lineTemplateSave=$('lineTemplateSave'),lineTemplateCancel=$('lineTemplateCancel');
const countToken='{{新人總人次}}',linkToken='{{回饋連結}}';
const defaultLineTemplate=[
  '🎄 2026 聖誕季｜新人接待服事總結',
  '',
  '感謝神，也謝謝每一位投入聖誕季服事的同工！',
  '今年聖誕季，依目前回報，我們累計接待了 '+countToken+' 人次新朋友。謝謝大家同心配搭，讓每一位來到我們當中的新朋友，都能感受到歡迎與神的愛。',
  '',
  '也歡迎大家分享這次服事中做得好的地方、遇到的問題，以及未來可以改進的建議，讓我們一起預備更好的下一次！',
  '',
  '📝 聖誕季回饋表單',
  linkToken,
  '',
  '謝謝大家，讓我們明年繼續一起努力！❤️'
].join('\n');
let lineActive=false,lineGeneration=0,lineBusy=false,lineBaseline='',lineTotal=null;
let lineTemplate=defaultLineTemplate,lineStoredTemplate=null,lineTemplateReady=false,lineEditingTemplate=false;
const lineTemplateRef=()=>docRef('adminNotes','lineTemplate');
const validLineTemplate=value=>typeof value==='string'&&value.trim().length>0&&value.length<=8000&&value.includes(countToken)&&value.includes(linkToken);
function lineMessage(total){
  const url=new URL(location.pathname,location.origin);url.hash='feedback';
  return lineTemplate.split(countToken).join(total.toLocaleString('zh-TW')).split(linkToken).join(url.href);
}
function lineControls(){
  const allowed=admin();
  linePanel.hidden=!allowed;
  lineRefresh.hidden=lineEditTemplate.hidden=!!lineEditingTemplate;
  lineRefresh.disabled=!allowed||lineBusy||lineEditingTemplate;
  lineText.readOnly=!lineEditingTemplate;
  lineText.disabled=!allowed||lineBusy||(!lineEditingTemplate&&lineTotal===null);
  lineText.setAttribute('aria-label',lineEditingTemplate?'LINE 共用範本':'LINE 發布文案');
  lineCopy.hidden=lineEditingTemplate;
  lineCopy.disabled=lineText.disabled||lineEditingTemplate||!lineText.value.trim();
  lineEditTemplate.disabled=!allowed||lineBusy||!lineTemplateReady||lineEditingTemplate;
  lineTemplateHint.hidden=lineTemplateCancel.hidden=lineTemplateSave.hidden=!lineEditingTemplate;
  lineTemplateSave.disabled=!allowed||lineBusy||!lineEditingTemplate||!lineTemplateReady||!validLineTemplate(lineText.value);
  lineTemplateCancel.disabled=!allowed||lineBusy;
}
function applyLineTotal(total,force=false){
  if(!lineActive||!admin())return;
  lineTotal=total;
  if(lineEditingTemplate)return;
  lineBaseline=lineMessage(total);lineText.value=lineBaseline;
  lineStatus.textContent='已帶入最新回報：'+total.toLocaleString('zh-TW')+' 人次 · 可直接複製';
  if(!lineTemplateReady)lineStatus.textContent+='（範本讀取失敗，暫用預設文案）';
  lineControls();
}
async function refreshLineSummary(){
  if(!admin()||!state.db||lineBusy||lineEditingTemplate)return;
  const generation=lineGeneration;
  lineBusy=true;lineStatus.textContent='讀取文案範本與最新新人回報…';lineControls();
  try{
    const [templateResult,countResult]=await Promise.allSettled([
      getDocFromServer(lineTemplateRef()),
      dbSDK.getDocsFromServer(collectionRef('counts'))
    ]);
    if(generation!==lineGeneration||!admin())return;
    lineTemplateReady=templateResult.status==='fulfilled';
    if(lineTemplateReady){
      lineStoredTemplate=templateResult.value.data()?.text??null;
      lineTemplate=validLineTemplate(lineStoredTemplate)?lineStoredTemplate:defaultLineTemplate;
    }
    if(countResult.status==='fulfilled')applyLineTotal(countResult.value.docs.reduce((n,r)=>n+Math.max(0,Number(r.data().count)||0),0),true);
    else lineStatus.textContent='無法取得最新數字：'+safeMsg(countResult.reason)+'。請重試。';
    if(!lineTemplateReady)lineStatus.textContent+=' · 範本無法讀取，請確認已發布新版 Firestore Rules，再重新帶入。';
  }finally{
    if(generation===lineGeneration){lineBusy=false;lineControls()}
  }
}
function syncLineSummary(){
  const next=admin();
  linePanel.hidden=!next;
  if(next===lineActive)return;
  lineActive=next;++lineGeneration;lineBusy=false;lineBaseline='';lineTotal=null;lineText.value='';lineStatus.textContent='讀取中…';
  lineTemplate=defaultLineTemplate;lineStoredTemplate=null;lineTemplateReady=false;lineEditingTemplate=false;lineControls();
  if(next)refreshLineSummary();
}
lineRefresh.addEventListener('click',()=>{
  if(!admin())return;
  if(lineEditingTemplate)return;
  refreshLineSummary();
});
lineEditTemplate.addEventListener('click',()=>{
  if(!admin()||!lineTemplateReady||lineBusy)return;
  lineEditingTemplate=true;lineText.value=lineTemplate;lineStatus.textContent='編輯共用範本';lineControls();lineText.focus();
});
lineText.addEventListener('input',()=>{
  if(!lineEditingTemplate)return;
  lineStatus.textContent=validLineTemplate(lineText.value)?'尚未儲存':'請保留新人總人次與回饋連結兩個帶入欄位。';
  lineControls();
});
function closeLineTemplateEditor(){
  lineEditingTemplate=false;
  if(lineTotal!==null)applyLineTotal(lineTotal,true);
  else{lineText.value='';lineStatus.textContent='請重新帶入最新新人回報。';}
  lineControls();
}
lineTemplateCancel.addEventListener('click',()=>{
  if(!admin()||lineBusy)return;
  closeLineTemplateEditor();
});
lineTemplateForm.addEventListener('submit',async event=>{
  event.preventDefault();
  const value=lineText.value.trim(),generation=lineGeneration,baseline=lineStoredTemplate;
  if(!admin()||!lineEditingTemplate||!lineTemplateReady||lineBusy||!validLineTemplate(value))return;
  lineBusy=true;lineStatus.textContent='儲存中…';lineControls();
  try{
    await runTransaction(state.db,async tx=>{
      if(!admin()||generation!==lineGeneration)throw Error('權限已變更');
      const ref=lineTemplateRef(),snap=await tx.get(ref);
      if((snap.data()?.text??null)!==baseline)throw Error('其他管理員已更新範本，請取消編輯後重新帶入最新資料。');
      tx.set(ref,{text:value,updatedAt:serverTimestamp()});
    });
    if(generation!==lineGeneration||!admin())return;
    lineTemplate=lineStoredTemplate=value;closeLineTemplateEditor();
    toast('LINE 共用範本已儲存。');
  }catch(error){
    if(generation===lineGeneration)lineStatus.textContent='儲存失敗：'+(error.code==='permission-denied'?'請確認新版 Firestore Rules 已發布。':safeMsg(error));
  }finally{
    if(generation===lineGeneration){lineBusy=false;lineControls()}
  }
});
 lineCopy.addEventListener('click',async()=>{
  if(!admin()||lineCopy.disabled)return;
  const message=lineText.value;
  try{await navigator.clipboard.writeText(message);if(admin())toast('已複製 LINE 總結，可直接貼上發布。')}
  catch{
    if(!admin())return;
    lineText.focus();lineText.select();lineText.setSelectionRange(0,lineText.value.length);
    if(document.execCommand?.('copy'))toast('已複製 LINE 總結，可直接貼上發布。');
    else lineStatus.textContent='已選取文案，請使用裝置的複製功能。';
  }
});
async function openAnalytics(){

  if(!admin()||!state.db||state.exportBusy)return;
  state.exportBusy=true;renderAccountButton();accountMenu.open=false;
  try{
    if(!analyticsController){
      const {createAnalyticsController}=await import('./analytics-ui.js?v=20261230-layout');
      if(!admin())return;
      analyticsController=createAnalyticsController({db:state.db,sdk:dbSDK,isAuthorized:admin,toast,exportOptions:()=>({db:state.db,sdk:dbSDK,isAuthorized:admin,seed,voucherNoteDefault})});
    }
    if(admin()&&location.hash==='#analytics')analyticsController.open();
  }catch(error){console.error('Christmas analytics',error);toast('後台分析載入失敗：'+safeMsg(error))}
  finally{state.exportBusy=false;renderAccountButton()}
}
$('exportAllButton').addEventListener('click',()=>{
  if(!admin())return;
  accountMenu.open=false;
  if(location.hash!=='#analytics')location.hash='analytics';
  openAnalytics();
});
window.addEventListener('hashchange',()=>{
  renderAccountButton();
  analyticsController?.sync();
  if(admin()&&location.hash==='#analytics')openAnalytics();
  else if(state.authReady&&location.hash==='#analytics'&&!isAdminUser(state.user)){accountMenu.open=true;$('accountAuthStatus').textContent='請先登入管理者帳號，登入後將自動進入後台分析。';}
});
$('visitorPreviewButton').addEventListener('click',()=>{
  if(!isAdminUser(state.user)||state.authBusy)return;
  const preview=!isVisitorPreview();
  setVisitorPreview(preview);
  if(preview&&state.current==='central'&&$('editDialog').open)$('editDialog').close();
  renderLogin();
  loadChecklist();
  loadReminders();
  renderVoucherNote();
  accountMenu.open=false;
  accountMenu.querySelector('summary').focus();
  toast(preview?'已切換至訪客檢視模式':'已返回管理員模式');
});
bindMenuDismiss(document,'#accountMenu,.ana-filter');
$('permissionButton').addEventListener('click',()=>{
  if(!isOwner(state.user)||isVisitorPreview())return;
  accountMenu.open=false;
  location.href='./permissions.html';
});
const voucherNoteDefault=$('voucherNoteText').textContent;
const voucherNoteForm=$('voucherNoteForm');
const voucherNoteInput=$('voucherNoteInput');
const voucherNoteSave=$('saveVoucherNote');
const voucherNoteStatus=$('voucherNoteStatus');
function renderVoucherNote(){
  const revisions=[...state.updates].map(([id,record])=>({...record,id})).filter(isVoucherNote);
  revisions.sort((a,b)=>sortTime(b)-sortTime(a)||(b.submittedAt?.nanoseconds??0)-(a.submittedAt?.nanoseconds??0));
  $('voucherNoteText').textContent=revisions[0]?.fields?.notes??voucherNoteDefault;
  if(!admin()) voucherNoteForm.hidden=true;
  $('voucherNoteText').hidden=!voucherNoteForm.hidden;
  $('editVoucherNote').hidden=!admin()||!voucherNoteForm.hidden;
}
function closeVoucherNoteEditor(){
  voucherNoteForm.hidden=true;
  voucherNoteStatus.textContent='';
  renderVoucherNote();
}
$('editVoucherNote').addEventListener('click',()=>{
  if(!admin())return;
  voucherNoteStatus.textContent='';
  voucherNoteInput.value=$('voucherNoteText').textContent;
  voucherNoteForm.hidden=false;
  renderVoucherNote();
  voucherNoteInput.focus();
});
$('cancelVoucherNote').addEventListener('click',closeVoucherNoteEditor);
$('voucherNoteDialog').addEventListener('close',closeVoucherNoteEditor);
voucherNoteForm.addEventListener('submit',async event=>{
  event.preventDefault();
  const notes=voucherNoteInput.value.trim();
  if(!admin()||!state.db||voucherNoteSave.disabled)return;
  if(!notes){voucherNoteStatus.textContent='請輸入備註。';return;}
  voucherNoteSave.disabled=true;
  voucherNoteStatus.textContent='儲存中…';
  try{
    const id=voucherNotePrefix+doc(collectionRef('publicUpdates')).id;
    await setDoc(docRef('publicUpdates',id),{
      sectionId:'central',fields:{notes},reporter:'',submittedAt:serverTimestamp()
    });
    closeVoucherNoteEditor();
    toast('餐點兌換券備註已更新。');
  }catch(error){voucherNoteStatus.textContent='儲存失敗：'+safeMsg(error)}
  finally{voucherNoteSave.disabled=false}
});

setupForm();renderLogin();
if(configured){const app=getApps().find(a=>a.name===firebaseAppName)||initializeApp(firebaseConfig,firebaseAppName);state.db=getFirestore(app);state.auth=getAuth(app);feedbackController=createFeedbackController({db:state.db,sdk:dbSDK,isAdmin:admin,toast,requestDelete:id=>requestRecordDelete('feedback',id,'確定永久刪除這則聖誕季回饋？刪除後無法復原。')});startEventAccess(state.db,dbSDK);renderLogin();
  // 所在站台（DX／LF 入口）有登入就自動取回登入，不用再按；站台登出時一起清掉（2026-12-02）
  const authStatus=$('accountAuthStatus');
  // Direct analytics links attempt a single full-page Google sign-in.
  // Keep the popup fallback because cross-origin redirect storage can be blocked.
  const analyticsRedirectKey='clc_christmas_2026_analytics_redirect';
  const directAnalyticsEntry=location.hash==='#analytics';
  let redirectPending=false,redirectAttempted=false,redirectError=false;
  try{redirectPending=sessionStorage.getItem(analyticsRedirectKey)==='pending'}catch{}
  const redirectReady=redirectPending?getRedirectResult(state.auth).then(async result=>{
    if(result?.user&&!await hasChristmasAccess(dbSDK,state.db,result.user)){
      await signOut(state.auth);
      redirectError=true;
    }
  }).catch(()=>{redirectError=true}):Promise.resolve();
  const siteLoginReady=redirectReady.then(()=>import('/shared/auth/app-auth.v1.js?v=1')).then(m=>m.adoptSiteLogin(appSDK,authSDK,state.auth)).catch(()=>{});
  function clearAnalyticsRedirect(){
    try{sessionStorage.removeItem(analyticsRedirectKey)}catch{}
  }
  async function maybeRedirectAnalytics(){
    if(!directAnalyticsEntry||location.hash!=='#analytics'||redirectAttempted||state.authBusy||!state.authReady||state.user)return;
    redirectAttempted=true;
    await siteLoginReady;
    if(location.hash!=='#analytics'||state.auth.currentUser||state.user||state.authBusy)return;
    if(redirectPending){
      accountMenu.open=true;
      authStatus.textContent=redirectError?'整頁登入未完成，請點選管理者登入重試。':'若未能完成整頁登入，請點選管理者登入。';
      return;
    }
    // If session storage is inaccessible, do not risk a redirect loop.
    try{sessionStorage.setItem(analyticsRedirectKey,'pending')}catch{return}
    state.authBusy=true;
    renderAccountButton();
    authStatus.textContent='正在前往 Google 登入…';
    try{
      const provider=new GoogleAuthProvider();
      provider.setCustomParameters({prompt:'select_account'});
      await signInWithRedirect(state.auth,provider);
    }catch(error){
      console.warn('Christmas analytics redirect',error.code||error.message);
      authStatus.textContent='整頁登入未完成，請點選管理者登入重試。';
      accountMenu.open=true;
    }finally{
      state.authBusy=false;
      renderAccountButton();
    }
  }
  window.addEventListener('hashchange',()=>{if(location.hash!=='#analytics')clearAnalyticsRedirect()});
  $('authButton').addEventListener('click',async()=>{
    if(!state.authReady||state.authBusy)return;
    if(isVisitorPreview())return;
    const signingOut=isAdminUser(state.user);
    state.authBusy=true;
    renderAccountButton();
    authStatus.textContent=signingOut?'正在登出…':'請在 Google 視窗選擇管理者帳號。';
    try{
      if(signingOut){
        await signOut(state.auth);
      }else{
        const provider=new GoogleAuthProvider();
        provider.setCustomParameters({prompt:'select_account'});
        const {user}=await signInWithPopup(state.auth,provider);
        if(!await hasChristmasAccess(dbSDK,state.db,user)){
          await signOut(state.auth);
          authStatus.textContent='請選用已驗證的管理者 Google 帳號。';
          return;
        }
      }
      authStatus.textContent='';
      accountMenu.open=false;
      accountMenu.querySelector('summary').focus();
    }catch(error){
      const messages={
        'auth/popup-blocked':'登入視窗被封鎖。請允許彈出視窗，或用 Chrome／Safari 開啟本站再登入。',
        'auth/popup-closed-by-user':'登入視窗已關閉。若你從 App 內開啟本站，請改用 Chrome 或 Safari 再登入。',
        'auth/operation-not-supported-in-this-environment':'目前的瀏覽器無法開啟 Google 登入。請用 Chrome 或 Safari 開啟本站。',
        'auth/web-storage-unsupported':'瀏覽器封鎖了登入所需的儲存空間。請用 Chrome 或 Safari 再試一次。',
        'auth/unauthorized-domain':'這個網址尚未加入 Firebase Authentication 的授權網域。',
        'auth/network-request-failed':'連不上 Google 登入服務。請確認網路後再試一次。'
      };
      authStatus.textContent=messages[error.code]||`${signingOut?'登出':'登入'}失敗（${safeMsg(error)}）。`;
      accountMenu.open=true;
    }finally{
      state.authBusy=false;
      renderAccountButton();
    }
  });
  onAuthStateChanged(state.auth,user=>{
    if(!state.authReady)authStatus.textContent='';
    const epoch=++roleEpoch;stopRoleWatch();delegatedEmail='';state.user=user;
    state.authReady=false;renderAccountButton();
    stopRoleWatch=watchChristmasAccess(dbSDK,state.db,user,watchState);
    function watchState(allowed){
      if(epoch!==roleEpoch)return;
      delegatedEmail=allowed?emailOf(user):'';
      state.authReady=true;
      if(!isAdminUser(user))setVisitorPreview(false);
      renderLogin();loadChecklist();loadReminders();renderVoucherNote();
      if(location.hash==='#analytics'&&!isAdminUser(user)&&!state.authBusy){accountMenu.open=true;authStatus.textContent=user?'此連結僅限管理者，請使用有權限的 Google 帳號登入。':'請先登入管理者帳號，登入後將自動進入後台分析。';}
      if(isAdminUser(user))clearAnalyticsRedirect();
      else if(!user)void maybeRedirectAnalytics();
    }
  });
  const sub=(name,handler)=>onSnapshot(collectionRef(name),snap=>handler(snap),error=>{console.error('Firestore listener',name,error);notice(`讀取 ${name} 失敗：${safeMsg(error)}。請核對 Firestore Database → Rules 已 Publish。`,true)});
  sub('sections',snap=>{state.sections=new Map(snap.docs.map(d=>[d.id,d.data()]));renderSections()});
  sub('publicUpdates',snap=>{state.updates=new Map(snap.docs.map(d=>[d.id,d.data()]));renderSections();renderVoucherNote()});
  sub('counts',snap=>{state.counts=new Map(snap.docs.map(d=>[d.id,d.data()]));state.countsReady=true;renderCounts();if(lineActive&&!lineBusy&&!snap.metadata?.fromCache&&!snap.metadata?.hasPendingWrites)applyLineTotal([...state.counts.values()].reduce((n,r)=>n+Math.max(0,Number(r.count)||0),0))});
  setInterval(renderCountReminders,1000);
  document.addEventListener('visibilitychange',renderCountReminders);
  sub('centralAssets',snap=>{state.centralAssets=new Map(snap.docs.map(d=>[d.id,d.data()]));renderCentralAssets()});
  // Listen to each album's individual photos; the legacy single-photo documents remain visible.
  for(const albumId of centralAssetIds){
    onSnapshot(collection(state.db,'christmas2026','main','centralAssets',albumId,'photos'),snap=>{
      albumState.photos.set(albumId,new Map(snap.docs.map(d=>[d.id,d.data()])));
      renderCentralAssets();
    },err=>{console.error('Album read failed',albumId,err);toast('照片相簿讀取失敗，請確認 Firestore Rules 已 Publish。')});
  }
}
