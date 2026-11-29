/*!
 * CLC 共用：分開存、合起來讀 v1 — clc-dx04/shared/auth/split-store.v1.js
 * 目的：讓資料庫規則能「照負責項目」把關（像 Google Sheets 鎖欄位，繞不過去）。
 *   一份資料拆成：主檔（只有 Admin 能寫）＋子集合 parts/{key}（各項目一份，負責人能寫自己那份）。
 *   讀的時候自動合回一份；存的時候只寫「有改到、而且你有權限寫」的那幾份。
 * 只管讀寫流程，不管畫面；資料怎麼拆／怎麼合由各 App 傳入。
 *
 * 用法：
 *   const store = CLCSplitStore.create({
 *     doc: db.collection('xxx').doc(id),       // 主檔
 *     parts: 'parts',                          // 子集合名稱（預設 parts）
 *     split: data => ({ core, parts: { key: obj } }),   // 一份 → 主檔＋各份
 *     canWriteCore: () => bool,
 *     canWritePart: key => bool,
 *     stamp: () => firebase.firestore.FieldValue.serverTimestamp()  // 會寫進 updatedAt
 *   });
 *   const stop = store.subscribe((core, parts) => { ... }, err => { ... });
 *     // core：主檔資料或 null；parts：{ key: data }。雲端兩邊都讀到才呼叫，之後有變動就再呼叫。
 *   await store.save(data);   // 回傳 { wrote: 幾份, skipped: 沒權限沒寫的份數 }
 *
 * Firestore 規則範本（主檔 Admin、各份照負責人）：
 *   match /xxx/{id} { allow create, update: if isAdmin() && ...; }
 *   match /xxx/{id}/parts/{key} {
 *     allow read: if true;
 *     allow create, update: if (isAdmin() || assignCan(key)) && request.resource.data.updatedAt == request.time;
 *   }
 *   （assignCan 見 assign-editors.v1.js 檔頭）
 */
(function (root) {
  'use strict';
  function strip(d) { var o = Object.assign({}, d || {}); delete o.updatedAt; return JSON.stringify(o); }

  function create(opt) {
    var partsName = opt.parts || 'parts';
    var last = { core: null, parts: {} };   // 雲端最後一次的內容（比對用）

    function subscribe(onData, onError) {
      var core, parts, coreOk = false, partsOk = false;
      function emit() { if (coreOk && partsOk) onData(core, parts); }
      var u1 = opt.doc.onSnapshot({ includeMetadataChanges: true }, function (snap) {
        if (snap.metadata.fromCache || snap.metadata.hasPendingWrites) return;
        core = snap.exists ? snap.data() : null;
        last.core = core ? strip(core) : null;
        coreOk = true; emit();
      }, onError);
      var u2 = opt.doc.collection(partsName).onSnapshot({ includeMetadataChanges: true }, function (qs) {
        if (qs.metadata.fromCache || qs.metadata.hasPendingWrites) return;
        parts = {}; last.parts = {};
        qs.forEach(function (d) { parts[d.id] = d.data(); last.parts[d.id] = strip(d.data()); });
        partsOk = true; emit();
      }, onError);
      return function () { u1(); u2(); };
    }

    async function save(data) {
      var s = opt.split(data), wrote = 0, skipped = 0, jobs = [];
      var stamp = opt.stamp ? opt.stamp() : new Date();
      Object.keys(s.parts || {}).forEach(function (key) {
        var json = strip(s.parts[key]);
        if (json === last.parts[key]) return;
        if (!opt.canWritePart(key)) { skipped++; return; }
        jobs.push(opt.doc.collection(partsName).doc(key).set(Object.assign({}, s.parts[key], { updatedAt: stamp }))
          .then(function () { last.parts[key] = json; wrote++; }));
      });
      await Promise.all(jobs);               // 先寫各份，再寫主檔
      if (s.core && strip(s.core) !== last.core) {
        if (opt.canWriteCore()) {
          var cj = strip(s.core);
          await opt.doc.set(Object.assign({}, s.core, { updatedAt: stamp }), { merge: true });
          last.core = cj; wrote++;
        } else skipped++;
      }
      return { wrote: wrote, skipped: skipped };
    }

    return { subscribe: subscribe, save: save };
  }

  root.CLCSplitStore = { version: 1, create: create };
})(typeof window !== 'undefined' ? window : this);
