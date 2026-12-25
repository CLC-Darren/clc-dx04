// 站內開啟的 iframe：只有福音車可在使用者點擊時導向整頁（導航、撥號用 target="_top"）
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const src = fs.readFileSync(path.resolve(__dirname, '../../shared/desktop/app-entries.v1.js'), 'utf8');
const lines = src.split('\n').filter(l => /const topNav =|setAttribute\('sandbox'/.test(l)).join('\n');
function sandbox(destOrigin) {
  let value;
  new Function('frame', 'destOrigin', lines)({ setAttribute: (_, v) => { value = v; } }, destOrigin);
  return value.split(' ');
}
const BASE = ['allow-scripts', 'allow-same-origin', 'allow-forms', 'allow-popups', 'allow-downloads'];

test('Caleb rides gets user-activated top navigation only', () => {
  assert.deepEqual(sandbox('https://clc-caleb-website.pages.dev'), [...BASE, 'allow-top-navigation-by-user-activation']);
});
test('every other embedded origin keeps the previous sandbox', () => {
  for (const o of ['https://hymn-system.pages.dev', 'https://clc-sr-portal.pages.dev', 'https://example.com',
    'https://clc-caleb-website.pages.dev.evil.example'])
    assert.deepEqual(sandbox(o), BASE, o);
});
