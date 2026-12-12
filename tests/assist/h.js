// 回歸測試框架：把 clc-dx04.pages.dev 導到本機兩個 repo（/lf/ → linfamily），測小助理鈕與 LF 外殼
const { chromium, devices } = require('playwright'); const fs = require('fs'), path = require('path');
const DX = path.resolve(__dirname, '../..'), LF = path.resolve(process.env.LF_DIR || path.join(DX, '../linfamily'));
const types = { '.js': 'application/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.html': 'text/html' };
const page = (t, body) => `<!doctype html><html><head><meta name="viewport" content="width=device-width"><title>${t}</title></head><body style="margin:0;height:2000px">${body}
<script src="/lf-back.js?v=20" data-home="https://clc-dx04.pages.dev/lf/t.html"></script></body></html>`;
const FAKE = {
  '/lf/t.html': `<!doctype html><html><head><meta name="viewport" content="width=device-width"><title>LF</title></head><body style="height:1500px"><h1>LF desk</h1><a id="go" href="/sr/a.html">SR a</a>
   <script src="/lf/js/lf-music.js?v=t"></script></body></html>`,
  '/sr/a.html': page('SR a', '<h1>SR a</h1><a id="n" href="/sr/b.html">b</a>'),
  '/sr/b.html': page('SR b', '<h1>SR b</h1><a id="n" href="/ya/c.html">c</a>'),
  '/ya/c.html': page('YA c', '<h1>YA c</h1>'),
  '/sr/e.html': `<!doctype html><html><head><meta name="viewport" content="width=device-width"><script src="/verse-wait.js?v=t"></script><script src="/shared/snapshot/snapshot.v1.js?v=1"></script><script src="/clc-site-enter.js?v=t"></script></head><body style="margin:0"><h1>SR e</h1><script>var f=clcVerseWait({});setTimeout(f,900)</script></body></html>`,
  '/ya/s.html': `<!doctype html><html><head><meta name="viewport" content="width=device-width"><script src="/verse-wait.js?v=t"></script><script src="/shared/snapshot/snapshot.v1.js?v=1"></script><script src="/clc-site-enter.js?v=t"></script></head><body style="margin:0;background:#123"><h1>YA s</h1><script>var f=clcVerseWait({});setTimeout(f,1500)</script></body></html>`,
  '/sr/': `<!doctype html><html><head><meta name="viewport" content="width=device-width"><script src="/verse-wait.js?v=t"></script><script src="/shared/snapshot/snapshot.v1.js?v=1"></script><script src="/clc-site-enter.js?v=t"></script></head><body style="margin:0;background:#112233"><h1 style="color:#fff">SR 首頁</h1><div style="margin:20px;height:80px;border-radius:16px;background:#2a3550">卡片 文字</div></body></html>`,
  '/ya/': `<!doctype html><html><head><meta name="viewport" content="width=device-width"><script src="/verse-wait.js?v=t"></script><script src="/shared/snapshot/snapshot.v1.js?v=1"></script><script src="/clc-site-enter.js?v=t"></script></head><body style="margin:0;background:#223344"><h1>YA 首頁</h1></body></html>`,
  '/': `<!doctype html><html><head><meta name="viewport" content="width=device-width"><script src="/verse-wait.js?v=t"></script><script src="/shared/snapshot/snapshot.v1.js?v=1"></script><script src="/clc-site-enter.js?v=t"></script></head><body style="margin:0;background:#0b0e14"><h1>DX 首頁</h1></body></html>`,
  '/sr/index.html': `<!doctype html><html data-clc-wait="video"><head><meta name="viewport" content="width=device-width"><script src="/verse-wait.js?v=t"></script><script src="/shared/snapshot/snapshot.v1.js?v=1"></script><script src="/clc-site-enter.js?v=t"></script></head><body style="margin:0;background:#112233"><div id="homeAppearanceBackground" style="position:fixed;inset:0;z-index:-1"><video autoplay muted src="/never.mp4" style="width:100%;height:100%"></video></div><h1>SR 首頁（背景影片還沒好）</h1></body></html>`,
  '/ya/index.html': `<!doctype html><html><head><meta name="viewport" content="width=device-width"><script>window.CLC_DEFAULT_CARD={site:'ya',img:'data:image/gif;base64,R0lGODlhAQABAIAAAAUEBAAAACwAAAAAAQABAAACAkQBADs=',bg:'#334455',at:Date.now(),revision:'dx-card-20261212-1'}</script><script src="/verse-wait.js?v=t"></script><script src="/shared/snapshot/snapshot.v1.js?v=1"></script><script src="/clc-site-enter.js?v=t"></script></head><body style="margin:0"><h1>YA 首頁（預設站卡）</h1></body></html>`,
  '/sr/w.html': page('SR w', '<h1>SR w</h1><script src="/verse-wait.js?v=t"></script><script>var f=clcVerseWait({delay:0});setTimeout(f,1200)</script>'),
};
async function setup(ctx) {
  await ctx.route('**/*', async r => {
    const u = new URL(r.request().url());
    if (u.hostname !== 'clc-dx04.pages.dev') return r.abort();
    if (FAKE[u.pathname]) return r.fulfill({ contentType: 'text/html; charset=utf-8', body: FAKE[u.pathname] });
    let f = u.pathname.startsWith('/lf/') ? path.join(LF, u.pathname.slice(4)) : path.join(DX, u.pathname);
    if (fs.existsSync(f) && fs.statSync(f).isDirectory()) f = path.join(f, 'index.html');
    if (fs.existsSync(f) && fs.statSync(f).isFile()) {
      let body = fs.readFileSync(f);
      // Worker injects the vault at the start of <head> on real /sites/ pages.
      // The local harness otherwise serves raw files and does not execute HTMLRewriter.
      if (/^\/sites\/(?:index\.html)?$/.test(u.pathname)) {
        const source = fs.readFileSync(path.join(DX,'_worker.js'),'utf8');
        const vault = source.match(/const VAULT = '([^']+)'/);
        if (!vault) throw new Error('Worker vault injection missing');
        body = body.toString('utf8').replace(/<head>/i, '<head>'+vault[1]);
      }
      return r.fulfill({ contentType: types[path.extname(f)] || 'text/plain', body });
    }
    r.fulfill({ status: 404, body: '' });
  });
}
module.exports = { chromium, devices, setup };
