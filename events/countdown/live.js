// LIVE bar under the key visual and the final-60-seconds overlay. All times are Taipei (+08:00).
(() => {
'use strict';
const NEW_YEAR = Date.parse('2027-01-01T00:00:00+08:00');
const bar = document.getElementById('liveBar');
const el = (tag, cls, text) => { const n = document.createElement(tag); if (cls) n.className = cls; if (text) n.textContent = text; return n; };

// The schedule has one source: the program page's own rows.
const at = t => t === '24:00' ? NEW_YEAR : Date.parse((t.startsWith('00:') ? '2027-01-01' : '2026-12-31') + 'T' + t + ':00+08:00');
const read = doc => [...doc.querySelectorAll('.program-row')].map(row => {
  const time = row.querySelector('.program-time').textContent.trim(), [from, to] = time.split('–');
  return { time, title: row.querySelector('h3').textContent.trim(), start: at(from), end: to ? at(to) : at(from) + 30 * 60000 };
});
const onProgram = Boolean(document.querySelector('.program-row'));
let items = onProgram ? read(document) : [];
let scrollWanted = onProgram && location.hash === '#now';
function goNow() {
  const row = document.querySelector('.program-row.is-now');
  if (row) row.scrollIntoView({ block: 'center', behavior: matchMedia('(prefers-reduced-motion:reduce)').matches ? 'auto' : 'smooth' });
}
if (bar && onProgram) bar.addEventListener('click', e => { e.preventDefault(); goNow(); });
function drawBar(now) {
  if (!bar) return;
  const item = items.find(i => now >= i.start && now < i.end);
  bar.hidden = !item;
  if (item) bar.querySelector('.live-text').textContent = item.time + '　' + item.title;
}

const layer = el('div', 'newyear'), box = el('div'), label = el('p', 'newyear-label'), big = el('p', 'newyear-big'), close = el('button', 'newyear-close', '✕');
close.type = 'button'; close.setAttribute('aria-label', '關閉倒數畫面');
box.append(label, big); layer.append(close, box); layer.hidden = true; layer.setAttribute('role', 'dialog'); layer.setAttribute('aria-label', '跨年倒數');
document.body.append(layer);
let closed = '';
let phase = '';
close.addEventListener('click', () => { closed = phase; layer.hidden = true; });
function drawNewYear(now) {
  const left = NEW_YEAR - now;
  // Countdown for the last minute, then the greeting for ten minutes.
  phase = left > 60000 || left <= -600000 ? '' : left > 0 ? 'count' : 'welcome';
  layer.hidden = !phase || closed === phase;
  if (!phase) return;
  layer.classList.toggle('is-welcome', phase === 'welcome');
  label.textContent = phase === 'count' ? '迎接 2027' : '';
  const text = phase === 'count' ? String(Math.ceil(left / 1000)) : 'Welcome to 2027!';
  if (big.textContent !== text) big.textContent = text;
}

function tick() {
  const now = Date.now();
  drawBar(now); drawNewYear(now);
  if (scrollWanted && items.length) { scrollWanted = false; setTimeout(goNow, 100); }
}
tick(); setInterval(tick, 200);
document.addEventListener('visibilitychange', tick);
if (!onProgram && bar) fetch('program/', { cache: 'no-cache' }).then(r => r.ok ? r.text() : Promise.reject())
  .then(html => { items = read(new DOMParser().parseFromString(html, 'text/html')); tick(); }).catch(() => {});
})();

// Taipei clock in the top-right of the key visual.
(() => {
'use strict';
const poster = document.querySelector('.poster');
if (!poster) return;
const wrap = document.createElement('div'), clock = document.createElement('time');
wrap.className = 'poster-wrap'; clock.className = 'poster-clock';
poster.before(wrap); wrap.append(poster, clock);
const format = new Intl.DateTimeFormat('en-GB', { timeZone: 'Asia/Taipei', hour: '2-digit', minute: '2-digit', second: '2-digit', hourCycle: 'h23' });
const draw = () => { const text = format.format(new Date()); if (clock.textContent !== text) clock.textContent = text; };
draw(); setInterval(draw, 200);
})();
