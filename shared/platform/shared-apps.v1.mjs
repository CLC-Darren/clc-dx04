/*
 * /api/shared-apps?site=ya｜sr — DX App 櫃「開放站台」（2026-12-07）
 * DX App 櫃（Firestore clc-dx04 dx04_settings/apps，公開可讀）每個 App 的 openSites 勾了哪些站，
 * 那些站的首頁 App 格子（shared/home/home-apps.v1.js）就會自動出現這個 App，不必每站各放一份。
 * - 只回傳顯示需要的欄位；相對網址換成 DX 的完整網址（YA、SR 在別的網域也能開）。
 * - 邊緣快取 60 秒：很多人開首頁也只讀一次 Firestore（通用準則 4-0 省讀取量）。
 * - 只是捷徑：不給任何資料或登入權限，App 自己的 minRole 照常擋門。
 */
export const OPEN_SITES = ['ya', 'sr'];
const DX = 'https://clc-dx04.pages.dev/';
const DOC = 'https://firestore.googleapis.com/v1/projects/clc-dx04/databases/(default)/documents/dx04_settings/apps';
const ROLES = ['public', 'member', 'group', 'district', 'admin'];

// Firestore REST 的欄位格式 → 一般 JS 值
export function decode(v) {
  if (!v || typeof v !== 'object') return null;
  if ('stringValue' in v) return v.stringValue;
  if ('booleanValue' in v) return v.booleanValue;
  if ('integerValue' in v) return Number(v.integerValue);
  if ('doubleValue' in v) return v.doubleValue;
  if ('arrayValue' in v) return (v.arrayValue.values || []).map(decode);
  if ('mapValue' in v) return Object.fromEntries(Object.entries(v.mapValue.fields || {}).map(([k, x]) => [k, decode(x)]));
  return null;
}

function absUrl(value) {
  const v = String(value || '').trim();
  if (!v) return '';
  try { const u = new URL(v, DX); return u.protocol === 'https:' || u.protocol === 'http:' ? u.href : ''; } catch (_) { return ''; }
}
// 圖示：網址轉完整網址；data:image 照用；emoji／文字（短）照用
function absIcon(value) {
  const v = String(value || '').trim();
  if (/^data:image\//i.test(v)) return v;
  if (/^(https?:)?\/|^[\w.-]+\.(png|jpe?g|svg|webp|gif|ico)(\?|$)/i.test(v)) return absUrl(v);
  return v.length <= 16 ? v : '';
}
const str = (v, n) => typeof v === 'string' ? v.slice(0, n) : '';

// DX App 清單 → 開放給 site 的 App（只留需要的欄位）
export function pickShared(items, site) {
  if (!OPEN_SITES.includes(site) || !Array.isArray(items)) return [];
  const out = [];
  for (const a of items) {
    if (!a || typeof a !== 'object' || !a.id || !a.name) continue;
    if (!Array.isArray(a.openSites) || !a.openSites.includes(site)) continue;
    const app = { id: str(a.id, 80), name: str(a.name, 40), url: absUrl(a.url), icon: absIcon(a.icon) };
    if (a.openMode) app.openMode = str(a.openMode, 20);
    if (ROLES.includes(a.minRole) && a.minRole !== 'public') app.minRole = a.minRole;
    if (Array.isArray(a.menu) && a.menu.length) {
      app.menu = a.menu.filter(m => m && m.name).slice(0, 12).map(m => {
        const e = { name: str(m.name, 40), url: absUrl(m.url) };
        if (m.openMode) e.openMode = str(m.openMode, 20);
        return e;
      });
    }
    if (app.url || app.menu?.length) out.push(app);
  }
  return out;
}

export async function handleSharedApps(request, ctx, fetcher = fetch) {
  const headers = { 'content-type': 'application/json; charset=utf-8', 'access-control-allow-origin': '*', 'cache-control': 'public, max-age=60' };
  if (request.method === 'OPTIONS') return new Response(null, { status: 204, headers: { ...headers, 'access-control-allow-methods': 'GET' } });
  if (request.method !== 'GET') return new Response(JSON.stringify({ ok: false, error: 'method' }), { status: 405, headers });
  const site = new URL(request.url).searchParams.get('site') || '';
  if (!OPEN_SITES.includes(site)) return new Response(JSON.stringify({ ok: false, error: 'site' }), { status: 400, headers });
  const cache = typeof caches !== 'undefined' ? caches.default : null;
  const key = new Request(new URL(request.url).origin + '/api/shared-apps?v=1&site=' + site);
  if (cache) { const hit = await cache.match(key); if (hit) return hit; }
  let items;
  try {
    const r = await fetcher(DOC, { signal: AbortSignal.timeout(8000) });
    if (!r.ok) throw new Error('firestore ' + r.status);
    items = decode((await r.json()).fields?.items) || [];
  } catch (err) {
    return new Response(JSON.stringify({ ok: false, error: 'upstream' }), { status: 502, headers: { ...headers, 'cache-control': 'no-store' } });
  }
  const res = new Response(JSON.stringify({ ok: true, site, items: pickShared(items, site) }), { headers });
  if (cache) { const put = cache.put(key, res.clone()); if (ctx?.waitUntil) ctx.waitUntil(put); else await put; }
  return res;
}
