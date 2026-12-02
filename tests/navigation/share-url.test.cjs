const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const resolverPath = process.env.CLC_SHARE_RESOLVER || path.resolve(__dirname, '../../../LinFamily/shared/navigation/share-url.v1.js');
const { resolve } = require(resolverPath);
const DX = 'https://clc-dx04.pages.dev';
const LF = 'https://linfamily.pages.dev';
const SR = 'https://clc-sr-portal.pages.dev';
for (const file of ['header.js', 'shared/header/site-header.v1.js']) {
  const source = fs.readFileSync(path.resolve(__dirname, '../..', file), 'utf8');
  test(file + ' syntax and resolver wiring', () => {
    new vm.Script(source);
    assert.match(source, /linfamily\.pages\.dev\/shared\/navigation\/share-url\.v1\.js/);
    assert.match(source, /const link = originalUrl\(pageUrl\(\)\);\s*if \(!link\)/);
    assert.match(source, /copyText\(link\)/);
    assert.match(source, /openWindow\(link\)/);
  });
  const start = source.indexOf('  function pageUrl() {');
  const end = source.indexOf('  let menu =', start);
  assert.ok(start >= 0 && end > start);
  const share = (href, { frame, explicit, online = true } = {}) => vm.runInNewContext(
    source.slice(start,end) + '\noriginalUrl(pageUrl())', {
      URL, location: { href }, window: online ? {CLCShareURL:{resolve}, CLC_SHARE_URL:explicit} : {CLC_SHARE_URL:explicit},
      document: {head:{appendChild(){}},createElement(){return {dataset:{}}},querySelector(){return null},getElementById(){return frame || null}}
    });
  const frame = (href, shareURL, src) => ({
    classList:{contains(){return false}}, dataset:{src}, getAttribute(){return src},
    contentWindow:{location:{href},CLC_SHARE_URL:shareURL}
  });
  test(file + ' direct proxy and LF nested wrapper', () => {
    assert.equal(share(DX+'/lf/QT/'), LF+'/QT/');
    assert.equal(share(DX+'/lf/?app='+encodeURIComponent(DX+'/lf/QT/')), LF+'/QT/');
  });
  test(file + ' explicit SR share URL remains authoritative', () => {
    assert.equal(share(DX+'/sr/sr-serve/?year=2026', {explicit:SR+'/sr-serve/'}), SR+'/sr-serve/');
    assert.equal(share(DX+'/open.html?id=sr', {frame:frame(DX+'/sr/sr-serve/?year=2026',SR+'/sr-serve/',DX+'/sr/sr-serve/')}), SR+'/sr-serve/');
  });
  test(file + ' external iframe original URL and failure fallback', () => {
    const ext='https://example.org/?app=keep#part';
    const cross=frame('',undefined,ext);
    Object.defineProperty(cross,'contentWindow',{get(){throw Error('cross-origin')}});
    assert.equal(share(DX+'/open.html?id=ext',{frame:cross}),ext);
    assert.equal(share(DX+'/open.html?id=unknown'),null);
    assert.equal(share(DX+'/lf/QT/',{online:false}),LF+'/QT/');
    assert.equal(share(DX+'/lf/?app='+encodeURIComponent(DX+'/lf/QT/'),{online:false}),null);
  });
}
