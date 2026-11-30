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
 *   選用 actions: [{ label: '📥 匯入', onClick: close => {...} }]  // 主畫面「其他」區的按鈕；open() 回傳 { close, el }
 *   外觀：共用後台 admin.v1.css（lfa-*，DX 顏色），電腦右側滑出、手機全螢幕；Enter＝完成／儲存，Esc＝返回／關閉。
 *
 * 新版（2026-11-30，App 設定統一格式）：當成全螢幕設定頁（LF shared/admin/app-settings.v1.js）的一個分類
 *   CLCSettings.open({ title: 'Serve 設定', categories: [ CLCAssign.category({
 *     items, note, load: () => config,          // load 可回傳 Promise
 *     onSave: async cfg => {...}                // 每次按「儲存」（時間、單一負責人、刪除）都會呼叫，cfg 是完整設定
 *   }), ... ] });
 *   主畫面＝可編輯時間＋負責人清單；點一位 → 滑出面板編輯（電腦右側、手機全螢幕），「儲存」立刻寫入；刪除有確認。
 *   open() 舊視窗保留給還沒改的 App。
 * 每季自動時間（選用，category 傳 auto: { from: 16, to: 20 }）：每季第 2 個月 from 日 ～ 第 3 個月 to 日（台灣時間）。
 *   設定多存 mode: 'auto'|'custom'、autoFrom、autoTo；沒有 mode、start/end 都空、有 autoFrom ＝ 自動。規則範本見 SR firestore.rules rosterTimeOk。
 *   CLCAssign.quarterWindow(now, from, to) → { start: Date, end: Date }（現在這季的；已過就給下一季）
 *   CLCAssign.itemsFor(config, email)   // → 這個人「現在」能改的項目（時間外＝[]）
 *   CLCAssign.inWindow(config)          // → 現在是否在可編輯時間內（alwaysOpen: true ＝ 一直開放，不管時間）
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
  function isAuto(c) { return !!c && (c.mode === 'auto' || (!c.mode && ms(c.start) == null && ms(c.end) == null && c.autoFrom != null)); }
  function quarterWindow(now, from, to) {
    var d = new Date(now || Date.now()), y = d.getFullYear(), q = Math.floor(d.getMonth() / 3) * 3;
    var w = function (y, q) { return { start: new Date(y, q + 1, from || 16), end: new Date(y, q + 2, to || 20, 23, 59, 59) }; };
    var x = w(y, q);
    return d > x.end ? w(q === 9 ? y + 1 : y, (q + 3) % 12) : x;
  }
  function inWindow(c, now) {
    now = now || Date.now();
    if (c && c.alwaysOpen === true) return true;
    if (isAuto(c)) { var qw = quarterWindow(now, c.autoFrom, c.autoTo); return now >= qw.start.getTime() && now <= qw.end.getTime(); }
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

  // 外觀用共用後台 admin.v1.css 的 lfa-*（借 DX 顏色）。這裡只補一點版面。
  var CSS_URL = 'https://clc-dx04.pages.dev/lf/shared/admin/admin.v1.css?v=8';
  var CSS = '.ca-root,.ca-root button,.ca-root input{font-family:var(--lfa-font)}.ca-root{color:var(--lfa-text)}' +
    '.ca-root .lfa-backdrop{z-index:1000}.ca-root .lfa-drawer{width:520px;z-index:1001}.ca-root .lfa-modal{z-index:1002}.ca-sec{font-size:13px;font-weight:700;color:var(--lfa-muted);margin:0 0 -8px}' +
    '.ca-root .lfa-card{margin:0}.ca-root .lfa-item .ca-chev{font-size:18px;color:var(--lfa-muted)}' +
    '.ca-time{display:flex;gap:8px;align-items:center}.ca-time .lfa-input{flex:1;min-width:0}' +
    '.ca-add{border:0;background:none;color:var(--lfa-primary);font-weight:700;font-size:14px;cursor:pointer;padding:4px 0;align-self:flex-start}' +
    '.ca-backbtn{border:0;background:none;color:var(--lfa-primary);font-size:15px;font-weight:600;cursor:pointer;padding:4px 0}' +
    '.ca-err{color:var(--lfa-danger);font-size:13px}.ca-acts{display:flex;flex-wrap:wrap;gap:8px}' +
    '@media (max-width:767px){.ca-root .lfa-drawer{width:100vw}.ca-time{flex-direction:column;align-items:stretch}}';

  function el(tag, cls, html) { var e = document.createElement(tag); if (cls) e.className = cls; if (html != null) e.innerHTML = html; return e; }
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); }
  function localVal(t) {
    var v = ms(t); if (v == null) return '';
    var d = new Date(v), p = function (n) { return String(n).padStart(2, '0'); };
    return d.getFullYear() + '-' + p(d.getMonth() + 1) + '-' + p(d.getDate()) + 'T' + p(d.getHours()) + ':' + p(d.getMinutes());
  }
  function ensureCss() {
    if (!document.querySelector('link[href*="shared/admin/admin.v1.css"]')) {
      var l = el('link'); l.rel = 'stylesheet'; l.href = CSS_URL; document.head.appendChild(l);
    }
    if (!document.getElementById('ca-style')) { var st = el('style'); st.id = 'ca-style'; st.textContent = CSS; document.head.appendChild(st); }
  }
  var EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

  // o.actions（選用）：[{ label:'📥 匯入', onClick: close => {...} }] 放在主畫面「其他」區
  function open(o) {
    ensureCss();
    var c = o.config || {}, items = o.items || {};
    var leaders = (c.leaders || []).map(function (l) { return { name: l.name || '', email: l.email || '', items: (l.items || []).slice() }; });
    var startV = localVal(c.start), endV = localVal(c.end), dirty = false, modal = null, editing = null; // null＝主畫面，-1＝新增，0..＝編輯第幾位

    var root = el('div', 'ca-root lfa-vars'); root.setAttribute('data-brand', 'DX');
    root.innerHTML = '<div class="lfa-backdrop"></div><div class="lfa-drawer" role="dialog" aria-modal="true">' +
      '<div class="lfa-drawer-head"></div><div class="lfa-drawer-body"></div><div class="lfa-drawer-foot"></div></div>';
    var bd = root.querySelector('.lfa-backdrop'), dr = root.querySelector('.lfa-drawer');
    var head = dr.querySelector('.lfa-drawer-head'), body = dr.querySelector('.lfa-drawer-body'), foot = dr.querySelector('.lfa-drawer-foot');

    function confirmBox(title, msg, okText, danger) {
      return new Promise(function (res) {
        if (modal) modal.remove();
        modal = el('div', 'lfa-modal');
        modal.innerHTML = '<div class="lfa-modal-box"><div class="lfa-modal-title">' + esc(title) + '</div><div class="lfa-modal-msg">' + esc(msg) + '</div>' +
          '<div class="lfa-modal-actions"><button type="button" class="lfa-btn lfa-btn-secondary" data-m="0">取消</button>' +
          '<button type="button" class="lfa-btn ' + (danger ? 'lfa-btn-danger' : 'lfa-btn-primary') + '" data-m="1">' + esc(okText) + '</button></div></div>';
        var m = modal;
        m.done = function (v) { if (modal === m) modal = null; m.remove(); res(v); };
        m.addEventListener('click', function (e) { var v = e.target.getAttribute('data-m'); if (e.target === m) m.done(false); else if (v != null) m.done(v === '1'); });
        root.appendChild(m); m.querySelector('[data-m="1"]').focus();
      });
    }
    function close() { bd.classList.remove('lfa-open'); dr.classList.remove('lfa-open'); document.removeEventListener('keydown', onKey, true); setTimeout(function () { root.remove(); }, 300); }
    async function tryClose() { if (!dirty || await confirmBox('放棄變更？', '還沒儲存的修改會不見。', '放棄', true)) close(); }

    function labelsOf(l) { return l.items.map(function (k) { return items[k] || k; }).join('、') || '（還沒勾選項目）'; }

    function renderMain() {
      editing = null;
      head.innerHTML = '<div class="lfa-drawer-title"></div><button type="button" class="lfa-x" data-a="x" aria-label="關閉">×</button>';
      head.firstChild.textContent = o.title || '指定負責人';
      var rows = leaders.length ? leaders.map(function (l, i) {
        return '<div class="lfa-item" data-i="' + i + '"><div class="lfa-item-info"><div class="lfa-item-title">' + esc(l.name || l.email) + '</div>' +
          '<div class="lfa-item-sub">' + esc(l.email) + '　' + esc(labelsOf(l)) + '</div></div><div class="lfa-item-right"><span class="ca-chev">›</span></div></div>';
      }).join('') : '<div class="lfa-empty-row">還沒有負責人</div>';
      body.innerHTML = '<div class="lfa-hint"></div>' +
        '<div class="ca-sec">可編輯時間</div><div class="lfa-card" style="padding:14px 18px"><div class="ca-time">' +
        '<input type="datetime-local" class="lfa-input" data-f="start"><span>～</span><input type="datetime-local" class="lfa-input" data-f="end"></div>' +
        '<div class="lfa-hint" style="margin-top:6px">留空＝不限制</div></div>' +
        '<div class="ca-sec">負責人</div><button type="button" class="ca-add" data-a="add">＋ 新增負責人</button><div class="lfa-card">' + rows + '</div>' +
        (o.actions && o.actions.length ? '<div class="ca-sec">其他</div><div class="ca-acts"></div>' : '');
      body.firstChild.textContent = o.note || 'Admin、Superuser 隨時可改。負責人只在可編輯時間內、只能改勾選的項目。';
      body.querySelector('[data-f=start]').value = startV;
      body.querySelector('[data-f=end]').value = endV;
      var acts = body.querySelector('.ca-acts');
      (o.actions || []).forEach(function (a) {
        var b = el('button', 'lfa-btn lfa-btn-secondary'); b.type = 'button'; b.textContent = a.label;
        b.onclick = function () { a.onClick(close); }; acts.appendChild(b);
      });
      foot.innerHTML = '<span class="ca-err"></span><div class="lfa-foot-right"><button type="button" class="lfa-btn lfa-btn-secondary" data-a="x">取消</button>' +
        '<button type="button" class="lfa-btn lfa-btn-primary" data-a="save">儲存</button></div>';
      body.scrollTop = 0;
    }

    function renderEdit(i) {
      editing = i;
      var l = i >= 0 ? leaders[i] : { name: '', email: '', items: [] };
      head.innerHTML = '<button type="button" class="ca-backbtn" data-a="back">‹ 返回</button><div class="lfa-drawer-title"></div><span style="width:52px"></span>';
      head.children[1].textContent = i >= 0 ? '編輯負責人' : '新增負責人';
      body.innerHTML = '<div class="lfa-field"><label class="lfa-field-label">姓名</label><input type="text" class="lfa-input" data-f="name"></div>' +
        '<div class="lfa-field"><label class="lfa-field-label">Gmail</label><input type="email" class="lfa-input" data-f="email" autocapitalize="off"></div>' +
        '<div class="lfa-field"><label class="lfa-field-label">可以改的項目</label><div class="lfa-checks">' +
        Object.keys(items).map(function (k) { return '<label class="lfa-check"><input type="checkbox" value="' + esc(k) + '"' + (l.items.indexOf(k) >= 0 ? ' checked' : '') + '>' + esc(items[k]) + '</label>'; }).join('') +
        '</div></div>';
      body.querySelector('[data-f=name]').value = l.name;
      body.querySelector('[data-f=email]').value = l.email;
      foot.innerHTML = (i >= 0 ? '<div class="lfa-foot-left"><button type="button" class="lfa-btn lfa-btn-danger" data-a="del">刪除</button></div>' : '') +
        '<span class="ca-err"></span><div class="lfa-foot-right"><button type="button" class="lfa-btn lfa-btn-secondary" data-a="back">取消</button>' +
        '<button type="button" class="lfa-btn lfa-btn-primary" data-a="done">完成</button></div>';
      body.scrollTop = 0;
      setTimeout(function () { body.querySelector('[data-f=name]').focus(); }, 30);
    }

    function err(t) { var e = foot.querySelector('.ca-err'); if (e) e.textContent = t; }

    function done() {
      var l = {
        name: body.querySelector('[data-f=name]').value.trim(),
        email: body.querySelector('[data-f=email]').value.trim().toLowerCase(),
        items: [].map.call(body.querySelectorAll('input[type=checkbox]:checked'), function (x) { return x.value; })
      };
      if (!EMAIL.test(l.email)) return err('Email 格式不對');
      if (leaders.some(function (x, k) { return k !== editing && x.email === l.email; })) return err('這個 Email 已經在名單裡');
      if (editing >= 0) leaders[editing] = l; else leaders.push(l);
      dirty = true; renderMain();
    }

    async function save(btn) {
      var start = startV ? new Date(startV) : null, end = endV ? new Date(endV) : null;
      if (start && end && start > end) return err('結束時間要晚於開始時間');
      btn.disabled = true; err('');
      try { await o.onSave(toConfig(leaders, start, end)); dirty = false; close(); }
      catch (x) { console.warn(x); err('無法儲存，請再試一次'); }
      finally { btn.disabled = false; }
    }

    dr.addEventListener('input', function (e) {
      var f = e.target.getAttribute('data-f');
      if (f === 'start') startV = e.target.value; else if (f === 'end') endV = e.target.value;
      dirty = true;
    });
    dr.addEventListener('click', async function (e) {
      var t = e.target.closest('[data-a],.lfa-item[data-i]'); if (!t) return;
      var a = t.getAttribute('data-a');
      if (!a) return renderEdit(+t.getAttribute('data-i'));
      if (a === 'x') tryClose();
      else if (a === 'add') renderEdit(-1);
      else if (a === 'back') renderMain();
      else if (a === 'done') done();
      else if (a === 'save') save(t);
      else if (a === 'del' && await confirmBox('刪除負責人？', (leaders[editing].name || leaders[editing].email) + '（按「儲存」後才會生效）', '刪除', true)) {
        leaders.splice(editing, 1); dirty = true; renderMain();
      }
    });
    bd.addEventListener('click', tryClose);

    function onKey(e) {
      if (e.key === 'Escape') {
        e.preventDefault(); e.stopPropagation();
        if (modal) modal.done(false); else if (editing !== null) renderMain(); else tryClose();
      } else if (e.key === 'Enter' && !e.isComposing && e.keyCode !== 229) {
        if (modal) { e.preventDefault(); return modal.done(true); }
        var t = e.target;
        if (!t || t.tagName !== 'INPUT' || t.type === 'checkbox' || !dr.contains(t)) return;
        e.preventDefault();
        if (editing !== null) done(); else { var b = foot.querySelector('[data-a=save]'); if (b) save(b); }
      }
    }
    document.addEventListener('keydown', onKey, true);

    renderMain();
    document.body.appendChild(root);
    requestAnimationFrame(function () { bd.classList.add('lfa-open'); dr.classList.add('lfa-open'); });
    return { close: close, el: root };
  }

  // 季的開放時間：前一季第 2 個月 16 日 00:00 ～ 第 3 個月 20 日 23:59:59（瀏覽器時間＝台灣）
  function windowFor(qk) {
    var y = +qk.slice(0, 4), n = +qk.slice(6), py = n === 1 ? y - 1 : y, pm = n === 1 ? 9 : (n - 2) * 3;
    return { start: new Date(py, pm + 1, 16), end: new Date(py, pm + 2, 20, 23, 59, 59) };
  }
  // 現在有效的設定：自訂（有 quarter、還沒過 end）或預設（下一季）
  function effective(c, now) {
    now = now || Date.now();
    var e = ms(c && c.end);
    if (c && c.quarter && e != null && now <= e) return { quarter: c.quarter, start: new Date(ms(c.start) || 0), end: new Date(e), custom: true };
    var w = quarterWindow(now, 16, 20), y = w.start.getFullYear(), n = Math.floor(w.start.getMonth() / 3) + 2;
    var qk = n > 4 ? (y + 1) + '-Q1' : y + '-Q' + n;
    return { quarter: qk, start: w.start, end: w.end, custom: false };
  }
  // 這個人「現在」在這一季能改的欄位
  function itemsForQuarter(c, email, qk, now) {
    now = now || Date.now();
    var f = effective(c, now), e = String(email || '').trim().toLowerCase();
    if (!e || f.quarter !== qk || now < f.start.getTime() || now > f.end.getTime()) return [];
    var l = ((c && c.leaders) || []).find(function (x) { return String(x.email || '').toLowerCase() === e; });
    return l && Array.isArray(l.items) ? l.items.slice() : [];
  }
  // 貼上名單：「欄位 姓名 email」，欄位用 items 的中文名或 aliases（例：{ PPT: ['slides'] }）
  function parseList(text, items, aliases) {
    var al = {}; Object.keys(items || {}).forEach(function (k) { al[items[k]] = [k]; });
    Object.keys(aliases || {}).forEach(function (k) { al[k] = aliases[k]; });
    var out = [], last = 0, re = /[\w.+-]+@[\w-]+(\.[\w-]+)+/g, m;
    text = String(text);
    while ((m = re.exec(text))) {
      var its = [], name = [];
      text.slice(last, m.index).split(/[\s、,，\/]+/).filter(Boolean).forEach(function (t) {
        var c = al[t] || al[t.toUpperCase()];
        if (c) c.forEach(function (x) { if (its.indexOf(x) < 0) its.push(x); }); else name.push(t);
      });
      last = m.index + m[0].length;
      out.push({ name: name.join(' '), email: m[0].toLowerCase(), items: its });
    }
    return out;
  }
  // ---------- 設定頁分類 ----------
  function category(o) {
    var items = o.items || {};
    return {
      id: o.id || 'perm', icon: o.icon || '🔐', title: o.title || '權限', desc: o.desc || '',
      type: 'custom',
      load: function () { return o.load ? o.load() : o.config; },
      beforeLeave: function () { return this._leave ? this._leave() : true; },
      render: function (box, ui, c) {
        var cat = this;
        c = c || {};
        var leaders = (c.leaders || []).map(function (l) { return { name: l.name || '', email: l.email || '', items: (l.items || []).slice() }; });
        // 可編輯時間＝排哪一季＋開放日期（整天）。沒自訂或自訂已過期 → 預設：下一季，這季第 2 個月 16 日～第 3 個月 20 日
        var eff = effective(c), qKey = eff.quarter, start = eff.start.getTime(), end = eff.end.getTime(), custom = eff.custom;
        var labelsOf = function (l) { return l.items.map(function (k) { return items[k] || k; }).join('、') || '（還沒勾選項目）'; };
        var cfg = function () {
          var x = toConfig(leaders, custom ? new Date(start) : null, custom ? new Date(end) : null);
          if (custom) x.quarter = qKey;
          return x;
        };
        async function write(msg) {
          try { await o.onSave(cfg()); ui.toast(msg || '已儲存'); return true; }
          catch (x) { console.warn(x); ui.toast(x && x.code === 'permission-denied' ? '權限不足' : '無法儲存，請再試一次', true); return false; }
        }
        var WK = '日一二三四五六';
        var opts = function (a, b, v) { var h = ''; for (var i = a; i <= b; i++) h += '<option value="' + i + '"' + (i === v ? ' selected' : '') + '>' + i + '</option>'; return h; };
        var sel = function (k, h, suf) { return '<select class="lfa-input" data-q="' + k + '" style="width:auto">' + h + '</select>' + (suf ? '<span>' + suf + '</span>' : ''); };
        var md = function (k, t) {
          var d = new Date(t);
          return '<span style="display:inline-flex;align-items:center;gap:4px">' + sel(k + 'm', opts(1, 12, d.getMonth() + 1), '月') + sel(k + 'd', opts(1, 31, d.getDate()), '日') +
            '<span class="lfa-hint">（週' + WK[d.getDay()] + '）</span></span>';
        };
        function draw() {
          var qy = +qKey.slice(0, 4), qn = +qKey.slice(6), y0 = new Date().getFullYear();
          box.innerHTML =
            '<div class="lfa-card"><div class="lfa-card-head"><div class="lfa-card-title">可編輯時間</div><div class="lfa-card-sub"></div></div>' +
            '<div class="lfa-row"><div class="lfa-row-info"><div class="lfa-label">排哪一季</div></div><div class="lfa-ctrl" style="flex-wrap:wrap">' +
              sel('y', opts(Math.min(y0, qy), Math.max(y0 + 1, qy), qy), '年') + sel('q', [1, 2, 3, 4].map(function (n) { return '<option value="' + n + '"' + (n === qn ? ' selected' : '') + '>Q' + n + '</option>'; }).join('')) + '</div></div>' +
            '<div class="lfa-row"><div class="lfa-row-info"><div class="lfa-label">開放日期</div><div class="lfa-hint">' +
              (custom ? '已自訂（過了結束日就回到預設）。<button type="button" class="lfa-btn lfa-btn-sm" data-a="qreset">回到預設</button>' : '預設：這季第 2 個月 16 日 ～ 第 3 個月 20 日，排下一季。') +
            '</div></div><div class="lfa-ctrl" style="flex-wrap:wrap;gap:6px">' + md('s', start) + '<span>～</span>' + md('e', end) + '</div></div></div>' +
            '<div class="lfa-card"><div class="lfa-card-head" style="display:flex;align-items:center;justify-content:space-between;gap:10px"><div class="lfa-card-title">負責人</div>' +
            '<div style="display:flex;gap:6px"><button type="button" class="lfa-btn lfa-btn-sm" data-a="paste">📋 貼上名單</button><button type="button" class="lfa-btn lfa-btn-primary lfa-btn-sm" data-a="add">＋ 新增負責人</button></div></div>' +
            (leaders.length ? leaders.map(function (l, i) {
              return '<div class="lfa-item" data-i="' + i + '" tabindex="0" style="cursor:pointer"><div class="lfa-item-info"><div class="lfa-item-title">' + esc(l.name || l.email) + '</div>' +
                '<div class="lfa-item-sub">' + esc(l.email) + '　' + esc(labelsOf(l)) + '</div></div><div class="lfa-item-right"><span class="lfa-chev" style="display:inline-block">›</span></div></div>';
            }).join('') : '<div class="lfa-empty-row">還沒有負責人</div>') + '</div>';
          box.querySelector('.lfa-card-sub').textContent = o.note || 'Admin、Superuser 隨時可改。負責人只在可編輯時間內、只能改勾選的項目。';
          cat._leave = null;
          var q = function (k) { return +box.querySelector('[data-q=' + k + ']').value; };
          box.querySelectorAll('[data-q]').forEach(function (s) {
            s.onchange = async function () {
              var k = s.getAttribute('data-q'), old = [qKey, start, end, custom];
              if (k === 'y' || k === 'q') {
                qKey = q('y') + '-Q' + q('q'); var w = windowFor(qKey); start = w.start.getTime(); end = w.end.getTime();
              } else {
                var qe = q('q') * 3, yy = function (m) { return m > qe ? q('y') - 1 : q('y'); };
                var day = function (y, m, d) { return Math.min(d, new Date(y, m, 0).getDate()); };
                var sm = q('sm'), em = q('em');
                start = new Date(yy(sm), sm - 1, day(yy(sm), sm, q('sd'))).getTime();
                end = new Date(yy(em), em - 1, day(yy(em), em, q('ed')), 23, 59, 59).getTime();
                if (start > end) { ui.toast('結束日要在開始日之後', true); qKey = old[0]; start = old[1]; end = old[2]; return draw(); }
              }
              custom = true;
              if (!(await write())) { qKey = old[0]; start = old[1]; end = old[2]; custom = old[3]; }
              draw();
            };
          });
          var rs = box.querySelector('[data-a=qreset]');
          if (rs) rs.onclick = async function () {
            var old = [qKey, start, end]; custom = false; var d = effective({});
            qKey = d.quarter; start = d.start.getTime(); end = d.end.getTime();
            if (!(await write('已回到預設'))) { custom = true; qKey = old[0]; start = old[1]; end = old[2]; }
            draw();
          };
          box.querySelector('[data-a=paste]').onclick = async function () {
            var list = parseList(prompt('貼上名單：每人「欄位 姓名 Gmail」，欄位可用、分隔') || '', items, o.aliases);
            if (!list.length) return;
            var bad = list.filter(function (l) { return !l.items.length || !l.name; });
            if (bad.length) return ui.toast('看不懂：' + bad.map(function (l) { return l.email; }).join('、'), true);
            var add = 0;
            list.forEach(function (l) {
              var ex = leaders.find(function (x) { return x.email.toLowerCase() === l.email; });
              if (ex) l.items.forEach(function (k) { if (ex.items.indexOf(k) < 0) ex.items.push(k); });
              else { leaders.push(l); add++; }
            });
            if (await write('已加入 ' + add + ' 位，更新 ' + (list.length - add) + ' 位')) draw();
          };
          box.querySelector('[data-a=add]').onclick = function () { edit(-1); };
          box.querySelectorAll('.lfa-item[data-i]').forEach(function (r) {
            r.onclick = function () { edit(+r.getAttribute('data-i')); };
            r.onkeydown = function (e) { if (e.key === 'Enter') r.click(); };
          });
        }
        function edit(i) {
          var l = i >= 0 ? leaders[i] : { name: '', email: '', items: [] };
          var dr = ui.openDrawer(i >= 0 ? '編輯負責人' : '新增負責人',
            '<div class="lfa-field"><label class="lfa-field-label">姓名</label><input type="text" class="lfa-input" data-f="name"></div>' +
            '<div class="lfa-field"><label class="lfa-field-label">Gmail</label><input type="email" class="lfa-input" data-f="email" autocapitalize="off"></div>' +
            '<div class="lfa-field"><label class="lfa-field-label">可以改的項目</label><div class="lfa-checks">' +
            Object.keys(items).map(function (k) { return '<label class="lfa-check"><input type="checkbox" value="' + esc(k) + '"' + (l.items.indexOf(k) >= 0 ? ' checked' : '') + '>' + esc(items[k]) + '</label>'; }).join('') +
            '</div></div>',
            (i >= 0 ? '<div class="lfa-foot-left"><button type="button" class="lfa-btn lfa-btn-danger" data-act="del">刪除</button></div>' : '') +
            '<div class="lfa-foot-right"><button type="button" class="lfa-btn lfa-btn-secondary" data-act="cancel">取消</button>' +
            '<button type="button" class="lfa-btn lfa-btn-primary" data-act="save">儲存</button></div>');
          var q = function (s) { return dr.querySelector(s); };
          q('[data-f=name]').value = l.name; q('[data-f=email]').value = l.email;
          setTimeout(function () { q('[data-f=name]').focus(); }, 30);
          q('[data-act=cancel]').onclick = ui.closeDrawer;
          q('[data-act=save]').onclick = async function () {
            var n = {
              name: q('[data-f=name]').value.trim(),
              email: q('[data-f=email]').value.trim().toLowerCase(),
              items: [].map.call(dr.querySelectorAll('.lfa-drawer-body input[type=checkbox]:checked'), function (x) { return x.value; })
            };
            if (!EMAIL.test(n.email)) return ui.toast('Email 格式不對', true);
            if (leaders.some(function (x, k) { return k !== i && x.email === n.email; })) return ui.toast('這個 Email 已經在名單裡', true);
            var old = leaders.slice();
            if (i >= 0) leaders[i] = n; else leaders.push(n);
            this.disabled = true;
            if (await write(i >= 0 ? '已儲存' : '已新增')) { ui.closeDrawer(); draw(); } else { leaders = old; this.disabled = false; }
          };
          var d = q('[data-act=del]');
          if (d) d.onclick = function () {
            ui.confirm({ title: '刪除負責人？', message: '確定要刪除「' + (l.name || l.email) + '」嗎？', ok: '刪除', onOk: async function () {
              var old = leaders.slice(); leaders.splice(i, 1);
              if (await write('已刪除')) { ui.closeDrawer(); draw(); } else leaders = old;
            } });
          };
        }
        draw();
      }
    };
  }

  root.CLCAssign = { version: 1, open: open, category: category, quarterWindow: quarterWindow, isAuto: isAuto, itemsFor: itemsFor, inWindow: inWindow, toConfig: toConfig,
    windowFor: windowFor, effective: effective, itemsForQuarter: itemsForQuarter, parseList: parseList };
})(typeof window !== 'undefined' ? window : this);
