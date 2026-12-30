// Stateless analytics model: keep raw source data; only normalize categories for comparison.
import {schedule,expectedCountSlots,countServicesByBranch} from './count-services.js?v=20261229-slots';
export const YEARS=[2022,2023,2024,2025,2026];
export const BRANCHES=['江翠','新莊','林口','聖誕特會'];
export const SERVICES=['青崇','晚崇','主日第一堂','主日第二堂','主日第三堂','特會第一場','特會第二場','特會第三場','特會第四場'];
export const TYPES=['一般聚會','聖誕特會'];
export const sum=rows=>rows.reduce((n,r)=>n+r.count,0);
const s=v=>String(v??'').trim();
const int=v=>Number.isInteger(Number(v))&&s(v)!==''&&Number(v)>=0&&Number(v)<=100000;
const dateText=(v,XLSX)=>{if(v instanceof Date)return v.toISOString().slice(0,10);if(typeof v==='number'){const d=XLSX.SSF.parse_date_code(v);if(d)return [d.y,String(d.m).padStart(2,'0'),String(d.d).padStart(2,'0')].join('-')}return s(v)};
export function parseHistoryWorkbook(XLSX,buffer){
  const book=XLSX.read(buffer,{type:'array',cellDates:true});
  const sheet=book.Sheets['歷年明細整併'];
  if(!sheet)throw Error('找不到「歷年明細整併」工作表。請選擇原始 2022–2025 統計 Excel。');
  const grid=XLSX.utils.sheet_to_json(sheet,{header:1,raw:true,defval:''});
  const headerIndex=grid.findIndex(row=>row.map(s).includes('年份')&&row.map(s).includes('新朋友人數'));
  if(headerIndex<0)throw Error('未找到明細欄位');
  const columns=grid[headerIndex].map(s);
  const ix=k=>columns.indexOf(k);
  for(const k of ['年份','日期','分堂群組','聚會名稱','新朋友人數'])if(ix(k)<0)throw Error('缺少欄位：'+k);
  const rows=[];
  grid.slice(headerIndex+1).forEach((row,i)=>{
    if(!row.some(v=>s(v)))return;
    const year=Number(row[ix('年份')]),count=row[ix('新朋友人數')],date=dateText(row[ix('日期')],XLSX),branch=s(row[ix('分堂群組')]),service=s(row[ix('聚會名稱')]),note=s(row[ix('備註')]);
    if(!YEARS.slice(0,-1).includes(year)||!int(count)||!date||!branch||!service)throw Error('第 '+(headerIndex+i+2)+' 列資料不完整或格式錯誤');
    if(date.length>100||branch.length>100||service.length>160||note.length>1000)throw Error('第 '+(headerIndex+i+2)+' 列文字過長');
    rows.push({id:'h-'+(headerIndex+i+2),sourceRow:headerIndex+i+2,year,date,branch,service,count:Number(count),note});
  });
  if(!rows.length||rows.length>500)throw Error('明細需有 1–500 筆資料');
  if(new TextEncoder().encode(JSON.stringify(rows)).length>400000)throw Error('歷年資料過大');
  return rows;
}
export function normalizeBranch(v){return /宏匯|聖誕特會/.test(s(v))?'聖誕特會':s(v)||'未分類'}
export function normalizeService(v,branch){
  const raw=s(v).replace(/\s/g,'');
  if(branch==='聖誕特會'){
    let n=raw.match(/場次[一二三四1234]/)?.[0].slice(-1);
    if(!n)n=({'週六下午（學青）':'1','週六晚上（社青）':'2','週日早上':'3','週日下午':'4'})[raw];
    const char=({'1':'一','2':'二','3':'三','4':'四'})[n]||n;
    return char?'特會第'+char+'場':s(v)||'未分類';
  }
  const match=raw.match(/主日第?([一二三123])堂/);
  if(match)return '主日第'+(({'1':'一','2':'二','3':'三'})[match[1]]||match[1])+'堂';
  if(raw.includes('青崇'))return '青崇';
  if(raw.includes('晚崇'))return '晚崇';
  return s(v)||'未分類';
}
function parseDate(year,value){
  const raw=s(value);let a=raw.match(/^(\d{4})[-/](\d{1,2})[-/](\d{1,2})/);
  if(!a){
    const short=raw.match(/^(\d{1,2})[/-](\d{1,2})(?:~|～|$|\s|（)/);
    if(!short)return null;
    a=[raw,year,short[1],short[2]];
  }
  const y=Number(a[1]),m=Number(a[2]),d=Number(a[3]),date=new Date(Date.UTC(y,m-1,d));
  if(date.getUTCFullYear()!==y||date.getUTCMonth()!==m-1||date.getUTCDate()!==d)return null;
  return {year:y,month:m,date:date.toISOString().slice(0,10),time:date.getTime(),day:date.getUTCDay()};
}
export function buildRows(history,counts){
  const corrections=history?.corrections||{};
  const rows=[
    ...(history?.rows||[]).map(raw=>({...raw,...(corrections[raw.id]||{}),source:'歷史 Excel',sourceRow:raw.sourceRow,id:raw.id,original:raw,corrected:!!corrections[raw.id]})),
    ...counts.map(r=>({...r,id:'26-'+r.id,source:'2026 即時回報',year:2026,sourceRow:null}))
  ].map(r=>{
    const branch=normalizeBranch(r.branch),service=normalizeService(r.service,branch);
    const parsed=parseDate(r.year,r.date),flags=[];
    if(!parsed)flags.push('日期未能解析');
    else if(parsed.year!==r.year)flags.push('年份與日期不一致');
    else if(parsed.month!==11&&parsed.month!==12)flags.push('非聖誕季日期');
    if(/更新|本次回報為依據|留名人數|一共541/.test(s(r.note)))flags.push('備註待核對');
    const validDate=parsed&&parsed.year===r.year&&[11,12].includes(parsed.month)?parsed:null;
    const type=branch==='聖誕特會'?'聖誕特會':'一般聚會';
    return {...r,count:Math.max(0,Number(r.count)||0),rawBranch:r.branch,rawService:r.service,branch,service,type,flags,parsed:validDate,week:null};
  });
  // Preserve duplicate reports, but flag same-year/date/branch/service groups.
  const groups=new Map();
  rows.forEach(r=>{if(!r.parsed)return;const key=[r.year,r.parsed.date,r.branch,r.service].join('|');groups.set(key,(groups.get(key)||0)+1)});
  rows.forEach(r=>{if(r.parsed&&groups.get([r.year,r.parsed.date,r.branch,r.service].join('|'))>1)r.flags.push('同場次多筆回報')});
  // Historical week numbers use actual calendar weekend groups, not inferred missing slots.
  const starts=new Map();
  for(const r of rows){
    if(r.year===2026||!r.parsed)continue;
    const start=r.parsed.time-((r.parsed.day+1)%7)*86400000;
    starts.set(r.year,Math.min(starts.get(r.year)??Infinity,start));
  }
  for(const r of rows){
    if(r.year===2026){const i=schedule.findIndex(([date])=>date===r.date);r.week=i<0?null:Math.floor(i/2)+1}
    else if(r.parsed){const start=r.parsed.time-((r.parsed.day+1)%7)*86400000;r.week=Math.floor((start-starts.get(r.year))/604800000)+1}
  }
  return rows;
}
export function optionsFor(rows){
  const distinct=(base,key)=>[...new Set([...base,...rows.map(r=>r[key])])];
  return {year:distinct(YEARS,'year').sort((a,b)=>a-b),branch:distinct(BRANCHES,'branch'),service:distinct(SERVICES,'service'),type:TYPES};
}
export const filterRows=(rows,filters)=>rows.filter(r=>['year','branch','service','type'].every(key=>filters[key]?.has(r[key])));
export function groupRows(rows,key,labels){
  return labels.map(label=>{const group=rows.filter(r=>r[key]===label);return {label,count:group.length?sum(group):null,n:group.length}});
}
export function coverage2026(rows,filters){
  const macro=[['2026-12-19','週六下午（學青）'],['2026-12-19','週六晚上（社青）'],['2026-12-20','週日早上'],['2026-12-20','週日下午']];
  const slots=[...Object.keys(countServicesByBranch).flatMap(branch=>expectedCountSlots(branch).map(slot=>({...slot,branch}))),...macro.map(([date,service])=>({date,service,branch:'聖誕特會',week:3}))];
  return slots.filter(s=>filters.year.has(2026)&&filters.branch.has(s.branch)&&filters.type.has(s.branch==='聖誕特會'?'聖誕特會':'一般聚會')&&filters.service.has(normalizeService(s.service,s.branch))).map(s=>{
    const service=normalizeService(s.service,s.branch);
    const matches=rows.filter(r=>r.year===2026&&r.branch===s.branch&&r.service===service&&r.date===s.date);
    return {...s,service,n:matches.length,count:matches.length?sum(matches):null};
  });
}
export function summary(rows,filters){
  const years=[...filters.year].sort((a,b)=>a-b),branches=[...filters.branch],services=[...filters.service],types=[...filters.type];
  const weeks=[...new Set(rows.map(r=>r.week).filter(Number.isFinite))].sort((a,b)=>a-b);
  const totals=groupRows(rows,'year',years);
  const latest=totals.find(r=>r.label===2026),prior=totals.find(r=>r.label===2025);
  const coverage=coverage2026(rows,filters);
  return {years,branches,services,types,weeks,totals,latest,prior,coverage,total:sum(rows),reportCount:rows.length,flagged:rows.filter(r=>r.flags.length).length,byBranch:groupRows(rows,'branch',branches),byService:groupRows(rows,'service',services),byType:groupRows(rows,'type',types),weekly:years.map(year=>({label:year,points:groupRows(rows.filter(r=>r.year===year),'week',weeks)})),annualByType:types.map(type=>({label:type,points:groupRows(rows.filter(r=>r.type===type),'year',years)}))};
}
export const filterLabel=filters=>['year','branch','service','type'].map(k=>({year:'年份',branch:'分堂',service:'聚會',type:'類型'}[k])+'：'+[...filters[k]].join('、')).join(' ｜ ');
