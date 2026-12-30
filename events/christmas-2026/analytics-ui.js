import {YEARS,BRANCHES,SERVICES,TYPES,sum,parseHistoryWorkbook,buildRows,optionsFor,filterRows,summary,groupRows,filterLabel} from './analytics-data.js?v=1';
import {getXLSX,exportAnalytics} from './analytics-export.js?v=1';
const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const fmt=v=>v==null?'—':Number(v).toLocaleString('zh-TW');
const timeLabel=v=>{try{return v?.toDate?new Intl.DateTimeFormat('zh-TW',{timeZone:'Asia/Taipei',dateStyle:'short',timeStyle:'short'}).format(v.toDate()):''}catch{return ''}};
const PALETTE=['#35634e','#c49a51','#7ba5a0','#a76e53','#617894','#9d83b5','#b6b96f','#657a69','#daa86b'];
const labels={year:'年份',branch:'分堂',service:'聚會',type:'聚會類型'};
const allFiles=[['analytics-ppt','歷年資料分析報告（PPT）'],['analytics-xlsx','歷年完整統計（Excel）'],['proposal','2026 餐點與布置提案（PPT）'],['numbers','2026 數字及工作統計（Excel）'],['notes','2026 工作備註及回饋（Word）']];
const defaultFilters=options=>Object.fromEntries(Object.entries(options).map(([k,v])=>[k,new Set(v)]));
function chartBox(title,body,note=''){return '<section class="ana-chart"><h3>'+esc(title)+'</h3>'+body+(note?'<p class="ana-note">'+esc(note)+'</p>':'')+'</section>'}
const legend=items=>'<div class="ana-legend">'+items.map((item,i)=>'<span><i style="background:'+PALETTE[i%PALETTE.length]+'"></i>'+esc(item)+'</span>').join('')+'</div>';
const emptyChart='<div class="ana-empty">無符合條件的回報資料</div>';
function chartValues(series){
  return '<details class="ana-chart-values"><summary>查看圖表數值</summary><div>'+series[0].points.map((p,i)=>'<section><strong>'+esc(p.label)+'</strong>'+series.map(s=>'<span>'+esc(s.label)+' <b>'+fmt(s.points[i]?.count)+'</b></span>').join('')+'</section>').join('')+'</div></details>';
}
function barList(points){
  const max=Math.max(1,...points.map(p=>p.count??0));
  return '<div class="ana-barlist">'+points.map(p=>'<div class="ana-bar-row"><div><span>'+esc(p.label)+'</span><strong>'+fmt(p.count)+'</strong></div><div class="ana-bar-track"><i style="width:'+((p.count??0)/max*100)+'%"></i></div></div>').join('')+'</div>';
}
function plot(series,kind='line'){
  if(!series.length||!series.some(s=>s.points.some(p=>p.count!==null)))return emptyChart;
  const points=series[0].points,viewport=Math.min(1320,window.innerWidth),compact=viewport<=900;
  const W=Math.max(240,Math.floor(compact?viewport-(viewport<=700?60:84):(viewport-64)/2-34)),H=280,L=55,R=16,T=23,B=48,iw=W-L-R,ih=H-T-B;
  // Long categorical comparisons turn into vertical, full-width label/value rows.
  if(kind==='bar'&&series.length===1&&(points.length>5||points.some(p=>String(p.label).length>5)))return barList(points);
  const max=Math.max(1,...series.flatMap(s=>s.points.map(p=>p.count??0))),step=Math.max(1,Math.ceil(max/4)),top=step*4;
  const x=i=>L+iw*(i+.5)/Math.max(1,points.length),y=v=>T+ih-ih*v/top;
  let svg='<svg viewBox="0 0 '+W+' '+H+'" role="img" aria-label="統計圖" style="font-size:18px">';
  for(let i=0;i<=4;i++){const v=i*step,yy=y(v);svg+='<path d="M'+L+' '+yy+'H'+(W-R)+'" stroke="#e2e6df"/><text x="'+(L-6)+'" y="'+(yy+5)+'" text-anchor="end">'+fmt(v)+'</text>'}
  const labelStride=Math.max(1,Math.ceil(points.length*38/iw));
  points.forEach((p,i)=>{if(i%labelStride!==0)return;const label=String(p.label).replace(/^第(\d+)週$/,'$1週');svg+='<text x="'+x(i)+'" y="'+(H-16)+'" text-anchor="middle" font-size="18">'+esc(label)+'</text>'});
  series.forEach((s,j)=>{
    const color=PALETTE[j%PALETTE.length];
    if(kind==='line'){
      let last=null;for(let i=0;i<s.points.length;i++){const p=s.points[i];if(p.count===null){last=null;continue}const xx=x(i),yy=y(p.count);
        if(last)svg+='<path d="M'+last[0]+' '+last[1]+'L'+xx+' '+yy+'" stroke="'+color+'" stroke-width="3" fill="none"/>';
        svg+='<circle cx="'+xx+'" cy="'+yy+'" r="4.5" fill="'+color+'"><title>'+esc(s.label+' '+p.label+'：'+fmt(p.count)+' 人次')+'</title></circle>';
        if(W>=500&&series.length===1)svg+='<text x="'+xx+'" y="'+(yy-10)+'" text-anchor="middle">'+fmt(p.count)+'</text>';last=[xx,yy];
      }
    }else{
      const width=Math.min(44,iw/Math.max(1,points.length)/Math.max(1,series.length)*.7);
      s.points.forEach((p,i)=>{if(p.count===null)return;const xx=x(i)+(j-(series.length-1)/2)*width,yy=y(p.count);svg+='<rect x="'+(xx-width*.43)+'" y="'+yy+'" width="'+width*.86+'" height="'+Math.max(1,T+ih-yy)+'" rx="2" fill="'+color+'"><title>'+esc(s.label+' '+p.label+'：'+fmt(p.count)+' 人次')+'</title></rect>';if(W>=500&&series.length===1&&points.length<=5)svg+='<text x="'+xx+'" y="'+(yy-6)+'" text-anchor="middle">'+fmt(p.count)+'</text>'});
    }
  });
  return '<div class="ana-plot">'+svg+'</svg></div>'+legend(series.map(s=>s.label))+chartValues(series);
}
function donut(points){
  const valid=points.filter(p=>p.count!==null),total=valid.reduce((n,p)=>n+p.count,0);
  if(!total)return valid.length?'<div class="ana-empty">已有回報，合計 0 人次</div>':emptyChart;
  let offset=0;const C=2*Math.PI*75;let out='<svg viewBox="0 0 300 220" role="img" aria-label="接待占比"><circle cx="150" cy="108" r="75" stroke="#e1e6dd" stroke-width="37" fill="none"/>';
  valid.forEach((p,i)=>{const length=p.count/total*C;out+='<circle cx="150" cy="108" r="75" fill="none" stroke="'+PALETTE[i%PALETTE.length]+'" stroke-width="37" stroke-dasharray="'+length+' '+Math.max(0,C-length)+'" stroke-dashoffset="'+(-offset)+'" transform="rotate(-90 150 108)"><title>'+esc(p.label+' '+fmt(p.count)+' 人次')+'</title></circle>';offset+=length});
  return out+'<text x="150" y="108" font-size="27" font-weight="700" text-anchor="middle">'+fmt(total)+'</text><text x="150" y="130" text-anchor="middle">人次</text></svg>'+legend(valid.map(p=>p.label+' '+fmt(p.count)+' ('+(100*p.count/total).toFixed(1)+'%)'));
}
function table(headers,rows){return '<div class="ana-table-wrap"><table><thead><tr>'+headers.map(h=>'<th>'+esc(h)+'</th>').join('')+'</tr></thead><tbody>'+rows.map(row=>'<tr>'+row.map((c,i)=>'<td data-label="'+esc(headers[i])+'">'+esc(c)+'</td>').join('')+'</tr>').join('')+'</tbody></table></div>'}
function heatmap(rows,m){
  const cells=m.branches.flatMap(b=>m.services.map(s=>{const group=rows.filter(r=>r.branch===b&&r.service===s);return group.length?sum(group):null})),max=Math.max(1,...cells.filter(v=>v!==null));
  return '<div class="ana-table-wrap"><table><thead><tr><th>分堂</th>'+m.services.map(s=>'<th>'+esc(s)+'</th>').join('')+'</tr></thead><tbody>'+m.branches.map((b,i)=>'<tr><th>'+esc(b)+'</th>'+m.services.map((s,j)=>{const v=cells[i*m.services.length+j];return '<td data-label="'+esc(s)+'" style="'+(v===null?'':('background:rgba(53,99,78,'+(.07+.5*v/max)+')'))+'">'+fmt(v)+'</td>'}).join('')+'</tr>').join('')+'</tbody></table></div>';
}
export function createAnalyticsController({db,sdk,isAuthorized,toast,exportOptions}){
  const page=document.createElement('main');page.id='analytics';page.className='ana-page';page.hidden=true;page.setAttribute('aria-labelledby','anaTitle');
  const publicMain=document.getElementById('overview');
  page.innerHTML=`<div class="ana-shell">
    <header class="ana-header"><div><h2 id="anaTitle">後台分析</h2><p>聖誕季｜新人接待成果</p></div><div class="ana-header-actions"><button type="button" class="primary-btn" id="anaImportJump">匯入歷年資料</button><button type="button" class="secondary-btn" id="anaRefresh">重新整理</button><button type="button" class="secondary-btn" id="anaClose">返回聖誕季</button></div></header>
    <div class="ana-body">
      <div id="anaStatus" role="status" class="ana-status">正在載入資料…</div>
      <div id="anaFilters" class="ana-filters"></div>
      <nav class="ana-tabs" aria-label="後台分析頁籤"><button type="button" data-tab="overview">總覽</button><button type="button" data-tab="analysis">深入分析</button><button type="button" data-tab="details">資料明細</button><button type="button" data-tab="export">報告匯出</button></nav>
      <section id="anaImport" class="ana-card" hidden>
        <h3>歷年資料匯入</h3><p>選擇 2022–2025 原始 Excel（歷年明細整併）。2026 由即時回報自動加入。</p>
        <input id="anaFile" type="file" accept=".xlsx,.xls"><p id="anaImportStatus" role="status"></p>
        <button type="button" class="primary-btn" id="anaImportConfirm" hidden>確認匯入</button>
      </section>
      <section id="anaContent"></section>
      <section id="anaEditor" class="ana-card" hidden>
        <h3>修正歷史紀錄</h3><p class="ana-note">保留原始資料；修正值將用於後續統計。</p>
        <form id="anaEditForm"><div class="ana-edit-grid"><label>年份<input id="anaEditYear" type="number" min="2022" max="2025" required></label><label>活動日期<input id="anaEditDate" maxlength="100" required></label><label>分堂<input id="anaEditBranch" maxlength="100" required></label><label>聚會<input id="anaEditService" maxlength="160" required></label><label>新人接待人次<input id="anaEditCount" type="number" min="0" max="100000" step="1" required></label><label>備註<textarea id="anaEditNote" maxlength="1000" rows="3"></textarea></label></div>
        <div class="ana-actions"><small id="anaEditStatus" role="status"></small><button class="secondary-btn" type="button" id="anaEditCancel">取消</button><button class="primary-btn" type="submit">確認儲存</button></div></form>
      </section>
    </div></div>`;
  publicMain.after(page);
  const $=id=>page.querySelector('#'+id),histRef=sdk.doc(db,'christmas2026','main','analytics','history'),countRef=sdk.collection(db,'christmas2026','main','counts');
  let history=null,counts=[],rows=[],options=optionsFor([]),filters=defaultFilters(options),tab='overview',generation=0,stops=[],histReady=false,countReady=false,errors={},busy=false,staged=null,editing=null,sortKey='year',ascending=false,search='',offset=0,chosen=new Set(['analytics-ppt','analytics-xlsx']),exportMessage='';
  const allowed=()=>isAuthorized()&&!page.hidden;
  const status=()=>{const msg=[errors.history,errors.counts].filter(Boolean);$('anaStatus').textContent=msg.length?msg.join(' · '):!histReady||!countReady?'正在載入資料…':(history?.rows?.length?'歷年資料 '+history.rows.length+' 筆':'尚未匯入歷年 Excel · 請至資料明細匯入')+' ｜ 2026 即時回報 '+counts.length+' 筆';};
  function renderFilters(){
    $('anaFilters').innerHTML=Object.entries(options).map(([key,values])=>'<details class="ana-filter"><summary>'+labels[key]+' <span id="anaBadge-'+key+'">'+filters[key].size+'/'+values.length+'</span></summary><div><button class="secondary-btn" type="button" data-filter-all="'+key+'">全選／清除</button>'+values.map(v=>'<label><input type="checkbox" data-filter="'+key+'" value="'+esc(v)+'" '+(filters[key].has(v)?'checked':'')+'>'+esc(v)+'</label>').join('')+'</div></details>').join('')+'<button class="secondary-btn" type="button" id="anaReset">清除篩選</button>';
  }
  function update(){
    rows=buildRows(history,counts);const next=optionsFor(rows);
    for(const k of Object.keys(next)){const wasAll=options[k].every(v=>filters[k].has(v));filters[k]=new Set(next[k].filter(v=>wasAll||filters[k].has(v)))}
    options=next;renderFilters();status();render();
  }
  function render(){
    const selected=filterRows(rows,filters),m=summary(selected,filters),content=$('anaContent');
    page.querySelectorAll('[data-tab]').forEach(b=>{b.classList.toggle('active',b.dataset.tab===tab);b.setAttribute('aria-pressed',String(b.dataset.tab===tab))});
    $('anaImport').hidden=tab!=='details';$('anaEditor').hidden=tab!=='details'||!editing;
    Object.keys(options).forEach(k=>{const badge=$('anaBadge-'+k);if(badge)badge.textContent=filters[k].size+'/'+options[k].length});
    if(tab==='overview'){
      const latest=m.latest?.count,prior=m.prior?.count,yoy=latest!=null&&prior>0?((latest-prior)/prior*100).toFixed(1)+'%':'—';
      const compare=()=>m.coverage.length?m.coverage.filter(r=>r.n).length+' / '+m.coverage.length:'—';
      content.innerHTML='<div class="ana-kpis">'+[['篩選後接待總人次',fmt(m.reportCount?m.total:null)],['2026 接待人次',fmt(latest)],['2026 對 2025 增減',m.latest&&m.prior?yoy:'—'],['2026 已回報場次',compare()],['回報筆數',fmt(m.reportCount)],['待核對紀錄',fmt(m.flagged)]].map(([name,v])=>'<div class="ana-kpi"><span>'+name+'</span><strong>'+v+'</strong></div>').join('')+'</div><div class="ana-chart-grid">'+chartBox('歷年接待趨勢',plot(m.annualByType),'空白代表未提供資料；特會與一般聚會分開呈現。')+chartBox('分堂接待占比',donut(m.byBranch))+chartBox('年度接待總人次',plot([{label:'人次',points:m.totals}],'bar'))+chartBox('聚會人次分布',plot([{label:'人次',points:m.byService}],'bar'))+'</div>';
    }else if(tab==='analysis'){
      const branchSeries=m.branches.map(b=>({label:b,points:groupRows(selected.filter(r=>r.branch===b),'year',m.years)}));
      const years=m.totals.map((v,i)=>[v.label,fmt(v.count),i&&v.count!=null&&m.totals[i-1].count!=null&&Number(v.label)-Number(m.totals[i-1].label)===1?fmt(v.count-m.totals[i-1].count):'—',i&&v.count!=null&&m.totals[i-1].count>0&&Number(v.label)-Number(m.totals[i-1].label)===1?((v.count/m.totals[i-1].count-1)*100).toFixed(1)+'%':'—']);
      content.innerHTML='<div class="ana-chart-grid">'+chartBox('各分堂歷年比較',plot(branchSeries,'bar'))+chartBox('每週接待趨勢',plot(m.weekly.map(y=>({label:y.label,points:y.points.map(p=>({...p,label:'第'+p.label+'週'}))}))),'歷史週次依有效日期排列；異常日期不納入週次。')+chartBox('分堂 × 聚會熱力圖',heatmap(selected,m))+chartBox('年度成長',table(['年份','人次','與前一年差額','變動率'],years))+chartBox('2026 回報完整度',table(['週次','日期','分堂','聚會','回報狀態','人數'],m.coverage.map(r=>[r.week,r.date,r.branch,r.service,r.n?'已回報':'未回報',fmt(r.count)])))+'</div>';
    }else if(tab==='details'){
      let found=selected.filter(r=>!search||[r.year,r.date,r.branch,r.service,r.rawService,r.note,r.reporter,r.flags.join(' ')].join(' ').toLowerCase().includes(search.toLowerCase()));
      found.sort((a,b)=>{const x=a[sortKey],y=b[sortKey];return (typeof x==='number'&&typeof y==='number'?x-y:String(x??'').localeCompare(String(y??''),'zh-TW'))*(ascending?1:-1)});
      offset=Math.min(offset,Math.max(0,Math.floor((found.length-1)/50)*50));
      const names=[['year','年份'],['date','日期'],['branch','分堂'],['service','聚會'],['count','人次'],['reporter','填報人'],['createdAt','登記時間'],['note','備註'],['flags','資料品質'],['source','來源']];
      content.innerHTML='<div class="ana-detail-bar"><label>搜尋明細 <input id="anaSearch" value="'+esc(search)+'" placeholder="日期、分堂、備註…"></label><span>共 '+found.length+' 筆</span><div class="ana-mobile-sort"><label>排序 <select id="anaMobileSort">'+names.map(([key,name])=>'<option value="'+key+'" '+(sortKey===key?'selected':'')+'>'+esc(name)+'</option>').join('')+'</select></label><button class="secondary-btn" type="button" data-sort-direction>'+ (ascending?'升冪 ↑':'降冪 ↓')+'</button></div></div><div class="ana-table-wrap"><table><thead><tr>'+names.map(([key,name])=>'<th><button data-sort="'+key+'">'+name+(key===sortKey?(ascending?' ↑':' ↓'):'')+'</button></th>').join('')+'<th>操作</th></tr></thead><tbody>'+found.slice(offset,offset+50).map(r=>'<tr>'+[r.year,r.date,r.branch,r.service,fmt(r.count),r.reporter||'',timeLabel(r.createdAt),r.note||'',r.flags.join('、')||'—',r.corrected?'歷史 Excel（已修正）':r.source].map((v,i)=>'<td data-label="'+esc(names[i][1])+'"'+(i===8&&r.flags.length?' class="ana-flag"':'')+'>'+esc(v)+'</td>').join('')+'<td data-label="操作">'+(r.source==='歷史 Excel'?'<button type="button" class="secondary-btn" data-edit="'+esc(r.id)+'">修正</button>':'')+'</td></tr>').join('')+'</tbody></table></div><div class="ana-actions"><span>顯示 '+(found.length?offset+1:0)+'–'+Math.min(offset+50,found.length)+' / '+found.length+'</span><button type="button" class="secondary-btn" data-page="-1" '+(!offset?'disabled':'')+'>上一頁</button><button type="button" class="secondary-btn" data-page="1" '+(offset+50>=found.length?'disabled':'')+'>下一頁</button></div>';
    }else{
      content.innerHTML='<section class="ana-card"><h3>匯出報告</h3><p>歷年 PPT 與 Excel 依目前多選篩選結果；2026 提案、工作數字及備註保留原完整報告。</p><div class="ana-export-list">'+allFiles.map(([id,name])=>'<label><input type="checkbox" data-export="'+id+'" '+(chosen.has(id)?'checked':'')+'>'+esc(name)+'</label>').join('')+'</div><div class="ana-actions"><button class="secondary-btn" type="button" data-all-files>全選</button><button class="primary-btn" type="button" data-export-run="selected" '+(busy||!chosen.size||!histReady||!countReady?'disabled':'')+'>匯出所選</button><button class="secondary-btn" type="button" data-export-run="all" '+(busy||!histReady||!countReady?'disabled':'')+'>全部匯出 ZIP</button></div><p id="anaExportStatus" role="status">'+esc(exportMessage)+'</p></section>';
    }
  }
  function cleanup(){generation++;stops.forEach(fn=>fn());stops=[];history=null;counts=[];rows=[];histReady=countReady=false;errors={};staged=editing=null;busy=false;exportMessage='';$('anaContent').replaceChildren();$('anaFilters').replaceChildren();$('anaFile').value='';$('anaEditor').hidden=true;$('anaImportConfirm').hidden=true;$('anaImportStatus').textContent='';}
  function subscribe(){
    stops.forEach(fn=>fn());stops=[];const gen=++generation;histReady=countReady=false;errors={};status();
    stops.push(sdk.onSnapshot(histRef,{includeMetadataChanges:true},snap=>{if(gen!==generation||!allowed()||snap.metadata?.fromCache)return;history=snap.data()||null;histReady=true;delete errors.history;update()},err=>{if(gen!==generation||!allowed())return;history=null;histReady=false;errors.history='歷年資料無法讀取：'+(err.code||err.message)+'（請發布新版 Firestore Rules）';update()}));
    stops.push(sdk.onSnapshot(countRef,{includeMetadataChanges:true},snap=>{if(gen!==generation||!allowed()||snap.metadata?.fromCache)return;counts=snap.docs.map(d=>({...d.data(),id:d.id}));countReady=true;delete errors.counts;update()},err=>{if(gen!==generation||!allowed())return;counts=[];countReady=false;errors.counts='2026 回報無法讀取：'+(err.code||err.message);update()}));
  }
  function open(){
    if(!isAuthorized())return;
    if(!page.hidden)return;
    publicMain.hidden=true;page.hidden=false;
    document.documentElement.setAttribute('data-analytics-view','');
    tab='overview';options=optionsFor([]);filters=defaultFilters(options);search='';offset=0;renderFilters();render();subscribe();
    window.scrollTo({top:0,behavior:'instant'});
  }
  function close(){
    if(page.hidden)return;
    cleanup();page.hidden=true;publicMain.hidden=false;document.documentElement.removeAttribute('data-analytics-view');
    requestAnimationFrame(()=>{
      const target=document.getElementById(location.hash.slice(1));
      if(target&&!target.hidden)target.scrollIntoView({block:'start',behavior:'instant'});
      else window.scrollTo({top:0,behavior:'instant'});
    });
  }
  function sync(){
    if(!isAuthorized()&&!page.hidden){
      if(location.hash==='#analytics')historyReplaceOverview();
      close();
    }else if(!page.hidden&&location.hash!=='#analytics')close();
  }
  function historyReplaceOverview(){window.history.replaceState(window.history.state,'',location.pathname+location.search+'#overview')}
  $('anaClose').addEventListener('click',()=>{location.hash='overview';close()});
  $('anaImportJump').addEventListener('click',()=>{
    if(!allowed())return;
    tab='details';render();$('anaImport').scrollIntoView({block:'start',behavior:'smooth'});
    $('anaFile').click();
  });
  $('anaRefresh').addEventListener('click',()=>{if(allowed()&&!busy){editing=null;staged=null;$('anaImportConfirm').hidden=true;subscribe()}});
  page.addEventListener('change',event=>{
    const el=event.target;
    if(el.dataset.filter){const k=el.dataset.filter,v=k==='year'?Number(el.value):el.value;el.checked?filters[k].add(v):filters[k].delete(v);offset=0;render()}
    if(el.id==='anaMobileSort'){sortKey=el.value;render()}
    if(el.dataset.export){el.checked?chosen.add(el.dataset.export):chosen.delete(el.dataset.export);render()}
  });
  page.addEventListener('click',async event=>{
    const button=event.target.closest('button');if(!button||!allowed())return;
    if(button.dataset.tab){tab=button.dataset.tab;render()}
    if(button.id==='anaReset'){filters=defaultFilters(options);offset=0;renderFilters();render()}
    if(button.dataset.filterAll){const k=button.dataset.filterAll;filters[k]=filters[k].size===options[k].length?new Set():new Set(options[k]);offset=0;renderFilters();render()}
    if(button.hasAttribute('data-sort-direction')){ascending=!ascending;render()}
    if(button.dataset.sort){ascending=sortKey===button.dataset.sort?!ascending:true;sortKey=button.dataset.sort;render()}
    if(button.dataset.page){offset=Math.max(0,offset+Number(button.dataset.page)*50);render()}
    if(button.dataset.edit){editing=rows.find(r=>r.id===button.dataset.edit);if(editing){editing={...editing,baseline:history?.updatedAt??null};for(const [key,id] of [['year','Year'],['date','Date'],['rawBranch','Branch'],['rawService','Service'],['count','Count'],['note','Note']])$('anaEdit'+id).value=editing[key]??'';$('anaEditStatus').textContent='';render();$('anaEditor').scrollIntoView({block:'start',behavior:'smooth'})}}
    if(button.hasAttribute('data-all-files')){chosen=new Set(allFiles.map(v=>v[0]));render()}
    if(button.dataset.exportRun&&!busy&&histReady&&countReady){
      const all=button.dataset.exportRun==='all',useFilters=all?defaultFilters(options):Object.fromEntries(Object.entries(filters).map(([k,v])=>[k,new Set(v)])),items=all?allFiles.map(v=>v[0]):[...chosen];
      const gen=generation;busy=true;exportMessage='正在準備匯出…';render();
      try{await exportAnalytics({rows:filterRows(rows,useFilters),filters:useFilters,history,selected:items,forceZip:all,options:{...exportOptions(),isAuthorized:()=>allowed()&&gen===generation,onProgress:msg=>{exportMessage=msg;const output=$('anaExportStatus');if(output)output.textContent=msg}}});if(allowed()&&gen===generation){exportMessage='匯出完成。';toast('匯出完成。')}}
      catch(e){if(allowed()&&gen===generation){exportMessage='匯出失敗：'+(e.code||e.message);toast(exportMessage)}}
      finally{if(allowed()&&gen===generation){busy=false;render()}}
    }
  });
  page.addEventListener('input',event=>{
    if(event.target.id==='anaSearch'){search=event.target.value;offset=0;const position=event.target.selectionStart;render();const input=$('anaSearch');input.focus();input.setSelectionRange(position,position)}
  });
  $('anaFile').addEventListener('change',async event=>{
    const file=event.target.files?.[0];if(!file||!allowed())return;const gen=generation;$('anaImportConfirm').hidden=true;staged=null;
    try{
      if(file.size>5*1024*1024)throw Error('檔案需小於 5 MB');
      const parsed=parseHistoryWorkbook(await getXLSX(),await file.arrayBuffer());
      if(!allowed()||gen!==generation)return;
      staged={source:file.name.slice(0,200),rows:parsed,corrections:{},baseline:history?.updatedAt??null};
      $('anaImportStatus').textContent='已辨識 '+parsed.length+' 筆；'+YEARS.slice(0,-1).map(y=>y+'：'+fmt(sum(parsed.filter(r=>r.year===y)))+' 人次').join('｜')+(history?.rows?.length?'。再次匯入會取代既有歷史資料與修正，請先匯出備份。':'');
      $('anaImportConfirm').hidden=false;$('anaImportConfirm').textContent=history?.rows?.length?'確認取代歷年資料':'確認匯入';
    }catch(e){$('anaImportStatus').textContent='匯入檔案錯誤：'+e.message}
  });
  $('anaImportConfirm').addEventListener('click',async()=>{
    if(!allowed()||!staged||!histReady||busy)return;
    const gen=generation,{baseline:base,...input}=staged;busy=true;$('anaImportConfirm').disabled=true;
    try{await sdk.runTransaction(db,async tx=>{if(!allowed()||gen!==generation)throw Error('權限已變更');const cur=(await tx.get(histRef)).data();if((cur?.updatedAt==null)!=(base==null)||base&&!cur.updatedAt.isEqual(base))throw Error('歷史資料已更新，請重新整理再匯入');tx.set(histRef,{...input,updatedAt:sdk.serverTimestamp()})});if(allowed()&&gen===generation){staged=null;$('anaImportConfirm').hidden=true;$('anaFile').value='';$('anaImportStatus').textContent='歷年資料已匯入。'}}
    catch(e){$('anaImportStatus').textContent='匯入失敗：'+(e.code||e.message)}
    finally{if(gen===generation){busy=false;$('anaImportConfirm').disabled=false}}
  });
  $('anaEditCancel').addEventListener('click',()=>{if(!busy){editing=null;render()}});
  $('anaEditForm').addEventListener('submit',async event=>{
    event.preventDefault();if(!allowed()||!editing||!histReady||busy)return;
    const value={year:Number($('anaEditYear').value),date:$('anaEditDate').value.trim(),branch:$('anaEditBranch').value.trim(),service:$('anaEditService').value.trim(),count:Number($('anaEditCount').value),note:$('anaEditNote').value.trim()},gen=generation,id=editing.id,base=editing.baseline;
    if(!YEARS.slice(0,-1).includes(value.year)||!value.date||!value.branch||!value.service||!Number.isInteger(value.count)||value.count<0||value.count>100000)return;
    busy=true;$('anaEditStatus').textContent='儲存中…';
    try{await sdk.runTransaction(db,async tx=>{if(!allowed()||gen!==generation)throw Error('權限已變更');const cur=(await tx.get(histRef)).data();if(!cur||!base||!cur.updatedAt.isEqual(base)||!cur.rows.some(r=>r.id===id))throw Error('歷史資料已改變，請重新選取');tx.update(histRef,{corrections:{...(cur.corrections||{}),[id]:value},updatedAt:sdk.serverTimestamp()})});if(allowed()&&gen===generation){editing=null;toast('修正已儲存，原始值保留。');render()}}
    catch(e){$('anaEditStatus').textContent='儲存失敗：'+(e.code||e.message)}
    finally{if(gen===generation)busy=false}
  });
  let lastWidth=window.innerWidth,resizeFrame=0;
  window.addEventListener('resize',()=>{
    if(window.innerWidth===lastWidth)return;lastWidth=window.innerWidth;
    if(!allowed()||resizeFrame)return;
    resizeFrame=requestAnimationFrame(()=>{resizeFrame=0;if(allowed()&&(tab==='overview'||tab==='analysis'))render()});
  });
  return {open,close,sync};
}
