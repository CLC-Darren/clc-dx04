/*
 * DX App 櫃「開放站台」的接收端（2026-12-07）：YA、SR 首頁 App 格子顯示 DX 開放給本站的 App。
 * 由 home-apps.v1.js 自動載入；資料來自 DX Worker /api/shared-apps?site=（邊緣快取 60 秒）。
 * - 本站清單（system_config/home_apps）只存 DX App 的「位置」：{ id:'dx:<DX 的 id>', ref:'dx', pos }，
 *   名稱、網址、圖示一律以 DX 為準；DX 取消開放後，這一格自動消失。
 * - DX App 不能在本站移除（到 DX App 櫃取消勾選）；但本站可以只改「名稱（含換行）」，存成 name 覆蓋 DX 的名稱，清空就回到 DX 的名稱。
 * 用法：clcSharedApps.items(site) 取目前清單（先用本機快取）；更新時發出 window 事件 'clc-shared-apps'。
 */
(function (root) {
  'use strict';
  const PREFIX = 'dx:';
  const API = 'https://clc-dx04.pages.dev/api/shared-apps?site=';
  const isRef = a => !!a && (a.ref === 'dx' || String(a.id || '').startsWith(PREFIX));

  // 本站清單＋DX 開放清單 → 畫面用的清單。已存位置的照位置，新開放的排到最後的空格。
  function merge(local, shared) {
    const byId = new Map((shared || []).map(a => [PREFIX + a.id, a]));
    const used = new Set(), out = [];
    for (const a of local || []) {
      if (!a || !a.id) continue;
      if (!isRef(a)) { out.push(a); continue; }
      const src = byId.get(a.id);
      if (!src || used.has(a.id)) continue;
      used.add(a.id);
      out.push(Object.assign({}, src, { id: a.id, fromDx: true }, a.name ? { name: a.name, ownName: a.name } : {}, Number.isInteger(a.pos) ? { pos: a.pos } : {}));
    }
    for (const [id, src] of byId) if (!used.has(id)) out.push(Object.assign({}, src, { id, fromDx: true }));
    return out;
  }
  // 存檔前：DX App 只留 id 與位置
  function strip(items) {
    return (items || []).map(a => !isRef(a) ? a : Object.assign({ id: a.id, ref: 'dx' }, a.ownName ? { name: a.ownName } : {}, Number.isInteger(a.pos) ? { pos: a.pos } : {}));
  }

  const api = { PREFIX, isRef, merge, strip };
  if (typeof module === 'object' && module.exports) { module.exports = api; return; }

  const lists = {}, loading = {};
  const key = site => 'clc_' + site + '_dx_shared_apps';
  api.items = function (site) {
    if (!lists[site]) {
      try { const c = JSON.parse(localStorage.getItem(key(site)) || 'null'); lists[site] = Array.isArray(c) ? c : []; } catch (_) { lists[site] = []; }
      api.refresh(site);
    }
    return lists[site];
  };
  api.refresh = function (site) {
    if (loading[site]) return loading[site];
    loading[site] = fetch(API + encodeURIComponent(site), { cache: 'no-cache' })
      .then(r => r.json())
      .then(b => {
        if (!b || !b.ok || !Array.isArray(b.items)) return;
        const before = JSON.stringify(lists[site] || []);
        lists[site] = b.items;
        try { localStorage.setItem(key(site), JSON.stringify(b.items)); } catch (_) {}
        if (JSON.stringify(b.items) !== before) root.dispatchEvent(new CustomEvent('clc-shared-apps', { detail: { site } }));
      })
      .catch(err => console.warn('DX 開放 App 讀取失敗（沿用快取）', err))
      .finally(() => { setTimeout(() => { loading[site] = null; }, 60000); });
    return loading[site];
  };
  root.clcSharedApps = api;
})(typeof window === 'object' ? window : globalThis);
