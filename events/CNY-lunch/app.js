import {firebaseConfig,superusers} from '../christmas-2026/firebase-config.js';
import * as appSDK from 'https://www.gstatic.com/firebasejs/12.4.0/firebase-app.js';
import * as authSDK from 'https://www.gstatic.com/firebasejs/12.4.0/firebase-auth.js';
import {getFirestore,doc,getDocFromServer,runTransaction,serverTimestamp} from 'https://www.gstatic.com/firebasejs/12.4.0/firebase-firestore.js';
import {adoptSiteLogin} from '/shared/auth/app-auth.v1.js?v=1';
const {getAuth,initializeAuth,browserSessionPersistence,browserPopupRedirectResolver,GoogleAuthProvider,signInWithPopup,signOut,onAuthStateChanged}=authSDK;
const app=appSDK.initializeApp(firebaseConfig,'cnyLunch');
let auth;
try{auth=initializeAuth(app,{persistence:browserSessionPersistence,popupRedirectResolver:browserPopupRedirectResolver})}catch(_){auth=getAuth(app)}
const db=getFirestore(app);
function dxUid(){
  const vault=window.CLCVault;
  if(!vault||vault.stale?.()||vault.dxLocked?.()||(vault.entry==='dx'&&!vault.entrySession?.()))return '';
  try{return JSON.parse(sessionStorage.getItem('firebase:authUser:'+firebaseConfig.apiKey+':[DEFAULT]')||'null')?.uid||''}catch(_){return ''}
}
async function inheritDxLogin(){
  await auth.authStateReady();
  const uid=dxUid();
  if(!uid)return false;
  if(auth.currentUser&&auth.currentUser.uid!==uid)await signOut(auth);
  await adoptSiteLogin(appSDK,authSDK,auth);
  if(dxUid()!==uid){if(auth.currentUser)await signOut(auth);return false}
  return auth.currentUser?.uid===uid;
}
const $=id=>document.getElementById(id),clone=v=>JSON.parse(JSON.stringify(v)),cash=n=>'NT$'+Math.round(n).toLocaleString('zh-TW'),money=n=>'$'+Math.round(n).toLocaleString('zh-TW'),shortDate=d=>String(d||'').replace(/^\d{4}\//,'').replace(/（/g,'(').replace(/）/g,')');
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const details=[['title','活動名稱'],['date','活動日期'],['time','時間'],['place','地點'],['address','地址'],['contact','報名窗口'],['deadline','報名截止（暫訂）'],['returnDeadline','區長名單回傳日期'],['fee','報名費／人','number'],['intro','邀請文字']];
const budgets=[['tables10','10 人桌數','number'],['tables12','12 人桌數','number'],['price','10 人桌原價','number'],['service','服務費 %','number'],['redAmount','紅包單價','number'],['redCount','預計紅包份數','number'],['expectedCount','預計報名人數','number'],['feePerPerson','每人收費','number']];
const venues=[['phone','餐廳電話'],['tax','統編'],['payment','訂席付款備註'],['lunch','用餐場次']];
const template={version:1,info:{title:'除夕圍爐慶團圓',date:'2027/2/5（五）',time:'中午 12:00',place:'板橋彭園（江子翠三號出口）',address:'新北市板橋區雙十路二段239號4樓',contact:'請洽 林漢威牧師',deadline:'1/15（五）',returnDeadline:'1/22',fee:1000,intro:'除夕，是團圓的日子。若今年您家人不在身邊，教會想邀請您一起圍爐過年！'},budget:{tables10:1,tables12:0,price:19800,service:10,redAmount:200,redCount:0,expectedCount:0,feePerPerson:1000},venue:{phone:'02-2250-7568',tax:'',payment:'',lunch:'中午'},menu:'桔祥如意賀新年\n迎春龍蝦美三拼（炙燒烏魚子、涼拌海蜇絲）\n元盅御膳排翅盅\n黃金萬兩玉米雞\n經典富貴烤雙方\n極品宮廷花雕大蝦\n北歐香草肋排佐野菜\n賀歲蒲燒鰻魚糯米飯\n鮮露清蒸龍虎斑\n黑蒜蛤蜊燉全雞\n羊羊得意蜜甜點\n十全十美蒟蒻醋',years:{2025:[],2026:[],2027:[]},notes:{letter:'',sms:'',line:'',restaurant:''},copies:{}};
let data=null,ref=null,user=null,revision=0,dirty=false,busy=false,epoch=0;const year=()=>$('year').value;
function status(s){$('status').textContent=s}
function changed(){dirty=true;$('save').disabled=busy;status('尚未儲存');}
function fieldHTML(items,obj){return items.map(([k,label,type])=>'<label>'+label+'<input data-field="'+k+'" type="'+(type||'text')+'" '+(type==='number'?'min="0" step="1"':'')+' value="'+esc(obj[k])+'"></label>').join('')}
function bindFields(id,items,key){const el=$(id);el.innerHTML=fieldHTML(items,data[key]);el.oninput=e=>{const k=e.target.dataset.field;if(!k)return;data[key][k]=e.target.type==='number'?Math.max(0,Number(e.target.value)||0):e.target.value;changed();renderStats();syncLetterValues();if(key==='info')syncLineValues();if(key==='info'&&posterEditing)posterControls();drawPoster()}}
function rows(){return data.years[year()]??(data.years[year()]=[])}
function active(y){return (data.years[y]||[]).filter(r=>r.name&&r.status==='報名')}
function budget(){
  const b=data.budget,a=active('2027'),paid=a.filter(r=>r.paid).length;
  const mealBase=(b.tables10+b.tables12*1.2)*b.price;
  const serviceFee=mealBase*(b.service/100);
  const meal=mealBase+serviceFee;
  const gift=b.redAmount*b.redCount;
  const expectedCount=Number(b.expectedCount)||0;
  const feePerPerson=b.feePerPerson!==undefined?Number(b.feePerPerson)||0:(Number(data.info.fee)||0);
  const expectedIncome=expectedCount*feePerPerson;
  const actualPaidIncome=paid*(Number(data.info.fee)||0);
  const subsidy=Math.max(0,meal+gift-expectedIncome);
  return {a,paid,mealBase,serviceFee,meal,gift,grossTotal:meal+gift,totalTables:b.tables10+b.tables12,expectedCount,feePerPerson,expectedIncome,actualPaidIncome,subsidy,total:meal+gift-expectedIncome};
}
function metric(label,val){return '<div class="metric"><b>'+esc(val)+'</b><small>'+label+'</small></div>'}
function renderStats(){
  if(!data)return;
  $('heroTitle').textContent=data.info.title;
  $('heroDate').textContent=data.info.date+' '+data.info.time;
  const b=budget(),a=active(year());
  $('metrics').innerHTML=metric('2027 報名',b.a.length+' 人')+metric('已簽收',b.paid+' 人')+metric('預計報名收入',cash(b.expectedIncome))+metric('除夕午宴',data.info.date);
  $('rosterSummary').textContent=year()+' 年度'+({'2025':' · 1/28','2026':' · 2/16','2027':' · 2/5'}[year()]||'')+'｜報名 '+a.length+' 人，已簽收 '+a.filter(r=>r.paid).length+' 人';
  $('totals').innerHTML=
    metric('餐費（未稅）',cash(b.mealBase))+
    metric('服務費（'+data.budget.service+'%）',cash(b.serviceFee))+
    metric('紅包支出',cash(b.gift))+
    metric('預計報名收入',cash(b.expectedIncome))+
    metric('教會補助（依預計收入）',cash(b.subsidy))+
    metric('實際已收款（參考）',cash(b.actualPaidIncome));
}
const statuses=['報名','空白','歷年參考','取消'];
function renderRows(){const body=$('rows');body.innerHTML=rows().map((r,i)=>'<tr data-index="'+i+'"><td>'+esc(r.no??i+1)+'</td>'+['name','phone','group'].map(k=>'<td><input aria-label="'+({name:'姓名',phone:'電話',group:'小組'}[k])+'" data-key="'+k+'" value="'+esc(r[k])+'"></td>').join('')+'<td><select data-key="status" aria-label="報名狀態">'+statuses.map(s=>'<option '+(s===r.status?'selected':'')+'>'+s+'</option>').join('')+'</select></td><td><input type="checkbox" aria-label="費用簽收" data-key="paid" '+(r.paid?'checked':'')+'></td><td><input data-key="red" aria-label="紅包" value="'+esc(r.red)+'"></td><td><input data-key="notes" aria-label="備註" value="'+esc(r.notes)+'"></td><td><button type="button" data-remove="'+i+'" aria-label="刪除第 '+(i+1)+' 列">×</button></td></tr>').join('');renderStats();syncLetterValues()}
$('rows').addEventListener('input',e=>{const k=e.target.dataset.key,i=Number(e.target.closest('tr')?.dataset.index);if(!k||!rows()[i])return;const r=rows()[i];r[k]=e.target.type==='checkbox'?e.target.checked:e.target.value;if(k==='name'&&r.name&&r.status==='空白'){r.status='報名';e.target.closest('tr').querySelector('select').value='報名'}if(k==='name'&&!r.name){r.status='空白';e.target.closest('tr').querySelector('select').value='空白'}changed();renderStats();syncLetterValues()});
$('rows').addEventListener('click',e=>{if(e.target.dataset.remove===undefined)return;if(!confirm('確定刪除此列？儲存前可重新整理復原。'))return;rows().splice(Number(e.target.dataset.remove),1);changed();renderRows()});
$('add').onclick=()=>{rows().push({no:Math.max(0,...rows().map(r=>Number(r.no)||0))+1,name:'',phone:'',group:'',status:'空白',paid:false,red:'',notes:''});changed();renderRows();$('rows').lastElementChild?.querySelector('input')?.focus()};
$('year').onchange=renderRows;

function buildLetterSubject(){
  const i=data.info,c=budget();
  return '【2027 除夕圍爐】'+shortDate(i.date)+' 圍爐總預算 '+money(c.grossTotal);
}
function buildLetterHTML(){
  const i=data.info,b=data.budget,c=budget();
  const sd=shortDate(i.date);
  return [
    '<p>Dear 牧師,</p>',
    '<p><br></p>',
    '<p>2027 除夕圍爐日期為 <span data-sync="shortDate">'+esc(sd)+'</span> 中午，</p>',
    '<p>目前暫訂<span data-sync="tables10">'+esc(b.tables10)+'</span>桌10人桌 (教會、社區共<span data-sync="totalTables">'+esc(c.totalTables)+'</span>桌)，</p>',
    '<p><span style="background-color:#ffff00;font-weight:700">總預算為 <span style="color:#ff0000" data-sync="grossTotal">'+money(c.grossTotal)+'</span></span>，視報名狀況再行調整。</p>',
    '<p><br></p>',
    '<p><b>日期：</b><span data-sync="shortDate">'+esc(sd)+'</span></p>',
    '<p><b>時間：</b><span data-sync="time">'+esc(i.time)+'</span></p>',
    '<p><b>地點：</b><span data-sync="place">'+esc(i.place)+'</span> (<span data-sync="address">'+esc(i.address)+'</span>)</p>',
    '<p><b>預估費用：</b></p>',
    '<p>1. 餐廳：[每桌 <span data-sync="price">'+money(b.price)+'</span> + 服務費<span data-sync="service">'+esc(b.service)+'</span>%] x<span data-sync="totalTables">'+esc(c.totalTables)+'</span>桌 = <span data-sync="meal">'+money(c.meal)+'</span></p>',
    '<p>2. 紅包：每人 <span data-sync="redAmount">'+money(b.redAmount)+'</span>全聯禮券 x<span data-sync="redCount">'+esc(b.redCount)+'</span>包 = <span data-sync="gift">'+money(c.gift)+'</span></p>',
    '<p>3. 報名費：每人 <span data-sync="fee">'+money(c.feePerPerson)+'</span> x<span data-sync="count">'+esc(c.expectedCount)+'</span>人 = <span data-sync="expectedIncome">'+money(c.expectedIncome)+'</span>元</p>',
    '<p>(社區桌不收費、教會弟兄姊妹報名費<span data-sync="fee">'+money(c.feePerPerson)+'</span>)</p>',
    '<p>4. 教會預計墊款：<span style="color:#ff0000;font-weight:700" data-sync="subsidy">'+money(c.subsidy)+'</span> (由教會愛心奉獻支出)</p>',
    '<p><br></p>',
    '<p>以上煩請牧師確認，感謝！</p>'
  ].join('');
}
function syncLetterValues(){
  if(!data)return;
  const i=data.info,b=data.budget,c=budget();
  const subjEl=$('letterSubject');
  if(subjEl){
    const nextSubj=buildLetterSubject();
    if(subjEl.value!==nextSubj){subjEl.value=nextSubj;data.copies.letterSubject=nextSubj}
  }
  const ed=$('letterEditor');
  if(!ed)return;
  const map={
    date:i.date,
    shortDate:shortDate(i.date),
    time:i.time,
    place:i.place,
    address:i.address,
    tables10:String(b.tables10),
    tables12:String(b.tables12),
    totalTables:String(c.totalTables),
    count:String(c.expectedCount),
    price:money(b.price),
    service:String(b.service),
    meal:money(c.meal),
    mealBase:money(c.mealBase),
    serviceFee:money(c.serviceFee),
    redCount:String(b.redCount),
    redAmount:money(b.redAmount),
    gift:money(c.gift),
    grossTotal:money(c.grossTotal),
    fee:money(c.feePerPerson),
    expectedIncome:money(c.expectedIncome),
    subsidy:money(c.subsidy)
  };
  let updated=false;
  for(const el of ed.querySelectorAll('[data-sync]')){
    const k=el.getAttribute('data-sync');
    if(Object.hasOwn(map,k)&&el.textContent!==map[k]){
      el.textContent=map[k];
      updated=true;
    }
  }
  if(updated){
    data.copies.letterHtml=ed.innerHTML;
    data.copies.letter=ed.innerText;
  }
}
// The LINE announcement is editable HTML with live activity-info fields.
function lineYear(info){return Number(String(info.date||'').match(/^(\d{4})[/-]/)?.[1])||new Date().getFullYear()}
function lineDate(value,eventYear){
  const s=String(value??'').trim(),m=s.match(/^(?:(\d{4})[/-])?(\d{1,2})[/-](\d{1,2})(?:\s*[（(][日一二三四五六][）)])?$/);
  if(!m)return shortDate(s);
  const y=Number(m[1]||eventYear),month=Number(m[2]),day=Number(m[3]),date=new Date(Date.UTC(y,month-1,day));
  if(date.getUTCFullYear()!==y||date.getUTCMonth()!==month-1||date.getUTCDate()!==day)return shortDate(s);
  return month+'/'+day+'('+'日一二三四五六'[date.getUTCDay()]+')';
}
function neighborhoodPlace(place){
  const text=String(place||'').trim(),parts=text.match(/^(.*?)\s*[（(]([^）)]+)[）)]\s*$/);
  return parts?'『'+parts[1].trim()+'』('+parts[2].trim()+(/出口/.test(parts[2])?'過來的那個':'')+')':'『'+text+'』';
}
function lineValues(){
  const i=data.info,y=lineYear(i);
  return {heading:'【'+y+' '+String(i.title||'').replace(/^\d{4}\s*/,'')+'】',date:lineDate(i.date,y),time:String(i.time||''),place:String(i.place||''),address:String(i.address||''),fee:Number(i.fee||0).toLocaleString('zh-TW')+'元',contact:String(i.contact||''),deadline:lineDate(i.deadline,y),returnDeadline:lineDate(i.returnDeadline,y),returnContact:String(i.contact||'').replace(/^請洽\s*/,'').trim(),neighborhoodPlace:neighborhoodPlace(i.place)};
}
function lineAnnouncementRows(){
  const v=lineValues(),s=k=>'<span data-line-sync="'+k+'">'+esc(v[k])+'</span>';
  return [
    s('heading'),
    '@All 區長們平安！',
    '',
    s('date')+'除夕，教會邀請過年期間家人不在身邊的弟兄姐妹一起來圍爐！',
    '',
    '時間：'+s('date')+' '+s('time'),
    '地點：'+s('place'),
    s('address'),
    '費用：'+s('fee'),
    '報名：'+s('contact'),
    '截止日：'+s('deadline'),
    '',
    '各牧區內若有過年期間家人不在身邊的弟兄姊妹，',
    '請區長協助將以上資訊私下傳給他們！',
    '',
    '若有需要報名者請區長於 '+s('returnDeadline')+' 將名單回傳'+s('returnContact')+'，費用後補即可，謝謝!'
  ];
}
function buildLineHTML(){return lineAnnouncementRows().map(s=>'<div>'+(s||'<br>')+'</div>').join('')}
function buildNeighborhoodLineHTML(){
  const v=lineValues(),s=k=>'<span data-line-sync="'+k+'">'+esc(v[k])+'</span>';
  return [
    '平安~今年教會也有除夕圍爐喔！'+s('date')+' '+s('time')+' 想邀請您和社區9位弱勢的鄰舍(含您一桌共10位)，一起在 '+s('neighborhoodPlace')+'一同用餐！',
    '',
    '餐費用一樣由教會奉獻，並會為出席的家人預備每人一個小紅包喔！'
  ].map(s=>'<div>'+(s||'<br>')+'</div>').join('');
}
function cleanLineHTML(html){

  const source=document.createElement('template'),target=document.createElement('div');
  source.innerHTML=String(html??'');
  const allowed=new Set(['DIV','P','BR','B','STRONG','I','EM','U','S','STRIKE','SPAN','FONT','UL','OL','LI','H1','H2','H3','BLOCKQUOTE']);
  const styles=['font-family','font-size','font-weight','font-style','text-decoration','text-align','color','background-color'];
  const keys=lineValues();
  function append(node,parent){
    if(node.nodeType===3){parent.append(document.createTextNode(node.nodeValue));return}
    if(node.nodeType!==1)return;
    if(!allowed.has(node.tagName)){if(!['SCRIPT','STYLE','IFRAME','OBJECT','SVG','MATH'].includes(node.tagName))for(const child of node.childNodes)append(child,parent);return}
    const el=document.createElement(node.tagName.toLowerCase());
    const sync=node.getAttribute('data-line-sync');
    if(sync&&Object.hasOwn(keys,sync))el.setAttribute('data-line-sync',sync);
    for(const name of styles){const val=node.style.getPropertyValue(name);if(val)el.style.setProperty(name,val)}
    if(node.tagName==='FONT')for(const attr of ['face','color','size']){const val=node.getAttribute(attr);if(val)el.setAttribute(attr,val)}
    for(const child of node.childNodes)append(child,el);
    parent.append(el);
  }
  for(const child of source.content.childNodes)append(child,target);
  return target.innerHTML;
}
// Both LINE editors share the same controls, link handling, and persistence.
const lineEditors=[
  {editor:'lineEditor',toolbar:'lineToolbar',font:'lineFont',size:'lineSize',color:'lineColor',copy:'copyLine',reset:'resetLine',htmlKey:'lineHtml',textKey:'line',build:buildLineHTML,label:'區長 LINE 發布訊息',selection:null},
  {editor:'neighborhoodLineEditor',toolbar:'neighborhoodLineToolbar',font:'neighborhoodLineFont',size:'neighborhoodLineSize',color:'neighborhoodLineColor',copy:'copyNeighborhoodLine',reset:'resetNeighborhoodLine',htmlKey:'neighborhoodLineHtml',textKey:'neighborhoodLine',build:buildNeighborhoodLineHTML,label:'里長 LINE 邀請訊息',selection:null}
];
function captureLine(config){
  const ed=$(config.editor);if(!data||!ed)return;
  data.copies[config.htmlKey]=ed.innerHTML;data.copies[config.textKey]=ed.innerText;
}
function syncLineValues(config){
  if(!data)return;
  const v=lineValues();
  for(const item of config?[config]:lineEditors){
    const ed=$(item.editor);if(!ed)continue;
    for(const el of ed.querySelectorAll('[data-line-sync]')){
      const k=el.dataset.lineSync;if(Object.hasOwn(v,k)&&el.textContent!==v[k]){
        // Leave the user's enclosing formatting in place when a linked value changes.
        const walker=document.createTreeWalker(el,NodeFilter.SHOW_TEXT);const first=walker.nextNode();
        if(first){first.nodeValue=v[k];let next;while((next=walker.nextNode()))next.nodeValue=''}
        else el.textContent=v[k];
      }
    }
    captureLine(item);
  }
}
function renderLineEditor(config){
  for(const item of config?[config]:lineEditors){
    const ed=$(item.editor);
    item.selection=null;
    ed.innerHTML=typeof data.copies[item.htmlKey]==='string'?cleanLineHTML(data.copies[item.htmlKey]):item.build();
    syncLineValues(item);
  }
}
document.addEventListener('selectionchange',()=>{
  const sel=window.getSelection();
  if(!sel?.rangeCount)return;
  const range=sel.getRangeAt(0);
  for(const item of lineEditors)if($(item.editor).contains(range.commonAncestorContainer))item.selection=range.cloneRange();
});
function lineCommand(config,cmd,value=null){
  if(!data)return;
  const ed=$(config.editor);ed.focus();
  if(config.selection&&ed.contains(config.selection.commonAncestorContainer)){
    const sel=window.getSelection();sel.removeAllRanges();sel.addRange(config.selection);
  }
  document.execCommand(cmd,false,value);captureLine(config);changed();
}
for(const item of lineEditors){
  const ed=$(item.editor),toolbar=$(item.toolbar);
  ed.addEventListener('input',()=>{if(data){captureLine(item);changed()}});
  ed.addEventListener('paste',e=>{
    if(!data)return;
    e.preventDefault();document.execCommand('insertText',false,e.clipboardData?.getData('text/plain')||'');captureLine(item);changed();
  });
  ed.addEventListener('drop',e=>e.preventDefault());
  toolbar.addEventListener('pointerdown',e=>{if(e.target.closest('button[data-cmd]'))e.preventDefault()});
  toolbar.addEventListener('click',e=>{const b=e.target.closest('button[data-cmd]');if(b)lineCommand(item,b.dataset.cmd)});
  $(item.font).onchange=e=>{if(e.target.value){lineCommand(item,'fontName',e.target.value);e.target.value=''}};
  $(item.size).onchange=e=>{if(e.target.value){lineCommand(item,'fontSize',e.target.value);e.target.value=''}};
  $(item.color).oninput=e=>lineCommand(item,'foreColor',e.target.value);
  $(item.copy).onclick=async()=>{
    if(!data)return;
    try{syncLineValues(item);await navigator.clipboard.writeText(ed.innerText);status('已複製 '+item.label)}
    catch{status('複製失敗，請選取文字手動複製')}
  };
  $(item.reset).onclick=()=>{
    if(data&&confirm('依目前活動資訊恢復「'+item.label+'」預設文案？手動編輯的文字與格式將被取代。')){
      data.copies[item.htmlKey]=item.build();renderLineEditor(item);changed();
    }
  };
  for(const el of [ed,toolbar])for(const evt of ['pointerdown','mousedown','click','keydown','keyup'])el.addEventListener(evt,e=>e.stopPropagation());
}

function copies(){
  const i=data.info,b=data.budget,c=budget();
  const sd=shortDate(i.date);
  return {
    sms:'【'+i.date+' '+i.title+'】\n新年快樂！教會邀請您 '+i.date+' '+i.time+' 在「'+i.place+'」一同用餐慶團圓！\n地址：'+i.address+'\n願上帝賜福您！',
    lineHtml:buildLineHTML(),
    neighborhoodLineHtml:buildNeighborhoodLineHTML(),
    letterSubject:buildLetterSubject(),
    letter:'Dear 牧師,\n\n2027 除夕圍爐日期為 '+sd+' 中午，\n目前暫訂'+b.tables10+'桌10人桌 (教會、社區共'+c.totalTables+'桌)，\n總預算為 '+money(c.grossTotal)+'，視報名狀況再行調整。\n\n日期：'+sd+'\n時間：'+i.time+'\n地點：'+i.place+' ('+i.address+')\n預估費用：\n1. 餐廳：[每桌 '+money(b.price)+' + 服務費'+b.service+'%] x'+c.totalTables+'桌 = '+money(c.meal)+'\n2. 紅包：每人 '+money(b.redAmount)+'全聯禮券 x'+b.redCount+'包 = '+money(c.gift)+'\n3. 報名費：每人 '+money(c.feePerPerson)+' x'+c.expectedCount+'人 = '+money(c.expectedIncome)+'元\n(社區桌不收費、教會弟兄姊妹報名費'+money(c.feePerPerson)+')\n4. 教會預計墊款：'+money(c.subsidy)+' (由教會愛心奉獻支出)\n\n以上煩請牧師確認，感謝！',
    letterHtml:buildLetterHTML()
  };
}
function textFields(id,obj,labels){const root=$(id);root.innerHTML=Object.entries(labels).map(([k,label])=>'<label>'+label+'<textarea data-key="'+k+'" rows="7">'+esc(obj[k]||'')+'</textarea><button type="button" class="secondary" data-copy="'+k+'">複製</button></label>').join('');root.oninput=e=>{const k=e.target.dataset.key;if(k){obj[k]=e.target.value;changed()}};root.onclick=async e=>{const k=e.target.dataset.copy;if(!k)return;try{await navigator.clipboard.writeText(obj[k]||'');status('已複製 '+labels[k])}catch{status('複製失敗，請選取文字手動複製')}}}
function renderCopies(){
  if(!data.copies.sms){data.copies.sms=copies().sms}
  textFields('copyFields',data.copies,{sms:'通知簡訊（活動前三天）'});
  renderLineEditor();
  const ed=$('letterEditor');
  if(ed){
    const isOldFormat=data.copies.letterHtml&&(!data.copies.letterHtml.includes('data-sync="grossTotal"')||!data.copies.letterHtml.includes('全聯禮券'));
    if(data.copies.letterHtml&&!isOldFormat){ed.innerHTML=data.copies.letterHtml;syncLetterValues()}
    else{ed.innerHTML=buildLetterHTML();data.copies.letterHtml=ed.innerHTML;data.copies.letter=ed.innerText}
  }
}
for(const id of ['letterEditor','editorToolbar','letterSubject']){
  const el=$(id);
  if(!el)continue;
  for(const evt of ['pointerdown','mousedown','click','keydown','keyup']){
    el.addEventListener(evt,e=>e.stopPropagation());
  }
}
$('letterEditor').addEventListener('input',()=>{
  if(!data)return;
  data.copies.letterHtml=$('letterEditor').innerHTML;
  data.copies.letter=$('letterEditor').innerText;
  changed();
});
$('editorToolbar').addEventListener('click',e=>{
  const btn=e.target.closest('button[data-cmd]');
  if(!btn)return;
  $('letterEditor').focus();
  document.execCommand(btn.dataset.cmd,false,null);
  data.copies.letterHtml=$('letterEditor').innerHTML;
  data.copies.letter=$('letterEditor').innerText;
  changed();
});
$('edFont').addEventListener('change',e=>{
  if(!e.target.value)return;
  $('letterEditor').focus();
  document.execCommand('fontName',false,e.target.value);
  e.target.value='';
  data.copies.letterHtml=$('letterEditor').innerHTML;
  changed();
});
$('edSize').addEventListener('change',e=>{
  if(!e.target.value)return;
  $('letterEditor').focus();
  document.execCommand('fontSize',false,e.target.value);
  e.target.value='';
  data.copies.letterHtml=$('letterEditor').innerHTML;
  changed();
});
$('edColor').addEventListener('input',e=>{
  $('letterEditor').focus();
  document.execCommand('foreColor',false,e.target.value);
  data.copies.letterHtml=$('letterEditor').innerHTML;
  changed();
});
$('letterSubject').addEventListener('input',()=>{
  if(!data)return;
  data.copies.letterSubject=$('letterSubject').value;
  changed();
});
$('copyLetterSubject').onclick=async()=>{
  const val=$('letterSubject')?.value||'';
  try{
    await navigator.clipboard.writeText(val);
    status('已複製信件標題');
  }catch{
    status('複製失敗，請選取標題手動複製');
  }
};
$('copyLetter').onclick=async()=>{
  const ed=$('letterEditor');
  try{
    if(navigator.clipboard?.write&&window.ClipboardItem){
      const htmlBlob=new Blob([ed.innerHTML],{type:'text/html'});
      const textBlob=new Blob([ed.innerText],{type:'text/plain'});
      await navigator.clipboard.write([new ClipboardItem({'text/html':htmlBlob,'text/plain':textBlob})]);
    }else{
      await navigator.clipboard.writeText(ed.innerText);
    }
    status('已複製牧師規劃信件（含格式）');
  }catch{
    status('複製失敗，請選取編輯區文字手動複製');
  }
};
$('refreshCopy').onclick=()=>{if(!confirm('依現有活動資訊重新建立簡訊、LINE 與規劃信件文案，取代目前的內容？'))return;data.copies=copies();changed();renderCopies()};
$('menu').oninput=()=>{data.menu=$('menu').value;changed()};
function render(){posterSetEditing(false);bindFields('details',details,'info');bindFields('budgetFields',budgets,'budget');bindFields('venueFields',venues,'venue');$('menu').value=data.menu;renderRows();renderCopies();drawPoster()}
// EDM layout uses 1920 × 1080 coordinates shared by the preview and PNG.
const posterDefaults={
  title:{x:80,y:63,size:142},
  intro:{x:82,y:274,size:55},
  time:{x:85,y:463,size:51},
  place:{x:85,y:544,size:51},
  address:{x:152,y:625,size:51},
  contact:{x:85,y:706,size:51},
  deadline:{x:85,y:789,size:51},
  fee:{x:85,y:873,size:51},
  logo:{x:1662,y:985,size:34}
};
const posterFields={title:['title'],intro:['intro'],time:['date','time'],place:['place'],address:['address'],contact:['contact'],deadline:['deadline'],fee:['fee'],logo:[]};
const posterSans='"Noto Sans TC","Microsoft JhengHei","PingFang TC",sans-serif';
const posterSerif='"Noto Serif TC","PMingLiU","Songti TC",serif';
function posterNumber(value,fallback,min,max){const n=Number(value);return value!==null&&value!==''&&Number.isFinite(n)?Math.min(max,Math.max(min,Math.round(n))):fallback}
function normalizePosterLayout(raw){
  const layout={};
  for(const [key,base] of Object.entries(posterDefaults)){
    const v=raw?.[key]||{};
    layout[key]={x:posterNumber(v.x,base.x,0,1919),y:posterNumber(v.y,base.y,0,1079),size:posterNumber(v.size,base.size,16,200)};
  }
  return layout;
}
function posterLayout(){return data.edmLayout||(data.edmLayout=normalizePosterLayout())}
let background=new Image(),posterEditing=false,posterSelected='title',posterHits=[],posterDrag=null;
background.onload=()=>drawPoster();background.src='./hero.png';
function posterText(key){
  const i=data.info;
  switch(key){
    case 'title':return String(i.title);
    case 'intro':return String(i.intro).replace('若今年您家人不在身邊','若今年您家人\n不在身邊');
    case 'time':return '◎時間：'+i.date+' '+i.time;
    case 'place':return '◎地點：'+i.place;
    case 'address':return String(i.address);
    case 'contact':return '◎報名：'+i.contact;
    case 'deadline':return '◎截止日：'+i.deadline;
    case 'fee':return '◎費用：'+Number(i.fee).toLocaleString('zh-TW')+'元';
    default:return '';
  }
}
function posterWrap(ctx,text,width){
  const lines=[];
  for(const paragraph of text.split('\n')){
    let line='';
    for(const ch of paragraph){
      if(line&&ctx.measureText(line+ch).width>width){lines.push(line);line=ch}else line+=ch;
    }
    lines.push(line);
  }
  return lines;
}
function drawPoster(){
  if(!data)return;
  const c=$('poster'),ctx=c.getContext('2d'),w=c.width,h=c.height,layout=posterLayout();
  ctx.save();ctx.textAlign='left';ctx.textBaseline='alphabetic';ctx.lineJoin='round';
  ctx.fillStyle='#a31320';ctx.fillRect(0,0,w,h);
  if(background.complete&&background.naturalWidth){
    const scale=Math.max(w/background.naturalWidth,h/background.naturalHeight),bw=background.naturalWidth*scale,bh=background.naturalHeight*scale;
    ctx.drawImage(background,(w-bw)/2,(h-bh)/2,bw,bh);
  }
  const g=ctx.createLinearGradient(0,0,w,0);
  g.addColorStop(0,'rgba(81,7,12,.14)');g.addColorStop(.53,'rgba(81,7,12,.07)');g.addColorStop(1,'rgba(81,7,12,0)');
  ctx.fillStyle=g;ctx.fillRect(0,0,w,h);
  posterHits=[];
  for(const [key,p] of Object.entries(layout)){
    const {x,y,size}=p;
    if(key==='logo'){
      const spaced=(s,spacing)=>Array.from(s).join(spacing);
      const small=spaced('CHANGE LIFE','\u2009'),large=spaced('CHURCH','\u2009');
      ctx.fillStyle='#fff8ef';ctx.font='400 '+Math.round(size*.61)+'px Arial,sans-serif';
      const sw=ctx.measureText(small).width;
      ctx.fillText(small,x,y+size*.61);
      ctx.font='700 '+size+'px Arial,sans-serif';
      const lw=ctx.measureText(large).width;
      ctx.fillText(large,x+(sw-lw)/2,y+size*1.62);
      posterHits.push({key,x:Math.min(x,x+(sw-lw)/2),y,w:Math.max(sw,lw),h:size*1.8});
      continue;
    }
    ctx.font=(key==='title'?'800 ':key==='intro'?'700 ':'600 ')+size+'px '+(key==='intro'?posterSerif:posterSans);
    ctx.fillStyle=key==='title'?'#c20b0b':key==='intro'?'#f5d67b':'#fff8ef';
    const max=Math.max(50,Math.min(key==='title'?1120:key==='intro'?1020:1110,w-x-24));
    const lines=key==='intro'?posterWrap(ctx,posterText(key),max):[posterText(key)];
    let lineY=y,hitW=0;
    for(const line of lines){
      const m=ctx.measureText(line),ascent=m.actualBoundingBoxAscent||size*.83,baseline=lineY+ascent;
      if(key==='title'){ctx.strokeStyle='#fff2dc';ctx.lineWidth=Math.max(3,size*.06);ctx.strokeText(line,x,baseline,max)}
      ctx.fillText(line,x,baseline,max);
      hitW=Math.max(hitW,Math.min(max,m.width));
      lineY+=size*(key==='intro'?1.35:1.12);
    }
    posterHits.push({key,x,y,w:Math.max(hitW,24),h:Math.max(size,lineY-y)});
  }
  ctx.restore();
  if(posterEditing){
    const p=posterHits.find(v=>v.key===posterSelected);
    if(p){
      ctx.save();ctx.strokeStyle='#fff3aa';ctx.lineWidth=3;ctx.setLineDash([12,8]);
      ctx.strokeRect(p.x-8,p.y-8,p.w+16,p.h+16);ctx.restore();
    }
  }
}
function posterControls(){
  if(!data)return;
  const p=posterLayout()[posterSelected];
  $('posterLayer').value=posterSelected;
  for(const k of ['x','y','size'])$('poster-'+k).value=p[k];
  $('posterTextFields').innerHTML=posterFields[posterSelected].map(key=>{
    const label=details.find(v=>v[0]===key)?.[1]||key;
    const val=esc(data.info[key]);
    return '<label>'+label+(key==='intro'?'<textarea data-poster-field="'+key+'" rows="2">'+val+'</textarea>':'<input data-poster-field="'+key+'" type="'+(key==='fee'?'number':'text')+'" '+(key==='fee'?'min="0"':'')+' value="'+val+'">')+'</label>';
  }).join('');
}
function posterSetEditing(edit){
  posterEditing=edit;posterDrag=null;
  $('posterEditor').hidden=!edit;$('posterEdit').textContent=edit?'完成排版':'編輯 EDM';
  $('posterEdit').setAttribute('aria-expanded',String(edit));
  $('poster').classList.toggle('poster-editing',edit);
  if(edit)posterControls();
  drawPoster();
}
$('posterEdit').onclick=()=>{if(data)posterSetEditing(!posterEditing)};
$('posterLayer').onchange=e=>{posterSelected=e.target.value;posterControls();drawPoster()};
for(const k of ['x','y','size'])$('poster-'+k).oninput=e=>{
  if(!data||e.target.value==='')return;
  const p=posterLayout()[posterSelected];p[k]=posterNumber(e.target.value,p[k],k==='size'?16:0,k==='x'?1919:k==='y'?1079:200);
  changed();drawPoster();
};
for(const k of ['x','y','size'])$('poster-'+k).onchange=()=>{if(data)posterControls()};
$('posterTextFields').oninput=e=>{
  const key=e.target.dataset.posterField;
  if(!data||!posterFields[posterSelected].includes(key))return;
  data.info[key]=key==='fee'?Math.max(0,Number(e.target.value)||0):e.target.value;
  const field=$('details').querySelector('[data-field="'+key+'"]');
  if(field)field.value=data.info[key];
  changed();renderStats();syncLetterValues();syncLineValues();drawPoster();
};
$('posterReset').onclick=()=>{
  if(!data||!confirm('將 EDM 的所有文字位置及大小恢復預設？文字內容不會更動。'))return;
  data.edmLayout=normalizePosterLayout();changed();posterControls();drawPoster();
};
function posterPoint(e){const r=$('poster').getBoundingClientRect();return {x:(e.clientX-r.left)*1920/r.width,y:(e.clientY-r.top)*1080/r.height}}
$('poster').addEventListener('pointerdown',e=>{
  if(!data||!posterEditing||posterDrag||e.button!==0)return;
  const pos=posterPoint(e),hit=[...posterHits].reverse().find(v=>pos.x>=v.x-12&&pos.x<=v.x+v.w+12&&pos.y>=v.y-12&&pos.y<=v.y+v.h+12);
  if(!hit)return;
  e.preventDefault();posterSelected=hit.key;const p=posterLayout()[hit.key];
  posterDrag={id:e.pointerId,start:pos,x:p.x,y:p.y};
  $('poster').setPointerCapture(e.pointerId);posterControls();drawPoster();
});
$('poster').addEventListener('pointermove',e=>{
  if(!posterDrag||posterDrag.id!==e.pointerId||!data)return;
  const pos=posterPoint(e),p=posterLayout()[posterSelected];
  p.x=posterNumber(posterDrag.x+pos.x-posterDrag.start.x,p.x,0,1919);
  p.y=posterNumber(posterDrag.y+pos.y-posterDrag.start.y,p.y,0,1079);
  $('poster-x').value=p.x;$('poster-y').value=p.y;drawPoster();
});
function endPosterDrag(e){
  if(!posterDrag||posterDrag.id!==e.pointerId)return;
  const start=posterDrag;posterDrag=null;
  if(data){
    const p=posterLayout()[posterSelected];
    if(e.type==='pointercancel'){p.x=start.x;p.y=start.y;posterControls()}
    else if(p.x!==start.x||p.y!==start.y)changed();
    drawPoster();
  }
}
$('poster').addEventListener('pointerup',endPosterDrag);
$('poster').addEventListener('pointercancel',endPosterDrag);
$('poster').addEventListener('lostpointercapture',endPosterDrag);
// Redraw after the CJK fonts finish loading, so the preview and download match.
const posterFonts=document.fonts?Promise.allSettled([
  document.fonts.load('800 142px '+posterSans,'除夕圍爐慶團圓'),
  document.fonts.load('700 55px '+posterSerif,'除夕，是團圓的日子。'),
  document.fonts.load('600 51px '+posterSans,'◎時間地點報名截止日費用')
]).then(()=>drawPoster()):Promise.resolve();
$('download').onclick=async()=>{if(!data)return;await posterFonts;if(!data)return;if(document.fonts){await Promise.allSettled([document.fonts.load('800 142px '+posterSans,posterText('title')),document.fonts.load('700 55px '+posterSerif,posterText('intro')),document.fonts.load('600 51px '+posterSans,['time','place','address','contact','deadline','fee'].map(posterText).join(''))]);if(!data)return;}const editing=posterEditing;posterEditing=false;try{drawPoster();$('poster').toBlob(blob=>{if(blob)download(blob,'2027-除夕圍爐-EDM.png')},'image/png')}finally{posterEditing=editing;drawPoster()}};
function download(blob,name){const url=URL.createObjectURL(blob),a=document.createElement('a');a.href=url;a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(url),1000)}

function normalizeRow(r,i){
  return {
    no:Number(r.no)||i+1,
    name:String(r.name??'').trim(),
    phone:String(r.phone??''),
    group:String(r.group??''),
    paid:r.paid===true||r.paid==='true'||r.paid==='Y'||r.paid===1,
    paidSource:String(r.paidSource??''),
    red:String(r.red??''),
    notes:String(r.notes??''),
    status:statuses.includes(r.status)?r.status:(r.name?'報名':'空白')
  };
}
function normalize(raw){
  if(!raw||typeof raw!=='object')throw Error('JSON 根節點必須是物件');
  if(raw.version!==undefined&&raw.version!==1)throw Error('不支援的 JSON 版本：'+raw.version);
  if(!raw.years||typeof raw.years!=='object')throw Error('缺少 years 欄位（需包含 2025/2026/2027）');
  const d=clone(template);
  d.edmLayout=normalizePosterLayout(raw.edmLayout);
  const errors=[];
  let importedCount=0;
  for(const k of ['info','budget','venue','notes','copies']){
    if(raw[k]&&typeof raw[k]==='object'){
      for(const name of Object.keys(raw[k])){
        if(Object.hasOwn(d[k],name)||k==='copies'){
          const v=raw[k][name];
          if(typeof v==='string'||typeof v==='number')d[k][name]=v;
        }
      }
    }
  }
  if(typeof raw.menu==='string')d.menu=raw.menu;
  for(const y of [2025,2026,2027]){
    const arr=raw.years[y];
    if(arr===undefined)continue;
    if(!Array.isArray(arr)){errors.push(y+' 年資料不是陣列');continue}
    if(arr.length>2000){errors.push(y+' 年資料超過 2000 筆上限');continue}
    d.years[y]=arr.map((r,i)=>{
      if(!r||typeof r!=='object'){errors.push(y+' 年第 '+(i+1)+' 筆格式錯誤');return null}
      importedCount++;
      return normalizeRow(r,i);
    }).filter(Boolean);
  }
  return {data:d,importedCount,errors};
}
async function persistToCloud(snapshot){
  if(!ref)throw Error('尚未連線至雲端資料庫');
  const expected=revision,target=ref;
  await runTransaction(db,async tx=>{
    const current=await tx.get(target),rev=current.exists()?current.data().revision:0;
    if(rev!==expected)throw Error('資料已在其他裝置更新，請先重新整理再試');
    tx.set(target,{payload:snapshot,revision:expected+1,updatedAt:serverTimestamp()});
  });
  revision=expected+1;
}
$('import').onchange=async e=>{
  const f=e.target.files[0];e.target.value='';
  if(!f||!data||busy)return;
  try{
    const text=(await f.text()).replace(/^\uFEFF/,'');
    const raw=JSON.parse(text);
    const result=normalize(raw);
    const merged=clone(data);
    for(const y of [2025,2026,2027]){
      if(Array.isArray(raw.years?.[y])&&raw.years[y].length>0){
        if((merged.years[y]||[]).length>0){
          if(confirm(y+' 年度已有 '+merged.years[y].length+' 筆資料，是否覆蓋？按「取消」將保留既有資料並僅合併新名單。')){
            merged.years[y]=result.data.years[y];
          }else{
            const existingKeys=new Set(merged.years[y].map(r=>r.name+'|'+r.phone));
            for(const r of result.data.years[y]){
              const key=r.name+'|'+r.phone;
              if(!existingKeys.has(key))merged.years[y].push(r);
            }
          }
        }else{
          merged.years[y]=result.data.years[y];
        }
      }
    }
    for(const k of ['info','budget','venue','copies']){
      if(raw[k]&&typeof raw[k]==='object')merged[k]={...merged[k],...result.data[k]};
    }
    if(raw.edmLayout&&typeof raw.edmLayout==='object')merged.edmLayout=result.data.edmLayout;
    if(typeof raw.menu==='string')merged.menu=result.data.menu;
    data=merged;
    render();
    busy=true;$('save').disabled=true;
    try{
      await persistToCloud(clone(data));
      dirty=false;
      const errMsg=result.errors.length?'；失敗 '+result.errors.length+' 筆（'+result.errors.slice(0,3).join('、')+'）':'';
      status('匯入並已同步雲端：成功 '+result.importedCount+' 筆'+errMsg);
    }catch(saveErr){
      dirty=true;
      status('匯入成功 '+result.importedCount+' 筆，但自動儲存失敗：'+saveErr.message+'（請手動按儲存變更）');
    }finally{
      busy=false;$('save').disabled=!dirty;
    }
  }catch(err){
    status('匯入失敗：'+err.message);
  }
};
$('save').onclick=async()=>{if(!ref||busy||!dirty)return;busy=true;$('save').disabled=true;const ownEpoch=epoch,snapshot=clone(data),expected=revision,target=ref;try{await runTransaction(db,async tx=>{const current=await tx.get(target),rev=current.exists()?current.data().revision:0;if(rev!==expected)throw Error('資料已在其他裝置更新，請先重新整理');tx.set(target,{payload:snapshot,revision:expected+1,updatedAt:serverTimestamp()})});if(epoch!==ownEpoch)return;revision=expected+1;dirty=JSON.stringify(snapshot)!==JSON.stringify(data);status(dirty?'仍有尚未儲存的變更':'已儲存至私人雲端')}catch(e){if(epoch===ownEpoch)status('儲存失敗：'+e.message)}finally{if(epoch===ownEpoch){busy=false;$('save').disabled=!dirty}}};
window.addEventListener('beforeunload',e=>{if(dirty){e.preventDefault();e.returnValue=''}});
$('auth').onclick=async()=>{if(dirty&&!confirm('尚未儲存變更，確定登出？'))return;$('auth').disabled=true;try{if(auth.currentUser)await signOut(auth);else if(!await inheritDxLogin())await signInWithPopup(auth,new GoogleAuthProvider())}catch(e){$('loginStatus').textContent='登入失敗：'+e.code}finally{$('auth').disabled=false}};
// Resolve the DX identity before attaching the private data listener.
try{await inheritDxLogin()}catch(err){console.warn('DX login transfer failed',err?.code||err?.message)}
window.addEventListener('storage',event=>{if(event.key==='clc_logout'&&(window.CLCVault?.stale?.()||window.CLCVault?.dxLocked?.())){++epoch;data=null;ref=null;dirty=false;for(const id of ['workspace','nav'])$(id).hidden=true;$('gate').hidden=false;$('loginStatus').textContent='DX 已登出';if(auth.currentUser)void signOut(auth).catch(()=>{})}});
onAuthStateChanged(auth,async u=>{const e=++epoch;data=null;ref=null;dirty=false;busy=false;revision=0;user=u;for(const id of ['workspace','nav'])$(id).hidden=true;$('gate').hidden=false;$('auth').disabled=false;$('auth').textContent=u?'登出':'Google 登入';if(!u){$('loginStatus').textContent='請使用您的 Google 帳號登入。';return}if(window.CLCVault?.stale?.()||(dxUid()&&u.uid!==dxUid())||!u.emailVerified||!superusers.includes(String(u.email).toLowerCase())){$('loginStatus').textContent='此帳號沒有存取權限，請使用目前 DX 的 Superuser 帳號登入。';return}$('loginStatus').textContent='讀取私人活動資料…';const target=doc(db,'users',u.uid,'cnyLunch','2027');try{const snap=await getDocFromServer(target);if(e!==epoch)return;ref=target;data=snap.exists()?normalize(snap.data().payload).data:clone(template);revision=snap.exists()?snap.data().revision:0;$('gate').hidden=true;$('workspace').hidden=false;$('nav').hidden=false;$('save').disabled=true;render();status(snap.exists()?'私人雲端資料已載入':'尚無私人資料，請匯入準備好的 JSON')}catch(err){if(e===epoch)$('loginStatus').textContent='無法載入私人資料：'+err.code+'；請確認網路與 Firestore 權限。'}});
