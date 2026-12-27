// Shared (Worker/browser) Gemini roster response contract and local-only comparison.
const fields=['name','district','gender','section','pastor'];
const fieldLabels={district:'牧區／小組',gender:'性別',section:'施洗分段',pastor:'施洗者'};
const key=name=>name.normalize('NFC').replace(/\s/g,'');
const compact=s=>s.normalize('NFKC').replace(/[\s．。]/g,'').replace(/姐妹/g,'姊妹');
const cleanSection=s=>s.replace(/[（(]\s*\d+\s*(?:位|人)\s*[）)]/g,'').trim();
const cleanPastor=s=>s.replace(/^請\s*/,'').replace(/\s*施洗$/,'').trim();
function cleanField(v,k){
  if(typeof v!=='string')throw Error('AI 名單欄位格式不正確');
  let s=v.trim();
  if(k==='section')s=cleanSection(s);
  if(k==='pastor')s=cleanPastor(s);
  if(k==='gender'&&s==='姐妹')s='姊妹';
  if(s.length>200||/[<>&"\\（）\r\n]/.test(s)|| (k!=='district'&&/[｜|]/.test(s)) || s.includes('｜性別:'))throw Error('AI 名單欄位有無法使用的文字');
  if(k==='gender'&&!['','姊妹','弟兄'].includes(s))throw Error('AI 性別欄位格式有誤');
  if(k==='name'&&(!s||s.length>100||/^\d+$/.test(s)))throw Error('AI 未能辨識姓名，請重新拍攝');
  return s;
}
export function validatePhotoRoster(value){
  if(!value||typeof value.complete!=='boolean'||!Array.isArray(value.warnings)||value.warnings.length>50||!Array.isArray(value.rows)||value.rows.length<1||value.rows.length>200)throw Error('未辨識出有效的受洗名單（1–200 位）');
  const warnings=value.warnings.map(w=>{
    if(typeof w!=='string'||w.length>300)throw Error('AI 注意事項格式有誤');
    return w.trim();
  }).filter(Boolean);
  const names=new Set();
  const rows=value.rows.map(r=>{
    if(!r||typeof r.uncertain!=='boolean')throw Error('AI 名單格式有誤');
    const row=Object.fromEntries(fields.map(k=>[k,cleanField(r[k],k)]));
    if(names.has(key(row.name)))throw Error('照片有重複姓名，請先人工核對或重新拍攝');
    names.add(key(row.name));
    return {...row,uncertain:r.uncertain};
  });
  return {complete:value.complete,warnings,rows};
}
const sameField=(a,b,k)=>compact(k==='section'?cleanSection(a):k==='pastor'?cleanPastor(a):a)===compact(k==='section'?cleanSection(b):k==='pastor'?cleanPastor(b):b);
function closeName(a,b){
  const x=Array.from(key(a)),y=Array.from(key(b));
  if(x.length<2||x.length!==y.length)return false;
  return x.filter((c,i)=>c!==y[i]).length===1;
}
export function comparePhotoRoster(expected, raw, parseEntry, formatEntry,{removeMissing=false}={}){
  const source=validatePhotoRoster(raw);
  const originals=expected.map((entry,i)=>({...parseEntry(entry),original:entry,oldIndex:i}));
  const old=new Map();
  for(const row of originals){
    if(!row.name.trim()||old.has(key(row.name)))throw Error('線上有同名者，請先人工確認再匯入照片');
    old.set(key(row.name),row);
  }
  const photographed=new Set(source.rows.map(row=>key(row.name)));
  const missing=originals.filter(row=>!photographed.has(key(row.name)));
  const canRemove=source.complete&&!source.warnings.length&&!source.rows.some(row=>row.uncertain);
  const removed=removeMissing&&canRemove?missing:[];
  const retained=removed.length?[]:missing;
  const additions=[],changes=[],suspected=[],uncertain=[];
  // Reuse existing spelling / spacing for a known section-pastor pair, also for a new row.
  const groups=originals.filter(r=>r.section&&r.pastor).map(r=>({section:r.section,pastor:r.pastor}));
  const rows=source.rows.map(input=>{
    const row={...input};
    if(row.section&&row.pastor){
      const known=groups.find(g=>sameField(g.section,row.section,'section')&&sameField(g.pastor,row.pastor,'pastor'));
      if(known)Object.assign(row,known);
      else groups.push({section:row.section,pastor:row.pastor});
    }
    const previous=old.get(key(row.name));
    if(row.uncertain)uncertain.push(row.name);
    if(!previous){
      additions.push(row.name);
      const candidates=missing.filter(p=>closeName(p.name,row.name)).map(p=>p.name);
      if(candidates.length)suspected.push(row.name+' ↔ '+candidates.join('、'));
      const {uncertain,...clean}=row;
      return {...clean,paperNew:true};
    }
    const next={...previous};
    // Only explicitly present values are candidates for update. Formatting-only differences are ignored.
    for(const k of fields.slice(1)){
      if(row[k]&&!sameField(previous[k],row[k],k)){
        next[k]=row[k];
        changes.push(previous.name+'｜'+fieldLabels[k]+'：'+(previous[k]||'未填寫')+' → '+row[k]);
      }
    }
    return next;
  });
  // Missing names stay in the list by default, anchored before the next known original.
  for(const previous of retained){
    const anchor=originals.slice(previous.oldIndex+1).find(p=>photographed.has(key(p.name)));
    const index=anchor?rows.findIndex(p=>p.original===anchor.original):-1;
    if(index<0)rows.push({...previous});else rows.splice(index,0,{...previous});
  }
  const sharedOld=originals.filter(p=>photographed.has(key(p.name))).map(p=>p.original);
  const sharedNew=rows.filter(p=>p.original&&photographed.has(key(p.name))).map(p=>p.original);
  const moves=rows.flatMap((p,i)=>p.original&&photographed.has(key(p.name))&&sharedOld.indexOf(p.original)!==sharedNew.indexOf(p.original)?[p.name+'：'+(p.oldIndex+1)+' → '+(i+1)]:[]);
  const incomplete=rows.filter(r=>r.paperNew&&(!r.gender||!r.section||!r.pastor)).map(r=>r.name);
  let values=null;
  try{values=rows.map(formatEntry);if(new Set(values).size!==values.length||values.some(v=>v.length>800))values=null;}catch(_){}
  const changed=!values||values.length!==expected.length||values.some((v,i)=>v!==expected[i]);
  const autoImport=expected.length===0&&source.complete&&!source.warnings.length&&!uncertain.length&&!incomplete.length&&!!values&&changed;
  return {rows,values,additions,missing:missing.map(p=>p.name),removed:removed.map(p=>p.name),retained:retained.map(p=>p.name),changes,moves,suspected,uncertain,incomplete,canRemove,changed,autoImport};
}
if(typeof window!=='undefined')window.BaptismPhoto={validatePhotoRoster,comparePhotoRoster};
