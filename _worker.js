/*
  CLC DX04 總控台 - 轉送 Worker（Cloudflare Pages Advanced mode）
  讓各分站掛在 DX04 同一個網域底下，共用登入及站內導覽：
    /ya/*  → https://clc-ya-portal.pages.dev/*
    /sr/*  → https://clc-sr-portal.pages.dev/*
    /api/site-info → 讀取任一網站的名稱與 App 圖示（見下方）
    /events/christmas-2026/api/meal-review-notify → 聖誕季餐點修改通知信（Resend）
    /api/yt-search → YouTube 搜歌（金鑰 YT_API_KEY_LF／YT_API_KEY_YA，快取 KV 繫結 YT_CACHE＝namespace yt-cache）
    其他   → DX04 自己的靜態檔
  轉送時會拿掉 /ya、/sr 前綴，分站自己的 _worker.js（/api/...）不用修改。
  新增分站時，在這裡登記代理網址，並在 clc-sso.js 的 SITES 登記層級。
*/

const SITES = {
  ya: 'https://clc-ya-portal.pages.dev',
  sr: 'https://clc-sr-portal.pages.dev',
  lf: 'https://linfamily.pages.dev' // LinFamily（不在左右滑切站裡）
};

function matchSite(pathname) {
  const m = pathname.match(/^\/([a-z0-9-]+)(\/.*)?$/i);
  if (!m) return null;
  const key = m[1].toLowerCase();
  if (!Object.prototype.hasOwnProperty.call(SITES, key)) return null;
  return { key, prefix: '/' + key, rest: m[2] || '' };
}

// 分站回應的轉址（例如 Cloudflare Pages 把 /venue.html 轉成 /venue）改寫回 DX04 底下，避免跳出 DX04。
function rewriteLocation(location, upstreamUrl, prefix, ownOrigin) {
  let target;
  try { target = new URL(location, upstreamUrl); } catch (_) { return location; }
  if (target.origin !== new URL(upstreamUrl).origin) return location; // 外部網址（例如 Google 登入）照舊
  return ownOrigin + prefix + target.pathname + target.search + target.hash;
}

async function proxy(request, site, url) {
  const upstreamBase = SITES[site.key];
  const upstreamUrl = upstreamBase + site.rest + url.search;

  const headers = new Headers(request.headers);
  headers.delete('host');
  const rewriteManifest = request.method === 'GET' && site.rest === '/manifest.json' &&
    (site.key === 'ya' || site.key === 'sr');
  if (rewriteManifest) {
    headers.delete('if-none-match');
    headers.delete('if-modified-since');
  }
  // 分站的上傳 API 會檢查 Origin 必須是自己的網域；從 DX04 發出的請求視同分站本身。
  if (headers.get('origin') === url.origin) headers.set('origin', upstreamBase);

  const init = { method: request.method, headers, redirect: 'manual' };
  if (request.method !== 'GET' && request.method !== 'HEAD') init.body = request.body;

  const upstream = await fetch(upstreamUrl, init);

  // Manifest 的相對 id 以 start_url 的 origin 為基準，並不跟著轉送路徑。
  // 保留已安裝 LF 的根 id，避免 YA／SR 被當成同一個 App 的品牌更新。
  if (rewriteManifest && upstream.ok) {
    const manifest = await upstream.json();
    return Response.json({ ...manifest, id: site.prefix + '/' }, {
      headers: { 'Content-Type': 'application/manifest+json', 'Cache-Control': 'no-cache' }
    });
  }

  const location = upstream.headers.get('location');
  if (!location) return injectSso(upstream, site.key);

  const outHeaders = new Headers(upstream.headers);
  outHeaders.set('location', rewriteLocation(location, upstreamUrl, site.prefix, url.origin));
  return new Response(upstream.body, {
    status: upstream.status,
    statusText: upstream.statusText,
    headers: outHeaders
  });
}

// 分站的 HTML 頁面自動插入 DX04 單一登入程式（/clc-sso.js），分站程式不用修改。
function injectSso(res, key) {
  const type = res.headers.get('content-type') || '';
  if (res.status !== 200 || type.indexOf('text/html') === -1 || typeof HTMLRewriter === 'undefined') return res;
  return new HTMLRewriter().on('head', {
    element(el) { el.append(`<script src="/clc-site-enter.js?v=20261129h"></script><script src="/clc-sso.js?v=20261129-snap8" data-clc-site="${key}" defer></script>` + LF_BACK, { html: true }); }
  }).transform(res);
}

// 從 LinFamily 點進來時顯示淡淡的圓形 🏠 回首頁鈕（DX04 本身與各分站的 HTML 都插入）。
const LF_BACK = '<script src="https://linfamily.pages.dev/js/scrollbars.js?v=20261118-1"></script><script src="/lf-back.js?v=15" defer></script>';
function injectLfBack(res) {
  const type = res.headers.get('content-type') || '';
  if (res.status !== 200 || type.indexOf('text/html') === -1 || typeof HTMLRewriter === 'undefined') return res;
  return new HTMLRewriter().on('head', { element(el) { el.append(LF_BACK, { html: true }); } }).transform(res);
}

/* ---------- /api/site-info：讀取任一網站的名稱與 App 圖示（總控台「分站入口」新增時使用） ----------
  瀏覽器因 CORS 不能直接讀別的網站，所以由這裡代讀。順序和手機「加入主畫面」相同：
  manifest 圖示 → apple-touch-icon → 其他 icon → 網站根目錄常見檔名 → Google 圖示服務。
  另回傳 embeddable：對方網站是否允許被 DX04 內嵌（不允許的網站在總控台會直接開新分頁）。
  只接受 http(s) 公開網址；讀取有大小與時間上限；結果快取 1 天。 */
const SITE_INFO_UA = 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0 Safari/537.36 CLC-DX04';

function siteInfoAllowed(u) {
  if (u.protocol !== 'https:' && u.protocol !== 'http:') return false;
  if (u.username || u.password) return false;
  const h = u.hostname.toLowerCase();
  if (!h.includes('.') || h.startsWith('[') || h === 'localhost') return false;
  if (/\.(localhost|local|internal|lan|home|corp)$/.test(h)) return false;
  const m = h.match(/^(\d+)\.(\d+)\.(\d+)\.(\d+)$/);
  if (m) {
    const [a, b] = [Number(m[1]), Number(m[2])];
    if (a === 0 || a === 10 || a === 127 || a >= 224 || (a === 169 && b === 254) ||
        (a === 172 && b >= 16 && b <= 31) || (a === 192 && b === 168) || (a === 100 && b >= 64 && b <= 127)) return false;
  }
  return true;
}

async function siteInfoFetch(url, ms, accept) {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), ms);
  try {
    return await fetch(url, {
      redirect: 'follow',
      signal: ctrl.signal,
      headers: { 'user-agent': SITE_INFO_UA, 'accept': accept, 'accept-language': 'zh-TW,zh;q=0.9,en;q=0.8' }
    });
  } finally { clearTimeout(timer); }
}

async function siteInfoText(res, max) {
  if (!res.body) return '';
  const reader = res.body.getReader();
  const decoder = new TextDecoder();
  let out = '', size = 0;
  while (size < max) {
    const { done, value } = await reader.read();
    if (done) break;
    size += value.byteLength;
    out += decoder.decode(value, { stream: true });
  }
  try { reader.cancel(); } catch (_) {}
  return out;
}

function siteInfoDecode(s) {
  return String(s || '').replace(/&(#x[0-9a-f]+|#\d+|amp|quot|apos|lt|gt|nbsp);/gi, (m, e) => {
    const k = e.toLowerCase();
    if (k[0] === '#') { const n = k[1] === 'x' ? parseInt(k.slice(2), 16) : parseInt(k.slice(1), 10); try { return String.fromCodePoint(n); } catch (_) { return m; } }
    return { amp: '&', quot: '"', apos: "'", lt: '<', gt: '>', nbsp: ' ' }[k] || m;
  });
}

function siteInfoAttrs(tag) {
  const out = {};
  const re = /([\w:-]+)\s*=\s*("([^"]*)"|'([^']*)'|([^\s"'>]+))/g;
  let m;
  while ((m = re.exec(tag))) out[m[1].toLowerCase()] = siteInfoDecode(m[3] ?? m[4] ?? m[5] ?? '');
  return out;
}

function siteInfoSize(sizes, href) {
  const s = String(sizes || '').toLowerCase();
  if (s.includes('any') || /\.svg(\?|#|$)/i.test(href || '')) return 1024;
  let best = 0;
  s.split(/\s+/).forEach(p => { const m = p.match(/^(\d+)x(\d+)$/); if (m) best = Math.max(best, Number(m[1])); });
  return best;
}

function siteInfoParseHtml(html, base) {
  const head = html.slice(0, 400000);
  const info = { links: [], meta: {}, title: '', manifest: '' };
  const abs = (h) => { try { return new URL(h, base).href; } catch (_) { return ''; } };
  let baseHref = base;
  const baseTag = head.match(/<base\b[^>]*>/i);
  if (baseTag) { const b = siteInfoAttrs(baseTag[0]).href; if (b) baseHref = abs(b) || base; }
  const absB = (h) => { try { return new URL(h, baseHref).href; } catch (_) { return ''; } };
  for (const m of head.matchAll(/<link\b[^>]*>/gi)) {
    const a = siteInfoAttrs(m[0]);
    const rel = String(a.rel || '').toLowerCase().split(/\s+/);
    if (!a.href) continue;
    if (rel.includes('manifest')) { if (!info.manifest) info.manifest = absB(a.href); continue; }
    if (rel.includes('mask-icon')) continue;
    const kind = rel.some(r => r.startsWith('apple-touch-icon')) ? 'apple' : (rel.includes('icon') ? 'icon' : '');
    if (!kind) continue;
    const href = absB(a.href);
    if (href) info.links.push({ kind, href, size: siteInfoSize(a.sizes, href) || (kind === 'apple' ? 180 : 32) });
  }
  for (const m of head.matchAll(/<meta\b[^>]*>/gi)) {
    const a = siteInfoAttrs(m[0]);
    const key = String(a.property || a.name || '').toLowerCase();
    if (key && a.content && !info.meta[key]) info.meta[key] = a.content.trim();
  }
  const t = head.match(/<title[^>]*>([\s\S]*?)<\/title>/i);
  if (t) info.title = siteInfoDecode(t[1]).replace(/\s+/g, ' ').trim();
  return info;
}

function siteInfoCleanName(s) {
  let n = String(s || '').replace(/\s+/g, ' ').trim();
  const parts = n.split(/\s*[|｜–—·]\s*|\s+-\s+/).filter(Boolean);
  if (parts.length > 1 && parts[0].length >= 2) n = parts[0];
  return n.slice(0, 30);
}

// 判斷網站是否允許被 DX04 內嵌（iframe）：看 CSP frame-ancestors，沒有的話看 X-Frame-Options。
function siteInfoSourceMatches(src, origin) {
  const s = src.trim().replace(/^'|'$/g, '').toLowerCase();
  if (!s) return false;
  if (s === '*') return true;
  const o = new URL(origin);
  if (/^[a-z][a-z0-9+.-]*:$/.test(s)) return s === o.protocol;
  const m = s.match(/^(?:([a-z][a-z0-9+.-]*):\/\/)?(\*\.)?([^/:]+)(?::(\d+|\*))?/);
  if (!m) return false;
  if (m[1] && m[1] + ':' !== o.protocol) return false;
  if (!m[1] && o.protocol !== 'https:' && o.protocol !== 'http:') return false;
  const host = o.hostname.toLowerCase();
  if (m[2]) return host.endsWith('.' + m[3]);
  return host === m[3];
}
function siteInfoEmbeddable(headers, pageOrigin, ancestorOrigin) {
  const csp = headers.get('content-security-policy') || '';
  let governed = false, allowed = true;
  csp.split(',').forEach(policy => {
    const dir = policy.split(';').map(d => d.trim()).find(d => /^frame-ancestors(\s|$)/i.test(d));
    if (!dir) return;
    governed = true;
    const sources = dir.split(/\s+/).slice(1);
    const ok = sources.some(src => {
      const v = src.toLowerCase();
      if (v === "'none'") return false;
      if (v === "'self'") return pageOrigin === ancestorOrigin;
      return siteInfoSourceMatches(src, ancestorOrigin);
    });
    if (!ok) allowed = false;
  });
  if (governed) return allowed;
  const xfo = (headers.get('x-frame-options') || '').trim().toLowerCase();
  if (!xfo) return true;
  if (xfo === 'sameorigin') return pageOrigin === ancestorOrigin;
  return false;
}

async function siteInfoIsImage(url) {
  try {
    const res = await siteInfoFetch(url, 5000, 'image/avif,image/webp,image/png,image/svg+xml,image/*;q=0.8');
    const type = (res.headers.get('content-type') || '').toLowerCase();
    try { if (res.body) res.body.cancel(); } catch (_) {}
    return res.ok && (type.startsWith('image/') ||
      (type.includes('octet-stream') && /\.(png|ico|jpe?g|webp|svg|gif)(\?|$)/i.test(url)));
  } catch (_) { return false; }
}

async function siteInfo(target, ancestorOrigin) {
  const page = await siteInfoFetch(target.href, 8000, 'text/html,application/xhtml+xml;q=0.9,*/*;q=0.5');
  const finalUrl = page.url || target.href;
  const final = new URL(finalUrl);
  const type = (page.headers.get('content-type') || '').toLowerCase();
  const html = page.ok && (type.includes('html') || !type) ? await siteInfoText(page, 600000) : '';
  const info = siteInfoParseHtml(html, finalUrl);
  const embeddable = page.ok ? siteInfoEmbeddable(page.headers, final.origin, ancestorOrigin) : false;

  let manifest = null;
  const manifestUrl = info.manifest || '';
  if (manifestUrl) {
    try {
      const r = await siteInfoFetch(manifestUrl, 5000, 'application/manifest+json,application/json;q=0.9,*/*;q=0.5');
      if (r.ok) manifest = JSON.parse(await siteInfoText(r, 200000));
    } catch (_) { manifest = null; }
  }

  const candidates = [];
  const add = (href) => { if (href && !candidates.includes(href)) candidates.push(href); };
  const mIcons = (manifest && Array.isArray(manifest.icons) ? manifest.icons : [])
    .filter(i => i && typeof i.src === 'string')
    .map(i => {
      let href = ''; try { href = new URL(i.src, manifestUrl).href; } catch (_) {}
      const purpose = String(i.purpose || 'any').toLowerCase();
      return { href, size: siteInfoSize(i.sizes, i.src), any: purpose.split(/\s+/).includes('any') };
    })
    .filter(i => i.href);
  mIcons.filter(i => i.any).sort((a, b) => b.size - a.size).forEach(i => add(i.href));
  info.links.filter(l => l.kind === 'apple').sort((a, b) => b.size - a.size).forEach(l => add(l.href));
  mIcons.filter(i => !i.any).sort((a, b) => b.size - a.size).forEach(i => add(i.href));
  info.links.filter(l => l.kind === 'icon' && l.size >= 64).sort((a, b) => b.size - a.size).forEach(l => add(l.href));
  add(final.origin + '/apple-touch-icon.png');
  info.links.filter(l => l.kind === 'icon' && l.size < 64).sort((a, b) => b.size - a.size).forEach(l => add(l.href));
  add(final.origin + '/favicon.ico');

  for (const image of [info.meta['og:image'], info.meta['twitter:image']]) {
    try { if (image) add(new URL(image, finalUrl).href); } catch (_) {}
  }

  let icon = '';
  for (const c of candidates.slice(0, 10)) {
    let ok = false;
    try { ok = siteInfoAllowed(new URL(c)) && await siteInfoIsImage(c); } catch (_) { ok = false; }
    if (ok) { icon = c; break; }
  }
  // 沒有可用圖片時交由前端顯示文字備援，不使用整個網域的 Google 圖示。

  const m = info.meta;
  const name = siteInfoCleanName(
    (manifest && (manifest.short_name || manifest.name)) ||
    m['application-name'] || m['apple-mobile-web-app-title'] || m['og:site_name'] ||
    info.title || final.hostname.replace(/^www\./, '')
  );
  return { ok: true, url: finalUrl, name, icon, embeddable };
}

async function handleSiteInfo(request, ctx) {
  const json = (body, status = 200, cache = 'no-store') => new Response(JSON.stringify(body), {
    status, headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': cache, 'access-control-allow-origin': '*' }
  });
  if (request.method !== 'GET') return json({ ok: false, error: 'method' }, 405);
  const reqUrl = new URL(request.url);
  // 其他網站（例如 LinFamily）也可以呼叫；embeddable 以呼叫端網域判斷能否被它內嵌。
  let ancestor = reqUrl.origin;
  try { const o = request.headers.get('origin'); if (o && /^https?:\/\//.test(o)) ancestor = new URL(o).origin; } catch (_) {}
  let raw = (reqUrl.searchParams.get('url') || '').trim();
  if (raw && !/^https?:\/\//i.test(raw)) raw = 'https://' + raw;
  let target;
  try { target = new URL(raw); } catch (_) { return json({ ok: false, error: '網址格式不正確' }, 400); }
  if (!siteInfoAllowed(target)) return json({ ok: false, error: '只接受公開的 http(s) 網址' }, 400);
  target.hash = '';

  const cache = typeof caches !== 'undefined' ? caches.default : null;
  const cacheKey = new Request(reqUrl.origin + '/api/site-info?v=3&url=' + encodeURIComponent(target.href) + (ancestor === reqUrl.origin ? '' : '&anc=' + encodeURIComponent(ancestor)));
  const fresh = reqUrl.searchParams.get('refresh') === '1';
  if (cache && !fresh) { const hit = await cache.match(cacheKey); if (hit) return hit; }
  try {
    const info = await siteInfo(target, ancestor);
    const out = json(info, 200, 'public, max-age=' + (info.icon ? 86400 : 300));
    if (cache && ctx && ctx.waitUntil) ctx.waitUntil(cache.put(cacheKey, out.clone()));
    return out;
  } catch (err) {
    return json({ ok: false, error: '讀取不到這個網站', url: target.href, name: target.hostname.replace(/^www\./, ''), embeddable: false }, 502);
  }
}


/* ---------- /api/transcribe：使用 Gemini API 將語音轉為待辦文字（支援 Brave、Chrome、Safari） ---------- */
async function handleTranscribe(request, env) {
  const headers = { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store', 'vary': 'Origin' };
  // 允許 LF、YA、SR 跨站呼叫（共用語音輸入 voice-input.v1.js 的 AI 備援）
  const origin = request.headers.get('Origin') || '';
  if (['https://linfamily.pages.dev', 'https://clc-ya-portal.pages.dev', 'https://clc-sr-portal.pages.dev'].includes(origin)) {
    headers['Access-Control-Allow-Origin'] = origin;
    if (request.method === 'OPTIONS') {
      return new Response(null, { status: 204, headers: {
        ...headers, 'Access-Control-Allow-Methods': 'POST', 'Access-Control-Allow-Headers': 'Content-Type'
      } });
    }
  }
  const json = (body, status = 200) => new Response(JSON.stringify(body), {
    status,
    headers
  });
  if (request.method !== 'POST') return json({ ok: false, error: 'method' }, 405);

  const apiKey = env.GEMINI_API_KEY;
  if (!apiKey) return json({ ok: false, error: '尚未在 Cloudflare 設定 GEMINI_API_KEY 環境變數' }, 500);

  let payload;
  try {
    payload = await request.json();
  } catch (_) {
    return json({ ok: false, error: '無效的請求格式' }, 400);
  }

  const audioBase64 = String(payload && payload.audio || '').trim();
  const rawMime = String(payload && payload.mimeType || 'audio/webm').split(';')[0].trim();
  if (!audioBase64) return json({ ok: false, error: '沒有收到音訊資料' }, 400);
  if (audioBase64.length > 10 * 1024 * 1024) return json({ ok: false, error: '錄音時間過長' }, 413);

  const prompt = payload.kind === 'search' ? [
    '請聽這段語音，輸出使用者想搜尋的關鍵字（通常是詩歌歌名或人名），用台灣慣用的繁體中文。',
    '去除語氣詞與「幫我找、搜尋」這類指令字，只輸出關鍵字本身，不要引號、不要換行。聽不到內容就回傳空字串。'
  ].join('\n') : [
    '你是一個繁體中文語音待辦事項轉寫助手。請仔細聽取這段語音，並輸出最適合直接填入「今日待辦」輸入框的單行繁體中文文字。',
    '規則：',
    '1. 一律使用台灣慣用的繁體中文。',
    '2. 自動去除「嗯、啊、那個、就是」等語氣詞、口頭禪與停頓贅字。',
    '3. 若說話者中途自我更正（例如「明天下午三點，不對，改四點開會」），只保留最終修正後的內容。',
    '4. 保留日期、時間（如「明天下午3點」、「下週二」）與標籤（若提到 YA、SR、DX04、聖誕，可保留為 #YA、#SR、#DX04、#聖誕），方便系統自動解析。',
    '5. 只輸出整理後的待辦內容本身，不要加引號、不要加前綴說明、不要換行。若完全聽不到語音內容，請回傳空字串。'
  ].join('\n');

  const reqBody = JSON.stringify({
    contents: [{
      parts: [
        { inlineData: { mimeType: rawMime || 'audio/webm', data: audioBase64 } },
        { text: prompt }
      ]
    }],
    generationConfig: {
      temperature: 0.1,
      // Gemini 3 系列會先「思考」再回答，思考也算在輸出額度裡；額度太小會只剩空白回應
      maxOutputTokens: 2048
    }
  });

  // 主力模型遇尖峰滿載時自動切換備援模型重試
  // 3.8 Flash-Lite 沒有一般版（只有 TTS 版），備援改用 3.5 Flash-Lite 與 2.5 Flash
  const models = ['gemini-3.8-flash', 'gemini-3.5-flash-lite', 'gemini-2.5-flash'];
  let lastError = '連線 Gemini 服務失敗，請稍後再試';
  const errors = [];

  for (let i = 0; i < models.length; i++) {
    if (i > 0) await new Promise(r => setTimeout(r, 400));
    try {
      // 每個模型最多等 20 秒，避免畫面一直停在「AI 判讀中」
      const ctrl = new AbortController();
      const timer = setTimeout(() => ctrl.abort(), 20000);
      let geminiRes;
      try {
        geminiRes = await fetch(
          'https://generativelanguage.googleapis.com/v1beta/models/' + models[i] + ':generateContent',
          {
            method: 'POST',
            headers: { 'content-type': 'application/json', 'x-goog-api-key': apiKey },
            body: reqBody,
            signal: ctrl.signal
          }
        );
      } finally { clearTimeout(timer); }

      const data = await geminiRes.json();
      if (!geminiRes.ok) {
        const msg = (data && data.error && data.error.message) || ('HTTP ' + geminiRes.status);
        lastError = 'Gemini 辨識失敗：' + msg;
        errors.push(models[i] + '：' + msg.slice(0, 120));
        if (geminiRes.status === 404 || geminiRes.status === 429 || geminiRes.status === 503 || /high demand|overloaded|try again|not found/i.test(msg)) {
          continue;
        }
        return json({ ok: false, error: lastError }, 502);
      }

      const parts = (data && data.candidates && data.candidates[0] && data.candidates[0].content && data.candidates[0].content.parts) || [];
      const text = parts.filter(p => !p.thought).map(p => p.text || '').join('').replace(/[\r\n]+/g, ' ').trim();
      const reason = data && data.candidates && data.candidates[0] && data.candidates[0].finishReason;
      if (!text && reason && reason !== 'STOP') { lastError = 'Gemini 沒有回傳內容（' + reason + '）'; errors.push(models[i] + '：' + reason); continue; }
      return json({ ok: true, text, model: models[i] });
    } catch (err) {
      lastError = err && err.name === 'AbortError' ? 'Gemini 回應逾時（' + models[i] + '），請再試一次' : '連線 Gemini 服務失敗，請稍後再試';
      errors.push(models[i] + '：' + (err && err.name === 'AbortError' ? '逾時' : '連線失敗'));
    }
  }

  // 全部失敗時，把每個模型的原因都列出來，方便判斷
  return json({ ok: false, error: errors.length ? 'Gemini 辨識失敗｜' + errors.join('｜') : lastError }, 502);
}

/* ---------- /api/yt-search：YouTube 搜歌（LF 播放器、YA 歌名推薦） ----------
   金鑰只在這裡：site=lf 用 YT_API_KEY_LF；site=ya 用 YT_API_KEY_YA（沒設就退回 LF 那把）。
   搜一次 100 單位、每天免費 1 萬，所以同一個關鍵字快取 30 天（各站分開），只接受自家網站呼叫。 */
const YT_ORIGINS = ['https://clc-dx04.pages.dev', 'https://linfamily.pages.dev', 'https://clc-ya-portal.pages.dev', 'https://clc-sr-portal.pages.dev'];
async function handleYtSearch(request, env, ctx) {
  const u = new URL(request.url), origin = request.headers.get('Origin') || '';
  const ref = request.headers.get('Referer') || '';
  const okOrigin = YT_ORIGINS.includes(origin) || (!origin && YT_ORIGINS.some(o => ref.startsWith(o + '/')));
  const headers = { 'content-type': 'application/json; charset=utf-8', 'vary': 'Origin' };
  if (YT_ORIGINS.includes(origin)) headers['Access-Control-Allow-Origin'] = origin;
  const json = (body, status = 200, cache = 'no-store') => new Response(JSON.stringify(body), { status, headers: { ...headers, 'cache-control': cache } });
  if (!okOrigin) return json({ error: 'forbidden' }, 403);
  const q = (u.searchParams.get('q') || '').trim().replace(/\s+/g, ' ').slice(0, 100);
  const site = u.searchParams.get('site') === 'ya' ? 'ya' : 'lf';
  if (!q) return json({ items: [] });
  const key = site === 'ya' ? (env.YT_API_KEY_YA || env.YT_API_KEY_LF) : env.YT_API_KEY_LF;
  if (!key) return json({ error: 'no-key' }, 503);
  // 快取：有綁 KV（YT_CACHE）就存 KV，跨地區、確定有效；沒有就用 Cache API（pages.dev 網域上可能不生效）
  const kvKey = site + ':' + q.toLowerCase();
  const cache = caches.default;
  const cacheKey = new Request(u.origin + '/api/yt-search?v=1&site=' + site + '&q=' + encodeURIComponent(q.toLowerCase()));
  if (env.YT_CACHE) { const v = await env.YT_CACHE.get(kvKey, 'json'); if (v) return json(v); }
  const hit = await cache.match(cacheKey);
  if (hit) return json(await hit.json());
  const api = 'https://www.googleapis.com/youtube/v3/search?part=snippet&type=video&videoEmbeddable=true&maxResults=5&regionCode=TW&q=' +
    encodeURIComponent(q) + '&key=' + key;
  const r = await fetch(api);
  if (!r.ok) return json({ error: r.status === 403 ? 'quota' : 'upstream' }, r.status === 403 ? 429 : 502);
  const dec = t => String(t || '').replace(/&amp;/g, '&').replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&lt;/g, '<').replace(/&gt;/g, '>');
  const items = ((await r.json()).items || []).filter(it => it.id && it.id.videoId)
    .map(it => ({ id: it.id.videoId, title: dec(it.snippet.title), channel: dec(it.snippet.channelTitle) }));
  if (env.YT_CACHE) ctx.waitUntil(env.YT_CACHE.put(kvKey, JSON.stringify({ items }), { expirationTtl: 2592000 }));
  ctx.waitUntil(cache.put(cacheKey, new Response(JSON.stringify({ items }), { headers: { 'content-type': 'application/json', 'cache-control': 'public, max-age=2592000' } })));
  return json({ items });
}

/* ---------- /events/christmas-2026/api/meal-review-notify：聖誕季餐點修改申請 Email 通知（原 Christmas 站的 Pages Function） ----------
  需要 Cloudflare Pages（clc-dx04）環境變數：RESEND_API_KEY（Secret）、RESEND_FROM。沒設定時回 notConfigured，不影響送出。
  Mail 本身不能修改資料；審核必須回到網頁並以 Superuser Google 帳號登入。 */
const XMAS_FIREBASE = { projectId: 'clc-dx04', apiKey: 'AIzaSyDbLv-XgOD7Q3J_wl81eXOuK9rqNAdzxM8' }; // 公開 Web 設定
const XMAS_NOTIFY_TO = ['darren.lin@twclc.org'];
const XMAS_SLOTS = {
  'jiangcui-sunday': '江翠主日', 'jiangcui-youth': '江翠青、晚崇', 'jiangcui-evening': '江翠晚崇',
  'xinzhuang-sunday': '新莊主日', 'xinzhuang-youth': '新莊青崇',
  'linkou-sunday': '林口主日', 'linkou-youth': '林口青崇'
};
async function handleXmasMealNotify(request, env) {
  const reply = (data, status = 200) => new Response(JSON.stringify(data), { status, headers: { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' } });
  if (request.method !== 'POST') return reply({ error: 'Method not allowed' }, 405);
  const str = (r, k) => r?.fields?.[k]?.stringValue ?? r?.fields?.[k]?.integerValue ?? '';
  const imageCount = r => r?.fields?.images?.arrayValue?.values?.length || 0;
  const load = async path => {
    const u = `https://firestore.googleapis.com/v1/projects/${XMAS_FIREBASE.projectId}/databases/(default)/documents/christmas2026/main/${path}?key=${XMAS_FIREBASE.apiKey}`;
    const r = await fetch(u, { headers: { Accept: 'application/json' } });
    return r.ok ? r.json() : null;
  };
  const origin = new URL(request.url).origin;
  if (request.headers.get('Origin') && request.headers.get('Origin') !== origin) return reply({ sent: false, error: 'Cross-origin denied' }, 403);
  if (!env.RESEND_API_KEY || !env.RESEND_FROM) return reply({ sent: false, notConfigured: true });
  let data; try { data = await request.json(); } catch { return reply({ sent: false, error: 'Invalid JSON' }, 400); }
  const id = data?.id;
  if (typeof id !== 'string' || !/^[A-Za-z0-9_-]{8,80}$/.test(id)) return reply({ sent: false, error: 'Invalid ID' }, 400);
  try {
    const proposal = await load('mealChangeRequests/' + encodeURIComponent(id));
    if (!proposal || str(proposal, 'status') !== 'pending') return reply({ sent: false, error: 'Not pending' }, 404);
    const created = Date.parse(proposal?.fields?.submittedAt?.timestampValue || '');
    if (!Number.isFinite(created) || Math.abs(Date.now() - created) > 20 * 60 * 1000) return reply({ sent: false, error: 'Request expired' }, 410);
    const slot = str(proposal, 'slotId');
    if (!Object.hasOwn(XMAS_SLOTS, slot)) return reply({ sent: false, error: 'Invalid slot' }, 400);
    // 避免短時間對同一份申請重複寄信（每個 POP 盡力去重）。
    const cache = globalThis.caches?.default;
    const cacheKey = new Request(origin + '/__xmas-mail-sent/' + encodeURIComponent(id));
    if (cache && await cache.match(cacheKey)) return reply({ sent: true, duplicate: true });
    const old = await load('mealSlots/' + encodeURIComponent(slot));
    const fields = [['餐點名稱', 'mealName'], ['每套單價', 'unitPrice'], ['總預算', 'totalBudget'], ['備註', 'note']];
    const changes = fields.map(([title, key]) => `${title}\n  原：${old ? String(str(old, key)) : '（既有版本請至網站查看）'}\n  新：${String(str(proposal, key))}`).join('\n\n');
    const photos = `照片張數：${old ? imageCount(old) : '請至網站查看'} → ${imageCount(proposal)}`;
    const link = `${origin}/events/christmas-2026/?review=${encodeURIComponent(id)}#meals-showcase`;
    const payload = {
      from: env.RESEND_FROM, to: XMAS_NOTIFY_TO,
      subject: `[CLC 聖誕季] 待審核｜${XMAS_SLOTS[slot]}餐點修改`,
      text: `2026 CLC 特別聖誕季 · 分堂餐點修改申請\n\n場次：${XMAS_SLOTS[slot]}\n填報人：${String(str(proposal, 'reporter') || '未署名').slice(0, 50)}\n\n${changes}\n\n${photos}\n\n點擊進入網站查看完整照片並核准／退回：\n${link}\n\n安全提醒：此連結不會直接核准，必須先以指定 Superuser 帳號登入。`
    };
    const sent = await fetch('https://api.resend.com/emails', { method: 'POST', headers: { Authorization: 'Bearer ' + env.RESEND_API_KEY, 'Content-Type': 'application/json' }, body: JSON.stringify(payload) });
    if (!sent.ok) { console.error('Resend error', sent.status); return reply({ sent: false, error: 'Email provider error' }, 502); }
    if (cache) await cache.put(cacheKey, new Response('1', { headers: { 'Cache-Control': 'public, max-age=86400' } }));
    return reply({ sent: true });
  } catch (e) { console.error('Xmas notify error', e); return reply({ sent: false, error: 'Notification service error' }, 502); }
}

export default {
  async fetch(request, env, ctx) {
    const url = new URL(request.url);

    if (url.pathname === '/api/site-info') return handleSiteInfo(request, ctx);
    if (url.pathname === '/api/transcribe') return handleTranscribe(request, env);
    if (url.pathname === '/api/yt-search') return handleYtSearch(request, env, ctx);
    if (url.pathname === '/events/christmas-2026/api/meal-review-notify') return handleXmasMealNotify(request, env);
    const site = matchSite(url.pathname);

    if (site) {
      // /ya → /ya/，相對路徑才會正確。
      if (site.rest === '') {
        return Response.redirect(url.origin + site.prefix + '/' + url.search, 301);
      }
      return proxy(request, site, url);
    }

    if (env.ASSETS && env.ASSETS.fetch) {
      const res = await env.ASSETS.fetch(request);
      if (url.pathname.startsWith('/shared/')) { // 共用程式：允許其他網域載入
        const out = new Response(res.body, res);
        out.headers.set('Access-Control-Allow-Origin', '*');
        return out;
      }
      return injectLfBack(res);
    }
    return new Response('Not found', { status: 404 });
  }
};
