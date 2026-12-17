import { parseReminderCommand } from './shared/reminders/brain-command.mjs';
import { relay as secondBrainRelay } from './shared/auth/second-brain-relay.v1.mjs';
import { handlePlatform } from './shared/platform/platform-worker.v1.mjs';
import { handleSharedApps } from './shared/platform/shared-apps.v1.mjs';
/*
  CLC DX04 總控台 - 轉送 Worker（Cloudflare Pages Advanced mode）
  讓各分站掛在 DX04 同一個網域底下，共用登入及站內導覽：
    /ya/*  → https://clc-ya-portal.pages.dev/*
    /sr/*  → https://clc-sr-portal.pages.dev/*
    /api/site-info → 讀取任一網站的名稱與 App 圖示（見下方）
    /api/shared-apps?site=ya｜sr → DX App 櫃勾了「開放站台」的 App（YA、SR 首頁格子自動顯示；shared/platform/shared-apps.v1.mjs）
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

// 搬遷預覽使用明確同名分支；正式與其他 preview 不改既有上游。
function siteUpstream(key, hostname) {
  const base = SITES[key];
  const alias = /^(lf-mount|integration-platform-migration-20261209|integration-offline-entry-20261209|integration-offline-entry-20|integration-offline-release)\.clc-dx04\.pages\.dev$/.exec(hostname || '');
  return alias && base ? 'https://' + alias[1] + '.' + new URL(base).hostname : base;
}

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

/* ---------- /hymn/*：Hymn System（App，不是站台）掛在 DX04 同網域底下（2026-12-07）
  Hymn System 在 hymn-system.pages.dev，是另一個網域，瀏覽器不讓它讀到 DX、YA、SR 的登入（登入資料按網域保存），
  所以從站台打開還要再登入一次。轉送到 DX04 同網域後才能「登入跟著站台」。
  只插登入保管箱（同 /events/christmas-2026：App 跟著站台登入登出），不插換站與 SSO。
  分享、複製連結一律用原始網址 https://hymn-system.pages.dev/（shared/header/site-header.v1.js 的 ORIGINAL_HOSTS）。 */
const APP_PROXIES = { hymn: 'https://hymn-system.pages.dev' };
async function proxyApp(request, key, url) {
  // Only this coordinated offline preview points to the separately deployed Hymn pilot.
  const previewHymn = key === 'hymn' && ['integration-offline-entry-20.clc-dx04.pages.dev','integration-offline-release.clc-dx04.pages.dev'].includes(url.hostname);
  const upstreamBase = previewHymn ? 'https://pilot-offline-shared-2026120.hymn-system.pages.dev' : APP_PROXIES[key], prefix = '/' + key;
  const upstreamUrl = upstreamBase + (url.pathname.slice(prefix.length) || '/') + url.search;
  const headers = new Headers(request.headers);
  headers.delete('host');
  if (headers.get('origin') === url.origin) headers.set('origin', upstreamBase); // App 的 API 會檢查 Origin 必須是自己的網域
  const init = { method: request.method, headers, redirect: 'manual' };
  if (request.method !== 'GET' && request.method !== 'HEAD') init.body = request.body;
  const upstream = await fetch(upstreamUrl, init);
  const location = upstream.headers.get('location');
  if (!location) {
    // The explicitly public offline reader must remain self-contained; ordinary App pages retain Vault.
    if (key === 'hymn' && request.method === 'GET' && url.pathname === prefix + '/offline/' && !url.search &&
        upstream.status === 200 && upstream.headers.get('X-CLC-Offline-Public') === '1' &&
        /^text\/html\b/i.test(upstream.headers.get('content-type') || '') &&
        !upstream.headers.has('set-cookie') && !/\b(?:private|no-store)\b/i.test(upstream.headers.get('cache-control') || '')) return upstream;
    return injectVault(upstream);
  }
  const outHeaders = new Headers(upstream.headers);
  outHeaders.set('location', rewriteLocation(location, upstreamUrl, prefix, url.origin));
  return new Response(upstream.body, { status: upstream.status, statusText: upstream.statusText, headers: outHeaders });
}

async function proxy(request, site, url, env) {
  const upstreamBase = siteUpstream(site.key, url.hostname);
  const upstreamUrl = upstreamBase + site.rest + url.search;

  const headers = new Headers(request.headers);
  headers.delete('host');
  const rewriteManifest = request.method === 'GET' && site.rest === '/manifest.json' &&
    (site.key === 'ya' || site.key === 'sr' || site.key === 'lf');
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
    // LF 在 DX04 網域底下只管 /lf/：原本 scope "../" 會蓋到整個網域，Android 會把 DX 的網址交給 LF App 開（2026-12-01 DX 跳回 LF）
    const scope = site.key === 'lf' ? { scope: site.prefix + '/' } : {};
    return Response.json({ ...manifest, id: site.prefix + '/', ...scope }, {
      headers: { 'Content-Type': 'application/manifest+json', 'Cache-Control': 'no-cache' }
    });
  }

  // LF Second Brain relay already verifies the owner and supplies nonce CSP.
  // Keep the original LF login origin; scope only its session cookie to /lf/.
  if (site.key === 'lf' && site.rest.startsWith('/api/second-brain/')) {
    const out = new Headers(upstream.headers);
    const cookie = out.get('set-cookie');
    if (cookie && /^__Secure-sb-lf=/.test(cookie)) out.set('set-cookie', cookie.replace(/;\s*Path=\/api\/second-brain\//i, '; Path=/lf/api/second-brain/'));
    return new Response(upstream.body, {status:upstream.status, headers:out});
  }
  const location = upstream.headers.get('location');
  if (!location) {
    if (site.rest === '/offline/' && upstream.headers.get('X-CLC-Offline-Public') === '1') return upstream;
    // YA、SR 首頁：把網站預設站卡寫進 HTML，第一次來的人第一個畫面也有站卡（2026-12-01 Henry 定案）
    const home = request.method === 'GET' && CARD_SITES.includes(site.key) && /^\/(index\.html)?$/.test(site.rest);
    const form = /Mobi|Android|iPhone|iPad/i.test(request.headers.get('user-agent') || '') ? 'phone' : 'desktop';
    return injectSso(upstream, site.key, home ? await getSiteCard(env, site.key, form) : null);
  }

  const outHeaders = new Headers(upstream.headers);
  outHeaders.set('location', rewriteLocation(location, upstreamUrl, site.prefix, url.origin));
  return new Response(upstream.body, {
    status: upstream.status,
    statusText: upstream.statusText,
    headers: outHeaders
  });
}

// 分站的 HTML 頁面自動插入 DX04 單一登入程式（/clc-sso.js），分站程式不用修改。
function injectSso(res, key, card) {
  const type = res.headers.get('content-type') || '';
  if (res.status !== 200 || type.indexOf('text/html') === -1 || typeof HTMLRewriter === 'undefined') return res;
  const pre = TRACK_GO + (card ? '<script>window.CLC_DEFAULT_CARD=' + JSON.stringify({ site: key, img: card.img, bg: card.bg, at: card.at, revision: card.revision }).replace(/</g, '\\u003c') + '</script>' : '');
  const rw = new HTMLRewriter();
  // 舊 DX /lf/ 仍相容：LF 正式根站已經插入原生掛載腳本時，移除該組後由 DX 插入原有相容腳本。
  // 只移除 LF middleware 明確標記的注入，不觸碰原本頁面腳本或權限。
  if (key === 'lf') {
    rw.on('script[data-clc-lf-mount]', { element(el) { el.remove(); } });
    // LF native root loads the DX-mounted assistant; legacy DX /lf uses DX's own root asset.
    rw.on('script[src^="/dx/shared/widgets/assist/assist-bubble.v1.js?"]', { element(el) {
      const src=el.getAttribute('src'); if(src)el.setAttribute('src',src.slice(3));
    } });
  }
  return rw.on('head', {
    element(el) { el.prepend(VAULT, { html: true }); el.append(pre + `<script src="/verse-wait.js?v=20261209-entry2"></script><script src="/shared/snapshot/snapshot.v1.js?v=1"></script><script src="/clc-site-enter.js?v=20261209-entry2&snapshot=1"></script><script src="/clc-sso.js?v=20261209-entryfix1&snapshot=1" data-clc-site="${key}" defer></script>` + LF_BACK, { html: true }); }
  }).transform(res);
}

// 從 LinFamily 點進來時顯示淡淡的圓形 🏠 回首頁鈕（DX04 本身與各分站的 HTML 都插入）。
const TRACK_GO = '<script id="clc-track-go">/* 手機、能換站的人開 DX／YA／SR 首頁：頁面最前面就換到換站軌道 /sites/（clc-sso.js 記的 clc_track_ok；2026-12-01 Henry 定案；包在函式裡，不留全域變數——曾因 var p 和 LF open.html 的 const p 撞名，QT、查經開不出來） */(function(){try{var C=window.CLCPath,V=function(x){return C?C.v(x):x};if(top===self&&!new URLSearchParams(location.search).has(\'welcome\')&&!new URLSearchParams(location.search).has(\'sleep\')&&(!window.CLCVault||([\'dx\',\'lf\'].includes(window.CLCVault.entry)&&window.CLCVault.has(\'firebase:authUser:AIzaSyDbLv-XgOD7Q3J_wl81eXOuK9rqNAdzxM8:[DEFAULT]\')))&&/^\\/(?:(?:ya|sr)\\/)?(?:index\\.html)?$/.test(V(location.pathname))&&matchMedia(\'(pointer:coarse)\').matches&&localStorage.getItem(\'clc_track_ok\')===\'1\'){var p=V(location.pathname),h=new URLSearchParams(location.search).get(\'lfhome\');location.replace((C?C.r(\'/sites/\'):\'/sites/\')+\'?site=\'+(p.indexOf(\'/ya/\')===0?\'ya\':p.indexOf(\'/sr/\')===0?\'sr\':\'dx\')+(h?\'&lfhome=\'+encodeURIComponent(h):\'\'))}}catch(e){}})()</script>';
const VAULT = '<script src="/shared/auth/vault.v1.js?v=20261209-entryfix1"></script>'; // 登入保管箱：要在所有程式之前（入口＝App 沙盒，2026-12-02）
const LF_BACK = '<script src="https://linfamily.pages.dev/js/scrollbars.js?v=20261118-1"></script><script src="/lf-back.js?v=20261211-pinkyhover" defer></script>';
function injectVault(res, stayOnPublicPage = false) {
  const type = res.headers.get('content-type') || '';
  if (res.status !== 200 || type.indexOf('text/html') === -1 || typeof HTMLRewriter === 'undefined') return res;
  // Public Christmas pages remain available after a platform logout; the Vault still clears credentials.
  const stay = stayOnPublicPage ? '<script>if(window.top===window){window.addEventListener("clc-entry-logout",function(event){event.preventDefault();window.location.reload();});}</script>' : '';
  return new HTMLRewriter().on('head', { element(el) { el.prepend(stay + VAULT, { html: true }); } }).transform(res);
}

function injectLfBack(res) {
  const type = res.headers.get('content-type') || '';
  if (res.status !== 200 || type.indexOf('text/html') === -1 || typeof HTMLRewriter === 'undefined') return res;
  return new HTMLRewriter().on('head', { element(el) { el.prepend(VAULT, { html: true }); el.append(LF_BACK, { html: true }); } }).transform(res);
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

  const r = await geminiAudio(apiKey, audioBase64, rawMime, prompt, { timeout: 20000 });
  if (!r.ok) return json({ ok: false, error: r.error }, 502);
  return json({ ok: true, text: r.text.replace(/[\r\n]+/g, ' ').trim(), model: r.model });
}

/* Gemini 聽錄音：主力模型遇尖峰滿載時自動切換備援模型重試。/api/transcribe 和 /api/dump 共用。
   3.8 Flash-Lite 沒有一般版（只有 TTS 版），備援改用 3.5 Flash-Lite 與 2.5 Flash。
   → { ok, text, model } 或 { ok:false, error } */
async function geminiAudio(apiKey, audioBase64, mime, prompt, opt = {}) {
  const generationConfig = {
    temperature: 0.1,
    // Gemini 3 系列會先「思考」再回答，思考也算在輸出額度裡；額度太小會只剩空白回應
    maxOutputTokens: opt.maxTokens || 2048
  };
  if (opt.json) generationConfig.responseMimeType = 'application/json';
  const reqBody = JSON.stringify({
    contents: [{ parts: [{ inlineData: { mimeType: mime || 'audio/webm', data: audioBase64 } }, { text: prompt }] }],
    generationConfig
  });
  const models = ['gemini-3.8-flash', 'gemini-3.5-flash-lite', 'gemini-2.5-flash'];
  let lastError = '連線 Gemini 服務失敗，請稍後再試';
  const errors = [];

  for (let i = 0; i < models.length; i++) {
    if (i > 0) await new Promise(r => setTimeout(r, 400));
    try {
      // 每個模型限時，避免畫面一直停在「AI 判讀中」
      const ctrl = new AbortController();
      const timer = setTimeout(() => ctrl.abort(), opt.timeout || 20000);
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
        return { ok: false, error: lastError };
      }

      const parts = (data && data.candidates && data.candidates[0] && data.candidates[0].content && data.candidates[0].content.parts) || [];
      const text = parts.filter(p => !p.thought).map(p => p.text || '').join('').trim();
      const reason = data && data.candidates && data.candidates[0] && data.candidates[0].finishReason;
      if (!text && reason && reason !== 'STOP') { lastError = 'Gemini 沒有回傳內容（' + reason + '）'; errors.push(models[i] + '：' + reason); continue; }
      return { ok: true, text, model: models[i] };
    } catch (err) {
      lastError = err && err.name === 'AbortError' ? 'Gemini 回應逾時（' + models[i] + '），請再試一次' : '連線 Gemini 服務失敗，請稍後再試';
      errors.push(models[i] + '：' + (err && err.name === 'AbortError' ? '逾時' : '連線失敗'));
    }
  }

  // 全部失敗時，把每個模型的原因都列出來，方便判斷
  return { ok: false, error: errors.length ? 'Gemini 辨識失敗｜' + errors.join('｜') : lastError };
}

/* ---------- /api/yt-search：YouTube 搜歌（LF 播放器、YA 歌名推薦） ----------
   金鑰只在這裡：site=lf 用 YT_API_KEY_LF；site=ya 用 YT_API_KEY_YA（沒設就退回 LF 那把）。
   搜一次 100 單位、每天免費 1 萬，所以同一個關鍵字快取 30 天（各站分開），只接受自家網站呼叫。 */
const YT_ORIGINS = ['https://clc-dx04.pages.dev', 'https://linfamily.pages.dev', 'https://clc-ya-portal.pages.dev', 'https://clc-sr-portal.pages.dev', 'https://hymn-system.pages.dev'];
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

/* ---------- /api/dump：Brain Dump 收件匣（小助理鈕 🎙️，共用 shared/widgets/dump） ----------
   POST { idToken, text, tag, audio(base64), mimeType }（只帶 idToken＋probe:true＝問有沒有權限）：只限 LF 登入、email 在變數 DUMP_EMAILS（逗號分隔）裡的人。
   錄音存 R2（繫結 DUMP_BUCKET，原音為準），Gemini 轉文字＋分類，寫一行進 ideas-incubator 的 INBOX.md「待整理」（密碼變數 GH_INBOX_TOKEN）。
   和 Pinky 語音助理共用同一個收件匣。
   GET /api/dump/audio/<key>：播放錄音（key 是隨機長字串，只出現在私人 repo 的收件匣）。 */
const DUMP_ORIGINS = ['https://clc-dx04.pages.dev', 'https://linfamily.pages.dev'];
const DUMP_FB = 'linfamily-31cb6';
const DUMP_REPO = 'DX04L/ideas-incubator', DUMP_FILE = 'INBOX.md';
const DUMP_MONTH_MAX = 300;
const DUMP_TAGS = { devotion: '靈修', idea: '想法／待辦' };
const DUMP_PROMPT = [
  '你是我的語音筆記轉寫助手。請聽這段錄音，只輸出 JSON：{"title":"","tag":"","text":"","todos":[]}',
  'text：逐字稿，台灣繁體中文，去掉「嗯、啊、那個」等贅字；我中途改口時只保留改過的內容；不要摘要，也不要刪掉想法。',
  'tag：只能是 "devotion"（讀經、禱告、講道、信仰感想）、"idea"（專案、網站、生活點子、待辦）或 ""（不確定）。',
  'title：15 字以內的一行標題。todos：明確的待辦，每項一句；沒有就空陣列。聽不到內容就全部留空。'
].join('\n');
const dumpB64 = {
  bytes: s => Uint8Array.from(atob(s.replace(/\s/g, '')), c => c.charCodeAt(0)),
  enc: s => { const u = new TextEncoder().encode(s); let b = ''; for (let i = 0; i < u.length; i += 8192) b += String.fromCharCode.apply(null, u.subarray(i, i + 8192)); return btoa(b); }
};

let dumpKeys = null; // Google 公鑰快取（驗 Firebase 登入）
// → { email } 或 { why }：沒設名單 no-list／token 壞掉 bad-token／過期或不是 LF 的 token wrong-token／不在名單 not-listed
async function dumpVerify(idToken, allow) {
  const [h, p, sig] = String(idToken || '').split('.');
  if (!allow.length) return { why: 'no-list' };
  if (!sig) return { why: 'bad-token' };
  const url64 = s => dumpB64.bytes(s.replace(/-/g, '+').replace(/_/g, '/') + '==='.slice((s.length + 3) % 4));
  let head, claims;
  try { head = JSON.parse(new TextDecoder().decode(url64(h))); claims = JSON.parse(new TextDecoder().decode(url64(p))); } catch (_) { return { why: 'bad-token' }; }
  const now = Date.now() / 1000;
  if (head.alg !== 'RS256' || claims.aud !== DUMP_FB || claims.iss !== 'https://securetoken.google.com/' + DUMP_FB || !(claims.exp > now) || !(claims.iat < now + 300)) return { why: 'wrong-token' };
  if (!dumpKeys || dumpKeys.exp < Date.now()) {
    const r = await fetch('https://www.googleapis.com/service_accounts/v1/jwk/securetoken@system.gserviceaccount.com');
    dumpKeys = { keys: (await r.json()).keys || [], exp: Date.now() + 3600000 };
  }
  const jwk = dumpKeys.keys.find(k => k.kid === head.kid);
  if (!jwk) return { why: 'wrong-token' };
  const key = await crypto.subtle.importKey('jwk', jwk, { name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256' }, false, ['verify']);
  const ok = await crypto.subtle.verify('RSASSA-PKCS1-v1_5', key, url64(sig), new TextEncoder().encode(h + '.' + p));
  const email = String(claims.email || '').toLowerCase();
  if (!ok) return { why: 'bad-token' };
  return claims.email_verified && allow.includes(email) ? { email } : { why: 'not-listed' };
}

// 在 INBOX.md 的「## 待整理」下面加一行；同時有別的改動（409）就重讀再試一次
async function dumpAppend(token, line) {
  const api = 'https://api.github.com/repos/' + DUMP_REPO + '/contents/' + DUMP_FILE;
  const gh = { authorization: 'Bearer ' + token, accept: 'application/vnd.github+json', 'user-agent': 'clc-dx04-worker' };
  for (let i = 0; i < 2; i++) {
    const g = await fetch(api, { headers: gh });
    if (!g.ok) return 'GitHub 讀取失敗（' + g.status + '）';
    const f = await g.json(), md = new TextDecoder().decode(dumpB64.bytes(f.content));
    const m = md.match(/^## 待整理[^\n]*\n/m);
    const out = m ? md.slice(0, m.index + m[0].length) + line + '\n' + md.slice(m.index + m[0].length) : md.replace(/\n*$/, '\n\n## 待整理\n' + line + '\n');
    const put = await fetch(api, { method: 'PUT', headers: gh, body: JSON.stringify({ message: 'Brain Dump 收件', content: dumpB64.enc(out), sha: f.sha }) });
    if (put.ok) return '';
    if (put.status !== 409) return 'GitHub 寫入失敗（' + put.status + '）';
  }
  return 'GitHub 寫入衝突，請再試一次';
}


// Reminder commands use the same private engine and LF ID token. Do not append a second scheduler.
async function dumpReminder(env,b,content){
 const id=String(b.reminderRequestId||'')
 const requested=Number(b.reminderRequestedAt)
 if(!/^[a-f0-9-]{36}$/.test(id)||!Number.isFinite(requested)||requested>Date.now()+30000)return {error:'請重新開啟 Brain Dump 再送出提醒。',status:400}
 const parsed=parseReminderCommand(content,requested)
 if(parsed.state==='not-reminder')return null
 if(parsed.state==='clarify')return {error:'請說明確的提醒內容與時間，例如「五分鐘後提醒我拿包裹」。',status:422}
 if(!env.REMINDER_SERVICE?.fetch)return {error:'提醒服務尚未接通，尚未建立提醒。',status:503}
 const commandId='brain-'+id
 const post=p=>env.REMINDER_SERVICE.fetch(new Request('https://reminder.internal/reminders',{method:'POST',headers:{'Content-Type':'application/json',Authorization:'Bearer '+b.idToken},body:JSON.stringify(p)}))
 try{
  const existing=await post({action:'get',id:commandId})
  if(existing.ok){
   const row=await existing.json()
   if(row.id===commandId&&row.source==='pinky-brain-dump'&&row.rev>=1&&['pending','sending','accepted','partial'].includes(row.state))return {row}
   return {error:'這筆提醒已被修改或取消，請重新建立。',status:409}
  }
  if(existing.status!==404)return {error:'提醒服務未取得授權或暫時無法使用。',status:existing.status}
  if(Date.now()-requested>15*60000||Date.parse(parsed.at)<=Date.now())return {error:'提醒時間已過或送出太久，請重新指定時間。',status:422}
  const res=await post({action:'set',id:commandId,rev:1,source:'pinky-brain-dump',title:parsed.title,at:parsed.at})
  if(!res.ok)return {error:'未確認提醒已儲存，請重試同一筆。',status:res.status}
  const row=await res.json()
  if(row.id!==commandId||row.rev!==1||row.source!=='pinky-brain-dump'||row.title!==parsed.title||row.due!==Date.parse(parsed.at)||row.state!=='pending')return {error:'未確認提醒已儲存。',status:502}
  return {row}
 }catch{return {error:'提醒連線失敗，請重試同一筆。',status:503}}
}

async function handleDump(request, env, url) {
  const origin = request.headers.get('Origin') || '';
  const headers = { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store', 'vary': 'Origin' };
  if (DUMP_ORIGINS.includes(origin)) headers['Access-Control-Allow-Origin'] = origin;
  const json = (body, status = 200) => new Response(JSON.stringify(body), { status, headers });
  if (request.method === 'OPTIONS') return new Response(null, { status: 204, headers: { ...headers, 'Access-Control-Allow-Methods': 'POST', 'Access-Control-Allow-Headers': 'Content-Type' } });

  if (url.pathname.startsWith('/api/dump/audio/')) { // 播放錄音
    const key = url.pathname.slice('/api/dump/audio/'.length);
    if (!/^\d{4}-\d{2}\/[a-f0-9-]{36}\.(webm|ogg|m4a|wav)$/.test(key) || !env.DUMP_BUCKET) return new Response('Not found', { status: 404 });
    const obj = await env.DUMP_BUCKET.get(key);
    if (!obj) return new Response('Not found', { status: 404 });
    return new Response(obj.body, { headers: { 'content-type': (obj.httpMetadata && obj.httpMetadata.contentType) || 'audio/webm', 'cache-control': 'private, max-age=86400' } });
  }
  if (request.method !== 'POST') return json({ ok: false, error: 'method' }, 405);
  if (!DUMP_ORIGINS.includes(origin)) return json({ ok: false, error: 'forbidden' }, 403);

  let b;
  try { b = await request.json(); } catch (_) { return json({ ok: false, error: '無效的請求格式' }, 400); }
  // 名單可用半形／全形逗號、分號或空白隔開
  const allow = String(env.DUMP_EMAILS || '').toLowerCase().split(/[\s,，;；]+/).filter(Boolean);
  const who = await dumpVerify(b.idToken, allow).catch(() => ({ why: 'verify-failed' }));
  if (!who.email) return json({ ok: false, error: '沒有 Brain Dump 權限（' + who.why + '）', why: who.why }, 403);
  if (b.probe) return json({ ok: true }); // 小助理鈕問「這個人要不要顯示 🎙️」
  if (!env.GH_INBOX_TOKEN) return json({ ok: false, error: '尚未在 Cloudflare 設定 GH_INBOX_TOKEN' }, 500);

  const audio = String(b.audio || '').trim(), typed = String(b.text || '').trim().slice(0, 20000);
  if (!audio && !typed) return json({ ok: false, error: '沒有內容' }, 400);
  if (audio.length > 14 * 1024 * 1024) return json({ ok: false, error: '錄音太長（上限約 10 分鐘）' }, 413);
  let tag = DUMP_TAGS[b.tag] ? b.tag : '', title = '', text = '', todos = [], link = '', full = false;
  const tw = new Date(Date.now() + 8 * 3600000).toISOString(); // 台灣時間

  if (audio) {
    if (!env.DUMP_BUCKET) return json({ ok: false, error: '尚未在 Cloudflare 繫結 R2（DUMP_BUCKET）' }, 500);
    if (!env.GEMINI_API_KEY) return json({ ok: false, error: '尚未在 Cloudflare 設定 GEMINI_API_KEY' }, 500);
    const mime = String(b.mimeType || 'audio/webm').split(';')[0].trim();
    const ext = { 'audio/ogg': 'ogg', 'audio/mp4': 'm4a', 'audio/x-m4a': 'm4a', 'audio/wav': 'wav' }[mime] || 'webm';
    // 停止鍵：每月最多存 DUMP_MONTH_MAX 段錄音（約 1.5GB，永遠在 R2 免費 10GB 內）；超過就只轉文字、不存原檔
    const month = tw.slice(0, 7) + '/', listed = await env.DUMP_BUCKET.list({ prefix: month, limit: DUMP_MONTH_MAX });
    if (listed.objects.length < DUMP_MONTH_MAX) {
      const key = month + crypto.randomUUID() + '.' + ext;
      await env.DUMP_BUCKET.put(key, dumpB64.bytes(audio), { httpMetadata: { contentType: mime } });
      link = url.origin + '/api/dump/audio/' + key;
    } else full = true;
    const r = await geminiAudio(env.GEMINI_API_KEY, audio, mime, DUMP_PROMPT, { json: true, timeout: 60000, maxTokens: 8192 });
    if (r.ok) {
      try {
        const o = JSON.parse(r.text.replace(/^```(?:json)?\s*|\s*```$/g, ''));
        title = String(o.title || ''); text = String(o.text || ''); todos = Array.isArray(o.todos) ? o.todos.map(String).filter(Boolean) : [];
        if (!tag && DUMP_TAGS[o.tag]) tag = o.tag;
      } catch (_) { text = r.text; }
    } else text = '（轉文字失敗，請聽錄音）';
  }

  if (env.REMINDER_ENABLED === '1') {
    const input = [typed,text].filter(Boolean).join('\n');
    const intent = parseReminderCommand(input, Number(b.reminderRequestedAt)||Date.now());
    if (intent.state !== 'not-reminder') {
      const result = await dumpReminder(env,b,input);
      if (result?.error) return json({ok:false,error:result.error},result.status);
      if (result?.row) return json({ok:true,reminder:true,title:result.row.title,due:result.row.due,state:result.row.state});
    }
  }
  const one = s => String(s).replace(/\s*[\r\n]+\s*/g, ' ／ ').trim();
  const body = [typed, text].filter(Boolean).map(one).join(' ／ ');
  const line = '- 🎙️ ' + tw.slice(0, 16).replace('T', ' ') + '｜' + (DUMP_TAGS[tag] || '未分類') + '｜' + (title ? '**' + one(title) + '**：' : '') + body +
    (todos.length ? ' ／ 待辦：' + todos.map(one).join('；') : '') + (link ? ' [錄音](' + link + ')' : full ? '（本月錄音已滿 ' + DUMP_MONTH_MAX + ' 段，沒存原音）' : '');
  const err = await dumpAppend(env.GH_INBOX_TOKEN, line);
  if (err) return json({ ok: false, error: err, audioSaved: !!link }, 502);
  return json({ ok: true, title: one(title || body).slice(0, 20), tag, full });
}

/* ---------- /api/site-card：網站預設站卡（2026-12-01 Henry 定案） ----------
  YA、SR 首頁的霧化站卡由 Superuser 的裝置離開首頁時上傳（最多 6 小時一次），存 R2（DUMP_BUCKET 的 site-card/），
  轉送首頁時寫進 HTML（injectSso），第一次來、這台裝置沒有站卡的人也有。圖已經霧化，看不出文字。
  POST { idToken（Google 登入憑證）, site: ya|sr, form: phone|desktop, img: data:image/jpeg, bg }
  只收 email 在 SITE_CARD_EMAILS（沒設就用 DUMP_EMAILS）裡的人。DX 不上傳（只有 Henry 用，首頁有個人資料）。 */
const CARD_SITES = ['ya', 'sr'], CARD_FORMS = ['phone', 'desktop'];
const CARD_REVISION = 'dx-card-20261212-1';
const validSiteCard = v => v?.revision===CARD_REVISION && Number.isFinite(v.at) && v.at>0 && v.at<=Date.now() && Date.now()-v.at<=86400000;
const cardMem = {};
async function getSiteCard(env, site, form) {
  if (!env.DUMP_BUCKET || !CARD_FORMS.includes(form)) return null;
  const k = site + '/' + form, m = cardMem[k];
  if (m && Date.now() - m.at < 300000) return validSiteCard(m.v) ? m.v : null;
  let v = null;
  try { const o = await env.DUMP_BUCKET.get('site-card/' + k + '.json'); v = o ? await o.json() : null; } catch (_) {}
  cardMem[k] = { v, at: Date.now() };
  return validSiteCard(v) ? v : null;
}
let googleKeys = null;
async function googleVerify(idToken, allow) {
  const [h, p, sig] = String(idToken || '').split('.');
  if (!allow.length || !sig) return null;
  const url64 = s => dumpB64.bytes(s.replace(/-/g, '+').replace(/_/g, '/') + '==='.slice((s.length + 3) % 4));
  let head, claims;
  try { head = JSON.parse(new TextDecoder().decode(url64(h))); claims = JSON.parse(new TextDecoder().decode(url64(p))); } catch (_) { return null; }
  const now = Date.now() / 1000;
  if (head.alg !== 'RS256' || !/^(https:\/\/)?accounts\.google\.com$/.test(claims.iss || '') || !/\.apps\.googleusercontent\.com$/.test(claims.aud || '') || !(claims.exp > now)) return null;
  if (!googleKeys || googleKeys.exp < Date.now()) {
    const r = await fetch('https://www.googleapis.com/oauth2/v3/certs');
    googleKeys = { keys: (await r.json()).keys || [], exp: Date.now() + 3600000 };
  }
  const jwk = googleKeys.keys.find(k => k.kid === head.kid);
  if (!jwk) return null;
  const key = await crypto.subtle.importKey('jwk', jwk, { name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256' }, false, ['verify']);
  if (!await crypto.subtle.verify('RSASSA-PKCS1-v1_5', key, url64(sig), new TextEncoder().encode(h + '.' + p))) return null;
  const email = String(claims.email || '').toLowerCase();
  return claims.email_verified && allow.includes(email) ? email : null;
}
async function handleSiteCard(request, env) {
  const json = (body, status = 200) => new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' } });
  if (request.method !== 'POST') return json({ ok: false }, 405);
  if (request.headers.get('Origin') !== new URL(request.url).origin) return json({ ok: false }, 403);
  if (!env.DUMP_BUCKET) return json({ ok: false, error: 'no-bucket' }, 500);
  let b; try { b = await request.json(); } catch (_) { return json({ ok: false }, 400); }
  if (!CARD_SITES.includes(b.site) || !CARD_FORMS.includes(b.form) || typeof b.img !== 'string' || !/^data:image\/jpeg;base64,[A-Za-z0-9+/=]+$/.test(b.img) || b.img.length > 150000) return json({ ok: false }, 400);
  const bg = /^(rgba?\([\d.,\s]+\)|#[0-9a-f]{3,8})$/i.test(b.bg || '') ? b.bg : '#0f1117';
  const allow = String(env.SITE_CARD_EMAILS || env.DUMP_EMAILS || '').toLowerCase().split(/[\s,，;；]+/).filter(Boolean);
  const who = await googleVerify(b.idToken, allow).catch(() => null);
  if (!who) return json({ ok: false }, 403);
  if (b.revision !== CARD_REVISION) return json({ok:false,error:'revision'},400);
  const v = { img: b.img, bg, at: Date.now(), revision:CARD_REVISION };
  await env.DUMP_BUCKET.put('site-card/' + b.site + '/' + b.form + '.json', JSON.stringify(v), { httpMetadata: { contentType: 'application/json' } });
  cardMem[b.site + '/' + b.form] = { v, at: Date.now() };
  return json({ ok: true });
}

export default {
  async fetch(request, env, ctx) {
    const url = new URL(request.url);

    if (request.method === 'GET' || request.method === 'HEAD') {
      if (url.pathname === '/site') {
        return Response.redirect(new URL('/events/christmas-2026/', url), 302);
      }
      if (url.pathname === '/deco-photo' || url.pathname === '/xmas-photo') {
        return Response.redirect(new URL('/events/christmas-2026/#decor-upload', url), 302);
      }
      if (url.pathname === '/count' || url.pathname === '/xmas-count') {
        return Response.redirect(new URL('/events/christmas-2026/', url), 302);
      }
    }

    if (url.pathname.startsWith('/api/second-brain/')) return secondBrainRelay(request);
    if (url.pathname === '/api/platform/v1') return handlePlatform(request, env);
    if (url.pathname === '/api/site-info') return handleSiteInfo(request, ctx);
    if (url.pathname === '/api/shared-apps') return handleSharedApps(request, ctx);
    if (url.pathname === '/api/site-card') return handleSiteCard(request, env);
    if (url.pathname === '/api/transcribe') return handleTranscribe(request, env);
    if (url.pathname === '/api/yt-search') return handleYtSearch(request, env, ctx);
    if (url.pathname === '/api/dump' || url.pathname.startsWith('/api/dump/')) return handleDump(request, env, url);
    if (url.pathname === '/hymn') return Response.redirect(url.origin + '/hymn/' + url.search, 301);
    if (url.pathname.startsWith('/hymn/')) return proxyApp(request, 'hymn', url);
    const site = matchSite(url.pathname);

    if (site) {
      // /ya → /ya/，相對路徑才會正確。
      if (site.rest === '') {
        return Response.redirect(url.origin + site.prefix + '/' + url.search, 301);
      }
      return proxy(request, site, url, env);
    }

    if (env.ASSETS && env.ASSETS.fetch) {
      const res = await env.ASSETS.fetch(request);
      if (request.method === 'GET' && !url.search && url.pathname === '/offline/' && res.status === 200 && /^text\/html\b/i.test(res.headers.get('content-type') || '') && !res.headers.has('set-cookie') && !/\b(?:private|no-store)\b/i.test(res.headers.get('cache-control') || '')) {
        const out = new Response(res.body,res); out.headers.set('X-CLC-Offline-Public','1'); out.headers.set('Cache-Control','public, max-age=0, must-revalidate'); return out;
      }
      if (url.pathname.startsWith('/shared/')) { // 共用程式：允許其他網域載入
        const out = new Response(res.body, res);
        out.headers.set('Access-Control-Allow-Origin', '*');
        return out;
      }
      if (url.pathname === '/events/christmas-2026' || url.pathname.startsWith('/events/christmas-2026/')) return injectVault(res, true); // 公開聖誕頁登出後留在原頁，不跳平台歡迎頁
      if (url.pathname === '/clc-serve/baptism' || url.pathname.startsWith('/clc-serve/baptism/')) return injectVault(res); // 受洗頁是 DX 底下的 App：要吃 DX 的登入保管箱（只往下帶，登出不往上）
      return injectLfBack(res);
    }
    return new Response('Not found', { status: 404 });
  }
};
