// DX App 櫃「開放站台」：Worker /api/shared-apps 只回傳勾了該站的 App，網址換成 DX 完整網址。
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { decode, pickShared, handleSharedApps } from '../../shared/platform/shared-apps.v1.mjs';

const items = [
  { id: 'hymn', name: 'Hymn System', url: 'https://hymn-system.pages.dev/', icon: '/icons/hymn.png', openSites: ['ya', 'sr'], minRole: 'member', homeVisible: false },
  { id: 'local', name: '只在 DX', url: 'notes.html', icon: '📝' },
  { id: 'rel', name: '相對', url: 'tools/a.html', icon: 'data:image/png;base64,AAA', openSites: ['sr'], menu: [{ name: 'A', url: 'a.html' }, { name: 'B', url: 'javascript:alert(1)' }] },
  { id: 'bad', name: 'Bad', url: 'javascript:alert(1)', openSites: ['ya'] }
];
const enc = v => Array.isArray(v) ? { arrayValue: { values: v.map(enc) } }
  : v && typeof v === 'object' ? { mapValue: { fields: Object.fromEntries(Object.entries(v).map(([k, x]) => [k, enc(x)])) } }
  : typeof v === 'boolean' ? { booleanValue: v } : typeof v === 'number' ? { integerValue: String(v) } : { stringValue: v };

test('decode Firestore REST values', () => assert.deepEqual(decode(enc(items)), items));
test('only apps opened to the site, absolute DX URLs, no extra fields', () => {
  assert.deepEqual(pickShared(items, 'ya').map(a => a.id), ['hymn']);
  assert.deepEqual(pickShared(items, 'ya')[0], { id: 'hymn', name: 'Hymn System', url: 'https://hymn-system.pages.dev/', icon: 'https://clc-dx04.pages.dev/icons/hymn.png', minRole: 'member' });
  const sr = pickShared(items, 'sr');
  assert.deepEqual(sr.map(a => a.id), ['hymn', 'rel']);
  assert.equal(sr[1].url, 'https://clc-dx04.pages.dev/tools/a.html');
  assert.equal(sr[1].icon, 'data:image/png;base64,AAA');
  assert.deepEqual(sr[1].menu, [{ name: 'A', url: 'https://clc-dx04.pages.dev/a.html' }, { name: 'B', url: '' }]);
  assert.deepEqual(pickShared(items, 'dx'), []);
  assert.deepEqual(pickShared(null, 'ya'), []);
});
test('handler: CORS, bad site, upstream error', async () => {
  const ok = async () => new Response(JSON.stringify({ fields: { items: enc(items) } }));
  const r = await handleSharedApps(new Request('https://clc-dx04.pages.dev/api/shared-apps?site=ya'), null, ok);
  assert.equal(r.headers.get('access-control-allow-origin'), '*');
  const b = await r.json();
  assert.equal(b.ok, true); assert.deepEqual(b.items.map(a => a.id), ['hymn']);
  assert.equal((await handleSharedApps(new Request('https://x/api/shared-apps?site=lf'), null, ok)).status, 400);
  assert.equal((await handleSharedApps(new Request('https://x/api/shared-apps?site=sr'), null, async () => new Response('', { status: 500 }))).status, 502);
});
