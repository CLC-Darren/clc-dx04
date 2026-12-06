import { firebaseConfig, firebaseAppName } from './firebase-config.js';
import { countReportBranches, countServicesByBranch, schedule } from './count-services.js';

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
let reports = [];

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
  const dated = reports.filter(row => !date || row.date === date);
  const displayed = dated.filter(row => {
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

  $('reportTotal').textContent = displayed.length
    ? '共 ' + numberFormat.format(displayed.length) + ' 筆 · ' + numberFormat.format(displayed.reduce((sum, row) => sum + count(row), 0)) + ' 人'
    : '目前沒有符合條件的回報。';
  $('reportRows').replaceChildren(...displayed.map(row => {
    const tr = document.createElement('tr');
    const values = [
      row.date, row.service, numberFormat.format(count(row)) + ' 人', row.reporter,
      row.createdAt?.toDate ? timeFormat.format(row.createdAt.toDate()) : '無登記時間'
    ];
    for (const value of values) tr.insertCell().textContent = value || '—';
    return tr;
  }));
}

async function start() {
  const status = $('reportStatus');
  if (!branch) {
    status.textContent = '請選擇要查看的分堂。';
    return;
  }
  $('reportTitle').textContent = branch + '｜新人人數回報紀錄';
  document.title = $('reportTitle').textContent + '｜CLC Christmas 2026';

  const [{ initializeApp }, dbSDK] = await Promise.all([
    import('https://www.gstatic.com/firebasejs/12.4.0/firebase-app.js'),
    import('https://www.gstatic.com/firebasejs/12.4.0/firebase-firestore.js')
  ]);
  const app = initializeApp(firebaseConfig, firebaseAppName);
  const db = dbSDK.getFirestore(app);
  for (const control of [dateSelect, serviceSelect, $('reportSearch')]) {
    control.addEventListener('input', renderReports);
  }
  const { collection, query, where, onSnapshot } = dbSDK;
  const source = query(collection(db, 'christmas2026', 'main', 'counts'), where('branch', '==', branch));
  onSnapshot(source, snapshot => {
    reports = snapshot.docs.map(doc => doc.data()).sort((a, b) =>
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
}

start().catch(error => {
  $('reportStatus').textContent = '紀錄頁載入失敗，請重新整理（' + (error.code || '未知錯誤') + '）。';
});
