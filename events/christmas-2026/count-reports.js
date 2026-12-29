import { firebaseConfig, firebaseAppName, superusers } from './firebase-config.js';
import { isVisitorPreview } from './visitor-preview.js?v=20261229-branch';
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
  const displayed = allRows.filter(row => !date || row.date === date).filter(row => {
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

  const submitted=displayed.filter(row=>!row.missing),unfilled=displayed.filter(row=>row.missing);
  $('reportTotal').textContent=displayed.length
    ? '共 '+numberFormat.format(submitted.length)+' 筆已回報 · '+numberFormat.format(submitted.reduce((sum,row)=>sum+count(row),0))+' 人'+(unfilled.length?' · '+unfilled.length+' 場未回報':'')
    : '目前沒有符合條件的場次。';
  $('reportEditColumn').hidden=!canEdit();
  $('reportRows').replaceChildren(...displayed.flatMap(row => {
    if(canEdit()&&editing?.key===rowKey(row))return editingRows(row);
    const tr = document.createElement('tr');
    if(row.missing)tr.classList.add(row.overdue?'report-overdue':'report-pending');
    const values = row.missing
      ? [row.date,row.service,row.overdue?'逾期未回報':'尚未回報','—','—']
      : [row.date,row.service,numberFormat.format(count(row))+' 人',row.reporter,row.createdAt?.toDate?timeFormat.format(row.createdAt.toDate()):'無登記時間'];
    for (const value of values) tr.insertCell().textContent = value || '—';
    if(canEdit()){
      const cell=tr.insertCell(),button=document.createElement('button');
      button.type='button';button.textContent=row.missing?'補填':'編輯';button.disabled=saving;
      button.addEventListener('click',()=>beginEdit(row));cell.append(button);
    }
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

function beginEdit(row){
  if(!canEdit()||saving)return;
  if(editing){$('reportEditStatus').textContent='請先儲存或取消目前編輯。';return}
  editing={key:rowKey(row),id:row.missing?null:row.id,original:row.missing?null:row,
    draft:{date:row.date,branch,service:row.service,count:row.missing?'':String(row.count??''),reporter:row.reporter??'',note:row.note??''}};
  $('reportEditStatus').textContent='';
  renderReports();
  document.getElementById('editCount')?.focus();
}
function editorSelect(label,options,value,onChange){
  const input=document.createElement('select');input.setAttribute('aria-label',label);
  input.replaceChildren(...options.map(([v,l])=>new Option(l,v)));
  input.value=value;input.disabled=saving;input.addEventListener('change',()=>onChange(input.value));return input;
}
function editorInput(label,value,onChange,type='text',maxLength=50){
  const input=document.createElement('input');input.setAttribute('aria-label',label);
  input.type=type;input.value=value;input.disabled=saving;
  if(type==='number'){input.min='0';input.max='5000';input.step='1';input.id='editCount'}else input.maxLength=maxLength;
  input.addEventListener('input',()=>onChange(input.value));return input;
}
function editingRows(row){
  const d=editing.draft,tr=document.createElement('tr'),extra=document.createElement('tr');
  tr.className=extra.className='report-editing';
  const dates=[...normalDates];if(!dates.some(([date])=>date===d.date))dates.push([d.date,d.date]);
  tr.insertCell().append(editorSelect('活動日期',dates,d.date,v=>{d.date=v}));
  tr.insertCell().append(editorSelect('聚會場次',(countServicesByBranch[d.branch]??[]).map(x=>[x,x]),d.service,v=>{d.service=v}));
  tr.insertCell().append(editorInput('新朋友人數',d.count,v=>{d.count=v},'number'));
  tr.insertCell().append(editorInput('填報人',d.reporter,v=>{d.reporter=v}));
  tr.insertCell().textContent=row.createdAt?.toDate?timeFormat.format(row.createdAt.toDate()):'儲存時登記';
  const actions=tr.insertCell(),save=document.createElement('button'),cancel=document.createElement('button');
  save.type=cancel.type='button';save.textContent=saving?'儲存中…':'儲存';cancel.textContent='取消';save.disabled=cancel.disabled=saving;
  save.addEventListener('click',saveEdit);cancel.addEventListener('click',()=>{editing=null;$('reportEditStatus').textContent='';renderReports()});
  actions.append(save,cancel);
  const details=extra.insertCell();details.colSpan=6;
  const branchLabel=document.createElement('label'),noteLabel=document.createElement('label');
  branchLabel.textContent='分堂 ';branchLabel.append(editorSelect('分堂',Object.values(countReportBranches).map(x=>[x,x]),d.branch,v=>{
    d.branch=v;if(!countServicesByBranch[v].includes(d.service))d.service=countServicesByBranch[v][0];renderReports();
  }));
  noteLabel.textContent='備註 ';noteLabel.append(editorInput('備註',d.note,v=>{d.note=v},'text',500));details.append(branchLabel,noteLabel);
  return [tr,extra];
}
async function saveEdit(){
  if(!canEdit()||!db||!editing||saving)return;
  const current=editing,d=current.draft,n=Number(d.count),reporter=d.reporter.trim();
  if(!expectedCountSlots(d.branch).some(slot=>slot.date===d.date&&slot.service===d.service)||!d.count.trim()||!Number.isInteger(n)||n<0||n>5000||!reporter||reporter.length>50||d.note.length>500){
    $('reportEditStatus').textContent='請確認活動日期、分堂、場次、0–5000 的整數人數及填報人。';return
  }
  const value={date:d.date,branch:d.branch,service:d.service,count:n,reporter,note:d.note};
  saving=true;$('reportEditStatus').textContent='正在儲存…';renderReports();
  try{
    const {collection,doc,runTransaction,addDoc,serverTimestamp}=dbSDK;
    if(current.id){
      await runTransaction(db,async tx=>{
        const ref=doc(db,'christmas2026','main','counts',current.id),snap=await tx.get(ref);
        if(!snap.exists())throw new Error('紀錄已被刪除，請重新整理。');
        const latest=snap.data();
        if(Object.keys(value).some(key=>String(latest[key]??'')!==String(current.original[key]??'')))throw new Error('紀錄已被其他管理員修改，請重新整理後再編輯。');
        tx.update(ref,value);
      });
    }else{
      await addDoc(collection(db,'christmas2026','main','counts'),{...value,createdAt:serverTimestamp()});
    }
    editing=null;$('reportEditStatus').textContent='已儲存，統計已同步。';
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
  import('/shared/auth/app-auth.v1.js?v=1').then(module=>module.adoptSiteLogin(appSDK,authSDK,auth)).catch(()=>{});
  authSDK.onAuthStateChanged(auth,user=>{
    admin=!!(user?.emailVerified&&superusers.includes((user.email||'').toLowerCase()));
    if(!canEdit())editing=null;
    if(!$('reportContent').hidden)renderReports();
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
    renderReports();
    $('reportContent').hidden = false;
    status.textContent = '';
  }, error => {
    $('reportContent').hidden = true;
    status.textContent = '回報紀錄讀取失敗，請重新整理（' + (error.code || '未知錯誤') + '）。';
  });
  setInterval(()=>{if(!$('reportContent').hidden&&!editing)renderReports()},60000);
}

start().catch(error => {
  $('reportStatus').textContent = '紀錄頁載入失敗，請重新整理（' + (error.code || '未知錯誤') + '）。';
});
