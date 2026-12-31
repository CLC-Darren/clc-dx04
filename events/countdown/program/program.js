(() => {
'use strict';
const dialog = document.getElementById('witnessDialog');
const openButton = document.getElementById('openWitnesses');
const closeButton = document.getElementById('closeWitnesses');
openButton.addEventListener('click', () => { dialog.showModal(); closeButton.focus(); });
closeButton.addEventListener('click', () => dialog.close());
dialog.addEventListener('click', e => { if (e.target === dialog) { const r=dialog.getBoundingClientRect(); if(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom) dialog.close(); } });
dialog.addEventListener('close', () => openButton.focus());
})();
// Box the program item that is running now. Times are Taipei wall-clock (+08:00), whatever the device zone.
(() => {
'use strict';
const at = (t) => Date.parse((t.startsWith('00:') ? '2027-01-01' : '2026-12-31') + 'T' + (t === '24:00' ? '23:59:59' : t + ':00') + '+08:00') + (t === '24:00' ? 1000 : 0);
const items = [...document.querySelectorAll('.program-row')].map(row => {
  const [from, to] = row.querySelector('.program-time').textContent.trim().split('–');
  const start = at(from);
  return { row, start, end: to ? at(to) : start + 30 * 60000 };
});
function mark() {
  const now = Date.now();
  for (const { row, start, end } of items) {
    const on = now >= start && now < end;
    row.classList.toggle('is-now', on);
    if (on) row.setAttribute('aria-current', 'time'); else row.removeAttribute('aria-current');
  }
}
mark(); setInterval(mark, 5000);
document.addEventListener('visibilitychange', mark);
})();
