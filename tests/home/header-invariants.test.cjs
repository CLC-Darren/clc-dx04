// 共用 Header／App 開啟的「定案規則」防線：以前被改壞過，之後改共用檔不能再把它改回去。
const test = require('node:test'), assert = require('node:assert'), fs = require('fs'), path = require('path');
const read = f => fs.readFileSync(path.join(__dirname, '../..', f), 'utf8');

test('Header：Logo 標籤貼齊上緣、DX／YA／SR 三站同一個樣子（不加上緣邊、不在特定模式位移）', () => {
  const s = read('shared/header/site-header.v1.js');
  assert.match(s, /#clcLogoWrap \{ align-self: flex-start !important; \}/, 'Logo 標籤要貼齊 Header 上緣');
  assert.match(s, /border-radius: 0 0 10px 10px !important/, 'Logo 標籤只有下面圓角');
  assert.doesNotMatch(s, /@media \(display-mode[^{]*\{\s*#clc-header/, '不要在 App 視窗模式另外改 Header（會讓 DX、YA、SR 對不齊）');
  assert.doesNotMatch(s, /#clc-header\s*\{[^}]*border-top/, 'Header 不加上緣邊');
});

test('App 開啟：自家站台不顯示「在瀏覽器另開／關閉」那一條', () => {
  const s = read('shared/desktop/app-entries.v1.js');
  assert.match(s, /FIRST_PARTY = \[[^\]]*hymn-system\.pages\.dev/, 'Hymn System 要在自家站台名單');
  assert.match(s, /if \(!useHeaderMenu && !sameSite\)/);
});
