/*!
 * CLC 共用：模糊搜尋 v1 — clc-dx04/shared/search/fuzzy-search.v1.js
 * 規則來自 YA 歌詞搜尋（clc-ya-portal/_worker.js 的 scoreName），兩邊分數要一致。
 * 比對順序：完全相同 → 開頭 → 包含 → 打錯字（字序對）→ 同音字 → 台灣口音（zh/z、l/n、ing/in…）→ 部分字相同。
 * 只管比對與排序，不管畫面、不碰資料庫；瀏覽器、Worker、Node 都能用。
 *
 * 用法：
 *   const fz = CLCFuzzy.create({ pinyinMap });          // pinyinMap 可省略（省略時沒有同音、口音比對）
 *   // 或：const fz = await CLCFuzzy.load('https://clc-ya-portal.pages.dev/lyrics-db/pinyin-map.json');
 *   fz.search('神本偉大', items, {                        // items：任何陣列
 *     names: it => [it.title, ...(it.aliases || [])],     // 每筆可以有好幾個名稱（第一個是正名）
 *     min: 150, limit: 20                                 // 分數門檻（預設 150）、最多幾筆
 *   });                                                   // → [{ item, score, name }]，分數高的在前
 *   fz.score(q, '奇異恩典');                              // 單筆分數 0–1000
 *   fz.match(q, '奇異恩典');                              // → { score, kind }（kind 見 scoreName 上方註解；SR Serve 用來顯示比對原因）
 *   CLCFuzzy.create({ pinyin: s => pinyinPro.pinyin(s, {toneType:'none', type:'array'}) }) // 人名用 pinyin-pro 查拼音（SR Serve）
 * 同一批 items 重複搜尋時，名稱會自動快取（items 換了陣列就重算）。
 */
(function (root) {
  'use strict';

  // 與 YA _worker.js / import_word_lyrics.py 的 VARIANTS 一致。
  var VARIANTS = { '祢': '你', '袮': '你', '妳': '你', '祂': '他', '她': '他', '牠': '他',
    '臺': '台', '裏': '裡', '着': '著', '爲': '為', '峯': '峰', '綫': '線' };
  var VARIANT_RE = new RegExp('[' + Object.keys(VARIANTS).join('') + ']', 'g');
  var CJK_RE = /[㐀-鿿]/;
  var TOKEN_RE = /[㐀-鿿]|[a-z]+|[0-9]+/g;

  function variants(s) { return s.replace(VARIANT_RE, function (c) { return VARIANTS[c]; }); }
  function lower(s) { return variants(String(s == null ? '' : s).normalize('NFKC').toLowerCase()); }
  function norm(s) { return lower(s).replace(/[^\p{L}\p{N}]+/gu, ''); }
  function tokens(s) { return lower(s).match(TOKEN_RE) || []; }
  function fuzzySyllable(s) {
    return s.replace(/^zh/, 'z').replace(/^ch/, 'c').replace(/^sh/, 's')
      .replace(/^l/, 'n').replace(/^fu/, 'hu').replace(/ing$/, 'in').replace(/eng$/, 'en');
  }
  function uniq(a) { return a.filter(function (v, i) { return a.indexOf(v) === i; }); }

  function segmentPinyin(token, valid) {
    var memo = {};
    function go(i) {
      if (i === token.length) return [];
      if (i in memo) return memo[i];
      for (var len = Math.min(6, token.length - i); len >= 1; len--) {
        var part = token.slice(i, i + len);
        if (valid.has(part)) {
          var rest = go(i + len);
          if (rest) return (memo[i] = [part].concat(rest));
        }
      }
      return (memo[i] = null);
    }
    return go(0);
  }

  function matchAt(S, T, off) { return S.every(function (alts, j) { return alts.indexOf(T[off + j]) >= 0; }); }
  function syllableMatch(S, T) {
    if (!S.length || !T.length) return null;
    if (S.length <= T.length && matchAt(S, T, 0)) return S.length === T.length ? 'whole' : 'prefix';
    for (var off = 1; off + S.length <= T.length; off++) if (matchAt(S, T, off)) return 'sub';
    if (S.length >= 2) {
      var j = 0;
      T.forEach(function (t) { if (j < S.length && S[j].indexOf(t) >= 0) j++; });
      if (j === S.length) return 'subseq';
    }
    return null;
  }
  function bigrams(items) {
    var out = new Map();
    for (var i = 0; i < items.length - 1; i++) {
      var k = items[i] + '\u0001' + items[i + 1];
      out.set(k, (out.get(k) || 0) + 1);
    }
    return out;
  }
  function dice(a, b) {
    var total = 0, overlap = 0;
    a.forEach(function (v) { total += v; });
    b.forEach(function (v) { total += v; });
    if (!total) return 0;
    a.forEach(function (v, k) { if (b.has(k)) overlap += Math.min(v, b.get(k)); });
    return (2 * overlap) / total;
  }
  function isSubsequence(needle, hay) {
    var j = 0;
    hay.forEach(function (c) { if (j < needle.length && c === needle[j]) j++; });
    return j === needle.length;
  }

  // 與 YA scoreName() 相同的分數表。
  // 回傳分數；第三個參數有給時，會把得分最高那條規則寫進 out.kind
  // kind：exact 完全相同｜prefix 開頭｜contains 包含｜sound 同音｜accent 口音｜similar 打錯字／部分字
  function scoreName(query, name, out) {
    var q = query.text, t = name.text, best = 0, kind = '';
    function take(n, k) { if (n > best) { best = n; kind = k; } }
    var res = scoreRules(query, name, q, t, take);
    if (out) out.kind = kind;
    return res === undefined ? best : res;
  }
  function scoreRules(query, name, q, t, take) {
    var best = 0, take0 = take;
    take = function (n, k) { if (n > best) best = n; take0(n, k); };
    var gap = Math.min(Math.abs(t.length - q.length), 50);
    if (q && t) {
      if (t === q) take(1000, 'exact');
      else if (t.indexOf(q) === 0) take(900 - gap, 'prefix');
      else if (t.indexOf(q) >= 0) take(800 - gap, 'contains');
      else if (q.length >= 3 && t.length >= 3 && q.indexOf(t) >= 0) take(650 - Math.min(q.length - t.length, 50), 'similar');
      if (q.length >= 2 && Array.from(q).length === q.length && isSubsequence(Array.from(q), Array.from(t))) take(600 - gap, 'similar');
    }
    var ex = syllableMatch(query.exact, name.exact);
    if (ex) take({ whole: 850, prefix: 760, sub: 700, subseq: 560 }[ex] - gap, ex === 'subseq' ? 'similar' : 'sound');
    var fz = syllableMatch(query.fuzzy, name.fuzzy);
    if (fz) take({ whole: 640, prefix: 580, sub: 540, subseq: 420 }[fz] - gap, fz === 'subseq' ? 'similar' : 'accent');
    if (best >= 400 || q.length < 2) return;

    var qChars = uniq(Array.from(q)), tChars = new Set(Array.from(t));
    if (qChars.length >= 3) {
      var coverage = qChars.filter(function (c) { return tChars.has(c); }).length / qChars.length;
      if (coverage >= 0.67) take(200 + 100 * coverage, 'similar');
    }
    var textDice = dice(bigrams(Array.from(q)), bigrams(Array.from(t)));
    if (textDice >= 0.4) take(250 + 250 * textDice, 'similar');
    if (query.fuzzy.length >= 2 && name.fuzzy.length >= 2) {
      var sylDice = dice(bigrams(query.fuzzy.map(function (a) { return a[0]; })), bigrams(name.fuzzy));
      if (sylDice >= 0.5) take(200 + 200 * sylDice, 'similar');
    }
  }

  function create(opts) {
    opts = opts || {};
    var pm = opts.pinyinMap || {};
    var map = pm.schema_version === 1 && pm.map ? pm.map : pm;   // 可傳整個 pinyin-map.json 或其中的 map
    var valid = new Set();
    Object.keys(map).forEach(function (k) { String(map[k]).split(',').forEach(function (r) { valid.add(r); }); });

    // opts.pinyin(text) → 每個中文字一個拼音（例如 pinyin-pro，依上下文讀音）；有給就不用 pinyinMap 查字
    function cjkPinyin(toks) {
      if (!opts.pinyin) return null;
      var cjk = toks.filter(function (t) { return CJK_RE.test(t); });
      var py = cjk.length ? (opts.pinyin(cjk.join('')) || []) : [];
      var i = 0;
      return toks.map(function (t) { return CJK_RE.test(t) ? String(py[i++] || t).toLowerCase() : null; });
    }
    function prepareName(title) {
      var toks = tokens(title), py = cjkPinyin(toks);
      var exact = toks.map(function (t, i) {
        if (py && py[i]) return py[i];
        return CJK_RE.test(t) && map[t] ? String(map[t]).split(',')[0] : t;
      });
      return { title: title, text: norm(title), exact: exact, fuzzy: exact.map(fuzzySyllable) };
    }
    function prepareQuery(q) {
      var sets = [], qt = tokens(q), py = cjkPinyin(qt);
      qt.forEach(function (t, i) {
        if (py && py[i]) sets.push([py[i]]);
        else if (CJK_RE.test(t)) sets.push(map[t] ? String(map[t]).split(',') : [t]);
        else if (/^[a-z]+$/.test(t)) {
          var seg = valid.size ? segmentPinyin(t, valid) : null;
          if (seg) seg.forEach(function (s) { sets.push([s]); }); else sets.push([t]);
        } else sets.push([t]);
      });
      return { text: norm(q), exact: sets, fuzzy: sets.map(function (a) { return uniq(a.map(fuzzySyllable)); }) };
    }

    var cache = { items: null, names: null, prepared: null };
    function search(q, items, o) {
      o = o || {};
      var namesOf = o.names || function (it) { return [typeof it === 'string' ? it : it.title]; };
      var min = o.min == null ? 150 : o.min;
      var query = prepareQuery(q);
      if (!query.text && !query.exact.length) return [];
      if (cache.items !== items || cache.names !== namesOf) {
        cache = { items: items, names: namesOf, prepared: items.map(function (it) {
          return (namesOf(it) || []).filter(Boolean).map(prepareName);
        }) };
      }
      var out = [];
      cache.prepared.forEach(function (names, i) {
        var best = 0, hit = null;
        names.forEach(function (n, k) {
          var s = scoreName(query, n) - (k === 0 ? 0 : 5);   // 別名比正名少 5 分
          if (s > best) { best = s; hit = n.title; }
        });
        if (best >= min) out.push({ item: items[i], score: Math.round(best), name: hit });
      });
      out.sort(function (a, b) { return b.score - a.score; });
      return o.limit ? out.slice(0, o.limit) : out;
    }

    return {
      search: search,
      score: function (q, title) { return Math.round(scoreName(prepareQuery(q), prepareName(title))); },
      match: function (q, title) { var o = {}; var s = Math.round(scoreName(prepareQuery(q), prepareName(title), o)); return { score: s, kind: s > 0 ? o.kind : '' }; },
      prepareQuery: prepareQuery, prepareName: prepareName, scoreName: scoreName
    };
  }

  function load(url, opts) {
    return fetch(url).then(function (r) { return r.ok ? r.json() : null; }).catch(function () { return null; })
      .then(function (pinyinMap) { return create(Object.assign({}, opts, { pinyinMap: pinyinMap })); });
  }

  var api = { version: 1, create: create, load: load, norm: norm };
  root.CLCFuzzy = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof window !== 'undefined' ? window : typeof self !== 'undefined' ? self : this);
