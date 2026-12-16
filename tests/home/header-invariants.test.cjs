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

test('複製連結：Hymn System 掛在 /hymn/ 底下也要複製原始網址（hymn-system.pages.dev），不是 DX 的轉送網址', () => {
  for (const f of ['header.js', 'shared/header/site-header.v1.js']) {
    const s = read(f);
    assert.match(s, /hymn: 'https:\/\/hymn-system\.pages\.dev'/, f + ' 要登記 hymn 的原始網域');
    assert.match(s, /\(lf\|ya\|sr\|hymn\)/, f + ' 要認得 /hymn/ 路徑');
  }
});

test('Worker：/hymn/ 轉送到 hymn-system.pages.dev，只插登入保管箱（App 跟著站台登入）', () => {
  const s = read('_worker.js');
  assert.match(s, /APP_PROXIES = \{ hymn: 'https:\/\/hymn-system\.pages\.dev' \}/);
  assert.match(s, /pathname\.startsWith\('\/hymn\/'\)\) return proxyApp\(request, 'hymn', url\)/);
  const handler = s.slice(s.indexOf('async function proxyApp('), s.indexOf('async function proxy(request'));
  assert.match(handler, /if \(!location\) \{/);
  // The only unwrapped HTML response is the explicit public offline guide.
  assert.match(handler, /key === 'hymn' && request\.method === 'GET' && url\.pathname === prefix \+ '\/offline\/' && !url\.search/);
  assert.match(handler, /upstream\.status === 200 && upstream\.headers\.get\('X-CLC-Offline-Public'\) === '1'/);
  assert.match(handler, /!upstream\.headers\.has\('set-cookie'\)[^\n]+return upstream;\s*return injectVault\(upstream\);/);
  assert.match(handler, /rewriteLocation\(location, upstreamUrl, prefix, url\.origin\)/);
});

test('登入：Hymn（/hymn/ App）打開時跟著所在入口的登入；入口由打開它的站台決定', () => {
  const v = read('shared/auth/vault.v1.js');
  assert.match(v, /\/\^\\\/hymn\(\\\/\|\$\)\/\.test\(path\) && PARENT\.hasOwnProperty\(stored\)\) return stored/);
  const h = read('shared/header/site-header.v1.js');
  assert.match(h, /clc_sso_google/);
  assert.match(h, /\/\^\\\/hymn\(\\\/\|\$\)\/\.test\(location\.pathname\)/);
});

test('標題列顏色：App 視窗標題列＝Header 底色（#090A0F），不能是和 Logo 標籤同色的青色', () => {
  for (const f of ['header.js', 'shared/header/site-header.v1.js']) {
    assert.match(read(f), /m\.content = '#090A0F'/, f + ' 要把 theme-color 設成 Header 底色');
  }
  for (const f of ['index.html', 'open.html']) assert.match(read(f), /name="theme-color" content="#090A0F"/, f);
});

// Scope regression: the actual shared Header whitelist and CLCRoles agree only for DX/Hymn.
const vm = require('node:vm');
const authScopeHeader = fs.readFileSync(path.join(__dirname, '../../shared/header/site-header.v1.js'), 'utf8');
const authScopeRoles = fs.readFileSync(path.join(__dirname, '../../shared/auth/roles.v1.js'), 'utf8');
test('Henry Superuser is Hymn scoped, without expanding YA/SR', () => {
  const email = 'henrylin710404@gmail.com';
  const init = authScopeHeader.slice(authScopeHeader.indexOf('window.ADMIN_WHITELIST = ['), authScopeHeader.indexOf('// ---------- 檢視模式'));
  for (const site of ['hymn', 'ya', 'sr', 'dx04']) {
    const window = {CLC_HEADER_SITE: site, CLC_SITE_KEY: site};
    vm.runInNewContext(init, {window});
    vm.runInNewContext(authScopeRoles, {window});
    assert.equal(window.ADMIN_WHITELIST.includes(email), site === 'hymn', site);
    assert.equal(window.CLCRoles.level({email}), ['hymn', 'dx04'].includes(site) ? 'superuser' : 'public', site);
    for (const owner of ['darren710404@gmail.com', 'darren.lin@twclc.org']) {
      assert.ok(window.ADMIN_WHITELIST.includes(owner));
      assert.equal(window.CLCRoles.level({email:owner}), 'superuser');
    }
    assert.equal(window.CLCRoles.level({email:'visitor@example.invalid'}), 'public');
  }
});
