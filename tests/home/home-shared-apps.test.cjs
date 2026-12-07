// YA、SR 首頁格子：DX 開放的 App 只存位置，DX 取消開放後消失，新開放的排到最後。
const { test } = require('node:test');
const assert = require('node:assert/strict');
const H = require('../../shared/home/home-shared-apps.v1.js');
const shared = [{ id: 'hymn', name: 'Hymn', url: 'https://hymn-system.pages.dev/' }, { id: 'new', name: 'New', url: 'https://x.org/' }];
test('merge keeps saved position, drops revoked, appends new', () => {
  const local = [{ id: 'a', name: 'A', pos: 0 }, { id: 'dx:hymn', ref: 'dx', pos: 5 }, { id: 'dx:gone', ref: 'dx', pos: 2 }];
  const v = H.merge(local, shared);
  assert.deepEqual(v.map(a => [a.id, a.pos]), [['a', 0], ['dx:hymn', 5], ['dx:new', undefined]]);
  assert.equal(v[1].name, 'Hymn'); assert.equal(v[1].fromDx, true);
});
test('strip saves only id and position for DX apps', () => {
  assert.deepEqual(H.strip([{ id: 'a', name: 'A', pos: 0 }, { id: 'dx:hymn', name: 'Hymn', url: 'u', fromDx: true, pos: 3 }]),
    [{ id: 'a', name: 'A', pos: 0 }, { id: 'dx:hymn', ref: 'dx', pos: 3 }]);
});
