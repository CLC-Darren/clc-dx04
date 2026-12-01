// 防線：LF 在 DX04 網域底下的 App 範圍只能是 /lf/，不可以蓋到 DX（2026-12-01 DX 被 Android 交給 LF App 開）
// 執行：node tests/assist/manifest-scope.test.mjs（LinFamily 要 clone 在旁邊 ../linfamily）
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.join(here, '..', '..');
const lfManifest = fs.readFileSync(path.join(root, '..', 'linfamily', 'manifest.json'), 'utf8');
globalThis.fetch = async () => new Response(lfManifest, { status: 200, headers: { 'content-type': 'application/manifest+json' } });
const worker = (await import(path.join(root, '_worker.js'))).default;
const res = await worker.fetch(new Request('https://clc-dx04.pages.dev/lf/manifest.json'), { ASSETS: { fetch: () => new Response('') } }, {});
const m = await res.json();
const dx = JSON.parse(fs.readFileSync(path.join(root, 'manifest.json'), 'utf8'));
const scope = new URL(m.scope, 'https://clc-dx04.pages.dev/lf/manifest.json').pathname;
const start = new URL(m.start_url, 'https://clc-dx04.pages.dev/lf/manifest.json').pathname;
const fail = [];
if (scope !== '/lf/') fail.push('LF scope 應為 /lf/，現在是 ' + scope);
if (!start.startsWith(scope)) fail.push('LF start_url 不在 scope 內：' + start);
if (dx.scope !== '/') fail.push('DX scope 應為 /');
if (fail.length) { console.error('✗ ' + fail.join('\n✗ ')); process.exit(1); }
console.log('✓ LF App 範圍只管 /lf/，DX 網址不會交給 LF App');
