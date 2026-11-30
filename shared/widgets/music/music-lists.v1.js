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
    var data = { lists: [], current: '' }, saveTimer = null, listeners = [];
    function emit() { listeners.forEach(function (f) { try { f(data); } catch (_) {} }); }
    function save() {
      clearTimeout(saveTimer);
      saveTimer = setTimeout(function () { Promise.resolve(store && store.save && store.save(data)).catch(function () {}); }, 400);
      emit();
    }
    function ensure() {
      if (!data.lists.length) data.lists.push({ id: uid(), name: '我的清單', items: [] });
      if (!find(data.current)) data.current = data.lists[0].id;
    }
    function find(id) { return data.lists.filter(function (l) { return l.id === id; })[0] || null; }

    var api = {
      parseUrl: parseUrl,
      load: function () {
        return Promise.resolve(store && store.load && store.load()).catch(function () { return null; }).then(function (d) {
          if (d && Array.isArray(d.lists)) data = { lists: d.lists, current: d.current || '' };
          ensure(); emit(); return data;
        });
      },
      on: function (f) { listeners.push(f); },
      data: function () { return data; },
      current: function () { ensure(); return find(data.current); },
      select: function (id) { if (find(id)) { data.current = id; save(); } },
      addList: function (name, shared) { var l = { id: uid(), name: name || '新清單', items: [] }; if (shared) l.shared = true; data.lists.push(l); data.current = l.id; save(); return l; },
      renameList: function (id, name) { var l = find(id); if (l && name) { l.name = name; save(); } },
      removeList: function (id) { data.lists = data.lists.filter(function (l) { return l.id !== id; }); ensure(); save(); },
      // 加一首；已經在清單裡就不重複加。回傳 Promise<item|null>
      // song：使用者搜尋時打的歌名（找歌詞用，比影片標題準）
      addVideo: function (id, title, song) {
        var l = api.current();
        if (!ID_RE.test(id) || l.items.some(function (x) { return x.id === id; })) return Promise.resolve(null);
        var item = { id: id, title: title || 'YouTube 影片', thumb: thumb(id) };
        if (song) item.song = String(song).slice(0, 80);
        l.items.push(item); save();
        if (title) return Promise.resolve(item);
        return fetchTitle(id).then(function (t) { if (t) { item.title = t; save(); } return item; });
      },
      setTitle: function (id, title) {
        var hit = false;
        data.lists.forEach(function (l) { l.items.forEach(function (x) { if (x.id === id && x.title === 'YouTube 影片' && title) { x.title = title; hit = true; } }); });
        if (hit) save();
      },
      removeVideo: function (id) { var l = api.current(); l.items = l.items.filter(function (x) { return x.id !== id; }); save(); },
      move: function (from, to) {
        var it = api.current().items; if (to < 0 || to >= it.length) return;
        it.splice(to, 0, it.splice(from, 1)[0]); save();
      }
    };
    return api;
  }

  root.CLCMusicLists = { version: 1, create: create, parseUrl: parseUrl, thumb: thumb };
})(typeof window !== 'undefined' ? window : this);
