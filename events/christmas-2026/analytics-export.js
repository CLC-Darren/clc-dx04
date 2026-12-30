import {sum,summary,filterLabel,groupRows} from './analytics-data.js?v=1';
import {loadScript,exportChristmasArtifacts,saveChristmasArtifacts} from './christmas-export.js?v=20261230-analytics';
const TXT= v=>String(v??'');
const fmt=v=>v==null?'—':Number(v).toLocaleString('zh-TW');
const stamp=()=>new Intl.DateTimeFormat('sv-SE',{timeZone:'Asia/Taipei',year:'numeric',month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit'}).format(new Date());
export const getXLSX=()=>loadScript('Excel','https://cdn.jsdelivr.net/npm/xlsx@0.18.5/dist/xlsx.full.min.js',()=>window.XLSX);
const getPptx=()=>loadScript('PowerPoint','https://cdn.jsdelivr.net/npm/pptxgenjs@3.12.0/dist/pptxgen.bundle.js',()=>window.PptxGenJS||window.pptxgen);
const sheetspec=(X,b,name,data)=>{
  const sh=X.utils.aoa_to_sheet(data);
  sh['!cols']=data[0].map((_,i)=>({wch:Math.min(55,Math.max(12,...data.slice(0,100).map(r=>String(r[i]??'').length+3)))}));
  if(data.length>1)sh['!autofilter']={ref:sh['!ref']};
  X.utils.book_append_sheet(b,sh,name);
};
export function buildAnalyticsWorkbook(X,rows,filters,history){
  const b=X.utils.book_new(), m=summary(rows,filters);
  sheetspec(X,b,'報告資訊',[['項目','內容'],['匯出時間（台北）',stamp()],['篩選條件',filterLabel(filters)],['口徑','接待回報人次，非去重人數；未回報為空白，非零。'],['歷史來源',history?.source||'未匯入'],['歷史異常','保留原始資料及疑似多筆回報；2025 特會備註 541 與 381 留名口徑待核對。']]);
  const grid=(label,items,key)=>[[label,...m.years,'合計','回報筆數'],...items.map(x=>{const a=rows.filter(r=>r[key]===x);return[x,...m.years.map(year=>{const d=a.filter(r=>r.year===year);return d.length?sum(d):null}),a.length?sum(a):null,a.length]})];
  sheetspec(X,b,'年度總覽',[['年份','總人次','一般聚會','聖誕特會','回報筆數'],...m.years.map(y=>{const a=rows.filter(r=>r.year===y),reg=a.filter(r=>r.type==='一般聚會'),special=a.filter(r=>r.type==='聖誕特會');return[y,a.length?sum(a):null,reg.length?sum(reg):null,special.length?sum(special):null,a.length]})]);
  sheetspec(X,b,'分堂年度',grid('分堂',m.branches,'branch'));
  sheetspec(X,b,'聚會年度',grid('聚會',m.services,'service'));
  sheetspec(X,b,'週次統計',[['年份','週次','接待人次','回報筆數'],...m.weekly.flatMap(y=>y.points.map(p=>[y.label,p.label,p.count,p.n]))]);
  sheetspec(X,b,'2026回報完整度',[['日期','週次','分堂','聚會','狀態','人次','回報筆數'],...m.coverage.map(r=>[r.date,r.week,r.branch,r.service,r.n?'已回報':'未回報',r.count,r.n])]);
  const headers=['年份','原活動日期','週次','分堂','聚會','原分堂','原聚會','新朋友人次','填報人','備註','資料來源','原表列號','資料品質','已修正','紀錄ID'];
  const record=r=>[r.year,r.date,r.week,r.branch,r.service,r.rawBranch,r.rawService,r.count,r.reporter||'',r.note||'',r.source,r.sourceRow,r.flags.join('；'),r.corrected?'是':'',r.id];
  sheetspec(X,b,'逐筆明細',[headers,...rows.map(record)]);
  sheetspec(X,b,'異常待核對',[headers,...rows.filter(r=>r.flags.length).map(record)]);
  sheetspec(X,b,'修正前原始值',[['紀錄ID','年份','日期','分堂','聚會','人次','備註'],...rows.filter(r=>r.corrected&&r.original).map(r=>[r.id,r.original.year,r.original.date,r.original.branch,r.original.service,r.original.count,r.original.note])]);
  return X.write(b,{bookType:'xlsx',type:'array'});
}
const colors=['35634E','C49A51','7BA5A0','A76E53','617894','9D83B5','B6B96F','657A69','DAA86B'];
export async function buildAnalyticsPpt(Pptx,rows,filters,history,feedback=[]){
  const p=new Pptx();p.layout='LAYOUT_WIDE';p.author='CLC DX04';p.title='聖誕季新人接待歷年分析';p.lang='zh-TW';
  const m=summary(rows,filters), scope=filterLabel(filters), t=stamp(), F='Microsoft JhengHei';
  function frame(title,caption=''){
    const slide=p.addSlide();slide.background={color:'FAF9F6'};
    slide.addText(title,{x:.55,y:.35,w:12.15,h:.61,fontFace:F,fontSize:28,bold:true,color:'203D32',margin:0,fit:'shrink'});
    slide.addText(caption||scope,{x:.57,y:1.02,w:12.05,h:.34,fontFace:F,fontSize:12,color:'697A70',margin:0,fit:'shrink'});
    slide.addShape(p.ShapeType.rect,{x:.56,y:1.45,w:12.18,h:.055,line:{color:'C49A51'},fill:{color:'C49A51'}});
    slide.addText('CLC · '+t+' ｜ 回報人次，未回報不視為 0',{x:.57,y:7.02,w:12.1,h:.22,fontFace:F,fontSize:9,color:'697A70',margin:0});
    return slide;
  }
  function message(slide,text,y=2){slide.addText(text,{x:.8,y,w:11.7,h:4.6,fontFace:F,fontSize:20,color:'203D32',margin:.1,valign:'top',fit:'shrink'});}
  function chart(title,series,type,caption){
    const slide=frame(title,caption||scope);
    if(!series.some(s=>s.points.some(v=>v.count!==null))){message(slide,'目前篩選條件下沒有資料。');return}
    const data=series.map(s=>({name:String(s.label),labels:s.points.map(v=>String(v.label)),values:s.points.map(v=>v.count)}));
    const chartType=type==='line'?p.ChartType.line:type==='donut'?p.ChartType.doughnut:p.ChartType.bar;
    slide.addChart(chartType,data,{x:.72,y:1.73,w:11.9,h:4.98,chartColors:colors,showLegend:type==='donut'||data.length>1,legendPos:'b',showTitle:false,showPercent:type==='donut',catAxisLabelFontFace:F,catAxisLabelFontSize:12,valAxisLabelFontSize:11,valAxisMinVal:0,showCatName:false,barDir:'col',grouping:'clustered',chartLineColor:'FFFFFF',showMarker:type==='line',lineSize:2,showBorder:false,displayBlanksAs:'gap',showValue:type==='bar'&&data.length===1});
  }
  const first=frame('聖誕季新人接待｜歷年分析',scope);
  first.addText(fmt(m.reportCount?m.total:null)+' 人次',{x:.8,y:2.02,w:11.8,h:1.25,fontFace:F,fontSize:46,bold:true,color:'35634E',margin:0});
  first.addText('接待回報合計 ｜ '+m.reportCount+' 筆回報 ｜ '+m.flagged+' 筆待核對',{x:.8,y:3.42,w:11.8,h:.55,fontFace:F,fontSize:19,color:'203D32',margin:0});
  first.addText('歷史來源：'+(history?.source||'未匯入')+'\n2026 採即時回報。未提供的年份或場次不推定為零。',{x:.8,y:4.35,w:11.8,h:1.1,fontFace:F,fontSize:17,color:'697A70',margin:0});
  chart('歷年接待趨勢',m.annualByType,'line','依聚會類型拆分，一般聚會與特會不混算');
  chart('年度接待總人次',[{label:'接待人次',points:m.totals}],'bar');
  chart('分堂年度比較',m.branches.map(b=>({label:b,points:groupRows(rows.filter(r=>r.branch===b),'year',m.years)})),'bar');
  chart('聚會類型比較',[{label:'人次',points:m.byService}],'bar');
  chart('分堂接待占比',[{label:'人次',points:m.byBranch}],'donut');
  chart('每週接待走勢',m.weekly.map(x=>({label:x.label,points:x.points.map(pt=>({...pt,label:'第'+pt.label+'週'}))})),'line','歷史週次依實際有效日期排列；日期異常不納入週次圖');
  const q=frame('回報完整度與資料品質',scope);
  const filled=m.coverage.filter(r=>r.n).length;
  message(q,'2026 已回報／應回報場次：'+(m.coverage.length?filled+' / '+m.coverage.length:'不適用')+'\n待核對紀錄：'+m.flagged+' 筆\n歷史缺漏不視為 0；同場次多筆回報保留原值，供管理員核對。\n2025 特會備註 381 留名與 541 新朋友，口徑未確認，不擅自加減。');
  if(filters.year.has(2026)){
    const approved=feedback.filter(r=>r.status==='approved');
    if(!approved.length){message(frame('2026 回饋與改進建議','已核准公開回饋（未按分堂篩選）'),'目前沒有已核准回饋，或尚未讀取。')}
    else for(let i=0;i<approved.length;i+=4){const slide=frame('2026 回饋與改進建議','已核准回饋（未按分堂篩選） · '+(i+1)+'–'+Math.min(i+4,approved.length));message(slide,approved.slice(i,i+4).map((r,j)=>(i+j+1)+'. '+TXT(r.name?r.name+'：':'')+TXT(r.text).slice(0,350)).join('\n\n'))}
  }
  return p.write({outputType:'blob'});
}
export async function exportAnalytics({rows,filters,history,selected,options,forceZip=false}){
  const guard=()=>{if(!options.isAuthorized())throw Error('管理員身分已變更')};
  const progress=options.onProgress||(()=>{}),artifacts=[];guard();
  if(selected.includes('analytics-ppt')){
    progress('正在製作歷年分析 PPT…');
    let feedback=[];
    if(filters.year.has(2026)){
      const result=await options.sdk.getDocsFromServer(options.sdk.collection(options.db,'christmas2026','main','feedback'));
      feedback=result.docs.map(d=>d.data());guard();
    }
    artifacts.push({name:'歷年新人接待分析.pptx',data:await buildAnalyticsPpt(await getPptx(),rows,filters,history,feedback)});
  }
  guard();
  if(selected.includes('analytics-xlsx')){
    progress('正在製作歷年資料 Excel…');
    artifacts.push({name:'歷年新人接待統計.xlsx',data:buildAnalyticsWorkbook(await getXLSX(),rows,filters,history)});
  }
  const legacy=selected.filter(x=>['proposal','numbers','notes'].includes(x));
  if(legacy.length)artifacts.push(...await exportChristmasArtifacts(options,legacy));
  guard();return saveChristmasArtifacts(artifacts,{...options,forceZip,zipName:'CLC_Christmas_後台報告_'+stamp().slice(0,10)+'.zip'});
}
