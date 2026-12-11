/* LF shared navigation v1 — pure URL resolver; no DOM, network, auth or navigation. */
(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.CLCShareURL = api;
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';
  const DX = 'https://clc-dx04.pages.dev';
  const hosts = Object.freeze({ lf: 'https://linfamily.pages.dev', ya: 'https://clc-ya-portal.pages.dev', sr: 'https://clc-sr-portal.pages.dev' });
  const home = path => /^\/(?:index(?:\.html)?)?$/.test(path);
  const open = path => /^\/open(?:\.html)?\/?$/.test(path);
  const track = path => /^\/sites(?:\/index(?:\.html)?)?\/?$/.test(path);
  function parse(raw, base) {
    try {
      const u = new URL(raw, base);
      return /^https?:$/.test(u.protocol) && !u.username && !u.password ? u : null;
    } catch (_) { return null; }
  }
  function resolve(raw, base) {
    let u = parse(raw, base);
    const seen = new Set();
    for (let depth = 0; u && depth < 8; depth++) {
      if (seen.has(u.href)) return null;
      seen.add(u.href);
      // LF 網域掛載的 DX（/dx/…，2026-12-06 平台搬遷）＝DX 原網址
      if (u.origin === hosts.lf && /^\/dx(?:\/|$)/.test(u.pathname)) { u = parse(DX + (u.pathname.slice(3) || '/') + u.search + u.hash); continue; }
      const proxy = u.origin === DX && u.pathname.match(/^\/(lf|ya|sr)(\/.*)?$/i);
      const key = proxy ? proxy[1].toLowerCase() : Object.keys(hosts).find(k => hosts[k] === u.origin);
      const path = proxy ? proxy[2] || '/' : u.pathname;
      // Unwrap only known platform routes. Third-party query strings are opaque.
      if (key === 'lf' && home(path) && u.searchParams.has('app')) {
        const inner = parse(u.searchParams.get('app'));
        // 舊 DX /lf/ 外殼仍只接受 DX；LF 原生外殼則接受同源非首頁路徑（含 /dx/…）。
        if (!inner || (inner.origin !== DX && !(u.origin === hosts.lf && inner.origin === hosts.lf && !home(inner.pathname)))) return null;
        u = inner; continue;
      }
      if (key === 'lf' && open(path)) {
        u = parse(u.searchParams.get('u')); continue;
      }
      if (u.origin === DX && !proxy && track(path)) {
        const site = u.searchParams.get('site');
        if (site === 'dx') return DX + '/';
        if (site === 'ya' || site === 'sr') return hosts[site] + '/';
        return null;
      }
      // DX open.html uses an id, not the destination URL; caller must provide its active frame.
      if (u.origin === DX && !proxy && open(path)) return null;
      if (key || u.origin === DX) {
        if (u.searchParams.has('lfhome')) u.searchParams.delete('lfhome');
        // LF 主站分享 LF 自己的網址（2026-12-06 Darren 決定，隨平台搬遷切換生效；原本為 DX /lf/）
        if (key === 'lf' && home(path)) return hosts.lf + '/' + u.search + u.hash;
        if (proxy) return hosts[key] + path + u.search + u.hash;
      }
      return u.href;
    }
    return null;
  }
  return Object.freeze({ resolve });
});
