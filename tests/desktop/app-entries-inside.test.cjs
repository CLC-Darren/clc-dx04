// DX 桌面「站內開啟」：資料夾裡的獨立 App 開在 DX Header 底下；DX 根目錄頁、別站照舊（2026-12-06）
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const src = fs.readFileSync(path.resolve(__dirname, '../../shared/desktop/app-entries.v1.js'), 'utf8');
const s = src.indexOf('  const CP = window.CLCPath'), e = src.indexOf('  let openFrame;');
if (s < 0 || e < 0) throw Error('source anchor missing');
function resolver(page, CLCPath) {
  const loc = new URL(page);
  return new Function('window', 'location', 'URL', src.slice(s, e) + '\nreturn resolveLink;')({ CLCPath }, loc, URL);
}
const inside = { openMode: 'inside' }, FB = { fallback: true };
const DX = 'https://clc-dx04.pages.dev', LF = 'https://linfamily.pages.dev';

test('DX home: folder app embeds under Header', () => {
  const r = resolver(DX + '/');
  assert.deepEqual(r(inside, DX + '/events/christmas-2026/', FB), { href: DX + '/events/christmas-2026/', newTab: false, embed: true });
  assert.equal(r(inside, '/events/christmas-2026/count-reports.html', FB).embed, true);
});
test('DX home: own Header pages and other sites keep previous behaviour', () => {
  const r = resolver(DX + '/');
  for (const p of ['/admin-users.html', '/open.html?id=1', '/', '/ya/', '/sr/sr-serve/', '/sites/?site=ya'])
    assert.deepEqual(r(inside, DX + p, FB), { href: DX + p, newTab: false }, p);
  assert.equal(r(inside, DX + '/lf/QT/', FB).embed, true);
  assert.deepEqual(r({ openMode: 'external' }, DX + '/events/christmas-2026/', FB), { href: DX + '/events/christmas-2026/', newTab: true });
});
test('YA/SR under DX and LF pages are unchanged', () => {
  for (const page of [DX + '/ya/', DX + '/sr/', DX + '/lf/'])
    assert.equal(resolver(page)(inside, DX + '/events/christmas-2026/', FB).embed, undefined, page);
  assert.equal(resolver(LF + '/')(inside, DX + '/events/christmas-2026/', FB).embed, true); // 跨網域：原本就內嵌
});
test('LF-origin mount uses virtual paths', () => {
  const CP = { mount: '/dx', v: p => p.indexOf('/dx/') === 0 ? p.slice(3) : '/lf' + p, local: h => h.replace(DX, LF + '/dx') };
  const r = resolver(LF + '/dx/', CP);
  assert.equal(r(inside, DX + '/events/christmas-2026/', FB).href, LF + '/dx/events/christmas-2026/');
  assert.equal(r(inside, DX + '/events/christmas-2026/', FB).embed, true);
  assert.equal(r(inside, DX + '/admin-users.html', FB).embed, undefined);
});
test('DX preview host behaves like DX', () => {
  const P = 'https://lf-mount.clc-dx04.pages.dev';
  assert.equal(resolver(P + '/')(inside, P + '/events/christmas-2026/', FB).embed, true);
});

test('Hymn legacy and canonical entry always embeds beneath the DX/YA/SR Header', () => {
  const HY = 'https://hymn-system.pages.dev';
  for (const page of [DX + '/', DX + '/ya/', DX + '/sr/']) {
    const r = resolver(page);
    for (const mode of [{}, inside, { openMode: 'external' }]) {
      assert.deepEqual(r(mode, HY + '/hymn-lyrics.html?songId=1#x', FB), { href: DX + '/hymn/hymn-lyrics.html?songId=1#x', newTab: false, embed: true });
      assert.equal(r(mode, 'hymn-lyrics.html?mode=chords', FB).href, DX + '/hymn/hymn-lyrics.html?mode=chords');
      assert.equal(r(mode, DX + '/hymn/', FB).embed, true);
    }
  }
  const YA = 'https://clc-ya-portal.pages.dev', SR = 'https://clc-sr-portal.pages.dev';
  for (const page of [YA + '/', SR + '/']) {
    const r = resolver(page);
    assert.deepEqual(r({}, 'hymn-lyrics.html?mode=chords#x', FB), { href: HY + '/hymn-lyrics.html?mode=chords#x', newTab: false, embed: true });
  }
  const CP = { mount: '/dx', v: p => p.indexOf('/dx/') === 0 ? p.slice(3) : '/lf' + p, local: h => h.replace(DX, LF + '/dx').replace(YA, LF + '/dx/ya').replace(SR, LF + '/dx/sr') };
  for (const page of [LF + '/dx/', LF + '/dx/ya/', LF + '/dx/sr/']) {
    const r = resolver(page, CP);
    assert.equal(r({}, HY + '/', FB).href, LF + '/dx/hymn/');
    assert.equal(r({}, 'hymn-lyrics.html?mode=chords', FB).href, LF + '/dx/hymn/hymn-lyrics.html?mode=chords');
    assert.equal(r({}, DX + '/hymn/', FB).embed, true);
  }
  assert.equal(resolver(DX + '/')({}, 'https://example.com/', FB), FB);
  assert.equal(resolver(DX + '/')({}, 'javascript:alert(1)', FB), FB);
});
