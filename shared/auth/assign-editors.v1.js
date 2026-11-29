/*!
 * CLC 共用：指定負責人 v1 — clc-dx04/shared/auth/assign-editors.v1.js
 * 一個 App 裡「誰在什麼時間可以改哪幾項」的設定視窗＋判斷函式。只管畫面，不碰資料庫。
 *
 * 設定資料格式（各 App 自己存在一份文件，例如 system_config/xxx_editing）：
 *   { leaders: [{ name, email, items: ['key', ...] }],
 *     access:  { 'email': ['key', ...] },          // 給 Firestore 規則查的（toConfig 自動產生）
 *     start: Timestamp|null, end: Timestamp|null }  // 可編輯時間，null＝不限制
 *
 * 用法：
 *   CLCAssign.open({
 *     title: '排班權限',
 *     note: '說明文字',
 *     items: { usher: '招待', meal: '愛宴' },     // 可指定的項目
 *     config,                                    // 目前設定（可為空）
 *     onSave: async cfg => { ...存進資料庫... }   // cfg 的 start/end 是 Date|null，存檔前自己轉 Timestamp
 *   });
 *   CLCAssign.itemsFor(config, email)   // → 這個人「現在」能改的項目（時間外＝[]）
 *   CLCAssign.inWindow(config)          // → 現在是否在可編輯時間內
 *
 * Firestore 規則範本：
 *   function assignCan(key) {
 *     let p = /databases/$(database)/documents/system_config/xxx_editing;
 *     return signedIn() && exists(p) && assignOk(get(p).data, key);
 *   }
 *   function assignOk(c, key) {
 *     return key in c.get('access', {}).get(myEmail(), [])
 *       && (c.get('start', null) == null || request.time >= c.start)
 *       && (c.get('end', null) == null || request.time <= c.end);
 *   }
 */
(function (root) {
  'use strict';
  function ms(t) {
    if (!t) return null;
    if (typeof t.toMillis === 'function') return t.toMillis();
    if (t instanceof Date) return t.getTime();
    return typeof t === 'number' ? t : null;
  }
  function inWindow(c, now) {
    now = now || Date.now();
    var a = ms(c && c.start), b = ms(c && c.end);
    return (a == null || now >= a) && (b == null || now <= b);
  }
  function itemsFor(c, email, now) {
    var e = String(email || '').trim().toLowerCase();
    if (!e || !c || !inWindow(c, now)) return [];
    var l = (c.leaders || []).find(function (x) { return String(x.email || '').toLowerCase() === e; });
    return l && Array.isArray(l.items) ? l.items.slice() : [];
  }
  function toConfig(leaders, start, end) {
    var access = {};
    leaders.forEach(function (l) { access[l.email] = l.items.slice(); });
    return { leaders: leaders, access: access, start: start || null, end: end || null };
  }

  var CSS = '.ca-dlg{border:1px solid var(--ca-border,#C5DEC8);border-radius:14px;padding:16px;width:min(560px,94vw);color:var(--ca-text,#1E3323);background:var(--ca-bg,#fff);font-family:Arial,"Microsoft JhengHei",sans-serif}' +
    '.ca-dlg::backdrop{background:rgba(0,0,0,.35)}.ca-dlg h2{font-size:18px;font-weight:900;margin:0 0 4px}' +
    '.ca-note,.ca-hint{font-size:12px;color:var(--ca-muted,#5B7A60);margin:0 0 10px}.ca-row{display:flex;flex-wrap:wrap;gap:6px;align-items:center;font-size:14px;margin-bottom:10px}' +
    '.ca-dlg input[type=text],.ca-dlg input[type=email],.ca-dlg input[type=datetime-local]{border:1px solid var(--ca-border,#C5DEC8);border-radius:6px;padding:4px 6px;font-size:14px;background:transparent;color:inherit}' +
    '.ca-list{display:flex;flex-direction:column;gap:8px;max-height:50vh;overflow-y:auto}.ca-item{border:1px solid var(--ca-border,#C5DEC8);border-radius:10px;padding:8px}' +
    '.ca-top{display:flex;gap:6px;margin-bottom:6px}.ca-top [data-f=name]{width:96px}.ca-top [data-f=email]{flex:1;min-width:0}' +
    '.ca-checks{display:flex;flex-wrap:wrap;gap:4px 12px;font-size:14px}.ca-checks label{display:inline-flex;align-items:center;gap:4px}' +
    '.ca-btn{border:1px solid var(--ca-border,#C5DEC8);border-radius:8px;padding:6px 12px;background:transparent;color:inherit;cursor:pointer;font-size:14px}' +
    '.ca-btn.pri{background:var(--ca-accent,#3D7A47);border-color:var(--ca-accent,#3D7A47);color:#fff;font-weight:700}.ca-btn.link{border:0;color:var(--ca-accent,#3D7A47);font-weight:700;padding:4px}' +
    '.ca-del{border:0;background:none;color:#C53030;font-weight:700;cursor:pointer;padding:0 8px}.ca-foot{display:flex;justify-content:flex-end;gap:8px;margin-top:12px}.ca-err{color:#C53030;font-size:13px;margin-right:auto;align-self:center}';

  function el(tag, cls, html) { var e = document.createElement(tag); if (cls) e.className = cls; if (html != null) e.innerHTML = html; return e; }
  function localVal(t) {
    var v = ms(t); if (v == null) return '';
    var d = new Date(v), p = function (n) { return String(n).padStart(2, '0'); };
    return d.getFullYear() + '-' + p(d.getMonth() + 1) + '-' + p(d.getDate()) + 'T' + p(d.getHours()) + ':' + p(d.getMinutes());
  }

  function open(o) {
    if (!document.getElementById('ca-style')) { var st = el('style'); st.id = 'ca-style'; st.textContent = CSS; document.head.appendChild(st); }
    var c = o.config || {}, items = o.items || {};
    var dlg = el('dialog', 'ca-dlg');
    dlg.innerHTML = '<h2></h2><p class="ca-note"></p>' +
      '<div class="ca-row"><b>可編輯時間</b><input type="datetime-local" data-f="start">～<input type="datetime-local" data-f="end"><span class="ca-hint" style="width:100%;margin:0">留空＝不限制</span></div>' +
      '<div class="ca-row" style="justify-content:space-between;margin-bottom:6px"><b>負責人</b><button type="button" class="ca-btn link" data-a="add">＋ 新增負責人</button></div>' +
      '<div class="ca-list"></div>' +
      '<div class="ca-foot"><span class="ca-err"></span><button type="button" class="ca-btn" data-a="cancel">取消</button><button type="button" class="ca-btn pri" data-a="save">儲存</button></div>';
    dlg.querySelector('h2').textContent = o.title || '指定負責人';
    dlg.querySelector('.ca-note').textContent = o.note || 'Admin、Superuser 隨時可改。負責人只在可編輯時間內、只能改勾選的項目。';
    dlg.querySelector('[data-f=start]').value = localVal(c.start);
    dlg.querySelector('[data-f=end]').value = localVal(c.end);
    var list = dlg.querySelector('.ca-list'), err = dlg.querySelector('.ca-err');

    function addRow(l) {
      l = l || {};
      var row = el('div', 'ca-item');
      row.innerHTML = '<div class="ca-top"><input type="text" data-f="name" placeholder="姓名"><input type="email" data-f="email" placeholder="Gmail"><button type="button" class="ca-del" title="刪除">✕</button></div><div class="ca-checks"></div>';
      row.querySelector('[data-f=name]').value = l.name || '';
      row.querySelector('[data-f=email]').value = l.email || '';
      var box = row.querySelector('.ca-checks');
      Object.keys(items).forEach(function (k) {
        var lab = el('label'), cb = el('input'); cb.type = 'checkbox'; cb.value = k;
        cb.checked = (l.items || []).indexOf(k) >= 0;
        lab.appendChild(cb); lab.appendChild(document.createTextNode(items[k])); box.appendChild(lab);
      });
      row.querySelector('.ca-del').onclick = function () { if (confirm('刪除這位負責人？')) row.remove(); };
      list.appendChild(row);
      return row;
    }
    (c.leaders || []).forEach(addRow);

    dlg.addEventListener('click', async function (e) {
      var a = e.target.getAttribute && e.target.getAttribute('data-a');
      if (a === 'add') addRow().querySelector('[data-f=name]').focus();
      if (a === 'cancel') dlg.close();
      if (a !== 'save') return;
      var leaders = [].map.call(list.children, function (row) {
        return {
          name: row.querySelector('[data-f=name]').value.trim(),
          email: row.querySelector('[data-f=email]').value.trim().toLowerCase(),
          items: [].map.call(row.querySelectorAll('input[type=checkbox]:checked'), function (x) { return x.value; })
        };
      }).filter(function (l) { return l.email; });
      var bad = leaders.find(function (l) { return !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(l.email); });
      if (bad) { err.textContent = 'Email 格式不對：' + bad.email; return; }
      var sv = dlg.querySelector('[data-f=start]').value, ev = dlg.querySelector('[data-f=end]').value;
      var start = sv ? new Date(sv) : null, end = ev ? new Date(ev) : null;
      if (start && end && start > end) { err.textContent = '結束時間要晚於開始時間'; return; }
      e.target.disabled = true; err.textContent = '';
      try { await o.onSave(toConfig(leaders, start, end)); dlg.close(); }
      catch (x) { console.warn(x); err.textContent = '無法儲存，請再試一次'; }
      finally { e.target.disabled = false; }
    });
    dlg.addEventListener('close', function () { dlg.remove(); });
    document.body.appendChild(dlg);
    dlg.showModal();
    return dlg;
  }

  root.CLCAssign = { version: 1, open: open, itemsFor: itemsFor, inWindow: inWindow, toConfig: toConfig };
})(typeof window !== 'undefined' ? window : this);
