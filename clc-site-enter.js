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
  st.textContent = (info.swap ? '' : '@view-transition{navigation:auto}::view-transition-group(root){animation-duration:.25s}') +
    // 真頁面不藏起來，只被蓋板蓋住：藏起來的話背景影片不會開始播，就永遠等不到
    '#clc-site-enter{position:fixed;inset:0;z-index:2147483645;pointer-events:none;transition:opacity .3s ease-out;}';
  (document.head || d).appendChild(st);

  // 換站等待的樣子（2026-12-01 Henry 定案）：霧化快照＋暗層＋經文，和 clc-sso.js 滑動時同一組值（SWIPE_DIM）。
  // 在 LF 框裡（info.swap）：這一頁是在背後載入的新框，舊框還蓋在上面，所以這裡什麼都不畫，只負責判斷「好了沒」再通知 LF。
  // 直接開：第一個畫面就貼上舊頁帶過來、已經霧化好的小圖片（不用排版，沒有空白的那一下）。
  // 這個蓋板在的時候，頁面自己的經文等待不會跳出來（verse-wait.js），整個換站只有這一層。
  const DIM = 'rgba(9,10,15,.45)';
  const cover = document.createElement('div');
  cover.id = 'clc-site-enter';
  cover.setAttribute('aria-hidden', 'true');
  let card = null;
  if (!info.swap) {
    cover.style.background = info.bg || '#0f1117';
    if (info.img) { cover.style.backgroundImage = 'url("' + info.img + '")'; cover.style.backgroundSize = '100% 100%'; }
    const veil = document.createElement('div');
    veil.style.cssText = 'position:absolute;inset:0;z-index:1;background:' + DIM + ';';
    cover.appendChild(veil);
    const vw = window.clcVerseWait ? Promise.resolve() : import('/verse-wait.js?v=9');
    vw.then(() => {
      if (card || !cover.isConnected || !window.clcVerseWait || !window.clcVerseWait.build) return;
      card = window.clcVerseWait.build(info.verse);
      card.removeAttribute('id'); card.removeAttribute('role'); card.removeAttribute('aria-busy');
      Object.assign(card.style, { position:'absolute', opacity:'1', zIndex:'2', transition:'none', background:'transparent', backdropFilter:'none', webkitBackdropFilter:'none' });
      cover.appendChild(card);
    }, () => {});
  }
  d.appendChild(cover);
  const doneWait = null;
  function startWait() {}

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
    try { sessionStorage.removeItem('clc_verse_next'); } catch (_) {}
    d.classList.remove('clc-site-entering');
    if (info.swap) { // 通知 LF：新框好了，把蓋在上面的舊框淡出
      cover.remove(); st.remove();
      try { parent.lfShellSwapReady(window); } catch (_) {}
      return;
    }
    cover.style.opacity = '0';
    setTimeout(() => { cover.remove(); st.remove(); }, 320);
  }
  function tick() {
    const now = Date.now();
    const ok = document.readyState === 'complete' && !d.classList.contains('dx-locked') && now - last >= 800 && !d.dataset.clcWait && pageWaitDone() && imgsDone() && videosDone() && framesDone();
    if (ok || now - start > 10000) finish(); else setTimeout(tick, 100);
  }
  function begin() {
    // class、圖片、隱藏狀態改變也算還在變（不然頁面還在套樣式時就判斷好了，會看到半套樣式的畫面）；自己的蓋板不算
    mo = new MutationObserver(list => { if (list.some(m => !(m.target.closest && m.target.closest('#clc-site-enter')))) last = Date.now(); });
    mo.observe(document.documentElement, { childList: true, subtree: true, characterData: true, attributes: true, attributeFilter: ['class', 'src', 'hidden'] });
    last = Date.now();
    startWait();
    tick();
  }
  if (document.body) begin(); else document.addEventListener('DOMContentLoaded', begin, { once: true });
})();
