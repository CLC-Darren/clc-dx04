// 站卡（2026-12-01 Henry 定案）：每站（DX、YA、SR）一張「霧化＋壓暗＋圓角都已經畫進去」的圖，
// 滑動中、進站等待用的都是同一張，畫面從頭到尾不換、不變亮變暗。在 <head> 同步載入（DX 首頁直接引用，YA／SR 由 _worker.js 插入）。
// 圖由各站離開首頁時自己存（clc-site-snap.js），存在 localStorage，第一個畫面就讀得到。
// 什麼時候蓋：剛從別站滑過來；或直接開首頁且這台裝置有這站的站卡。等頁面全好了才淡出一次。
(function () {
  const SITES = ['dx', 'ya', 'sr'];
  const engine = window.CLCSnapshotEngine, revision = 'dx-card-20261212-1';
  // Read only the identity of the current vault session; never include credentials in diagnostics.
  function owner() {
    try {
      const vault = window.CLCVault;
      if (!vault || (vault.entry === 'dx' && vault.entrySession() !== true)) return null;
      const keys = ['AIzaSyDbLv-XgOD7Q3J_wl81eXOuK9rqNAdzxM8','AIzaSyDAEOzDZQ4afNc4dWl2XuF9a-1x9Z1LeUA','AIzaSyDq4QVCPxV9RHC0ciWSJgrZ9QnOsKK4B9w'];
      const emails = new Set(keys.map(k=>{try{const u=JSON.parse(sessionStorage.getItem('firebase:authUser:'+k+':[DEFAULT]')||'null');return u?.emailVerified&&u.email?u.email.toLowerCase():null}catch(_){return null}}).filter(Boolean));
      const u=window.auth?.currentUser;
      if(u?.emailVerified&&u.email)emails.add(u.email.toLowerCase());
      return emails.size===1 ? vault.entry+':'+[...emails][0] : null;
    } catch (_) { return null; }
  }
  const siteOf = p => /^\/ya(?:\/|$)/.test(p) ? 1 : /^\/sr(?:\/|$)/.test(p) ? 2 : 0;
  const isHome = p => /^\/(?:(?:ya|sr)\/)?(?:index\.html)?$/.test(p);
  const key = i => 'clc_card_' + SITES[i];
  // 同一站可能有手機直、橫、電腦等寬度，各存一張；寬度差 2px 內才用（排版不同的圖會對不上）
  function card(i) {
    try {
      const list = JSON.parse(localStorage.getItem(key(i)) || '[]');
      const who = owner();
      const own = who && engine && list.find(c => c && c.img && Math.abs(c.w - innerWidth) <= 2 && engine.inspect(c,{revision,owner:who}).valid);
      if (own) return own;
    } catch (_) {}
    // 這台裝置沒有：用網站寫進 HTML 的預設站卡（_worker.js，只有這一站自己的）
    const d = window.CLC_DEFAULT_CARD;
    return d && d.site === SITES[i] && d.img && engine?.inspect(d,{revision}).valid ? d : null;
  }
  function putCard(i, c) {
    try {
      const who = owner(); if (!engine || !who) return false;
      const list = JSON.parse(localStorage.getItem(key(i)) || '[]').filter(x => x && Math.abs(x.w - c.w) > 2 && engine.inspect(x,{revision,owner:who}).valid);
      list.unshift(engine.stamp(c,revision,who));
      return engine.write(localStorage,key(i),list.slice(0,3));
    } catch (_) {}
  }
  function clearCards() { SITES.forEach((_, i) => { try { localStorage.removeItem(key(i)); } catch (_) {} }); }
  // 站卡畫面：圖（沒有就用底色）＋經文卡。滑動（clc-sso.js）和進站都用這一個，所以長得一模一樣。
  function cover(i, verse) {
    const c = card(i), el = document.createElement('div');
    el.setAttribute('aria-hidden', 'true');
    el.style.cssText = 'position:fixed;inset:0;pointer-events:none;background-color:' + (c && c.bg || '#0f1117') + ';' +
      // 寬度貼齊、從頂端對齊，不拉長高度（網址列、LF 框高度不同時，拉長會讓 App 格子上下錯位）
      (c ? 'background-image:url("' + c.img + '");background-size:100% auto;background-position:top center;background-repeat:no-repeat;' : '');
    const vw = window.clcVerseWait;
    if (vw && vw.build) {
      const v = vw.build(verse);
      v.removeAttribute('id'); v.removeAttribute('role'); v.removeAttribute('aria-busy');
      Object.assign(v.style, { position:'absolute', opacity:'1', zIndex:'1', transition:'none', background:'transparent', backdropFilter:'none', webkitBackdropFilter:'none' });
      el.appendChild(v);
    }
    return el;
  }
  function status(i) { try { const list=JSON.parse(localStorage.getItem(key(i))||'[]'); const c=list.find(x=>x&&Math.abs(x.w-innerWidth)<=2); const who=owner(); return who&&engine?engine.inspect(c,{revision,owner:who}):{valid:false,reason:'identity-or-engine-unavailable'}; } catch (_) { return {valid:false,reason:'storage'}; } }
  window.CLCSiteEnter = { card, putCard, clearCards, cover, siteOf, isHome, revision, status };

  let info = null;
  try { info = JSON.parse(sessionStorage.getItem('clc_site_enter') || 'null'); sessionStorage.removeItem('clc_site_enter'); } catch (_) {}
  // LF 外殼（#lfShell）框裡的頁面就是使用者眼前的整頁
  const inLfShell = () => { try { const f = window.frameElement; return !!(f && f.parentElement && f.parentElement.id === 'lfShell'); } catch (_) { return false; } };
  if (window.top !== window && !inLfShell()) return;
  if (info && Date.now() - (info.at || 0) > 15000) info = null;
  // 直接開首頁（不在框裡、不是滑過來的）：這台裝置有這站的站卡才蓋
  const vp = window.CLCPath ? window.CLCPath.v(location.pathname) : location.pathname; // LF 網域掛載：虛擬路徑
  if (!info && !(window.top === window && isHome(vp) && card(siteOf(vp)))) return;
  if (!info) info = { verse: -1 };
  const d = document.documentElement;
  d.classList.add('clc-site-entering');
  const st = document.createElement('style');
  st.id = 'clc-site-enter-css';
  st.textContent = (info.swap ? '' : '@view-transition{navigation:auto}::view-transition-group(root){animation-duration:.25s}') +
    // 真頁面不藏起來，只被蓋板蓋住：藏起來的話背景影片不會開始播
    '#clc-site-enter{position:fixed;inset:0;z-index:2147483645;pointer-events:none;transition:opacity .3s ease-out;}';
  (document.head || d).appendChild(st);

  // 在 LF 框裡（info.swap）：這一頁是在背後載入的新框，舊框還蓋在上面（顯示同一張站卡），這裡只負責判斷「好了沒」再通知 LF。
  // 這個蓋板在的時候，頁面自己的經文等待不會跳出來（verse-wait.js），整個換站只有這一層。
  const cover0 = info.swap ? document.createElement('div') : cover(siteOf(vp), info.verse);
  cover0.id = 'clc-site-enter';
  d.appendChild(cover0);
  const doneWait = null;
  function startWait() {}

  // 畫面穩定＝頁面載完、沒有登入鎖、畫面上的圖片和影片（含 YouTube 等內嵌）都載好、頁面自己的經文等待已結束、0.6 秒內沒有新增或改變內容。頁面可在 <html> 設 data-clc-wait 表示還在等；背景影片（data-clc-wait="video"、#homeAppearanceBackground 裡的）不等。最多等 6 秒。
  const start = Date.now();
  let last = start, mo = null;
  const framesLoaded = new WeakSet();
  document.addEventListener('load', e => { if (e.target && e.target.tagName === 'IFRAME') framesLoaded.add(e.target); }, true);
  // 背景影片（首頁外觀）不等：進站先能點 App，影片之後自己淡入（2026-12-01 Henry）
  const bg = el => !!(el.closest && el.closest('#homeAppearanceBackground'));
  const onScreen = el => {
    if (bg(el)) return false;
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
      cover0.remove(); st.remove();
      try { parent.lfShellSwapReady(window); } catch (_) {}
      return;
    }
    cover0.style.opacity = '0';
    setTimeout(() => { cover0.remove(); st.remove(); }, 320);
  }
  function tick() {
    const now = Date.now();
    // 登入確定是「沒登入」（DX 鎖著、已不在確認中）：馬上收掉，讓歡迎／登入畫面出來
    if (d.classList.contains('dx-locked') && !d.classList.contains('dx-auth-pending') && document.readyState !== 'loading') return finish();
    // On home screens the app cards/header are usable before thumbnails and embeds finish.
    // Authentication remains a hard gate; do not change role or reveal protected content.
    const home = isHome(vp);
    const header = document.getElementById('clc-header');
    const headerReady = !header || !!header.firstElementChild;
    const mediaReady = home ? headerReady : imgsDone() && videosDone() && framesDone();
    const ok = document.readyState !== 'loading' && !d.classList.contains('dx-locked') && !d.classList.contains('dx-auth-pending') && now - last >= 500 && (!d.dataset.clcWait || d.dataset.clcWait === 'video') && pageWaitDone() && mediaReady;
    if (ok || now - start > 6000) finish(); else setTimeout(tick, 100);
  }
  function begin() {
    // class、圖片、隱藏狀態改變也算還在變（不然頁面還在套樣式時就判斷好了，會看到半套樣式的畫面）；自己的蓋板不算
    mo = new MutationObserver(list => { if (list.some(m => !(m.target.closest && (m.target.closest('#clc-site-enter') || bg(m.target))) && m.attributeName !== 'data-clc-wait')) last = Date.now(); });
    mo.observe(document.documentElement, { childList: true, subtree: true, characterData: true, attributes: true, attributeFilter: ['class', 'src', 'hidden'] });
    last = Date.now();
    startWait();
    tick();
  }
  if (document.body) begin(); else document.addEventListener('DOMContentLoaded', begin, { once: true });
})();
