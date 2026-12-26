/* LF 共用後台 v1（只管畫面，不碰資料庫）
 * 網址：https://clc-dx04.pages.dev/lf/shared/admin/admin.v1.js（＋ admin.v1.css）
 * 用法：const ui = LFAdmin.mount(document.getElementById('app'), {
 *   brand: 'LF' | 'DX', title: '全站設定', backHref: './', themeKey: 'linfamily_theme'（深淺模式存哪個 localStorage key）,
 *   categories: [ { id, icon, title, desc, badge, type: 'users' | 'form' | 'list', comingSoon, ...見下方 } ]
 * });
 * 其他選項：underHeader: true（上面有站台 Header）、themeToggle: false（不顯示深淺切換）。
 * App 設定頁用（app-settings.v1.js）：onBack()（第一層按「‹ 返回」改呼叫這個，不換頁）、noHash: true（不讀寫網址 #分類）。
 * type 'custom'：render(el, ui) 自己畫右邊內容（el＝標題下方的區塊；ui.openDrawer(title, bodyHtml, footHtml)→drawer 元素、ui.closeDrawer、ui.confirm、ui.toast），load() 可省略、回傳值給 render 第三個參數。
 * users 另可加 extraChecks:[{key,label,hint,options:[{value,label}] 或 function,showIf(role),empty}]，extraSwitches 也可加 showIf(role)。
 * ui.setAccess(true, '', { readOnly: true }) ＝唯讀（Viewer）。
 * ui.setBadge(分類id, '3') 改左側分類的小標籤（空字串＝拿掉），例如待審核數量。
 * ui.setAccent('#4E8B7E') 換主色（不給值＝用 CSS 預設）。ui.setAccess(true) 顯示內容；ui.setAccess(false, '只有 Superuser 可以使用') 顯示提示。
 *
 * type 'users'：roles:[{value,label}], superusers:[email], extraSwitches:[{key,label,hint}],
 *   load()→[{email,name,role,active,...}], add({email,name,role,active,...}), update(email, patch), remove(email), forceLogout(email)
 * type 'form'：sections:[{title, subtitle, note, fields:[{key,label,hint,type:'select'|'switch'|'text'|'pin', options:[{value,label}], def, maxlength}]}],
 *   load()→{...}, save(patch)
 * type 'list'：itemName, schema:[{key,label,type:'text'|'url'|'date'|'number'|'select'|'switch'|'textarea'|'image', required, options, placeholder}],
 *   load()→[{id,...}], save(item)（沒有 id＝新增）, remove(id), reorder(ids)（可省略）, rowTitle(item), rowSub(item), rowBadge(item), toggleKey, searchKeys:[key]
 * 每個函式可以回傳 Promise；丟出 Error 時畫面會顯示錯誤訊息。
 */
(function () {
  'use strict';
  var esc = function (v) { return String(v == null ? '' : v).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); };
  var mq = window.matchMedia('(max-width: 767px)');
  var errMsg = function (e) { return e && e.code === 'permission-denied' ? '權限不足' : (e && e.message) || '失敗，請稍後再試'; };
  var initials = function (name, email) { var s = String(name || email || '?').trim(); return /[㐀-鿿]/.test(s.charAt(0)) ? s.charAt(0) : s.slice(0, 2).toUpperCase(); };

  function mount(root, opts) {
    var cats = opts.categories || [], api = {};
    var st = { cat: null, view: 'menu', search: {}, access: null, drawerOpen: false, ro: false };
    root.classList.add('lfa');
    if (opts.underHeader) root.classList.add('lfa-under-header'); // 上面有站台 Header（DX、YA、SR）
    root.setAttribute('data-brand', opts.brand || 'LF');
    root.innerHTML =
      '<header class="lfa-top"><a class="lfa-back" href="' + esc(opts.backHref || './') + '">‹ <span data-r="backText">返回</span></a><div class="lfa-title" data-r="title"></div><button type="button" class="lfa-theme" data-r="theme" aria-label="切換深淺模式"></button></header>' +
      '<div class="lfa-wrap"><div class="lfa-gate" data-r="gate"><div class="lfa-gate-icon">🔒</div><div class="lfa-gate-msg" data-r="gateMsg">確認登入中…</div></div>' +
      '<div class="lfa-layout" data-r="layout" data-view="menu" hidden><nav class="lfa-side"><div class="lfa-side-title">' + esc(opts.sideTitle || '分類') + '</div><ul class="lfa-nav" data-r="nav"></ul></nav><section class="lfa-main" data-r="main"></section></div></div>' +
      '<div class="lfa-backdrop" data-r="backdrop"></div><aside class="lfa-drawer" data-r="drawer" aria-hidden="true"><div class="lfa-drawer-head"><h2 class="lfa-drawer-title" data-r="dTitle"></h2><button type="button" class="lfa-x" data-r="dClose" aria-label="關閉">×</button></div><div class="lfa-drawer-body" data-r="dBody"></div><div class="lfa-drawer-foot" data-r="dFoot"></div></aside>' +
      '<div class="lfa-toast" data-r="toast" role="status" aria-live="polite"></div>';
    var R = {};
    root.querySelectorAll('[data-r]').forEach(function (el) { R[el.getAttribute('data-r')] = el; });

    var toastTimer;
    function toast(msg, bad) {
      R.toast.textContent = msg || '已儲存'; R.toast.classList.toggle('lfa-bad', !!bad); R.toast.classList.add('lfa-show');
      clearTimeout(toastTimer); toastTimer = setTimeout(function () { R.toast.classList.remove('lfa-show'); }, bad ? 3500 : 2000);
    }
    function fail(e) { console.warn(e); toast(errMsg(e), true); }
    function confirmBox(o) { // 一次只會有一個
      var old = root.querySelector('.lfa-modal'); if (old) old.remove();
      var ov = document.createElement('div'); ov.className = 'lfa-modal';
      ov.innerHTML = '<div class="lfa-modal-box" role="dialog" aria-modal="true"><div class="lfa-modal-title">' + esc(o.title) + '</div><div class="lfa-modal-msg">' + esc(o.message) + '</div><div class="lfa-modal-actions"><button type="button" class="lfa-btn lfa-btn-secondary" data-a="no">取消</button><button type="button" class="lfa-btn ' + (o.danger === false ? 'lfa-btn-primary' : 'lfa-btn-danger') + '" data-a="yes">' + esc(o.ok || '確認') + '</button></div></div>';
      ov.addEventListener('click', function (e) {
        var a = e.target.getAttribute('data-a');
        if (e.target === ov || a === 'no') ov.remove();
        else if (a === 'yes') { ov.remove(); o.onOk && o.onOk(); }
      });
      root.appendChild(ov);
    }
    async function run(fn, okMsg) { try { var r = await fn(); if (okMsg !== null) toast(okMsg || '已儲存'); return r; } catch (e) { fail(e); throw e; } }

    // ---------- 深淺模式（opts.themeKey：存在 localStorage 的 key） ----------
    function paintTheme() { var d = document.documentElement.classList.contains('dark'); R.theme.textContent = d ? '☀️' : '🌙'; R.theme.title = d ? '切換成淺色' : '切換成深色';
      var m = document.querySelector('meta[name="theme-color"]'); if (m) m.setAttribute('content', getComputedStyle(root).getPropertyValue('--lfa-surface').trim() || (d ? '#202328' : '#FBFBFC')); }
    R.theme.addEventListener('click', function () {
      var d = !document.documentElement.classList.contains('dark'); document.documentElement.classList.toggle('dark', d);
      if (opts.themeKey) try { localStorage.setItem(opts.themeKey, d ? 'dark' : 'light'); } catch (_) {}
      paintTheme(); opts.onTheme && opts.onTheme(d);
    });
    paintTheme();
    if (opts.themeToggle === false) R.theme.hidden = true;

    // ---------- 頂列、分類 ----------
    var catById = function (id) { return cats.filter(function (c) { return c.id === id; })[0]; };
    function renderTop() {
      var detail = mq.matches && st.view === 'detail' && st.access;
      var c = catById(st.cat);
      R.backText.textContent = detail ? (opts.title || '設定') : '返回';
      R.title.textContent = detail && c ? c.title : (opts.title || '設定');
      R.layout.setAttribute('data-view', st.view);
    }
    R.backText.parentNode.addEventListener('click', function (e) {
      if (mq.matches && st.view === 'detail' && st.access) { e.preventDefault(); st.view = 'menu'; renderTop(); window.scrollTo(0, 0); }
      else if (opts.onBack) { e.preventDefault(); opts.onBack(); }
    });
    function renderNav() {
      R.nav.innerHTML = cats.map(function (c) {
        return '<li class="lfa-nav-item' + (c.id === st.cat ? ' lfa-on' : '') + '" data-cat="' + esc(c.id) + '" tabindex="0"><div class="lfa-nav-left"><span>' + (c.icon || '') + '</span><span>' + esc(c.title) + '</span></div><div class="lfa-nav-right">' + (c.badge || c.comingSoon ? '<span class="lfa-tag">' + esc(c.badge || '即將推出') + '</span>' : '') + '<span class="lfa-chev">›</span></div></li>';
      }).join('');
    }
    R.nav.addEventListener('click', function (e) { var li = e.target.closest('[data-cat]'); if (li) go(li.getAttribute('data-cat')); });
    R.nav.addEventListener('keydown', function (e) { if (e.key === 'Enter') { var li = e.target.closest('[data-cat]'); if (li) go(li.getAttribute('data-cat')); } });
    function go(id, noHash) {
      st.cat = id; st.view = 'detail';
      if (!noHash && !opts.noHash) try { history.replaceState(null, '', '#' + id); } catch (_) {}
      renderNav(); renderTop(); renderMain(); if (mq.matches) window.scrollTo(0, 0);
    }
    mq.addEventListener ? mq.addEventListener('change', renderTop) : mq.addListener(renderTop);

    function head(c) { return '<div class="lfa-head"><h1 class="lfa-h1">' + esc(c.title) + '</h1>' + (c.desc ? '<p class="lfa-desc">' + esc(c.desc) + '</p>' : '') + '</div>'; }
    async function renderMain() {
      var c = catById(st.cat); if (!c) return;
      var token = (R.main._t = (R.main._t || 0) + 1);
      if (c.comingSoon) { R.main.innerHTML = head(c) + '<div class="lfa-gate"><div class="lfa-gate-icon">' + (c.icon || '') + '</div><div class="lfa-gate-msg">' + esc(c.title) + ' — 即將推出</div></div>'; return; }
      R.main.innerHTML = head(c) + '<div class="lfa-empty-row">讀取中…</div>';
      try {
        var data = await (c.load ? c.load() : null);
        if (token !== R.main._t) return; // 已切到別的分類
        c._data = data;
        if (c.type === 'custom') { R.main.innerHTML = head(c) + '<div data-r="custom"></div>'; c.render(R.main.lastChild, api, data); }
        else ({ users: renderUsers, form: renderForm, list: renderList })[c.type](c, data);
      } catch (e) { if (token === R.main._t) R.main.innerHTML = head(c) + '<div class="lfa-empty-row">讀取失敗：' + esc(errMsg(e)) + '</div>'; }
    }
    function reload() { return renderMain(); }

    // ---------- 編輯面板 ----------
    function openDrawer(title, body, foot) {
      R.dTitle.textContent = title; R.dBody.innerHTML = body; R.dFoot.innerHTML = foot || ''; R.dBody.scrollTop = 0;
      R.backdrop.classList.add('lfa-open'); R.drawer.classList.add('lfa-open'); R.drawer.setAttribute('aria-hidden', 'false');
      document.documentElement.classList.add('lfa-lock'); st.drawerOpen = true;
      return R.drawer;
    }
    function closeDrawer() {
      R.backdrop.classList.remove('lfa-open'); R.drawer.classList.remove('lfa-open'); R.drawer.setAttribute('aria-hidden', 'true');
      document.documentElement.classList.remove('lfa-lock'); st.drawerOpen = false;
      var m = root.querySelector('.lfa-modal'); if (m) m.remove();
    }
    R.dClose.addEventListener('click', closeDrawer); R.backdrop.addEventListener('click', closeDrawer);
    document.addEventListener('keydown', function (e) { if (e.key === 'Escape' && st.drawerOpen && !root.querySelector('.lfa-modal')) closeDrawer(); });
    // 電腦版：單行欄位按 Enter＝按「儲存」；中文輸入法選字中（isComposing）不觸發；多行欄位照常換行；Esc 關閉面板（上一行）
    R.dBody.addEventListener('keydown', function (e) {
      if (e.key !== 'Enter' || e.isComposing || e.keyCode === 229 || e.shiftKey) return;
      var t = e.target; if (!t.matches('input') || /^(checkbox|radio|file|button|submit)$/.test(t.type)) return;
      var b = R.dFoot.querySelector('[data-act="save"]'); if (!b || b.disabled) return;
      e.preventDefault(); b.click();
    });
    var q = function (sel) { return R.dBody.querySelector(sel) || R.dFoot.querySelector(sel); };
    var sw = function (attrs, on, dis) { return '<label class="lfa-switch"><input type="checkbox" ' + attrs + (on ? ' checked' : '') + (dis ? ' disabled' : '') + '><span class="lfa-slider"></span></label>'; };
    var searchBox = function (c, ph) { return '<div class="lfa-search"><input type="search" class="lfa-input" data-search placeholder="' + esc(ph) + '" value="' + esc(st.search[c.id] || '') + '"></div>'; };
    function bindSearch(c, rerender) {
      var inp = R.main.querySelector('[data-search]'); if (!inp) return;
      inp.addEventListener('input', function () { st.search[c.id] = inp.value; rerender(); });
    }

    // ---------- 權限管理 ----------
    function renderUsers(c, data) {
      var sups = (c.superusers || []).map(function (s) { return s.toLowerCase(); });
      var byEmail = {}; (data || []).forEach(function (u) { byEmail[u.email] = u; });
      var all = sups.map(function (e) { return Object.assign({ role: 'superuser', active: true }, byEmail[e] || {}, { email: e, sup: true }); })
        .concat((data || []).filter(function (u) { return sups.indexOf(u.email) < 0; }).sort(function (a, b) { return a.email.localeCompare(b.email); }));
      var roleLabel = function (r) { var x = (c.roles || []).filter(function (o) { return o.value === r; })[0]; return x ? x.short || x.label : r; };
      R.main.innerHTML = head(c) + '<div class="lfa-toolbar">' + searchBox(c, '搜尋姓名、Email…') + (st.ro ? '' : '<button type="button" class="lfa-btn lfa-btn-primary" data-add>＋ 新增成員</button>') + '</div><div class="lfa-card"><div class="lfa-card-head"><div class="lfa-card-title" data-count></div><div class="lfa-card-sub">點任一位成員可以編輯</div></div><div data-list></div></div>';
      var list = R.main.querySelector('[data-list]');
      function draw() {
        var s = (st.search[c.id] || '').trim().toLowerCase();
        var rows = all.filter(function (u) { return !s || u.email.indexOf(s) >= 0 || String(u.name || '').toLowerCase().indexOf(s) >= 0; });
        R.main.querySelector('[data-count]').textContent = '成員名單（' + rows.length + ' 位）';
        list.innerHTML = rows.length ? rows.map(function (u) {
          var off = u.active === false;
          return '<div class="lfa-item' + (off ? ' lfa-off' : '') + '" data-email="' + esc(u.email) + '" tabindex="0"><div class="lfa-item-left"><div class="lfa-avatar' + (u.sup ? ' lfa-sup' : '') + '">' + esc(initials(u.name, u.email)) + '</div><div class="lfa-item-info"><div class="lfa-item-title"><span>' + esc(u.name || '未填寫姓名') + '</span>' + (u.sup ? '<span title="Superuser">👑</span>' : '') + (off ? '<span class="lfa-badge lfa-badge-muted">已停用</span>' : '') + '</div><div class="lfa-item-sub">' + esc(u.email) + '</div></div></div><div class="lfa-item-right">' + (u.sup ? '<span class="lfa-badge lfa-badge-sup">Superuser</span>' : '<span class="lfa-badge">' + esc(roleLabel(u.role)) + '</span>') + '<span>›</span></div></div>';
        }).join('') : '<div class="lfa-empty-row">找不到符合的成員</div>';
      }
      draw(); bindSearch(c, draw);
      if (!st.ro) R.main.querySelector('[data-add]').addEventListener('click', function () { memberDrawer(c, null, sups); });
      list.addEventListener('click', function (e) { var r = e.target.closest('[data-email]'); if (r) memberDrawer(c, all.filter(function (u) { return u.email === r.getAttribute('data-email'); })[0], sups); });
      list.addEventListener('keydown', function (e) { if (e.key === 'Enter') { var r = e.target.closest('[data-email]'); if (r) r.click(); } });
    }
    function memberDrawer(c, u, sups) {
      var edit = !!u, sup = !!(u && u.sup), roles = c.roles || [];
      var role = edit && !sup ? u.role : roles[0] && roles[0].value;
      var body =
        '<div class="lfa-field"><label class="lfa-field-label">Google 帳號 Email' + (edit ? '（不能改）' : '') + '</label><input type="email" class="lfa-input" data-f="email" autocomplete="off" placeholder="name@example.com" value="' + esc(edit ? u.email : '') + '"' + (edit ? ' readonly' : '') + '></div>' +
        '<div class="lfa-field"><label class="lfa-field-label">姓名（選填）</label><input type="text" class="lfa-input" data-f="name" maxlength="100" autocomplete="off" placeholder="可於登入後帶入 Google 姓名" value="' + esc(edit ? u.name : '') + '"></div>' +
        '<div class="lfa-field"><label class="lfa-field-label">權限</label><select class="lfa-select" data-f="role"' + (sup ? ' disabled' : '') + '>' +
          (sup ? '<option>Superuser</option>' : roles.map(function (r) { return '<option value="' + esc(r.value) + '"' + (r.value === role ? ' selected' : '') + '>' + esc(r.label) + '</option>'; }).join('')) + '</select></div>' +
        '<div class="lfa-switch-row"><div><div class="lfa-label">啟用帳號</div><div class="lfa-hint">停用後這個帳號不能登入</div></div>' + sw('data-f="active"', !edit || u.active !== false, sup) + '</div>' +
        (c.extraSwitches || []).map(function (x) { return '<div class="lfa-switch-row" data-show="' + esc(x.key) + '"><div><div class="lfa-label">' + esc(x.label) + '</div>' + (x.hint ? '<div class="lfa-hint">' + esc(x.hint) + '</div>' : '') + '</div>' + sw('data-x="' + esc(x.key) + '"', edit && u[x.key]) + '</div>'; }).join('') +
        (c.extraChecks || []).map(function (x) { var cur = (edit && u[x.key]) || [], opt = typeof x.options === 'function' ? x.options() : (x.options || []);
          return '<div class="lfa-field" data-show="' + esc(x.key) + '"><label class="lfa-field-label">' + esc(x.label) + '</label>' + (x.hint ? '<div class="lfa-hint">' + esc(x.hint) + '</div>' : '') + '<div class="lfa-checks">' +
            (opt.length ? opt.map(function (o) { return '<label class="lfa-check"><input type="checkbox" data-c="' + esc(x.key) + '" value="' + esc(o.value) + '"' + (cur.indexOf(o.value) >= 0 ? ' checked' : '') + '>' + esc(o.label) + '</label>'; }).join('') : '<span class="lfa-hint">' + esc(x.empty || '沒有選項') + '</span>') + '</div></div>'; }).join('') +
        (sup ? '<div class="lfa-note">👑 Superuser 是固定名單（寫在程式裡），不能刪除、不能改權限或停用；姓名可以改。</div>' : '');
      var foot = '<div class="lfa-foot-left">' + (edit && !sup ? (c.forceLogout ? '<button type="button" class="lfa-btn lfa-btn-secondary" data-act="force">強制登出</button>' : '') + (c.remove ? '<button type="button" class="lfa-btn lfa-btn-danger" data-act="del">刪除</button>' : '') : '') + '</div><div class="lfa-foot-right">' + '<button type="button" class="lfa-btn lfa-btn-primary" data-act="save">' + (edit ? ((c.extraChecks || []).length ? '儲存' : '儲存姓名') : '新增') + '</button></div>';
      if (st.ro) foot = '';
      openDrawer(edit ? '編輯成員' : (st.ro ? '成員' : '新增成員'), body, foot);
      var extras = (c.extraSwitches || []).concat(c.extraChecks || []);
      var curRole = function () { return sup ? 'superuser' : q('[data-f="role"]').value; };
      var showExtras = function () { extras.forEach(function (x) { var el = R.dBody.querySelector('[data-show="' + x.key + '"]'); if (el) el.hidden = !!(x.showIf && !x.showIf(curRole())); }); };
      showExtras(); if (!sup) q('[data-f="role"]').addEventListener('change', showExtras);
      var checks = function (data) { (c.extraChecks || []).forEach(function (x) { data[x.key] = [].map.call(R.dBody.querySelectorAll('[data-c="' + x.key + '"]:checked'), function (i) { return i.value; }); }); return data; };
      if (st.ro) { R.dBody.querySelectorAll('input,select').forEach(function (el) { el.disabled = true; }); return; }
      if (edit) { // 開關、下拉：改了就存
        var patch = function (p) { return run(function () { return c.update(u.email, p); }).then(function () { Object.assign(u, p); reload(); }, function () {}); };
        if (!sup) {
          q('[data-f="role"]').addEventListener('change', function (e) { patch({ role: e.target.value }); });
          q('[data-f="active"]').addEventListener('change', function (e) { patch({ active: e.target.checked }); });
        }
        R.dBody.querySelectorAll('[data-x]').forEach(function (el) { el.addEventListener('change', function () { var p = {}; p[el.getAttribute('data-x')] = el.checked; patch(p); }); });
      }
      var f = q('[data-act="force"]');
      if (f) f.addEventListener('click', function () { confirmBox({ title: '強制登出', message: '讓「' + (u.name || u.email) + '」在所有裝置上登出？對方開著 App 會立刻登出，沒開的話下次打開時登出。', ok: '強制登出', danger: false, onOk: function () { run(function () { return c.forceLogout(u.email); }, '已設定強制登出').catch(function () {}); } }); });
      var d = q('[data-act="del"]');
      if (d) d.addEventListener('click', function () { confirmBox({ title: '刪除成員', message: '確定要刪除「' + (u.name || u.email) + '」嗎？刪除後就不能登入。', ok: '刪除', onOk: function () { run(function () { return c.remove(u.email); }, '已刪除').then(function () { closeDrawer(); reload(); }, function () {}); } }); });
      q('[data-act="save"]').addEventListener('click', async function (e) {
        var btn = e.currentTarget, name = q('[data-f="name"]').value.trim();
        if (edit) { btn.disabled = true; try { await run(function () { return c.update(u.email, checks({ name: name })); }); closeDrawer(); reload(); } catch (_) {} btn.disabled = false; return; }
        var email = q('[data-f="email"]').value.trim().toLowerCase();
        if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) return toast('Email 格式不正確', true);
        if (sups.indexOf(email) >= 0) return toast('這個帳號已經是 Superuser', true);
        if ((c._data || []).some(function (x) { return x.email === email; })) return toast('這個帳號已在名單中', true);
        var data = checks({ email: email, name: name, role: q('[data-f="role"]').value, active: q('[data-f="active"]').checked });
        R.dBody.querySelectorAll('[data-x]').forEach(function (el) { data[el.getAttribute('data-x')] = el.checked; });
        btn.disabled = true;
        try { await run(function () { return c.add(data); }, '已新增'); closeDrawer(); reload(); } catch (_) {}
        btn.disabled = false;
      });
    }

    // ---------- 設定表單 ----------
    function renderForm(c, data) {
      data = data || {};
      var val = function (f) { return data[f.key] != null ? data[f.key] : f.def; };
      R.main.innerHTML = head(c) + (c.sections || []).map(function (s) {
        return '<div class="lfa-card"><div class="lfa-card-head"><div class="lfa-card-title">' + esc(s.title) + '</div>' + (s.subtitle ? '<div class="lfa-card-sub">' + esc(s.subtitle) + '</div>' : '') + '</div>' +
          (s.note ? '<div class="lfa-row"><div class="lfa-hint">' + esc(s.note) + '</div></div>' : '') +
          s.fields.map(function (f) {
            var v = val(f), ctrl;
            if (f.type === 'select') ctrl = '<select class="lfa-select lfa-select-sm" data-k="' + esc(f.key) + '">' + f.options.map(function (o) { return '<option value="' + esc(o.value) + '"' + (String(v) === String(o.value) ? ' selected' : '') + '>' + esc(o.label) + '</option>'; }).join('') + '</select>';
            else if (f.type === 'switch') ctrl = sw('data-k="' + esc(f.key) + '"', !!v);
            else ctrl = '<input type="text" class="lfa-input' + (f.type === 'pin' ? ' lfa-pin' : '') + '" data-k="' + esc(f.key) + '"' + (f.type === 'pin' ? ' inputmode="numeric" autocomplete="off"' : '') + (f.maxlength ? ' maxlength="' + f.maxlength + '"' : '') + ' value="' + esc(v) + '" placeholder="' + esc(f.placeholder || '') + '"' + (f.type !== 'pin' ? ' style="min-width:180px"' : '') + '><button type="button" class="lfa-btn lfa-btn-primary" data-save="' + esc(f.key) + '">儲存</button>';
            return '<div class="lfa-row"><div class="lfa-row-info"><div class="lfa-label">' + esc(f.label) + '</div>' + (f.hint ? '<div class="lfa-hint">' + esc(f.hint) + '</div>' : '') + '</div><div class="lfa-ctrl">' + ctrl + '</div></div>';
          }).join('') + '</div>';
      }).join('');
      if (st.ro) { R.main.querySelectorAll('select,input,[data-save]').forEach(function (el) { el.disabled = true; }); return; }
      var fields = {}; (c.sections || []).forEach(function (s) { s.fields.forEach(function (f) { fields[f.key] = f; }); });
      var save = function (key, value) { var p = {}; p[key] = value; return run(function () { return c.save(p); }).then(function () { data[key] = value; }); };
      R.main.querySelectorAll('select[data-k], input[type="checkbox"][data-k]').forEach(function (el) {
        el.addEventListener('change', function () {
          var f = fields[el.getAttribute('data-k')], v = el.type === 'checkbox' ? el.checked : el.value;
          if (f.options && typeof f.options[0].value === 'number') v = Number(v);
          save(f.key, v).catch(function () {});
        });
      });
      R.main.querySelectorAll('input.lfa-pin').forEach(function (el) { el.addEventListener('input', function () { el.value = el.value.replace(/\D/g, ''); }); });
      R.main.querySelectorAll('[data-save]').forEach(function (b) {
        b.addEventListener('click', function () {
          var f = fields[b.getAttribute('data-save')], el = R.main.querySelector('input[data-k="' + f.key + '"]'), v = el.value.trim();
          if (f.type === 'pin' && v.length < (f.minlength || 4)) return toast('密碼至少 ' + (f.minlength || 4) + ' 位數字', true);
          if (f.required && !v) return toast('請填寫' + f.label, true);
          save(f.key, v).catch(function () {});
        });
      });
    }

    // ---------- 清單型 ----------
    function renderList(c, data) {
      var items = data || [], name = c.itemName || '項目', drag = null;
      R.main.innerHTML = head(c) + '<div class="lfa-toolbar">' + searchBox(c, '搜尋…') + (c.save && !st.ro ? '<button type="button" class="lfa-btn lfa-btn-primary" data-add>＋ 新增' + esc(name) + '</button>' : '') + '</div><div class="lfa-card"><div class="lfa-card-head"><div class="lfa-card-title" data-count></div><div class="lfa-card-sub" data-sub></div></div><div data-list></div></div>';
      var list = R.main.querySelector('[data-list]');
      var title = c.rowTitle || function (it) { return it.title || it.name || it.id; };
      function draw() {
        var s = (st.search[c.id] || '').trim().toLowerCase();
        var keys = c.searchKeys || (c.schema || []).map(function (f) { return f.key; });
        var rows = items.filter(function (it) { return !s || keys.some(function (k) { return String(it[k] == null ? '' : it[k]).toLowerCase().indexOf(s) >= 0; }); });
        var canDrag = !s && !!c.reorder && !st.ro;
        R.main.querySelector('[data-count]').textContent = name + '（' + rows.length + '）';
        R.main.querySelector('[data-sub]').textContent = canDrag ? '拖曳左邊 ⋮⋮ 調整順序；點一列可以編輯' : '點一列可以編輯';
        list.innerHTML = rows.length ? rows.map(function (it, i) {
          var off = c.toggleKey && it[c.toggleKey] === false;
          return '<div class="lfa-item' + (off ? ' lfa-off' : '') + '" data-id="' + esc(it.id) + '" tabindex="0"' + (canDrag ? ' draggable="true"' : '') + '><div class="lfa-item-left">' + (canDrag ? '<span class="lfa-grip">⋮⋮</span>' : '') + '<div class="lfa-avatar lfa-sq">' + (i + 1) + '</div><div class="lfa-item-info"><div class="lfa-item-title"><span>' + esc(title(it)) + '</span>' + (c.rowBadge && c.rowBadge(it) ? '<span class="lfa-badge">' + esc(c.rowBadge(it)) + '</span>' : '') + '</div>' + (c.rowSub ? '<div class="lfa-item-sub">' + esc(c.rowSub(it) || '') + '</div>' : '') + '</div></div><div class="lfa-item-right">' + (c.toggleKey ? sw('data-toggle="' + esc(it.id) + '"', it[c.toggleKey] !== false, st.ro) : '') + '<span>›</span></div></div>';
        }).join('') : '<div class="lfa-empty-row">沒有符合的' + esc(name) + '</div>';
      }
      draw(); bindSearch(c, draw);
      var find = function (id) { return items.filter(function (it) { return String(it.id) === String(id); })[0]; };
      var add = R.main.querySelector('[data-add]'); if (add) add.addEventListener('click', function () { itemDrawer(c, null); });
      list.addEventListener('click', function (e) {
        if (e.target.closest('.lfa-switch')) return;
        var r = e.target.closest('[data-id]'); if (r) itemDrawer(c, find(r.getAttribute('data-id')));
      });
      list.addEventListener('keydown', function (e) { if (e.key === 'Enter' && e.target.matches('[data-id]')) itemDrawer(c, find(e.target.getAttribute('data-id'))); });
      list.addEventListener('change', function (e) {
        var t = e.target.closest('[data-toggle]'); if (!t) return;
        var it = find(t.getAttribute('data-toggle')), p = { id: it.id }; p[c.toggleKey] = t.checked;
        run(function () { return c.save(p); }).then(function () { it[c.toggleKey] = t.checked; draw(); }, function () { t.checked = !t.checked; });
      });
      list.addEventListener('dragstart', function (e) { var r = e.target.closest('[data-id]'); if (!r) return; drag = r.getAttribute('data-id'); r.classList.add('lfa-dragging'); e.dataTransfer.effectAllowed = 'move'; try { e.dataTransfer.setData('text/plain', drag); } catch (_) {} });
      list.addEventListener('dragover', function (e) { var r = e.target.closest('[data-id]'); if (!r || drag == null) return; e.preventDefault(); list.querySelectorAll('.lfa-over').forEach(function (x) { x.classList.remove('lfa-over'); }); r.classList.add('lfa-over'); });
      list.addEventListener('dragend', function () { drag = null; list.querySelectorAll('.lfa-over,.lfa-dragging').forEach(function (x) { x.classList.remove('lfa-over', 'lfa-dragging'); }); });
      list.addEventListener('drop', function (e) {
        var r = e.target.closest('[data-id]'); if (!r || drag == null) return; e.preventDefault();
        var from = items.indexOf(find(drag)), to = items.indexOf(find(r.getAttribute('data-id'))); drag = null;
        if (from < 0 || to < 0 || from === to) return draw();
        var moved = items.splice(from, 1)[0]; items.splice(to, 0, moved); draw();
        run(function () { return c.reorder(items.map(function (it) { return it.id; })); }).catch(function () { reload(); });
      });
    }
    function itemDrawer(c, it) {
      var edit = !!it, name = c.itemName || '項目';
      var body = (c.schema || []).map(function (f) {
        var v = edit ? it[f.key] : (f.def != null ? f.def : (f.type === 'switch' ? true : ''));
        var lab = '<label class="lfa-field-label">' + esc(f.label) + (f.required ? ' *' : '') + '</label>';
        if (f.type === 'switch') return '<div class="lfa-switch-row"><div class="lfa-label">' + esc(f.label) + '</div>' + sw('data-k="' + esc(f.key) + '"', v !== false && !!v) + '</div>';
        if (f.type === 'select') return '<div class="lfa-field">' + lab + '<select class="lfa-select" data-k="' + esc(f.key) + '">' + f.options.map(function (o) { return '<option value="' + esc(o.value) + '"' + (String(v) === String(o.value) ? ' selected' : '') + '>' + esc(o.label) + '</option>'; }).join('') + '</select></div>';
        if (f.type === 'textarea') return '<div class="lfa-field">' + lab + '<textarea class="lfa-textarea" data-k="' + esc(f.key) + '" placeholder="' + esc(f.placeholder || '') + '">' + esc(v) + '</textarea></div>';
        var t = f.type === 'image' ? 'url' : (f.type || 'text');
        return '<div class="lfa-field">' + lab + '<input type="' + t + '" class="lfa-input" data-k="' + esc(f.key) + '" value="' + esc(v) + '" placeholder="' + esc(f.placeholder || '') + '">' + (f.type === 'image' ? '<img class="lfa-img" data-img="' + esc(f.key) + '" alt=""' + (v ? ' src="' + esc(v) + '"' : ' hidden') + '>' : '') + '</div>';
      }).join('');
      var foot = '<div class="lfa-foot-left">' + (edit && c.remove ? '<button type="button" class="lfa-btn lfa-btn-danger" data-act="del">刪除</button>' : '') + '</div><div class="lfa-foot-right"><button type="button" class="lfa-btn lfa-btn-primary" data-act="save">' + (edit ? '儲存' : '新增') + '</button></div>';
      if (st.ro) foot = '';
      openDrawer((st.ro ? '' : edit ? '編輯' : '新增') + name, body, foot);
      if (st.ro) { R.dBody.querySelectorAll('input,select,textarea').forEach(function (el) { el.disabled = true; }); return; }
      R.dBody.querySelectorAll('[data-img]').forEach(function (img) {
        var inp = R.dBody.querySelector('[data-k="' + img.getAttribute('data-img') + '"]');
        img.onerror = function () { img.hidden = true; };
        inp.addEventListener('input', function () { var u = inp.value.trim(); img.hidden = !u; if (u) img.src = u; });
      });
      var getVal = function (f, el) { var v = el.type === 'checkbox' ? el.checked : el.value.trim(); if (f.type === 'number' && v !== '') v = Number(v); if (f.options && typeof f.options[0].value === 'number') v = Number(v); return v; };
      if (edit) R.dBody.querySelectorAll('select[data-k], input[type="checkbox"][data-k]').forEach(function (el) {
        el.addEventListener('change', function () {
          var f = c.schema.filter(function (x) { return x.key === el.getAttribute('data-k'); })[0], p = { id: it.id }; p[f.key] = getVal(f, el);
          run(function () { return c.save(p); }).then(function () { it[f.key] = p[f.key]; reload(); }, function () {});
        });
      });
      var d = q('[data-act="del"]');
      if (d) d.addEventListener('click', function () { confirmBox({ title: '刪除' + name, message: '確定要刪除「' + (c.rowTitle ? c.rowTitle(it) : it.title || it.name || '') + '」嗎？', ok: '刪除', onOk: function () { run(function () { return c.remove(it.id); }, '已刪除').then(function () { closeDrawer(); reload(); }, function () {}); } }); });
      q('[data-act="save"]').addEventListener('click', async function (e) {
        var btn = e.currentTarget, p = edit ? { id: it.id } : {};
        for (var i = 0; i < (c.schema || []).length; i++) {
          var f = c.schema[i], el = R.dBody.querySelector('[data-k="' + f.key + '"]'); if (!el) continue;
          var v = getVal(f, el);
          if (f.required && (v === '' || v == null)) { el.focus(); return toast('請填寫' + f.label, true); }
          p[f.key] = v;
        }
        btn.disabled = true;
        try { await run(function () { return c.save(p); }, edit ? '已儲存' : '已新增'); closeDrawer(); reload(); } catch (_) {}
        btn.disabled = false;
      });
    }

    // ---------- 主色（例如跟著 LF 每個人的背景主題） ----------
    function setAccent(hex) {
      var st = root.style;
      if (!hex) { ['--lfa-primary', '--lfa-primary-hover', '--lfa-primary-soft'].forEach(function (k) { st.removeProperty(k); }); return; }
      st.setProperty('--lfa-primary', hex);
      st.setProperty('--lfa-primary-hover', 'color-mix(in srgb, ' + hex + ' 85%, #000)');
      st.setProperty('--lfa-primary-soft', 'color-mix(in srgb, ' + hex + ' 14%, transparent)');
    }

    // ---------- 對外 ----------
    function setAccess(ok, msg, o) {
      st.access = !!ok; st.ro = !!(o && o.readOnly);
      R.gate.hidden = !!ok; R.layout.hidden = !ok;
      R.gateMsg.textContent = msg || (ok ? '' : '只有 Superuser 可以使用這一頁');
      if (!ok) { closeDrawer(); renderTop(); return; }
      var h = opts.noHash ? '' : decodeURIComponent((location.hash || '').slice(1)), first = catById(h) ? h : (cats[0] && cats[0].id);
      st.cat = first;
      if (catById(h) || !mq.matches) go(first, true); else { st.view = 'menu'; renderNav(); renderTop(); renderMain(); }
    }
    renderTop();
    Object.assign(api, { setBadge: function (id, t) { var c = catById(id); if (c) { c.badge = t || ''; renderNav(); } }, setAccess: setAccess, setAccent: setAccent, toast: toast, confirm: confirmBox, reload: reload, openDrawer: openDrawer, closeDrawer: closeDrawer, go: go, isDrawerOpen: function () { return st.drawerOpen; } });
    return api;
  }
  window.LFAdmin = { mount: mount, version: 1 };
})();
