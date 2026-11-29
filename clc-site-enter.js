// 左右滑換站進來的新頁：在 <head> 同步載入（DX 首頁直接引用，YA／SR 由 _worker.js 插入）。
// 只有剛從別站滑過來時才作用：先蓋上這一站上次的畫面＋旋轉圖示、把真頁面藏起來，
// 等 App、圖片都長好、畫面穩定了，再淡出蓋板露出真頁面。平常開頁面時什麼都不做。
(function () {
  let info = null;
  try { info = JSON.parse(sessionStorage.getItem('clc_site_enter') || 'null'); sessionStorage.removeItem('clc_site_enter'); } catch (_) {}
  if (!info || Date.now() - (info.at || 0) > 15000 || window.top !== window) return;
  const d = document.documentElement;
  d.classList.add('clc-site-entering');
  const st = document.createElement('style');
  st.id = 'clc-site-enter-css';
  st.textContent = '@view-transition{navigation:auto}::view-transition-group(root){animation-duration:.25s}' +
    'html.clc-site-entering body{visibility:hidden!important}' +
    '#clc-site-enter{position:fixed;inset:0;z-index:2147483646;pointer-events:none;transition:opacity .25s ease-out;}' +
    '#clc-site-enter iframe{position:absolute;inset:0;width:100%;height:100%;border:0;}' +
    '@keyframes clc-site-spin{to{transform:rotate(360deg)}}' +
    '#clc-site-enter .clc-site-spin{position:absolute;left:50%;top:50%;width:54px;height:54px;margin:-27px 0 0 -27px;border-radius:50%;display:flex;align-items:center;justify-content:center;background:rgba(15,23,42,.45);-webkit-backdrop-filter:blur(10px);backdrop-filter:blur(10px);}' +
    '#clc-site-enter .clc-site-spin::after{content:"";width:26px;height:26px;border-radius:50%;border:3px solid rgba(255,255,255,.3);border-top-color:#fff;animation:clc-site-spin .8s linear infinite;}';
  (document.head || d).appendChild(st);

  const cover = document.createElement('div');
  cover.id = 'clc-site-enter';
  cover.setAttribute('role', 'status'); cover.setAttribute('aria-label', '載入中');
  cover.style.background = info.bg || (d.classList.contains('dark') ? '#0f1117' : '#f5f6f8');
  if (info.html) {
    const f = document.createElement('iframe');
    f.setAttribute('aria-hidden', 'true'); f.setAttribute('sandbox', 'allow-same-origin'); f.tabIndex = -1;
    f.addEventListener('load', () => { try { f.contentWindow.scrollTo(0, info.y || 0); } catch (_) {} });
    f.srcdoc = info.html;
    cover.appendChild(f);
  }
  const spin = document.createElement('span'); spin.className = 'clc-site-spin';
  cover.appendChild(spin);
  d.appendChild(cover);

  // 畫面穩定＝頁面載完、沒有登入鎖、畫面上的圖片都載好、0.4 秒內沒有新增或改變內容。最多等 6 秒。
  const start = Date.now();
  let last = start, mo = null;
  const imgsDone = () => Array.from(document.images).every(img => {
    if (img.complete || img.loading === 'lazy') return true;
    const r = img.getBoundingClientRect();
    return r.bottom < 0 || r.top > innerHeight || (!r.width && !r.height);
  });
  function finish() {
    if (mo) mo.disconnect();
    d.classList.remove('clc-site-entering');
    cover.style.opacity = '0';
    setTimeout(() => { cover.remove(); st.remove(); }, 300);
  }
  function tick() {
    const now = Date.now();
    const ok = document.readyState === 'complete' && !d.classList.contains('dx-locked') && now - last >= 400 && imgsDone();
    if (ok || now - start > 6000) finish(); else setTimeout(tick, 100);
  }
  function begin() {
    mo = new MutationObserver(() => { last = Date.now(); });
    mo.observe(document.body, { childList: true, subtree: true, characterData: true });
    last = Date.now();
    tick();
  }
  if (document.body) begin(); else document.addEventListener('DOMContentLoaded', begin, { once: true });
})();
