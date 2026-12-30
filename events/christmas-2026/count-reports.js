import { firebaseConfig, firebaseAppName } from './firebase-config.js';
import {watchChristmasAccess} from './role-access.js?v=1';
import { isVisitorPreview } from './visitor-preview.js?v=20261229-branch';
import {accessState,canViewEvent,onAccessChange,startEventAccess} from './event-access.js?v=20261229';
import { countReportBranches, countServicesByBranch, schedule, expectedCountSlots, missingCountSlots } from './count-services.js?v=20261229-slots';

const $ = id => document.getElementById(id);
const branchKey = new URLSearchParams(location.search).get('branch');
const branch = Object.hasOwn(countReportBranches, branchKey) ? countReportBranches[branchKey] : '';
const timeFormat = new Intl.DateTimeFormat('zh-TW', {
  year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit',
  minute: '2-digit', second: '2-digit', hourCycle: 'h23', timeZone: 'Asia/Taipei'
});
const numberFormat = new Intl.NumberFormat('zh-TW');
const normalize = value => String(value ?? '').normalize('NFKC').toLocaleLowerCase('zh-TW');
const count = row => Math.max(0, Number(row.count) || 0);
const dateSelect = $('reportDate');
const serviceSelect = $('reportService');
let reports = [], admin=false, db=null, dbSDK=null, editing=null, saving=false;
const normalDates=schedule.filter(([,label])=>!label.includes('宏匯'));
const rowKey=row=>row.missing?'missing:'+row.date+'|'+row.service:row.id;
const canEdit=()=>admin&&!isVisitorPreview();

for (const [key, name] of Object.entries(countReportBranches)) {
  const link = document.createElement('a');
  link.href = '?branch=' + key;
  link.textContent = name;
  if (key === branchKey) link.setAttribute('aria-current', 'page');
  $('reportBranches').append(link);
}

function setOptions(select, options) {
  const previous = select.value;
  const first = select.options[0];
  select.replaceChildren(first, ...options.map(([value, label]) => new Option(label, value)));
  if (options.some(([value]) => value === previous)) select.value = previous;
}

function renderReports() {
  const date = dateSelect.value;
  const service = serviceSelect.value;
  const terms = normalize($('reportSearch').value).trim().split(/\s+/).filter(Boolean);
  const missing=missingCountSlots(branch,reports);
  const dated = reports.filter(row => !date || row.date === date);
  const allRows=[...reports,...missing.map(slot=>({...slot,missing:true}))].sort((a,b)=>
    String(b.date).localeCompare(String(a.date)) ||
    (b.createdAt?.toMillis?.() ?? 0)-(a.createdAt?.toMillis?.() ?? 0) ||
    countServicesByBranch[branch].indexOf(a.service)-countServicesByBranch[branch].indexOf(b.service));
  const displayed = editing ? editing.rows : allRows.filter(row => !date || row.date === date).filter(row => {
    const match = service === 'sunday' ? row.service?.startsWith('主日') : !service || row.service === service;
    const searchable = normalize([row.reporter, row.service, row.date].join(' '));
    return match && terms.every(term => searchable.includes(term));
  });

  const summaries = [...serviceSelect.options].slice(2).map(({ value }) => {
    const rows = dated.filter(row => row.service === value);
    const item = document.createElement('li');
    const label = document.createElement('strong');
    const result = document.createElement('span');
    label.textContent = value;
    result.textContent = rows.length
      ? numberFormat.format(rows.reduce((sum, row) => sum + count(row), 0)) + ' 人 · ' + rows.length + ' 筆'
      : '尚未回報';
    item.append(label, result);
    return item;
  });
  $('serviceSummary').replaceChildren(...summaries);

  const submitted=displayed.filter(row=>!row.missing&&!row.newRecord),unfilled=displayed.filter(row=>row.missing);
  $('reportTotal').textContent=displayed.length
    ? '共 '+numberFormat.format(submitted.length)+' 筆已回報 · '+numberFormat.format(submitted.reduce((sum,row)=>sum+count(row),0))+' 人'+(unfilled.length?' · '+unfilled.length+' 場未回報':'')
    : '目前沒有符合條件的場次。';
  renderEditControls();
  $('reportRows').replaceChildren(...displayed.flatMap(row => {
    if(canEdit()&&editing)return [editingRow(row)];
    const tr = document.createElement('tr');
    if(row.missing)tr.classList.add(row.overdue?'report-overdue':'report-pending');
    const values = row.missing
      ? [row.date,row.service,row.overdue?'逾期未回報':'尚未回報','—','—']
      : [row.date,row.service,numberFormat.format(count(row))+' 人',row.reporter,row.createdAt?.toDate?timeFormat.format(row.createdAt.toDate()):'無登記時間'];
    for (const value of values) tr.insertCell().textContent = value || '—';
    return [tr];
  }));
  const overdue=missing.filter(slot=>slot.overdue);
  const weeks=new Map();
  for(const slot of overdue){if(!weeks.has(slot.week))weeks.set(slot.week,[]);weeks.get(slot.week).push(slot)}
  $('missingSummaryStatus').textContent=overdue.length?'共 '+weeks.size+' 週、'+overdue.length+' 場需要補填。':missing.length?'目前沒有逾期未回報場次。':'所有應填場次均已完成回報。';
  $('missingSummaryList').replaceChildren(...[...weeks.entries()].map(([week,slots])=>{
    const item=document.createElement('li'),title=document.createElement('strong'),body=document.createElement('span');
    title.textContent='第 '+week+' 週';
    body.textContent=slots.map(slot=>slot.date.slice(5).replace('-','/')+' '+slot.service).join('、');
    item.append(title,body);return item;
  }));
}

const reportFilters=[dateSelect,serviceSelect,$('reportSearch')];
const editButton=$('reportEditButton'),cancelButton=$('reportCancelButton'),addButton=$('reportAddButton');
function renderEditControls(){
  const active=!!editing&&canEdit();
  editButton.hidden=!canEdit();editButton.disabled=saving;
  editButton.textContent=saving?'儲存中…':active?'確認儲存':'編輯';
  cancelButton.hidden=!active;cancelButton.disabled=saving;
  addButton.hidden=!active;addButton.disabled=saving;
  $('reportBranchColumn').hidden=!active;$('reportNoteColumn').hidden=!active;$('reportActionColumn').hidden=!active;
  reportFilters.forEach(control=>{control.disabled=active});
}
function draftFor(row){return {date:row.date,branch:row.branch??branch,service:row.service,count:row.missing?'':String(row.count??''),reporter:row.reporter??'',note:row.note??''}}
function beginEdit(){
  if(!canEdit()||saving||editing)return;
  const missing=missingCountSlots(branch,reports);
  const rows=[...reports,...missing.map(slot=>({...slot,missing:true}))].sort((a,b)=>
    String(b.date).localeCompare(String(a.date)) ||
    (b.createdAt?.toMillis?.()??0)-(a.createdAt?.toMillis?.()??0) ||
    countServicesByBranch[branch].indexOf(a.service)-countServicesByBranch[branch].indexOf(b.service));
  editing={rows,drafts:new Map(rows.map(row=>[rowKey(row),draftFor(row)])),deleted:new Set(),nextNewId:0,filters:reportFilters.map(control=>control.value)};
  reportFilters.forEach(control=>{control.value=''});
  $('reportEditStatus').textContent='';
  renderReports();
}
function endEdit(){
  const filters=editing?.filters;editing=null;
  if(filters)reportFilters.forEach((control,index)=>{control.value=filters[index]});
  renderReports();
}
editButton.addEventListener('click',()=>editing?saveEdit():beginEdit());
cancelButton.addEventListener('click',()=>{if(!saving){$('reportEditStatus').textContent='';endEdit()}});
addButton.addEventListener('click',()=>{
  if(!canEdit()||!editing||saving)return;
  const slot=expectedCountSlots(branch).slice().sort((a,b)=>b.date.localeCompare(a.date))[0];
  if(!slot)return;
  const row={id:'new:'+ ++editing.nextNewId,newRecord:true,branch,date:slot.date,service:slot.service};
  editing.rows.unshift(row);editing.drafts.set(rowKey(row),draftFor(row));renderReports();
  $('reportRows').querySelector('tr input[type="number"]')?.focus();
});
function toggleDelete(row){
  if(!canEdit()||!editing||saving||row.missing)return;
  const key=rowKey(row);
  if(row.newRecord){editing.rows=editing.rows.filter(item=>rowKey(item)!==key);editing.drafts.delete(key)}
  else if(editing.deleted.has(key))editing.deleted.delete(key);
  else editing.deleted.add(key);
  renderReports();
}
function editorSelect(label,options,value,onChange){
  const input=document.createElement('select');input.setAttribute('aria-label',label);
  input.replaceChildren(...options.map(([v,l])=>new Option(l,v)));
  input.value=value;input.disabled=saving;input.addEventListener('change',()=>onChange(input.value));return input;
}
function editorInput(label,value,onChange,type='text',maxLength=50){
  const input=document.createElement('input');input.setAttribute('aria-label',label);
  input.type=type;input.value=value;input.disabled=saving;
  if(type==='number'){input.min='0';input.max='5000';input.step='1'}else input.maxLength=maxLength;
  input.addEventListener('input',()=>onChange(input.value));return input;
}
function editingRow(row){
  const d=editing.drafts.get(rowKey(row)),tr=document.createElement('tr');
  const deleted=editing.deleted.has(rowKey(row));
  tr.className='report-editing'+(row.missing&&row.overdue?' report-overdue':'')+(deleted?' report-delete-pending':'')+(row.newRecord?' report-new-record':'');
  const dates=[...normalDates];if(!dates.some(([date])=>date===d.date))dates.push([d.date,d.date]);
  const options=(countServicesByBranch[d.branch]??[]).map(x=>[x,x]);
  if(!options.some(([value])=>value===d.service))options.push([d.service,d.service]);
  tr.insertCell().append(editorSelect('活動日期',dates,d.date,v=>{d.date=v}));
  const serviceInput=editorSelect('聚會場次',options,d.service,v=>{d.service=v});
  tr.insertCell().append(serviceInput);
  tr.insertCell().append(editorInput('新朋友人數',d.count,v=>{d.count=v},'number'));
  tr.insertCell().append(editorInput('填報人',d.reporter,v=>{d.reporter=v}));
  tr.insertCell().textContent=row.createdAt?.toDate?timeFormat.format(row.createdAt.toDate()):'儲存時登記';
  tr.insertCell().append(editorSelect('分堂',Object.values(countReportBranches).map(x=>[x,x]),d.branch,v=>{
    d.branch=v;if(!countServicesByBranch[v].includes(d.service))d.service=countServicesByBranch[v][0];
    serviceInput.replaceChildren(...countServicesByBranch[v].map(x=>new Option(x,x)));serviceInput.value=d.service;
  }));
  tr.insertCell().append(editorInput('備註',d.note,v=>{d.note=v},'text',500));
  const actions=tr.insertCell();
  if(!row.missing){
    const button=document.createElement('button');button.type='button';button.className='report-delete-button';button.disabled=saving;
    button.textContent=deleted?'復原':row.newRecord?'移除':'刪除';
    button.setAttribute('aria-label',button.textContent+' '+d.date+' '+d.service+' '+(d.reporter||''));
    button.addEventListener('click',()=>toggleDelete(row));actions.append(button);
  }else actions.textContent='—';
  if(deleted){tr.querySelectorAll('input,select').forEach(el=>{el.disabled=true});
    tr.cells[4].textContent='待刪除'}
  return tr;
}
function collectChanges(session){
  const changes=[];
  for(const row of session.rows){
    if(session.deleted.has(rowKey(row))){changes.push({row,action:'delete'});continue}
    const d=session.drafts.get(rowKey(row)),initial=draftFor(row);
    if(!row.newRecord&&Object.keys(initial).every(key=>d[key]===initial[key]))continue;
    const n=Number(d.count),reporter=d.reporter.trim();
    if(!expectedCountSlots(d.branch).some(slot=>slot.date===d.date&&slot.service===d.service)||!d.count.trim()||!Number.isInteger(n)||n<0||n>5000||!reporter||reporter.length>50||d.note.length>500){
      throw new Error(d.date+' '+d.service+'：請確認日期、場次、人數（0–5000 整數）及填報人。');
    }
    changes.push({row,action:row.missing||row.newRecord?'create':'update',value:{date:d.date,branch:d.branch,service:d.service,count:n,reporter,note:d.note}});
  }
  return changes;
}
async function saveEdit(){
  if(!canEdit()||!db||!editing||saving)return;
  let changes;
  try{changes=collectChanges(editing)}catch(error){$('reportEditStatus').textContent=error.message;return}
  if(!changes.length){$('reportEditStatus').textContent='沒有任何變更。';endEdit();return}
  if(changes.some(({row,value})=>row.missing&&reports.some(r=>r.branch===value.branch&&r.date===value.date&&r.service===value.service))){
    $('reportEditStatus').textContent='有待補填場次已收到新回報，請保留修改內容並重新整理後再編輯。';return
  }
  saving=true;$('reportEditStatus').textContent='正在儲存 '+changes.length+' 筆變更…';renderEditControls();$('reportRows').querySelectorAll('input,select,button').forEach(el=>{el.disabled=true});
  try{
    const {collection,doc,runTransaction,serverTimestamp}=dbSDK;
    const col=collection(db,'christmas2026','main','counts');
    const operations=changes.map(change=>({...change,ref:change.action==='create'?doc(col):doc(col,change.row.id)}));
    await runTransaction(db,async tx=>{
      // Read all original records before any write so the entire save succeeds or fails together.
      for(const {row,action,ref} of operations){
        if(action==='create')continue;
        const snap=await tx.get(ref);
        if(!snap.exists())throw new Error('紀錄已被刪除，請重新整理。');
        const latest=snap.data();
        const keys=['date','branch','service','count','reporter','note'];
        if(keys.some(key=>String(latest[key]??'')!==String(row[key]??''))||latest.createdAt?.toMillis?.()!==row.createdAt?.toMillis?.())throw new Error('有紀錄被其他管理員修改，請重新整理後再編輯。');
      }
      for(const {action,value,ref} of operations){
        if(action==='create')tx.set(ref,{...value,createdAt:serverTimestamp()});
        else if(action==='delete')tx.delete(ref);
        else tx.update(ref,value);
      }
    });
    $('reportEditStatus').textContent='已儲存 '+changes.length+' 筆變更。';endEdit();
  }catch(error){$('reportEditStatus').textContent='儲存失敗：'+(error.code==='permission-denied'?'請確認管理員權限及新版 Firestore 規則已發布。':error.message||error.code||'未知錯誤');}
  finally{saving=false;renderReports()}
}

async function start() {
  const status = $('reportStatus');
  if (!branch) {
    status.textContent = '請選擇要查看的分堂。';
    return;
  }
  $('reportTitle').textContent = branch + '｜新人人數回報紀錄';
  document.title = $('reportTitle').textContent + '｜CLC Christmas 2026';

  const [appSDK, firestoreSDK, authSDK] = await Promise.all([
    import('https://www.gstatic.com/firebasejs/12.4.0/firebase-app.js'),
    import('https://www.gstatic.com/firebasejs/12.4.0/firebase-firestore.js'),
    import('https://www.gstatic.com/firebasejs/12.4.0/firebase-auth.js')
  ]);
  dbSDK=firestoreSDK;
  const app = appSDK.getApps().find(a=>a.name===firebaseAppName)||appSDK.initializeApp(firebaseConfig,firebaseAppName);
  db = dbSDK.getFirestore(app);
  const auth=authSDK.getAuth(app);
  let authResolved=false,loaded=false;
  function updateReportAccess(){
    if(!authResolved||!accessState().ready&&!canEdit()){$('reportContent').hidden=true;return}
    if(!canViewEvent(canEdit())){$('reportContent').hidden=true;location.replace('./');return}
    $('reportContent').hidden=!loaded;
    if(loaded)status.textContent='';
  }
  onAccessChange(updateReportAccess);startEventAccess(db,dbSDK);
  import('/shared/auth/app-auth.v1.js?v=1').then(module=>module.adoptSiteLogin(appSDK,authSDK,auth)).catch(()=>{});
  let stopRole=()=>{},roleEpoch=0;
  authSDK.onAuthStateChanged(auth,user=>{
    const epoch=++roleEpoch;stopRole();admin=false;authResolved=false;
    stopRole=watchChristmasAccess(dbSDK,db,user,allowed=>{
      if(epoch!==roleEpoch)return;
      admin=allowed;authResolved=true;updateReportAccess();
      if(!canEdit()&&editing)endEdit();
      if(!$('reportContent').hidden)renderReports();
    });
  });
  for (const control of [dateSelect, serviceSelect, $('reportSearch')]) {
    control.addEventListener('input', renderReports);
  }
  const { collection, query, where, onSnapshot } = dbSDK;
  const source = query(collection(db, 'christmas2026', 'main', 'counts'), where('branch', '==', branch));
  onSnapshot(source, snapshot => {
    reports = snapshot.docs.map(doc => ({...doc.data(),id:doc.id})).sort((a, b) =>
      (b.createdAt?.toMillis?.() ?? 0) - (a.createdAt?.toMillis?.() ?? 0));
    const dates = new Map(schedule.filter(([date]) => date !== '2026-12-19' && date !== '2026-12-20'));
    for (const { date } of reports) {
      if (date && !dates.has(date)) dates.set(date, date);
    }
    const services = new Set([...countServicesByBranch[branch], ...reports.map(row => row.service).filter(Boolean)]);
    setOptions(dateSelect, [...dates].sort(([a], [b]) => a.localeCompare(b)));
    setOptions(serviceSelect, [['sunday', '主日（全部堂次）'], ...[...services].map(name => [name, name])]);
    if(!editing)renderReports();
    loaded=true;updateReportAccess();
  }, error => {
    loaded=false;$('reportContent').hidden = true;updateReportAccess();
    status.textContent = '回報紀錄讀取失敗，請重新整理（' + (error.code || '未知錯誤') + '）。';
  });
  setInterval(()=>{if(!$('reportContent').hidden&&!editing)renderReports()},60000);
}

start().catch(error => {
  $('reportStatus').textContent = '紀錄頁載入失敗，請重新整理（' + (error.code || '未知錯誤') + '）。';
});
