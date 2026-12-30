// Christmas 2026 host adapter for the vendored shared Export Engine.
// All reads are from the authenticated Firebase app; Office files are generated locally.
import {expectedCountSlots,schedule,countServicesByBranch} from './count-services.js?v=20261229-slots';

const SLOT_NAMES={
  'jiangcui-sunday':'江翠／主日','jiangcui-youth':'江翠／青、晚崇',
  'xinzhuang-sunday':'新莊／主日','xinzhuang-youth':'新莊／青崇',
  'linkou-sunday':'林口／主日','linkou-youth':'林口／青崇',
  'decor-jiangcui':'江翠／布置','decor-xinzhuang':'新莊／布置','decor-linkou':'林口／布置'
};
const COLLECTIONS=['counts','sections','publicUpdates','mealSlots','publicMeals','mealChangeRequests','centralAssets','photos','logs','receptionChecklist','feedback'];
const ROOT=['christmas2026','main'];
const stampFormat=new Intl.DateTimeFormat('sv-SE',{timeZone:'Asia/Taipei',year:'numeric',month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit',second:'2-digit',hourCycle:'h23'});
const text=value=>String(value??'');
const time=value=>{try {const d=value?.toDate?value.toDate():value?.seconds!=null?new Date(value.seconds*1000):new Date(value);return value!=null&&Number.isFinite(d.getTime())?stampFormat.format(d):''}catch{return ''}};
const numeric=value=>value==null||value===''?'':Number.isFinite(Number(value))?Number(value):text(value);
const countValue=row=>Math.max(0,Number(row.count)||0);
const photo=value=>typeof value==='string'&&/^data:image\/(jpeg|png|webp);base64,/i.test(value);
function imagesOf(value){
  const found=new Set();
  function walk(v){if(photo(v))found.add(v);else if(Array.isArray(v))v.forEach(walk);else if(v&&typeof v==='object'&&!v.toDate)Object.values(v).forEach(walk)}
  walk(value);return [...found];
}
function metadata(value){
  if(photo(value))return '[照片，另見 PPT]';
  if(value?.toDate||value?.seconds!=null&&value?.nanoseconds!=null)return time(value);
  if(Array.isArray(value))return value.map(metadata);
  if(value&&typeof value==='object')return Object.fromEntries(Object.entries(value).map(([k,v])=>[k,metadata(v)]));
  return value??'';
}
const asText=v=>typeof v==='object'&&v!==null?JSON.stringify(metadata(v),null,2):text(v);
const clip=(s,n)=>Array.from(text(s)).slice(0,n).join('');
const libraryPromises=new Map();
export function loadScript(name,src,ready){
  if(ready())return Promise.resolve(ready());
  if(libraryPromises.has(name))return libraryPromises.get(name);
  const promise=new Promise((resolve,reject)=>{
    const script=document.createElement('script');script.src=src;script.async=true;
    const timer=setTimeout(()=>{script.remove();reject(new Error(name+' 載入逾時'))},30000);
    script.onload=()=>{clearTimeout(timer);const lib=ready();if(lib)resolve(lib);else reject(new Error(name+' 無法初始化'))};
    script.onerror=()=>{clearTimeout(timer);script.remove();reject(new Error(name+' 載入失敗'))};
    document.head.append(script);
  }).catch(e=>{libraryPromises.delete(name);throw e});
  libraryPromises.set(name,promise);return promise;
}
export async function readChristmasData({db,sdk,isAuthorized,seed,voucherNoteDefault=''}){
  const auth=()=>{if(!isAuthorized())throw new Error('僅管理員可匯出完整資料')};
  auth();
  const {collection,doc,getDocsFromServer,getDocFromServer}=sdk;
  const readCollection=async(...path)=>{
    auth();try {const result=await getDocsFromServer(collection(db,...ROOT,...path));return result.docs.map(d=>({...d.data(),id:d.id}))}
    catch(e){throw new Error('讀取 '+path.join('/')+' 失敗：'+(e.code||e.message||'未知錯誤'))}
  };
  const readDocument=async(...path)=>{
    auth();try {const result=await getDocFromServer(doc(db,...ROOT,...path));return result.exists()?result.data():null}
    catch(e){throw new Error('讀取 '+path.join('/')+' 失敗：'+(e.code||e.message||'未知錯誤'))}
  };
  const [collections,reminders,mealSettings,eventSettings,lineTemplate]=await Promise.all([
    Promise.all(COLLECTIONS.map(async name=>[name,await readCollection(name)])),
    readDocument('adminNotes','reminders'),readDocument('mealSettings','review'),readDocument('eventSettings','access'),readDocument('adminNotes','lineTemplate')
  ]);
  const data={...Object.fromEntries(collections),reminders,mealSettings,eventSettings,lineTemplate,seed,voucherNoteDefault,exportedAt:time(new Date())};
  data.mealPhotos={};
  // Legacy meals store additional images in subcollections. Read each once with bounded parallelism.
  for(let i=0;i<data.publicMeals.length;i+=8){
    await Promise.all(data.publicMeals.slice(i,i+8).map(async record=>{
      data.mealPhotos[record.id]=await readCollection('publicMeals',record.id,'photos');
    }));
  }
  data.centralPhotos=Object.fromEntries(await Promise.all(['sticker','voucher'].map(async id=>[id,await readCollection('centralAssets',id,'photos')])));
  auth();return data;
}
const serviceLabel=r=>SLOT_NAMES[r.slotId||r.id]||[r.branch,r.service].filter(Boolean).join('／')||r.id||'未分類';
export function proposalRows(data){
  const status={pending:'待審核',approved:'已核准',rejected:'已退回'};
  return [
    ...data.mealSlots.map(r=>({...r,proposalSource:'正式提案',title:serviceLabel(r),pictures:imagesOf(r)})),
    ...data.publicMeals.map(r=>({...r,proposalSource:'歷史餐點提案',title:serviceLabel(r),pictures:[...new Set([...imagesOf(r),...imagesOf(data.mealPhotos[r.id]||[])])]})),
    ...data.mealChangeRequests.map(r=>({...r,proposalSource:'修改提案／'+(status[r.status]||r.status||'未確認'),title:serviceLabel(r),pictures:imagesOf(r)}))
  ];
}
const headerStyle={fontFace:'Microsoft JhengHei',fontSize:27,bold:true,color:'203D32',margin:0};
function frame(pptx,title,subtitle){
  const slide=pptx.addSlide();
  slide.background={color:'FAF9F5'};
  slide.addText(clip(title,55),{...headerStyle,x:.55,y:.35,w:12.1,h:.58,fit:'shrink'});
  slide.addText(clip(subtitle,140),{fontFace:'Microsoft JhengHei',fontSize:13,color:'697A70',x:.58,y:1.02,w:12.1,h:.32,margin:0,fit:'shrink'});
  slide.addShape(pptx.ShapeType.rect,{x:.58,y:1.43,w:12.15,h:.055,line:{color:'B79858',transparency:100},fill:{color:'B79858'}});
  return slide;
}
function chunks(value,max=420){
  const chars=Array.from(text(value));const parts=[];
  for(let i=0;i<chars.length;i+=max)parts.push(chars.slice(i,i+max).join(''));
  return parts.length?parts:['—'];
}
function addTextPages(pptx,title,subtitle,body){
  const pages=chunks(body);
  pages.forEach((part,i)=>{
    const slide=frame(pptx,title,subtitle+(pages.length>1?' · '+(i+1)+'/'+pages.length:''));
    slide.addText(part,{fontFace:'Microsoft JhengHei',fontSize:19,color:'263B32',x:.7,y:1.72,w:11.9,h:5.25,valign:'top',breakLine:false,fit:'shrink',margin:.04});
  });
}
async function containPhoto(pptx,src,box){
  if(typeof pptx.imageSizingContain==='function')return pptx.imageSizingContain(src,...box);
  const image=new Image();
  await new Promise((resolve,reject)=>{image.onload=resolve;image.onerror=()=>reject(new Error('無法讀取提案照片'));image.src=src});
  const [x,y,w,h]=box,scale=Math.min(w/image.naturalWidth,h/image.naturalHeight);
  const width=image.naturalWidth*scale,height=image.naturalHeight*scale;
  return {x:x+(w-width)/2,y:y+(h-height)/2,w:width,h:height};
}
async function addPhotoPages(pptx,title,subtitle,pictures){
  for(let i=0;i<pictures.length;i+=2){
    const slide=frame(pptx,title,subtitle+' · 照片 '+(i+1)+'–'+Math.min(i+2,pictures.length)+' / '+pictures.length);
    const two=pictures.slice(i,i+2);
    for(const [j,src] of two.entries()){
      const box=two.length===1?[.85,1.7,11.65,5.43]:[.7+j*6.1,1.75,5.85,5.35];
      slide.addImage({data:src,...await containPhoto(pptx,src,box)});
    }
  }
}
export async function makePresentation(Pptx,data){
  const pptx=new Pptx();pptx.layout='LAYOUT_WIDE';pptx.author='CLC DX04';pptx.subject='2026 聖誕季提案紀錄';pptx.title='2026 聖誕季｜提案與照片';pptx.lang='zh-TW';
  const rows=proposalRows(data);
  addTextPages(pptx,'2026 聖誕季｜提案與照片','匯出時間 '+data.exportedAt,'正式提案：'+data.mealSlots.length+' 筆\n歷史餐點提案：'+data.publicMeals.length+' 筆\n修改提案：'+data.mealChangeRequests.length+' 筆\n另收錄中央物資與歷史照片。');
  for(const row of rows){
    const details=[
      '餐點／主題：'+(row.mealName||row.title),
      '每套單價：'+(row.unitPrice==null?'—':'NT$ '+row.unitPrice),
      '總預算：'+(row.totalBudget==null?'—':'NT$ '+row.totalBudget),
      '填報人：'+(row.reporter||'—'),
      '建立／提交：'+(time(row.submittedAt||row.createdAt)||'—'),
      '更新／審核：'+(time(row.reviewedAt||row.updatedAt)||'—'),
      '備註：'+(row.note||'—')
    ].join('\n');
    addTextPages(pptx,row.title,row.proposalSource,details);
    await addPhotoPages(pptx,row.title,row.proposalSource,row.pictures);
  }
  for(const id of ['sticker','voucher']){
    const pics=[...new Set([...imagesOf(data.centralAssets.find(r=>r.id===id)),...imagesOf(data.centralPhotos[id])])];
    if(pics.length)await addPhotoPages(pptx,id==='sticker'?'聖誕季貼紙':'餐點兌換券','中央統一物資',pics);
  }
  for(const row of data.photos){
    const pics=imagesOf(row);
    if(pics.length)await addPhotoPages(pptx,'歷史活動照片',row.title||row.branch||row.id,pics);
  }
  return pptx.write({outputType:'blob'});
}
function addSheet(XLSX,book,name,rows,widths){
  const sheet=XLSX.utils.aoa_to_sheet(rows);
  sheet['!cols']=widths.map(w=>({wch:w}));
  if(rows.length>1)sheet['!autofilter']={ref:sheet['!ref']};
  XLSX.utils.book_append_sheet(book,sheet,name);
}
export function buildWorkbook(XLSX,data){
  const book=XLSX.utils.book_new();
  const branches=[...Object.keys(countServicesByBranch),'宏匯聖誕'];
  const weekFor=date=>{const index=schedule.findIndex(([d])=>d===date);return index<0?'未分週':Math.floor(index/2)+1};
  const summary=[['分堂／活動','第1週','第2週','第3週','第4週','其他','總人數','回報筆數']];
  for(const branch of [...branches,...new Set(data.counts.map(r=>r.branch).filter(b=>!branches.includes(b)))]){
    const rows=data.counts.filter(r=>r.branch===branch),weeks=[1,2,3,4,'未分週'].map(w=>rows.filter(r=>weekFor(r.date)===w).reduce((n,r)=>n+countValue(r),0));
    summary.push([branch||'未分類',...weeks,weeks.reduce((a,b)=>a+b,0),rows.length]);
  }
  summary.push(['總計',...[1,2,3,4,5,6,7].map(i=>summary.slice(1).reduce((n,row)=>n+Number(row[i]||0),0))]);
  addSheet(XLSX,book,'分堂週次總覽',summary,[20,14,14,14,14,14,14,14]);
  const macro=[['2026-12-19','週六下午（學青）'],['2026-12-19','週六晚上（社青）'],['2026-12-20','週日早上'],['2026-12-20','週日下午']];
  const slots=[...Object.keys(countServicesByBranch).flatMap(branch=>expectedCountSlots(branch).map(s=>({...s,branch}))),...macro.map(([date,service])=>({date,service,branch:'宏匯聖誕',week:3}))];
  const slotRows=[['週次','分堂','活動日期','聚會場次','回報狀態','人數','回報筆數']];
  for(const slot of slots){
    const matched=data.counts.filter(r=>r.branch===slot.branch&&r.date===slot.date&&r.service===slot.service);
    slotRows.push([slot.week,slot.branch,slot.date,slot.service,matched.length?'已回報':'未回報',matched.length?matched.reduce((n,r)=>n+countValue(r),0):'',matched.length]);
  }
  addSheet(XLSX,book,'場次與補填清單',slotRows,[12,16,16,24,14,12,12]);
  const detail=[['活動日期','週次','分堂','聚會場次','新朋友人數','填報人','備註','登記時間（台北）','紀錄ID']];
  data.counts.slice().sort((a,b)=>text(a.date).localeCompare(text(b.date))||text(a.branch).localeCompare(text(b.branch))).forEach(r=>detail.push([r.date,weekFor(r.date),r.branch,r.service,countValue(r),r.reporter,r.note,time(r.createdAt),r.id]));
  addSheet(XLSX,book,'逐筆新人回報',detail,[16,10,16,24,14,16,40,24,28]);
  const budgets=[['來源／狀態','分堂／場次','餐點','每套單價（NT$）','總預算（NT$）','填報人','備註','登記／提交時間','紀錄ID']];
  proposalRows(data).forEach(r=>budgets.push([r.proposalSource,r.title,r.mealName||'',numeric(r.unitPrice),numeric(r.totalBudget),r.reporter||'',r.note||'',time(r.submittedAt||r.createdAt),r.id]));
  addSheet(XLSX,book,'餐點提案預算',budgets,[24,24,28,20,20,16,50,24,28]);
  const work=[['工作項目','來源','預估禮物份數','預計同工人數','填報人','提交時間','紀錄ID']];
  for(const section of data.seed){
    const saved=data.sections.find(r=>r.id===section.id)||{};
    const updates=data.publicUpdates.filter(r=>r.sectionId===section.id&&!r.id.startsWith('voucher-note-')).sort((a,b)=>time(b.submittedAt).localeCompare(time(a.submittedAt)));
    const latest={...section,...saved,...(updates[0]?.fields||{})};
    if(latest.giftCount||latest.people)work.push([section.title,'最新',numeric(latest.giftCount),numeric(latest.people),updates[0]?.reporter||'',time(updates[0]?.submittedAt),updates[0]?.id||section.id]);
    for(const row of updates){const fields=row.fields||{};if(fields.giftCount||fields.people)work.push([section.title,'歷史填報',numeric(fields.giftCount),numeric(fields.people),row.reporter||'',time(row.submittedAt),row.id]);}
  }
  addSheet(XLSX,book,'工作數字',work,[30,15,18,20,16,24,28]);
  return XLSX.write(book,{bookType:'xlsx',type:'array'});
}
export function wordBlocks(data){
  const b=[],p=(text,heading)=>b.push({type:'paragraph',text:String(text??''),...(heading?{heading}:{})});
  const table=rows=>b.push({type:'table',rows});
  p('2026 聖誕季｜工作備註與紀錄',1);p('匯出時間（台北）：'+data.exportedAt);
  p('管理員提醒備註',2);p(data.reminders?.text||'目前沒有備註。');
  p('LINE 結案總結自訂範本',2);p(data.lineTemplate?.text||'使用系統預設範本。');
  p('聖誕季回饋與審核紀錄',2);
  const feedback=(data.feedback||[]).slice().sort((a,b)=>time(b.createdAt).localeCompare(time(a.createdAt)));
  if(!feedback.length)p('目前沒有回饋。');
  for(const row of feedback){p(({pending:'待審核',approved:'已核准',rejected:'未公開'}[row.status]||row.status)+'｜'+time(row.createdAt),3);p((row.name?'姓名：'+row.name+'\n':'')+row.text+'\n最後更新：'+time(row.updatedAt));}
  const voucher=data.publicUpdates.filter(r=>r.id.startsWith('voucher-note-')&&r.sectionId==='central').sort((a,b)=>time(b.submittedAt).localeCompare(time(a.submittedAt)))[0];
  p('餐點兌換券提醒',2);p(voucher?.fields?.notes??data.voucherNoteDefault??'');
  p('接待準備檢查清單',2);const items=data.receptionChecklist.filter(r=>r.id!=='initialized');
  table([['項目','完成狀態','建立時間'],...items.map(r=>[r.title,r.done?'完成':'未完成',time(r.createdAt)])]);
  p('工作項目與中央物資',2);
  for(const base of data.seed){
    const section=data.sections.find(r=>r.id===base.id)||{};
    const updates=data.publicUpdates.filter(r=>r.sectionId===base.id&&!r.id.startsWith('voucher-note-')).sort((a,b)=>time(b.submittedAt).localeCompare(time(a.submittedAt)));
    const merged={...base,...section,...(updates[0]?.fields||{})};p(base.title,3);
    p(['負責／窗口：'+text(merged.owner),'原始說明：'+text(merged.description),...Object.entries(merged).filter(([k])=>!['id','title','type','owner','description','lastUpdateId','hasContent'].includes(k)).map(([k,v])=>({couponStatus:'餐點券狀態',stickerStatus:'貼紙狀態',giftCount:'禮物份數',giftStatus:'禮物狀態',refreshmentStatus:'茶點狀態',leader:'現場窗口',team:'接待人力',people:'同工人數',notes:'備註'}[k]||k)+'：'+asText(v))].join('\n'));
  }
  p('完整工作項目填報歷程',2);
  for(const row of data.publicUpdates.slice().sort((a,b)=>time(b.submittedAt).localeCompare(time(a.submittedAt)))){
    p(row.id.startsWith('voucher-note-')?'餐點兌換券備註':data.seed.find(s=>s.id===row.sectionId)?.title||row.sectionId||row.id,3);
    p('填報人：'+(row.reporter||'未署名')+'　提交：'+time(row.submittedAt)+'\n紀錄ID：'+row.id+'\n'+asText(row.fields||row));
  }
  p('餐點與布置提案備註',2);
  for(const row of proposalRows(data)){p(row.title+'｜'+row.proposalSource,3);p('填報人：'+(row.reporter||'—')+'\n備註：'+(row.note||'—')+'\n紀錄ID：'+row.id)}
  p('其他保留紀錄',2);p('站台：'+(data.eventSettings?.siteOpen===false?'關閉':'開放')+'；一般填報：'+(data.eventSettings?.submissionsOpen===false?'關閉':'開放'));p('餐點自動審核：'+(data.mealSettings?.autoApprove===true?'開啟':data.mealSettings?.autoApprove===false?'關閉':'未設定'));
  for(const [label,rows] of [['原始工作資料',data.sections],['中央物資資料',data.centralAssets],['歷史照片資料',data.photos],['歷史操作紀錄',data.logs]]){
    p(label,3);if(!rows.length)p('無紀錄');else for(const row of rows)p(asText(row));
  }
  return b;
}
// Independent reusable exports; dashboard can select only what is needed.
export async function exportChristmasArtifacts(options,selected=['proposal','numbers','notes']){
  const {isAuthorized,onProgress=()=>{}}=options;
  const guard=()=>{if(!isAuthorized())throw new Error('管理員身分已變更，已停止匯出')};
  guard();onProgress('正在讀取聖誕季資料…');
  const data=await readChristmasData(options);guard();
  const artifacts=[];
  if(selected.includes('proposal')){
    onProgress('正在製作提案簡報…');
    const Pptx=await loadScript('PowerPoint','https://cdn.jsdelivr.net/npm/pptxgenjs@3.12.0/dist/pptxgen.bundle.js',()=>window.PptxGenJS||window.pptxgen);
    artifacts.push({name:'2026_餐點布置提案與照片.pptx',data:await makePresentation(Pptx,data)});
  }
  guard();
  if(selected.includes('numbers')){
    onProgress('正在製作 2026 數字報表…');
    const XLSX=await loadScript('Excel','https://cdn.jsdelivr.net/npm/xlsx@0.18.5/dist/xlsx.full.min.js',()=>window.XLSX);
    artifacts.push({name:'2026_數字與工作統計.xlsx',data:buildWorkbook(XLSX,data)});
  }
  guard();
  if(selected.includes('notes')){
    onProgress('正在製作工作備註…');
    const engine=await loadScript('Export Engine','/shared/engines/export/export.v1.js?v=3ec4953',()=>window.CLCExport);
    artifacts.push({name:'2026_工作備註與回饋.docx',data:await engine.word(wordBlocks(data),{name:'聖誕季工作備註',paper:'A4',font:'Microsoft JhengHei',save:()=>{}})});
  }
  guard();return artifacts;
}
export async function saveChristmasArtifacts(artifacts,{isAuthorized,onProgress=()=>{},zipName='CLC_Christmas_完整匯出.zip',forceZip=false}){
  if(!isAuthorized())throw new Error('管理員身分已變更');
  if(!artifacts.length)throw new Error('請至少選擇一項');
  const engine=await loadScript('Export Engine','/shared/engines/export/export.v1.js?v=3ec4953',()=>window.CLCExport);
  if(!isAuthorized())throw new Error('管理員身分已變更');
  if(artifacts.length===1&&!forceZip){
    const item=artifacts[0];const blob=item.data instanceof Blob?item.data:new Blob([item.data],{type:'application/octet-stream'});
    engine.save(blob,item.name);return item.name;
  }
  onProgress('正在打包 ZIP…');
  const JSZip=await engine.load('JSZip'),zip=new JSZip();
  for(const item of artifacts)zip.file(item.name,item.data);
  const blob=await zip.generateAsync({type:'blob',compression:'DEFLATE',compressionOptions:{level:3}});
  if(!isAuthorized())throw new Error('管理員身分已變更');
  engine.save(blob,zipName);return zipName;
}
export async function exportChristmasZip(options){
  return saveChristmasArtifacts(await exportChristmasArtifacts(options),{...options,forceZip:true});
}
