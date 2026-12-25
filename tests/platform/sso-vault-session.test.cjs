// docs/login-architecture.md 5：入口登入要帶到底下各站；IndexedDB 的舊紀錄不可讓同步跳過。
const test = require('node:test'), assert = require('node:assert/strict'), fs = require('node:fs'), vm = require('node:vm'), path = require('node:path');
const src = fs.readFileSync(path.join(__dirname, '../../clc-sso.js'), 'utf8');
const cut = (a, b) => { const i = src.indexOf(a), j = src.indexOf(b); assert.ok(i >= 0 && j > i, a); return src.slice(i, j); };

function context(entry, leftover) {
  const signed = [];
  const stale = leftover ? { result: { value: { email: leftover } } } : { result: undefined };
  return { signed, window: { CLCVault: {} }, entry: { key: entry }, me: entry, ancestors: [], console,
    SITES: { lf: { apiKey: 'LF' }, dx: { label: 'CLC DX04' } }, AUTH_PREFIX: 'a:', FB: 'x/',
    sessionStorage: { getItem: () => null }, localStorage: { getItem: () => null }, withStore: async () => stale,
    framed: () => false, readToken: () => ({ t: 'tok', email: 'henry@example.test', src: entry }), shareBlocked: () => false,
    descendantsOf: () => ['dx'], blockScreen: () => () => {}, setBusy() {}, notice() {}, withTimeout: p => p,
    siteConfig: async () => ({ firebase: { apiKey: 'DX' } }), fakeImport: async () => ({}),
    signInSite: async () => { signed.push('dx'); return ''; } };
}

test('LF login still signs in DX when IndexedDB holds an old record of the same account', async () => {
  const ctx = context('lf', 'henry@example.test');
  const code = cut('async function authEmail(', 'function setBusy(') + cut('let syncing = null;', '// 登入成功後呼叫');
  await vm.runInNewContext(code.replace(/import\(/g, 'fakeImport(') + ';syncDown', ctx)();
  assert.deepEqual(ctx.signed, ['dx']);
});

test('an old IndexedDB record does not count as a station login in vault mode', async () => {
  for (const entry of ['lf', 'dx']) {
    const has = vm.runInNewContext(cut('async function hasAuthUser(', '// 登出這個入口') + ';hasAuthUser', context(entry, 'henry@example.test'));
    assert.equal(await has('DX'), false, entry);
    assert.equal(await has('LF'), true, entry);
  }
});
