// 防線：網站預設站卡（_worker.js /api/site-card）只收 Superuser 名單的 Google 憑證、只收 YA/SR、只收 JPEG；讀取有快取
// 執行：node tests/assist/site-card.test.mjs
import path from 'node:path';
import { fileURLToPath } from 'node:url';
const root = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const worker = (await import(path.join(root, '_worker.js'))).default;
const store = {};
const env = { DUMP_EMAILS: 'someone@example.com', DUMP_BUCKET: { put: async (k, v) => { store[k] = v; }, get: async k => store[k] ? { json: async () => JSON.parse(store[k]) } : null } };
const O = 'https://clc-dx04.pages.dev';
const post = (body, origin = O) => worker.fetch(new Request(O + '/api/site-card', { method: 'POST', headers: { origin, 'content-type': 'application/json' }, body: JSON.stringify(body) }), env, {});
const img = 'data:image/jpeg;base64,AAAA';
const fail = [];
if ((await post({ site: 'ya', form: 'phone', img, idToken: 'x.y.z' }, 'https://evil.example')).status !== 403) fail.push('別的網域可以上傳');
if ((await post({ site: 'dx', form: 'phone', img, idToken: 'x.y.z' })).status !== 400) fail.push('DX 不應該收');
if ((await post({ site: 'ya', form: 'phone', img: 'data:image/svg+xml;base64,AAAA', idToken: 'x.y.z' })).status !== 400) fail.push('只收 JPEG');
if ((await post({ site: 'ya', form: 'phone', img, idToken: 'bad' })).status !== 403) fail.push('沒有有效憑證也能上傳');
if (Object.keys(store).length) fail.push('被拒絕的上傳寫進了儲存');
if ((await worker.fetch(new Request(O + '/api/site-card'), env, {})).status !== 405) fail.push('GET 應該不收');
if (fail.length) { console.error('✗ ' + fail.join('\n✗ ')); process.exit(1); }
console.log('✓ 預設站卡上傳：只收本網域、YA/SR、JPEG、有效 Superuser 憑證');
