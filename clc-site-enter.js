// 左右滑換站進來的新頁：在 <head> 同步載入（DX 首頁直接引用，YA／SR 由 _worker.js 插入）。
// 只有剛從別站滑過來時才作用：先蓋上這一站上次的畫面＋共用經文等待（verse-wait.js）、把真頁面藏起來，
// 等 App、圖片都長好、畫面穩定了，再淡出蓋板露出真頁面。平常開頁面時什麼都不做。
(function () {
  let info = null;
  try { info = JSON.parse(sessionStorage.getItem('clc_site_enter') || 'null'); sessionStorage.removeItem('clc_site_enter'); } catch (_) {}
  // LF 外殼（#lfShell）框裡的頁面就是使用者眼前的整頁，也要蓋快照（不然換站時畫面一塊一塊長出來）
  const inLfShell = () => { try { const f = window.frameElement; return !!(f && f.parentElement && f.parentElement.id === 'lfShell'); } catch (_) { return false; } };
  if (!info || Date.now() - (info.at || 0) > 15000 || (window.top !== window && !inLfShell())) return;
  const d = document.documentElement;
  d.classList.add('clc-site-entering');
  const st = document.createElement('style');
  st.id = 'clc-site-enter-css';
  st.textContent = '@view-transition{navigation:auto}::view-transition-group(root){animation-duration:.25s}' +
    // 真頁面不藏起來，只被蓋板蓋住：藏起來的話背景影片不會開始播，就永遠等不到。經文等待（z 更高）疊在蓋板上
    '#clc-site-enter{position:fixed;inset:0;z-index:2147483645;pointer-events:none;transition:opacity .25s ease-out;}' +
    '';
  (document.head || d).appendChild(st);

  const VEIL = 'rgba(9,10,15,.72)'; // 和 clc-sso.js 滑動時、verse-wait.js 換站模式同一個顏色、不模糊
  const cover = document.createElement('div');
  cover.id = 'clc-site-enter';
  cover.setAttribute('aria-hidden', 'true');
  cover.style.background = info.bg || '#0f1117'; // 沒有快照：黑卡
  function addShot(s) {
    if (!s || !s.html || !cover.isConnected) return;
    const f = document.createElement('iframe');
    f.setAttribute('sandbox', 'allow-same-origin'); f.tabIndex = -1;
    f.style.cssText = 'position:absolute;left:0;top:0;width:100vw;height:100vh;max-width:none;border:0;margin:0;padding:0;display:block;'; // 寫在元素上，各站的 iframe 樣式蓋不掉
    f.addEventListener('load', () => {
      try {
        f.contentWindow.scrollTo(0, s.y || 0);
        f.contentDocument.querySelectorAll('[data-clc-st],[data-clc-sl]').forEach(el => { el.scrollTop = +el.dataset.clcSt || 0; el.scrollLeft = +el.dataset.clcSl || 0; });
      } catch (_) {}
    });
    f.srcdoc = s.html;
    if (s.bg) cover.style.background = s.bg;
    cover.insertBefore(f, veil); // 快照在暗層下面
  }
  // 暗層一開始就蓋上（跟滑動時舊頁那層同一個樣子），經文卡之後才放進來；不然要等 verse-wait.js 載完暗層才出現，看起來會晚一拍、跳一下
  const veil = document.createElement('div');
  veil.style.cssText = 'position:absolute;inset:0;z-index:1;background:' + VEIL + ';';
  cover.appendChild(veil);
  d.appendChild(cover);
  if (info.html) addShot(info);
  else if (!info.noShot) { // 上一頁沒帶畫面過來：自己從 IndexedDB 讀（clc-site-snap.js 存的）
    try {
      const key = /^\/ya(\/|$)/.test(location.pathname) ? 'ya' : /^\/sr(\/|$)/.test(location.pathname) ? 'sr' : 'dx';
      const r = indexedDB.open('clc_site_snap', 1);
      r.onupgradeneeded = () => r.result.createObjectStore('snaps');
      r.onsuccess = () => { try { const g = r.result.transaction('snaps').objectStore('snaps').get(key); g.onsuccess = () => { const v = g.result; if (v && v.w && Math.abs(v.w - innerWidth) <= 2) addShot(v); r.result.close(); }; } catch (_) {} };
    } catch (_) {}
  }
  // 共用經文等待（verse-wait.js）：一進來就先在蓋板上放同一段經文（頁面還沒長出 body 時也看得到），
  // 等頁面自己的經文等待出現（和頁面共用同一個，不會疊兩層）就拿掉蓋板上這張。
  let doneWait = null, card = null;
  const vw = window.clcVerseWait ? Promise.resolve() : import('/verse-wait.js?v=7');
  vw.then(() => {
    if (card || !cover.isConnected || !window.clcVerseWait || !window.clcVerseWait.build || document.getElementById('clc-sso-busy')) return;
    card = window.clcVerseWait.build(info.verse);
    card.removeAttribute('id'); Object.assign(card.style, { position:'absolute', opacity:'1', zIndex:'2', background:'transparent', backdropFilter:'none', webkitBackdropFilter:'none' });
    cover.appendChild(card);
  }, () => {});
  function startWait() {
    vw.then(() => { if (cover.isConnected && window.clcVerseWait) doneWait = window.clcVerseWait({ timeout: 0, delay: 0, index: info.verse }); }, () => {});
  }

  // 畫面穩定＝頁面載完、沒有登入鎖、畫面上的圖片和影片（含 YouTube 等內嵌）都載好、頁面自己的經文等待已結束、0.6 秒內沒有新增或改變內容。頁面可在 <html> 設 data-clc-wait 表示還在等（例如 YA 背景影片開始播放前）。最多等 10 秒。
  const start = Date.now();
  let last = start, mo = null;
  const framesLoaded = new WeakSet();
  document.addEventListener('load', e => { if (e.target && e.target.tagName === 'IFRAME') framesLoaded.add(e.target); }, true);
  const onScreen = el => {
    const r = el.getBoundingClientRect();
    return r.width > 0 && r.height > 0 && r.bottom > 0 && r.top < innerHeight;
  };
  // 頁面自己用經文等待在讀資料（例如登入、讀 App 清單）時，等它結束；只剩換站這一個才算好
  const pageWaitDone = () => !window.clcVerseWait || !window.clcVerseWait.pending || window.clcVerseWait.pending() <= (doneWait ? 1 : 0);
  const imgsDone = () => Array.from(document.images).every(img => img.complete || img.loading === 'lazy' || !onScreen(img));
  const videosDone = () => Array.from(document.querySelectorAll('video')).every(v =>
    v.error || !onScreen(v) || (v.autoplay ? (!v.paused && v.readyState >= 3) : (v.readyState >= 2 || v.preload === 'none')));
  const framesDone = () => Array.from(document.querySelectorAll('iframe')).every(f =>
    framesLoaded.has(f) || f.closest('#clc-site-enter') || f.loading === 'lazy' || !onScreen(f));
  function finish() {
    if (mo) mo.disconnect();
    if (doneWait) doneWait();
    try { sessionStorage.removeItem('clc_verse_next'); } catch (_) {}
    // 蓋板和經文等待那層同一刻一起淡出，真頁面只在最後慢慢露出來（不然蓋板先消失、暗色模糊層之後才跳掉，看起來會閃一下）
    let faded = false;
    const fade = () => {
      if (faded) return; faded = true;
      d.classList.remove('clc-site-entering');
      cover.style.opacity = '0';
      setTimeout(() => { cover.remove(); st.remove(); }, 300);
    };
    if (document.getElementById('clc-sso-busy')) { window.addEventListener('clc-verse-wait-hide', fade, { once: true }); setTimeout(fade, 1500); }
    else fade();
  }
  function tick() {
    const now = Date.now();
    if (document.getElementById('clc-sso-busy')) { if (card) { card.remove(); card = null; } veil.remove(); } // 頁面自己的經文等待（同樣子）接手
    const ok = document.readyState === 'complete' && !d.classList.contains('dx-locked') && now - last >= 600 && !d.dataset.clcWait && pageWaitDone() && imgsDone() && videosDone() && framesDone();
    if (ok || now - start > 10000) finish(); else setTimeout(tick, 100);
  }
  function begin() {
    mo = new MutationObserver(() => { last = Date.now(); });
    mo.observe(document.body, { childList: true, subtree: true, characterData: true });
    last = Date.now();
    startWait();
    tick();
  }
  if (document.body) begin(); else document.addEventListener('DOMContentLoaded', begin, { once: true });
})();
