// Run with node --test events/christmas-2026/analytics-data.test.mjs
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {parseHistoryWorkbook,buildRows,optionsFor,filterRows,summary,sum} from './analytics-data.js';
const history={rows:[
  {id:'h-1',sourceRow:2,year:2025,date:'12/6~7',branch:'江翠',service:'江翠青崇',count:10,note:''},
  {id:'h-2',sourceRow:3,year:2025,date:'12/13~14',branch:'聖誕特會',service:'12/13(六) 聖誕特會「場次1」',count:20,note:''},
  {id:'h-3',sourceRow:4,year:2023,date:'2024-12-03',branch:'新莊',service:'新莊主日第 1 堂',count:0,note:''}
],corrections:{}};
const current=[{id:'1',branch:'江翠',service:'青崇',date:'2026-12-05',count:0},{id:'2',branch:'宏匯聖誕',service:'週日早上',date:'2026-12-20',count:30}];
test('historical data preserves explicit year, zero and raw values',()=>{
  const rows=buildRows(history,current);
  assert.equal(sum(rows),60);
  assert.equal(rows.find(r=>r.id==='h-3').year,2023);
  assert.ok(rows.find(r=>r.id==='h-3').flags.includes('年份與日期不一致'));
  assert.equal(rows.find(r=>r.id==='26-2').service,'特會第三場');
});
test('multi-select filters and missing report coverage',()=>{
  const rows=buildRows(history,current),f=Object.fromEntries(Object.entries(optionsFor(rows)).map(([k,v])=>[k,new Set(v)]));
  const report=summary(rows,f);
  assert.equal(report.coverage.length,37);
  assert.equal(report.coverage.filter(r=>r.n).length,2);
  assert.ok(report.coverage.some(r=>r.n&&r.count===0));
  assert.ok(report.coverage.some(r=>!r.n&&r.count===null));
  f.year=new Set([2025,2026]);f.branch=new Set(['聖誕特會']);
  assert.equal(sum(filterRows(rows,f)),50);
});
test('history import supports blank notes and retains same-date reports',()=>{
  const X={read:()=>({Sheets:{'歷年明細整併':{}}}),utils:{sheet_to_json:()=>[['年份','日期','分堂群組','聚會名稱','新朋友人數','備註'],[2025,'12/6~7','江翠','江翠青崇',0,''],[2025,'12/6~7','江翠','江翠青崇',10,'']] }};
  const parsed=parseHistoryWorkbook(X,new ArrayBuffer(0));
  assert.equal(parsed.length,2);assert.equal(parsed[0].count,0);
  const rows=buildRows({rows:parsed,corrections:{}},[]);
  assert.ok(rows.every(r=>r.flags.includes('同場次多筆回報')));
});
