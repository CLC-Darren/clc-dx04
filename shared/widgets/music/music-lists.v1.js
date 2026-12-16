/*!
 * CLC 共用：音樂播放器 — 清單資料 v1 — clc-dx04/shared/widgets/music/music-lists.v1.js
 * 只管清單資料與 YouTube 網址解析，不管畫面。存哪裡由各站傳入 store：
 *   store = { load: () => Promise<data|null>, save: data => Promise }
 *   data  = { lists: [{ id, name, items: [{ id, title, thumb }] }], current: listId }
 */
(function (root) {
  'use strict';
  var ID_RE = /^[A-Za-z0-9_-]{11}$/;

  // 從網址或文字抓出影片 id 與清單 id（youtu.be、watch?v=、shorts、music.youtube.com、embed 都可以）。
  function parseUrl(text) {
    var s = String(text || '').trim(), out = { videoId: '', listId: '' };
    if (ID_RE.test(s)) { out.videoId = s; return out; }
    var u; try { u = new URL(/^https?:/i.test(s) ? s : 'https://' + s); } catch (_) { return out; }
    if (!/(^|\.)(youtube\.com|youtu\.be|youtube-nocookie\.com)$/i.test(u.hostname)) return out;
    var v = u.searchParams.get('v') || '';
    if (!v && /youtu\.be$/i.test(u.hostname)) v = u.pathname.slice(1).split('/')[0];
    if (!v) { var m = u.pathname.match(/\/(?:shorts|embed|live|v)\/([A-Za-z0-9_-]{11})/); if (m) v = m[1]; }
    if (ID_RE.test(v)) out.videoId = v;
    var l = u.searchParams.get('list') || '';
    if (/^[A-Za-z0-9_-]{10,64}$/.test(l) && !/^RD/.test(l)) out.listId = l;   // RD 開頭是自動合輯，無法匯入
    return out;
  }

  function thumb(id) { return 'https://i.ytimg.com/vi/' + id + '/mqdefault.jpg'; }

  // 用 oEmbed 抓歌名；抓不到就先用「YouTube 影片」，之後播放時再用播放器給的歌名補上。
  function fetchTitle(id) {
    var url = 'https://www.youtube.com/oembed?format=json&url=' + encodeURIComponent('https://www.youtube.com/watch?v=' + id);
    return fetch(url).then(function (r) { return r.ok ? r.json() : null; })
      .then(function (j) { return j && j.title ? String(j.title) : ''; })
      .catch(function () { return ''; });
  }

  function uid() { return Date.now().toString(36) + Math.random().toString(36).slice(2, 6); }

  function create(store) {
    var data = { lists: [], current: '' }, listeners = [], statusListeners = [], queue = Promise.resolve(), loaded = false, revision = 0, acknowledged = 0, disposed = false, refreshing = null, refreshPending = false, unsubscribe = null;
    function emit(reason) { if (!disposed) listeners.forEach(function (f) { try { f(data, reason); } catch (_) {} }); }
    function report(state, error) { statusListeners.forEach(function (f) { try { f(state, error); } catch (_) {} }); }
    function save() {
      if (!loaded || disposed) return Promise.reject(new Error('清單尚未完成讀取'));
      var snapshot = JSON.parse(JSON.stringify(data)), rev = ++revision;
      if (store && store.stage) { try { store.stage(snapshot); } catch (e) { console.warn('[音樂] 暫存失敗', e); } }
      report('saving');
      var job = queue.then(function () { if (disposed) throw new Error('帳號已切換'); return store && store.save ? store.save(snapshot) : undefined; });
      queue = job.catch(function () {});
      job.then(function () {
        acknowledged = Math.max(acknowledged, rev);
        if (rev === revision && !disposed) { report('saved'); if (refreshPending) api.refresh().catch(function () {}); }
      }, function (e) { if (rev === revision) report('save-error', e); });
      emit();
      return job;
    }
    function ensure() {
      if (!data.lists.length) data.lists.push({ id: uid(), name: '我的清單', items: [] });
      if (!find(data.current)) data.current = data.lists[0].id;
    }
    function find(id) { return data.lists.filter(function (l) { return l.id === id; })[0] || null; }

    function read() {
      if (disposed) return Promise.reject(new Error('帳號已切換'));
      if (refreshing) return refreshing;
      if (revision > acknowledged) { refreshPending = true; return queue; }
      refreshPending = false; loaded = false; report('loading');
      var oldCurrent = data.current;
      refreshing = Promise.resolve().then(function () { return store && store.load && store.load(); }).then(function (d) {
        if (disposed) throw new Error('帳號已切換');
        if (d != null && !Array.isArray(d.lists)) throw new Error('清單格式無效');
        data = d ? { lists: d.lists, current: d.current || '' } : { lists: [], current: '' };
        if (oldCurrent && find(oldCurrent)) data.current = oldCurrent;
        loaded = true; ensure(); emit('remote');
        if (d && d.pending === true) { revision++; report('save-error', new Error('有尚未同步的清單變更，請重試')); }
        else report('saved');
        if (!unsubscribe && store && store.subscribe) unsubscribe = store.subscribe(function () { api.refresh().catch(function () {}); });
        return data;
      }).catch(function (e) { if (!disposed) report('load-error', e); throw e; }).finally(function () { refreshing = null; if (refreshPending && loaded && revision === acknowledged && !disposed) api.refresh().catch(function () {}); });
      return refreshing;
    }
    var api = {
      parseUrl: parseUrl,
      load: read,
      refresh: function () {
        if (disposed) return Promise.resolve();
        if (refreshing || revision > acknowledged) { refreshPending = true; return refreshing || queue; }
        return read();
      },
      dispose: function () { disposed = true; loaded = false; if (unsubscribe) unsubscribe(); unsubscribe = null; listeners = []; statusListeners = []; },
      on: function (f) { listeners.push(f); },
      onSaveStatus: function (f) { statusListeners.push(f); },
      isLoaded: function () { return loaded && !disposed; },
      retry: function () { return loaded ? (revision > acknowledged ? save() : queue) : api.load(); },
      data: function () { return data; },
      current: function () { ensure(); return find(data.current); },
      select: function (id) { if (loaded && find(id)) { data.current = id; save(); } },
      addList: function (name, shared) { if (!loaded) return null; var l = { id: uid(), name: name || '新清單', items: [] }; if (shared) l.shared = true; data.lists.push(l); data.current = l.id; save(); return l; },
      renameList: function (id, name) { if (!loaded) return; var l = find(id); if (l && name) { l.name = name; save(); } },
      removeList: function (id) { if (!loaded) return; data.lists = data.lists.filter(function (l) { return l.id !== id; }); ensure(); save(); },
      // 加一首；已經在清單裡就不重複加。回傳 Promise<item|null>
      // song：使用者搜尋時打的歌名（找歌詞用，比影片標題準）
      addVideo: function (id, title, song) {
        if (!loaded) return Promise.reject(new Error('清單尚未完成讀取'));
        var l = api.current(), existing = l.items.filter(function (x) { return x.id === id; })[0];
        if (!ID_RE.test(id)) return Promise.resolve(null);
        if (existing) return revision > acknowledged ? api.retry().then(function () { return existing; }) : Promise.resolve(null);
        var item = { id: id, title: title || 'YouTube 影片', thumb: thumb(id) };
        if (song) item.song = String(song).slice(0, 80);
        l.items.push(item);
        return save().then(function () {
          if (!title) fetchTitle(id).then(function (t) { if (t && find(l.id) === l && l.items.indexOf(item) >= 0 && item.title === 'YouTube 影片') { item.title = t; save(); } });
          return item;
        });
      },
      setTitle: function (id, title) {
        if (!loaded) return;
        var hit = false;
        data.lists.forEach(function (l) { l.items.forEach(function (x) { if (x.id === id && x.title === 'YouTube 影片' && title) { x.title = title; hit = true; } }); });
        if (hit) save();
      },
      removeVideo: function (id) { if (!loaded) return; var l = api.current(); l.items = l.items.filter(function (x) { return x.id !== id; }); save(); },
      move: function (from, to) {
        if (!loaded) return;
        var it = api.current().items; if (from < 0 || from >= it.length || to < 0 || to >= it.length) return;
        it.splice(to, 0, it.splice(from, 1)[0]); save();
      }
    };
    return api;
  }

  root.CLCMusicLists = { version: 1, create: create, parseUrl: parseUrl, thumb: thumb };
})(typeof window !== 'undefined' ? window : this);
