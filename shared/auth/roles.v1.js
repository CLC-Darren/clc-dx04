/*!
 * CLC 共用權限模組 v1 — clc-dx04/shared/auth/roles.v1.js
 * 規格：〈02 DX 架構子站開發準則〉第 5 節。階梯、門檻檢查、isAdmin、canApprove。
 * （computeScope 之後再加，不改現有函式的用法）
 *
 * 用法：
 *   <script src="https://clc-dx04.pages.dev/shared/auth/roles.v1.js"></script>
 *   const me = { email, role, active, leadDistricts, leadGroups };   // admin_users/{email} 的資料＋登入 email
 *   CLCRoles.level(me)            // 'public' | 'member' | 'group' | 'district' | 'admin' | 'superuser'
 *   CLCRoles.atLeast(me, 'member')  // App 門檻（minRole）檢查
 *   CLCRoles.isAdmin(me)          // Admin 或 Superuser
 *   CLCRoles.label(me)            // 畫面顯示：訪客／會員／小組長／區長／區長・小組長／Admin／Superuser
 *   CLCRoles.canApprove(me, req)  // 能不能審核這筆加入申請（access_requests/{email}：{group, district, ...}）
 *                                 // 目前只有 Admin／Superuser；以後開給該組小組長、區長只改這裡（規則也要一起改）
 * 只讀資料、不寫資料庫。
 */
(function (root) {
  'use strict';
  var LADDER = ['public', 'member', 'group', 'district', 'admin', 'superuser'];
  var NAMES = { public: '訪客', member: '會員', group: '小組長', district: '區長', admin: 'Admin', superuser: 'Superuser' };
  // Superuser 依站台（CLC_SITE_KEY）而定；名單由 Identity Engine 產生（正本 DX04L/shared-engines auth/identity/people.json），不要手改。
  var SUPERUSERS_BY_SITE = /*@identity superuser-map:dx04,ya,sr*/{dx04: ['darren710404@gmail.com', 'darren.lin@twclc.org', 'henrylin710404@gmail.com'], ya: ['darren710404@gmail.com', 'darren.lin@twclc.org', 'henrylin710404@gmail.com'], sr: ['darren710404@gmail.com', 'darren.lin@twclc.org', 'henrylin710404@gmail.com']}/*@end*/;
  var SUPERUSERS = /*@identity superusers:all*/['darren710404@gmail.com', 'darren.lin@twclc.org', 'henrylin710404@gmail.com']/*@end*/; // 未知站台：每一站都是 Superuser 的帳號
  function superusers() {
    var k = root.CLC_SITE_KEY;
    return Object.prototype.hasOwnProperty.call(SUPERUSERS_BY_SITE, k) ? SUPERUSERS_BY_SITE[k] : SUPERUSERS;
  }

  function list(v) { return Array.isArray(v) ? v.filter(function (x) { return typeof x === 'string' && x; }) : []; }
  function email(u) { return String((u && u.email) || '').trim().toLowerCase(); }

  function level(u) {
    var e = email(u);
    if (!e) return 'public';
    if (superusers().indexOf(e) >= 0) return 'superuser';
    if (!u || u.active !== true) return 'public';      // 沒在名單或未啟用＝訪客
    var role = u.role === 'viewer' ? 'member' : u.role; // 舊 viewer 視同會員
    if (role === 'admin') return 'admin';
    if (role === 'leader') {
      if (list(u.leadDistricts).length) return 'district';
      if (list(u.leadGroups).length) return 'group';
      return 'member';                                  // 尚未指派範圍的 leader
    }
    return role === 'member' ? 'member' : 'public';
  }

  function rank(r) { var i = LADDER.indexOf(r); return i < 0 ? 0 : i; }
  function atLeast(u, minRole) { return rank(level(u)) >= rank(minRole || 'public'); }
  function isAdmin(u) { return atLeast(u, 'admin'); }
  function isSuperuser(u) { return level(u) === 'superuser'; }

  // 保留通道：opts.leaders === true 時，該組小組長、該區區長也能審（現在各站都不開）
  function canApprove(u, req, opts) {
    if (isAdmin(u)) return true;
    if (!opts || opts.leaders !== true || !req) return false;
    var lv = level(u);
    if (lv === 'district' && req.district && list(u.leadDistricts).indexOf(req.district) >= 0) return true;
    return (lv === 'district' || lv === 'group') && !!req.group && list(u.leadGroups).indexOf(req.group) >= 0;
  }

  function label(u) {
    var lv = level(u);
    if (lv === 'district' && list(u.leadGroups).length) return '區長・小組長';
    return NAMES[lv];
  }

  root.CLCRoles = {
    version: 1.1, LADDER: LADDER.slice(), NAMES: NAMES, SUPERUSERS: SUPERUSERS.slice(),
    level: level, rank: rank, atLeast: atLeast, isAdmin: isAdmin, isSuperuser: isSuperuser, label: label, canApprove: canApprove
  };
})(typeof window !== 'undefined' ? window : this);
