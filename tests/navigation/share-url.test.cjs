const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const resolverPath = process.env.CLC_SHARE_RESOLVER || path.resolve(__dirname, 'fixtures/lf-share-url.v1.js');
const pin = require('./fixtures/lf-share-url.lock.json');
const fixture = fs.readFileSync(path.resolve(__dirname, 'fixtures/lf-share-url.v1.js'));
const blob = require('node:crypto').createHash('sha1').update('blob '+fixture.length+'\0').update(fixture).digest('hex');
assert.equal(blob, pin.blob, 'LF resolver fixture provenance');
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
    assert.equal(share(DX+'/lf/',{online:false}), LF+'/');
    assert.equal(share(LF+'/',{online:false}), LF+'/');
    assert.equal(share(DX+'/lf/?app='+encodeURIComponent(DX+'/lf/QT/'),{online:false}),null);
  });
}

// Exercise the actual desktop overlay producer, not a preconstructed appFrame.
function overlayShare(appSource, headerSource, href, destination, crossOrigin = false) {
  const appended = [];
  const el = tag => ({
    tag, style:{}, dataset:{}, attrs:{}, children:[],
    classList:{contains(){return false}},
    setAttribute(k,v){this.attrs[k]=v}, getAttribute(k){return k==='src'?this.src:this.attrs[k]},
    append(...nodes){this.children.push(...nodes)},
    remove(){const i=appended.indexOf(this);if(i>=0)appended.splice(i,1)},
    focus(){}, getBoundingClientRect(){return {height:46,bottom:46}}
  });
  const header = el('header'), body = el('body');
  body.append=(...nodes)=>appended.push(...nodes);
  const find = (nodes,id) => { for(const n of nodes){if(n.id===id)return n;const f=find(n.children,id);if(f)return f}return null };
  const document = {body, createElement:tag=>{
    const node=el(tag);
    if(tag==='iframe'){
      if(crossOrigin)Object.defineProperty(node,'contentWindow',{get(){throw Error('cross-origin')}});
      else node.contentWindow={location:{href:destination}};
    }
    return node;
  }, getElementById:id=>id==='clc-header'?header:find(appended,id), addEventListener(){},removeEventListener(){}};
  const window={addEventListener(){},removeEventListener(){}};
  const location={href,origin:new URL(href).origin,pathname:new URL(href).pathname};
  const history={state:null,pushState(state){this.state=state},back(){}};
  const start=appSource.indexOf('  let openFrame;'),end=appSource.indexOf('  function applyLink(',start);
  const hs=headerSource.indexOf('  function pageUrl()'),he=headerSource.indexOf('  // 右鍵選單',hs);
  if(start<0||end<0||hs<0||he<0)throw Error('source anchor missing');
  return new Function('URL','document','window','location','history','ResizeObserver','destination',appSource.slice(start,end)+'\n'+headerSource.slice(hs,he)+'\nconst initial=pageUrl();showInHeader({href:destination},{textContent:"App",isConnected:false});const opened=pageUrl();openFrame();return {initial,opened,closed:pageUrl()};')(URL,document,window,location,history,undefined,destination);
}
const overlaySource = fs.readFileSync(path.resolve(__dirname, '../../shared/desktop/app-entries.v1.js'), 'utf8');
const dxHeader = fs.readFileSync(path.resolve(__dirname, '../../header.js'), 'utf8');
test('DX desktop inside QT registers active frame, clears on close', () => {
  const actual=overlayShare(overlaySource,dxHeader,DX+'/',DX+'/lf/QT/');
  assert.equal(actual.initial,DX+'/');
  assert.equal(resolve(actual.opened),LF+'/QT/');
  assert.equal(actual.closed,DX+'/');
});
test('DX desktop external iframe keeps registered destination', () => {
  const ext='https://example.org/app?x=1#part';
  const actual=overlayShare(overlaySource,dxHeader,DX+'/',ext,true);
  assert.equal(resolve(actual.opened),ext);
  assert.equal(actual.closed,DX+'/');
});
test('YA and SR inside frame registration remains intact', () => {
  const header=fs.readFileSync(path.resolve(__dirname, '../../shared/header/site-header.v1.js'),'utf8');
  for(const home of [DX+'/ya/',DX+'/sr/']) {
    const actual=overlayShare(overlaySource,header,home,'https://example.org/app',true);
    assert.equal(actual.opened,'https://example.org/app');
    assert.equal(actual.closed,home);
  }
});


test('mounted native LF share contract', () => {
  assert.equal(resolve(LF+'/dx/ya/'), 'https://clc-ya-portal.pages.dev/');
  assert.equal(resolve(LF+'/?app='+encodeURIComponent(LF+'/dx/sr/sr-serve/')), SR+'/sr-serve/');
  assert.equal(resolve(LF+'/?app='+encodeURIComponent('https://example.org/')), null);
});
