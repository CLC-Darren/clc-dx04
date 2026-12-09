/*!
 * CLC App 門檻 v1 — clc-dx04/shared/auth/app-gate.v1.js（需要先載 roles.v1.js）
 * 規格：〈02〉5-2。App 櫃每格可設 minRole：public｜member｜group｜district｜admin（沒設＝public）。
 * 共用程式擋在門口，App 不用自己寫登入、權限。
 *
 * 用法：
 *   CLCAppGate.visible(app, me)            // App 櫃：這格要不要顯示（Superuser／Admin 永遠看得到）
 *   CLCAppGate.run({ db, me })              // 各站 header.js 登入狀態確定後呼叫（每次身分變了都再呼叫）
 *     讀 system_config/home_apps 的 items（含 menu 裡的網址），找出符合目前網址的 App；不夠格就蓋一層提示，Header 留著可以登入。
 *   CLCAppGate.OPTIONS                      // 設定畫面的選項 [{value,label}]
 * me＝admin_users/{email} 的資料＋email（沒登入＝null）。只讀資料、不寫資料庫。
 */
(function (root) {
  'use strict';
  var OPTIONS = [
    { value: 'public', label: '所有人（不用登入）' }, { value: 'member', label: '會員以上' },
    { value: 'group', label: '小組長以上' }, { value: 'district', label: '區長以上' }, { value: 'admin', label: 'Admin 以上' }
  ];
  var NEED = { member: '會員', group: '小組長', district: '區長', admin: 'Admin' };
  function R() { return root.CLCRoles; }
  function visible(app, me) {
    var min = app && app.minRole;
    if (!min || min === 'public') return true;
    return !!R() && R().atLeast(me, min);
  }
  // LF 網域掛載（/dx/）時以虛擬路徑比對，與 DX 網域結果相同（shared/auth/vault.v1.js 的 CLCPath）
  function norm(u) {
    try {
      var CP = root.CLCPath || { mount: '', v: function (p) { return p; } };
      var x = new URL(u, location.origin + (CP.mount || '') + '/'), p;
      if (x.origin === location.origin) p = CP.v(x.pathname);
      else if (CP.mount && x.origin === 'https://clc-dx04.pages.dev') p = x.pathname;
      else return null;
      return p.replace(/\/index\.html$/, '/').replace(/\.html$/, '').replace(/\/+$/, '') || '/';
    } catch (_) { return null; }
  }
  var appsP = null, el = null;
  function loadApps(db) {
    if (!appsP) appsP = db.collection('system_config').doc('home_apps').get()
      .then(function (s) { var d = s.exists ? s.data() : {}; return Array.isArray(d.items) ? d.items : []; })
      .catch(function () { appsP = null; return []; });
    return appsP;
  }
  function need(apps) {
    var here = norm(location.href);
    if (!here || here === '/') return null;
    for (var i = 0; i < apps.length; i++) {
      var a = apps[i]; if (!a || !a.minRole || a.minRole === 'public') continue;
      var urls = [a.url].concat((a.menu || []).map(function (m) { return m && m.url; }));
      if (urls.some(function (u) { return u && norm(u) === here; })) return a;
    }
    return null;
  }
  function block(app) {
    if (!el) {
      el = document.createElement('div');
      el.style.cssText = 'position:fixed;left:0;right:0;bottom:0;z-index:45;display:flex;align-items:center;justify-content:center;padding:24px;text-align:center;background:#11131B;color:#e2e8f0;font:15px/1.7 Arial,"Microsoft JhengHei",sans-serif';
      document.body.appendChild(el);
    }
    var h = document.getElementById('clc-header');
    el.style.top = (h ? h.getBoundingClientRect().bottom : 0) + 'px';
    el.innerHTML = '<div><div style="font-size:40px">🔒</div><div style="font-weight:700;font-size:18px;margin:6px 0">' + (app.name || 'App').replace(/[<>&]/g, '') + '</div>' +
      '<div>需要「' + NEED[app.minRole] + '」以上才能使用。<br>請從右上角登入；還沒加入的話，請聯絡你的小組長。</div></div>';
    el.hidden = false;
  }
  function run(o) {
    if (!o || !o.db || !R()) return Promise.resolve();
    return loadApps(o.db).then(function (apps) {
      var a = need(apps);
      if (a && !visible(a, o.me)) block(a); else if (el) el.hidden = true;
    });
  }
  root.CLCAppGate = { version: 1, OPTIONS: OPTIONS, visible: visible, run: run };
})(typeof window !== 'undefined' ? window : this);
