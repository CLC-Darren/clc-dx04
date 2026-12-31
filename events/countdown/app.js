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
let engine = shared?.create(), mode = 'all', selected = null, candidates = [];
const norm = s => shared ? shared.norm(s) : s.trim().normalize('NFKC');
function el(tag, cls, value) {
  const n = document.createElement(tag); if (cls) n.className = cls; if (value !== undefined) n.textContent = value; return n;
}
function getMatches(q) {
  if (!norm(q)) return [];
  if (!engine) return people.filter(p => p.names.some(n => norm(n).includes(norm(q)))).map(item=>({item,score:1000}));
  return engine.search(q, people, { names:namesOf, min: q.trim().length === 1 ? 700 : 410, limit: 16 });
}
function updateSearch() {
  const q = query.value.trim();
  candidates = getMatches(q);
  const exact = candidates.filter(c => c.item.names.some(n => norm(n) === norm(q)));
  selected = exact.length === 1 ? exact[0].item.id : candidates.length === 1 ? candidates[0].item.id : null;
  render();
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
function noteList(section) {
  const list = el('ul');
  section.notes.forEach(note => list.append(el('li','',note))); return list;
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
      putCell(tr,'服事',duty); putCell(tr,'時間',row.time || '—'); putCell(tr,'位置',row.place || '—'); putCell(tr,'同工',rosterNode(row)); putCell(tr,'任務',row.task);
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
  if (!selected) {
    results.append(el('p','empty',!query.value.trim() ? '輸入姓名，即可查看你的服事。' : candidates.length ? '請點選上方符合的姓名，查看專屬服事。' : '找不到符合的姓名，請檢查名字或試著輸入部分文字。'));
    return;
  }
  const own = rows.filter(r=>r.people.some(p => p.id === selected)).sort((a,b)=>timeOrder(a)-timeOrder(b)||a.sectionIndex-b.sectionIndex||a.order-b.order);
  results.append(el('h2','count',selected+' 的服事 · '+own.length+' 項'));
  const grid = el('div','cards');
  own.forEach(row => {
    const card = el('article','card'), h = el('div');
    h.append(el('p','category',row.section.title),el('h3','',row.title));
    if (row.flag) h.append(el('span','tag',row.flag));
    const dl = el('dl'); dl.append(el('dt','','時間'),el('dd','',row.time||'—'),el('dt','','位置'),el('dd','',row.place||'—'),el('dt','','同工'));
    const dd = el('dd'); dd.append(rosterNode(row, true)); dl.append(dd);
    card.append(h,dl,el('p','detail',row.task));
    if (row.section.notes.length) {const details=el('details'),summary=el('summary','','查看此組共同提醒');details.append(summary,noteList(row.section));card.append(details);}
    grid.append(card);
  });
  results.append(grid);
}
function render() {
  $('personal').setAttribute('aria-pressed', String(mode === 'personal')); $('all').setAttribute('aria-pressed', String(mode === 'all'));
  $('clear').hidden = !query.value;
  matches.replaceChildren(); matches.hidden = !query.value.trim() || !candidates.length;
  candidates.forEach(({item}) => {
    const b = el('button','match',item.id); b.type='button'; b.setAttribute('aria-pressed',String(selected===item.id));
    b.onclick = () => { selected=item.id; render(); }; matches.append(b);
  });
  const ownCount = selected ? rows.filter(r=>r.people.some(p=>p.id===selected)).length : 0;
  status.textContent = selected ? selected+' · '+ownCount+' 項服事'+(mode==='all'?'（已高亮）':'') : query.value.trim() ? candidates.length ? '找到 '+candidates.length+' 位，請確認姓名' : '查無相符姓名' : '可輸入部分姓名、同音字或拼音';
  results.replaceChildren(); if(mode==='all') renderAll(); else renderPersonal();
}
query.addEventListener('input',()=>{mode=query.value.trim()?'personal':'all'; updateSearch();});
$('clear').addEventListener('click',()=>{query.value='';mode='all';updateSearch();query.focus();});
$('personal').addEventListener('click',()=>{mode='personal';render();});
$('all').addEventListener('click',()=>{mode='all';render();});
query.addEventListener('keydown',e=>{if(e.key==='Enter') {e.preventDefault();if(!selected&&candidates.length) {selected=candidates[0].item.id;render();}}});
render();
if (shared) shared.load('../../shared/search/pinyin-map.v1.json?v=1').then(fz=>{engine=fz;if(query.value.trim()){const keep=selected; candidates=getMatches(query.value);if(keep&&candidates.some(c=>c.item.id===keep)){selected=keep;render();} else updateSearch();}});
})();