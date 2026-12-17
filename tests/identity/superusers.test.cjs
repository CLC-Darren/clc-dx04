// Identity Engine consumer test: every login of a registered person is Superuser on every
// site the registry grants, and nobody else gains anything.
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const People = require('../../shared/identity/people.v1.js');

function roles(siteKey) {
  const ctx = { window: { CLC_SITE_KEY: siteKey } };
  ctx.window.window = ctx.window;
  vm.runInNewContext(fs.readFileSync(path.join(__dirname, '../../shared/auth/roles.v1.js'), 'utf8'), ctx);
  return ctx.window.CLCRoles;
}

test('roles.v1.js follows the registry on DX, YA and SR', () => {
  for (const [key, site] of [['dx04', 'dx'], ['ya', 'ya'], ['sr', 'sr']]) {
    const R = roles(key);
    for (const email of People.superusers(site)) {
      assert.equal(R.level({ email: email.toUpperCase() }), 'superuser', key + ' ' + email);
    }
    assert.equal(R.level({ email: 'stranger@example.test', role: 'admin', active: false }), 'public');
    assert.equal(R.level({ email: 'stranger@example.test', role: 'admin', active: true }), 'admin');
  }
});

test('site header picks the per-site list and falls back to all-site Superusers', () => {
  const src = fs.readFileSync(path.join(__dirname, '../../shared/header/site-header.v1.js'), 'utf8');
  const map = src.match(/window\.CLC_SUPERUSERS_BY_SITE = \/\*@identity [^*]+\*\/(\{[^\n]*\})\/\*@end\*\//)[1];
  const bySite = JSON.parse(JSON.stringify(vm.runInNewContext('(' + map + ')')));
  assert.deepEqual(bySite.ya, People.superusers('ya'));
  assert.deepEqual(bySite.sr, People.superusers('sr'));
  assert.deepEqual(bySite.dx04, People.superusers('dx'));
});

test('no hand-edited list drifted from the registry', async () => {
  const { run } = await import('../../shared/identity/sync.mjs');
  const r = run('check', path.join(__dirname, '../..'), { log: () => {} });
  assert.deepEqual(r.drift, []);
  assert.ok(r.markers >= 10);
});
