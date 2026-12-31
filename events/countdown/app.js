(() => {
'use strict';
const sections = window.COUNTDOWN_SECTIONS;
const $ = id => document.getElementById(id);
const query = $('query'), matches = $('matches'), results = $('results'), status = $('status');
const peopleMap = new Map();
const rows = sections.flatMap((section, i) => section.rows.map((row, j) => {
  const [title, time, place, roster, task, flag] = row;
  const people = roster.split(';').map(entry => {
    const [id, label = id] = entry.split('|');
    if (!peopleMap.has(id)) peopleMap.set(id, { id, names: [id] });
    const person = peopleMap.get(id);
    const clean = label.replace(/（.*?）/g, '').replace(/(?:牧師|長老|傳道|牧區|伉儷|全職同工及眷屬)+$/g, '');
    for (const alias of [label, clean]) if (!person.names.includes(alias)) person.names.push(alias);
    return { id, label };
  });
  return { title,time,place,people,task,flag,section,sectionIndex:i,order:j };
}));
const people = [...peopleMap.values()], namesOf = item => item.names;
const shared = window.CLCFuzzy;
let engine = shared?.create(), mode = 'all', selected = null, duties = [], candidates = [], dropdownOpen = false, activeIndex = 0;
const norm = s => shared ? shared.norm(s) : s.trim().normalize('NFKC');
function el(tag, cls, value) {
  const n = document.createElement(tag); if (cls) n.className = cls; if (value !== undefined) n.textContent = value; return n;
}
// The source often contains given names only. Adapt short names/full-name queries to
// the shared engine without changing the shared module or guessing identities.
const CJK = /^[\u3400-\u9fff]+$/;
function getMatches(q) {
  const key = norm(q.replace(/(?:牧師|長老|傳道|老師|弟兄|姊妹|姐妹|同工)$/u,'')) || norm(q);
  if (!key) return [];
  const ranked = new Map();
  function add(item, score, kind) {
    const old = ranked.get(item.id);
    if (!old || score > old.score) ranked.set(item.id, { item, score, kind });
  }
  for (const item of people) {
    const aliases = item.names.map(norm);
    if (aliases.includes(norm(q)) || aliases.includes(key)) add(item, 1000, 'exact');
    else if (aliases.some(n=>n.includes(key))) add(item, 920, 'contains');
    // A full name may include a surname not printed in the PDF.
    if (CJK.test(key) && CJK.test(item.id) && key.length===item.id.length+1 && key.endsWith(item.id)) add(item, 965, 'given');
  }
  if (engine) {
    for (const hit of engine.search(key, people, {names:namesOf, min:key.length===1 ? 520 : 150})) {
      add(hit.item, hit.score, engine.match(key,hit.name).kind || 'similar');
    }
    if (CJK.test(key) && key.length>=3 && key.length<=4) {
      const suffix=key.slice(1);
      for (const hit of engine.search(suffix, people, {names:namesOf,min:540})) {
        if (hit.item.id.length===suffix.length) add(hit.item, Math.min(hit.score-70,880), 'given');
      }
    }
  }
  // Two-character names with one typo are poorly served by a long-title bigram
  // scorer. Offer these low-confidence candidates for explicit confirmation.
  if (CJK.test(key) && key.length>=2 && key.length<=4) {
    for (const item of people) {
      const name=item.id;
      if (!CJK.test(name) || name.length<2 || name.length>3) continue;
      const short=key.length===name.length+1 ? key.slice(1) : key;
      if (short.length!==name.length) continue;
      const same=[...short].filter((c,i)=>c===name[i]).length;
      const reversed=short.length===2 && [...short].reverse().join('')===name;
      if (reversed) add(item,560,'similar');
      else if (same===name.length-1) add(item,390,'similar');
    }
  }
  return [...ranked.values()].sort((a,b)=>b.score-a.score||a.item.id.localeCompare(b.item.id,'zh-Hant')).slice(0,16);
}
// Duty keywords (招待、垃圾…): match what each row says, not who serves it.
function getDuties(q) {
  const key = norm(q);
  return key ? rows.filter(r=>[r.section.title,r.title,r.time,r.place,r.task,r.flag||''].some(v=>norm(v).includes(key))) : [];
}
function updateSearch(open=true) {
  candidates = getMatches(query.value.trim());
  duties = getDuties(query.value.trim());
  // A duty word wins over loose look-alike names; a real (partial) name wins over duty text.
  if (duties.length && !candidates.some(hit=>hit.score>=900)) candidates = [];
  else if (candidates.length) duties = [];
  const exact=candidates.filter(hit=>hit.score===1000&&hit.kind==='exact');
  selected = exact.length===1 ? exact[0].item.id : null;
  dropdownOpen = open && !selected && candidates.length>0;
  activeIndex=0;
  render();
}
function chooseCandidate(item) {
  query.value=item.id;
  selected=item.id; dropdownOpen=false; activeIndex=0;
  mode='personal'; render(); query.focus();
}
function renderDropdown() {
  const show=dropdownOpen&&!selected&&Boolean(query.value.trim())&&candidates.length>0;
  query.setAttribute('aria-expanded',String(show));
  matches.replaceChildren(); matches.hidden=!show;
  if(!show){query.removeAttribute('aria-activedescendant');return;}
  const reasons={exact:'完全符合',contains:'部分符合',given:'姓名相近',sound:'同音',accent:'近音',similar:'相近'};
  candidates.forEach(({item,kind},i)=>{
    const b=el('button','match'+(i===activeIndex?' active':''),item.id);
    b.type='button'; b.id='countdown-option-'+i; b.setAttribute('role','option'); b.setAttribute('aria-selected',String(i===activeIndex)); b.tabIndex=-1;
    if(kind!=='exact')b.append(el('span','match-reason',reasons[kind]||'相近'));
    b.onclick=()=>chooseCandidate(item); matches.append(b);
  });
  query.setAttribute('aria-activedescendant','countdown-option-'+activeIndex);
}
function rosterNode(row, onlySelected = false) {
  const n = el('div', 'people');
  for (const person of row.people) {
    if (onlySelected && person.id !== selected) continue;
    const span = el(person.id === selected ? 'mark' : 'span', 'person' + (person.id === selected ? ' hit' : ''), person.label);
    n.append(span);
  }
  return n;
}
// Emphasis on source-noted/key logistical reminders. Keep it separate from
// the user's selected-name highlight and preserve the original text.
const emphasis = [
 '19:00','19:15','19:30','19:45','20:30','21:40','22:00','22:30',
 '紅色圍巾','紅色配件','計數器清點人數','安全／電梯卡','不能服事',
 '時段衝突提醒','有書房服事','第二堂有敬拜服事','第二堂敬拜服事',
 '前三排撤椅','預留一個上台走道','預留上台走道','有轉播服事',
 '不必清理','不用桌巾','穿背心、配戴對講機及耳機','交接班',
 '最後關門及檢查','最後檢查確認','拿去 B5 丟','後方廁所及小女生的安全'
];
function emphasisNode(text) {
  const node=el('span');
  const marks=emphasis.filter(s=>text.includes(s)).sort((a,b)=>b.length-a.length);
  for(let at=0;at<text.length;){
    let hit=null,pos=text.length;
    for(const mark of marks){const i=text.indexOf(mark,at);if(i>=0 && i<pos){hit=mark;pos=i;}}
    if(pos>at)node.append(document.createTextNode(text.slice(at,pos)));
    if(!hit)break;
    node.append(el('mark','source-highlight',hit)); at=pos+hit.length;
  }
  return node;
}
function noteList(section) {
  const list = el('ul');
  section.notes.forEach(note => {const li=el('li');li.append(emphasisNode(note));list.append(li);}); return list;
}
function putCell(tr, label, value, cls) {
  const td = el('td', cls); td.dataset.label = label; td.append(typeof value === 'string' ? document.createTextNode(value) : value); tr.append(td);
}
function renderAll() {
  const linkNav = $('jumps'); linkNav.replaceChildren(); linkNav.hidden = false;
  sections.forEach((section, i) => {
    const link = el('a','',section.title); link.href = '#section-' + i; linkNav.append(link);
    const block = el('section','section'); block.id = 'section-' + i; block.append(el('h2','',section.title));
    if (section.notes.length) { const note = el('div','section-lead'); note.append(noteList(section)); block.append(note); }
    const shell = el('div','table-shell'), table = el('table'), thead = el('thead'), title = el('tr'), tbody = el('tbody');
    for (const label of ['服事','時間','位置','同工','任務']) { const th = el('th','',label); th.scope = 'col'; title.append(th); }
    thead.append(title); table.append(thead,tbody);
    rows.filter(r => r.sectionIndex === i).forEach(row => {
      const tr = el('tr',row.people.some(p => p.id === selected) ? 'is-hit' : '');
      const duty = el('div','duty',row.title); if (row.flag) duty.append(el('div','tag',row.flag));
      putCell(tr,'服事',duty); putCell(tr,'時間',row.time || '—'); putCell(tr,'位置',row.place || '—'); putCell(tr,'同工',rosterNode(row)); putCell(tr,'任務',emphasisNode(row.task));
      tbody.append(tr);
    });
    shell.append(table); block.append(shell); results.append(block);
  });
}
function timeOrder(row) {
  const m = row.time.match(/(\d{1,2}):(\d{2})/);
  if (m) return (Number(m[1]) + (row.time.includes('翌日') && row.time.startsWith('翌日') ? 24 : 0))*60+Number(m[2]);
  if (/前|集合前/.test(row.time)) return 0;
  if (/後|完成/.test(row.time)) return 26*60;
  return 20*60;
}
function renderPersonal() {
  $('jumps').hidden = true;
  if (!selected && duties.length) {
    results.append(el('h2','count','「'+query.value.trim()+'」相關服事 · '+duties.length+' 項'));
    appendCards(duties, false); return;
  }
  if (!selected) {
    results.append(el('p','empty',!query.value.trim() ? '輸入姓名或服事，即可查詢。' : candidates.length ? '請點選上方符合的姓名，查看專屬服事。' : '找不到符合的姓名或服事，請試著輸入部分文字。'));
    return;
  }
  const own = rows.filter(r=>r.people.some(p => p.id === selected)).sort((a,b)=>timeOrder(a)-timeOrder(b)||a.sectionIndex-b.sectionIndex||a.order-b.order);
  results.append(el('h2','count',selected+' 的服事 · '+own.length+' 項'));
  appendCards(own, true);
}
function appendCards(list, onlySelected) {
  const grid = el('div','cards');
  list.forEach(row => {
    const card = el('article','card'), h = el('div');
    h.append(el('p','category',row.section.title),el('h3','',row.title));
    if (row.flag) h.append(el('span','tag',row.flag));
    const dl = el('dl'); dl.append(el('dt','','時間'),el('dd','',row.time||'—'),el('dt','','位置'),el('dd','',row.place||'—'),el('dt','','同工'));
    const dd = el('dd'); dd.append(rosterNode(row, onlySelected)); dl.append(dd);
    const detail=el('p','detail');detail.append(emphasisNode(row.task));card.append(h,dl,detail);
    if (row.section.notes.length) {const details=el('details'),summary=el('summary','','查看此組共同提醒');details.append(summary,noteList(row.section));card.append(details);}
    grid.append(card);
  });
  results.append(grid);
}
function render() {
  $('personal').setAttribute('aria-pressed', String(mode === 'personal')); $('all').setAttribute('aria-pressed', String(mode === 'all'));
  $('clear').hidden = !query.value;
  renderDropdown();
  const ownCount = selected ? rows.filter(r=>r.people.some(p=>p.id===selected)).length : 0;
  status.textContent = selected ? selected+' · '+ownCount+' 項服事'+(mode==='all'?'（已高亮）':'') : query.value.trim() ? candidates.length ? '找到 '+candidates.length+' 位相近姓名，請選擇本人' : duties.length ? '找到 '+duties.length+' 項服事' : '查無相符結果' : '';
  results.replaceChildren(); if(mode==='all') renderAll(); else renderPersonal();
}
query.addEventListener('input',()=>{mode=query.value.trim()?'personal':'all'; updateSearch();});
$('clear').addEventListener('click',()=>{query.value='';mode='all';updateSearch();query.focus();});
$('personal').addEventListener('click',()=>{mode='personal';dropdownOpen=false;render();});
$('all').addEventListener('click',()=>{mode='all';dropdownOpen=false;render();});
query.addEventListener('focus',()=>{if(query.value.trim()&&!selected&&candidates.length){dropdownOpen=true;renderDropdown();}});
query.addEventListener('click',()=>{if(query.value.trim()&&!selected&&candidates.length&&!dropdownOpen){dropdownOpen=true;renderDropdown();}});
query.addEventListener('keydown',e=>{
  if(e.key==='Escape'&&dropdownOpen){e.preventDefault();dropdownOpen=false;renderDropdown();return;}
  if((e.key==='ArrowDown'||e.key==='ArrowUp')&&!selected&&candidates.length){
    e.preventDefault(); if(!dropdownOpen){dropdownOpen=true;activeIndex=0;} else activeIndex=(activeIndex+(e.key==='ArrowDown'?1:-1)+candidates.length)%candidates.length;
    renderDropdown(); document.getElementById('countdown-option-'+activeIndex)?.scrollIntoView({block:'nearest'}); return;
  }
  if(e.key==='Enter'&&!selected&&candidates.length){e.preventDefault();chooseCandidate(candidates[activeIndex]?.item||candidates[0].item);}
  if(e.key==='Tab'&&dropdownOpen){dropdownOpen=false;renderDropdown();}
});
document.addEventListener('pointerdown',e=>{if(dropdownOpen&&!query.parentElement.contains(e.target)){dropdownOpen=false;renderDropdown();}});

render();
if (shared) shared.load('../../shared/search/pinyin-map.v1.json?v=1').then(fz=>{engine=fz;if(query.value.trim())updateSearch(document.activeElement===query||dropdownOpen);});
})();