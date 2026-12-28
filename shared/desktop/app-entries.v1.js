(function () {
  'use strict';
  const motion = [
    { opacity: 0, transform: 'translateY(-6px)', clipPath: 'inset(0 0 100% 0 round 14px)' },
    { opacity: 1, transform: 'translateY(0)', clipPath: 'inset(0 round 14px)' }
  ];
  const reducedMotion = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
  let active, management;
  const windowTargets = new WeakMap();
  function pulse(icon, repeat = false) {
    if (!icon || reducedMotion()) return;
    return icon.animate([
      { translate: '0 0', scale: '1', offset: 0, easing: 'cubic-bezier(.2,.8,.3,1)' },
      { translate: '0 -4px', scale: '1.025', offset: .29, easing: 'cubic-bezier(.55,.05,.7,.7)' },
      { translate: '0 1px', scale: '.99', offset: .55, easing: 'ease-out' },
      { translate: '0 -1px', scale: '1', offset: .69 },
      { translate: '0 0', scale: '1', offset: .83 },
      { translate: '0 0', scale: '1', offset: 1 }
    ], { duration: repeat ? 840 : 360, iterations: repeat ? Infinity : 1 });
  }
  // 共用圖示庫（shared/icons/）：網址或名稱含關鍵字就用庫裡的圖示。圖示欄留空（自動抓取）時優先使用。
  // 新增圖示：把方形 SVG 放進 shared/icons/，再在這裡加一行。上面的先比對。
  const ICON_BASE = 'https://clc-dx04.pages.dev/shared/icons/';
  const ICON_LIBRARY = [
    ['hymns.svg', ['hymn-lyrics', '詩歌', '歌詞']],
    ['newcomers.svg', ['新朋友', 'intakes', 'join']],
    ['contacts.svg', ['通訊錄', 'members', 'contacts']],
    ['headcount.svg', ['人數', 'form_embed', 'headcount']],
    ['saturday.svg', ['週六小組', '場地', 'venue']],
    ['serve.svg', ['服事表', 'sr-serve']],
    ['car.svg', ['福音車']],
    ['groups.svg', ['牧區', 'smallgroup', 'groups']],
    ['safety.svg', ['安總']]    
  ];
  function libraryIcon(url, name) {
    const text = (String(name || '') + ' ' + String(url || '')).toLowerCase();
    const hit = ICON_LIBRARY.find(([, keys]) => keys.some(k => text.includes(k.toLowerCase())));
    return hit ? ICON_BASE + hit[0] : '';
  }
  function badge(icon) {
    if (!icon || icon.querySelector('.dk-entry-badge')) return;
    icon.classList.add('dk-entry-icon');
    // 下拉箭頭放在圖示方形的右下角、約三分之一露在外面：squircle 外框（mask）改由內層 .dk-entry-face 負責，
    // 外層不裁切，箭頭才不會被切掉。
    if (!icon.querySelector(':scope > .dk-entry-face')) {
      const cs = getComputedStyle(icon), face = document.createElement('span');
      face.className = 'dk-entry-face';
      face.style.backgroundColor = cs.backgroundColor;
      face.style.backgroundImage = cs.backgroundImage;
      face.append(...icon.childNodes);
      icon.append(face);
      ['background', 'mask', '-webkit-mask'].forEach(p => icon.style.setProperty(p, p === 'background' ? 'transparent' : 'none', 'important'));
      icon.style.setProperty('overflow', 'visible', 'important');
    }
    const arrow = document.createElement('span');
    arrow.className = 'dk-entry-badge';
    arrow.setAttribute('aria-hidden', 'true');
    arrow.style.animationDelay = (2 + Math.random() * 5) + 's';
    icon.append(arrow);
  }
  function closeManagement() {
    if (!management) return;
    management.animation?.cancel();
    management.menu.remove();
    management = null;
  }
  function manage({ name, icon, touch, actions, remove }) {
    close(false);
    closeManagement();
    const menu = document.createElement('div');
    menu.className = 'dk-menu dk-app-menu';
    menu.setAttribute('role', 'menu');
    menu.setAttribute('aria-label', name);
    const header = document.createElement('div');
    header.className = 'dk-app-menu-header';
    const title = document.createElement('strong');
    title.textContent = name;
    header.append(title);
    menu.append(header);
    const rows = [...actions];
    const target = windowTargets.get(icon.closest('a'));
    const href = target && (window.CLCShareURL ? window.CLCShareURL.resolve(target) : target);
    if (href) rows.unshift({ label: '在新視窗開啟', run: () => {
      window.open(href, '_blank', 'popup,noopener,noreferrer');
    } });
    if (remove) rows.push({ label: '刪除', danger: true, run: () => {
      const dialog = document.createElement('dialog');
      dialog.className = 'dk-confirm';
      dialog.setAttribute('aria-label', '刪除確認');
      dialog.innerHTML = '<form method="dialog"><h2>刪除確認</h2><p></p><div class="dk-actions"><button value="cancel" autofocus>取消</button><button value="remove" class="dk-danger">刪除</button></div></form>';
      dialog.querySelector('p').textContent = '確認刪除「' + name + '」？';
      dialog.addEventListener('close', () => {
        if (dialog.returnValue === 'remove') remove();
        dialog.remove();
      }, { once: true });
      document.body.append(dialog);
      dialog.showModal();
    } });
    for (const row of rows) {
      const button = document.createElement('button');
      button.type = 'button';
      button.setAttribute('role', 'menuitem');
      button.textContent = row.label;
      if (row.danger) button.className = 'dk-danger';
      button.onclick = () => { closeManagement(); row.run(); };
      menu.append(button);
    }
    document.body.append(menu);
    const rect = icon.getBoundingClientRect();
    menu.style.left = Math.max(8, Math.min(rect.left, innerWidth - menu.offsetWidth - 8)) + 'px';
    menu.style.top = Math.max(8, Math.min(rect.bottom + 4, innerHeight - menu.offsetHeight - 8)) + 'px';
    management = { menu, animation: pulse(icon, touch) };
  }
  document.addEventListener('pointerdown', event => {
    if (management && !management.menu.contains(event.target)) closeManagement();
  }, true);
  document.addEventListener('keydown', event => { if (event.key === 'Escape') closeManagement(); });
  window.addEventListener('resize', closeManagement);
  function close(animate = true) {
    if (!active) return;
    const { button, menu } = active;
    active = null;
    button.setAttribute('aria-expanded', 'false');
    if (!animate || reducedMotion()) { menu.remove(); return; }
    menu.inert = true;
    menu.getAnimations().forEach(animation => animation.cancel());
    menu.animate(motion, { duration: 140, direction: 'reverse', fill: 'forwards' }).onfinish = () => menu.remove();
  }
  document.addEventListener('pointerdown', event => {
    if (active && !active.button.contains(event.target) && !active.menu.contains(event.target)) close();
  }, true);
  document.addEventListener('contextmenu', () => close(false), true);
  document.addEventListener('keydown', event => {
    if (event.key === 'Escape' && active) { const { button } = active; close(); button.focus(); }
  });
  window.addEventListener('resize', () => close(false));
  window.addEventListener('scroll', event => { if (event.target !== active?.menu) close(false); }, { capture: true, passive: true });

  const entries = app => Array.isArray(app.menu) ? app.menu.filter(row => row && row.name && row.url) : [];

  function installModeStyles() {
    if (document.getElementById('dk-open-mode-style')) return;
    const style = document.createElement('style');
    style.id = 'dk-open-mode-style';
    style.textContent = `
      .dk-open-mode { display:grid;gap:6px;color:#475569;font-weight:700 }
      .dk-open-mode select {
        color-scheme:light;
        width:100%;min-height:44px;border:1px solid #b8c5d3;border-radius:12px;
        padding:6px 10px;background:#f1f5f9;color:#1e293b;font:inherit;
      }
      .dk-open-mode option { background:#fff;color:#1e293b }
      .dark .dk-open-mode { color:#cbd5e1 }
      .dark .dk-open-mode select {
        color-scheme:dark;
        background:#212432;color:#f1f5f9;border-color:#465165;
      }
      .dark .dk-open-mode option { background:#212432;color:#f1f5f9 }
      .dk-open-mode select:focus-visible { outline:2px solid #0d9488;outline-offset:2px }
    `;
    document.head.append(style);
  }

  function modeField(parent, entry, after) {
    installModeStyles();
    const label = document.createElement('label');
    label.className = 'dk-open-mode';
    label.append('開啟方式');
    const select = document.createElement('select');
    for (const [value, text] of [['','依原設定／網址'],['inside','站內開啟'],['external','在瀏覽器另開']]) {
      select.add(new Option(text,value));
    }
    select.value = entry?.openMode || '';
    label.append(select);
    if (after?.parentElement === parent) after.after(label);
    else parent.prepend(label);
    return select;
  }

  // LF 網域掛載（/dx/）：DX／YA／SR 原網址換成同一入口的掛載網址，路徑用虛擬路徑判斷（shared/auth/vault.v1.js 的 CLCPath）
  const CP = window.CLCPath || { mount:'', v:p => p, local:h => h };
  function webURL(value) {
    if (!value || value === '#') return null;
    try {
      const url = new URL(CP.local(value),location.href);
      return ['https:','http:'].includes(url.protocol) && !url.username && !url.password ? url : null;
    } catch (_) { return null; }
  }

  function modeValue(field, href, previous) {
    if (field.value === 'inside' || field.value === 'external') return field.value;
    if (previous) return '';
    const url = webURL(href);
    return url?.origin === location.origin ? 'inside' : 'external';
  }

  function otherSitePage(url) {
    const lf = p => /^\/lf(?:\/|$)/.test(p);
    return (location.hostname === 'clc-dx04.pages.dev' || !!CP.mount) && url.origin === location.origin && lf(CP.v(url.pathname)) && !lf(CP.v(location.pathname));
  }

  // DX 自己有 Header 的頁都在根目錄（首頁、admin-users、open、app）；資料夾裡的頁是獨立 App。只在 DX 站（不含 /lf、/ya、/sr、/sites）判斷。
  function dxFolderApp(url) {
    if (!/(?:^|\.)clc-dx04\.pages\.dev$/.test(location.hostname) && !CP.mount) return false; // 含 DX 預覽網址
    if (url.origin !== location.origin || /^\/(?:lf|ya|sr|sites)(?:\/|$)/.test(CP.v(location.pathname))) return false;
    return /^\/(?!(?:lf|ya|sr|sites|api|shared)\/)[^/]+\//.test(CP.v(url.pathname));
  }
  // Hymn is a mounted App, never a full site. Legacy YA/SR shortcuts and
  // shared App Cabinet links must use the launching site's existing Header.
  function hymnDestination(url) {
    const host = location.hostname;
    const mounted = !!CP.mount;
    const dx = /(?:^|\.)clc-dx04\.pages\.dev$/.test(host);
    const child = /^clc-(?:ya|sr)-portal\.pages\.dev$/.test(host);
    if (!mounted && !dx && !child) return null;
    const canonical = url.origin === 'https://hymn-system.pages.dev';
    const proxy = url.origin === location.origin && /^\/hymn(?:\/|$)/.test(CP.v(url.pathname));
    const dxProxy = url.origin === 'https://clc-dx04.pages.dev' && /^\/hymn(?:\/|$)/.test(url.pathname);
    const legacy = url.origin === location.origin && /^\/(?:(?:ya|sr)\/)?hymn-lyrics(?:\.html)?\/?$/.test(CP.v(url.pathname)) ||
      /^https:\/\/clc-(?:ya|sr)-portal\.pages\.dev$/.test(url.origin) && /^\/hymn-lyrics(?:\.html)?\/?$/.test(url.pathname);
    if (!canonical && !proxy && !dxProxy && !legacy) return null;
    let path = legacy ? '/hymn-lyrics.html' : canonical ? url.pathname : (proxy ? CP.v(url.pathname) : url.pathname).slice(5) || '/';
    if (path === '/hymn-lyrics') path += '.html';
    const base = mounted || dx ? location.origin + (CP.mount || '') + '/hymn' : 'https://hymn-system.pages.dev';
    return base + path + url.search + url.hash;
  }
  const SMALL_GROUP_ORIGIN = 'https://clc-smallgroup-dx.pages.dev';
  function resolveLink(entry, href, fallback, inside) {
    const url = webURL(href);
    if (!url) return fallback;
    const hymn = hymnDestination(url);
    if (hymn) return { href:hymn,newTab:false,embed:true };
    if (entry.openMode === 'external') return { href:url.href,newTab:true };
    if (url.origin === SMALL_GROUP_ORIGIN && dxRouteHost()) return { href:url.href,newTab:false,embed:true };
    if (entry.openMode !== 'inside') return fallback;
    if (inside) return inside(url.href);
    // 同網域但屬於別站、沒有本站 Header 的頁面（例如 DX 網域下的 /lf/QT/、/lf/sg-discussion/）也開在 Header 底下。
    // DX 資料夾裡的獨立 App（例：/events/christmas-2026/）也沒有 DX Header，同樣開在 Header 底下（2026-12-06 Darren 回報）。
    if (url.origin === location.origin && !otherSitePage(url) && !dxFolderApp(url)) return { href:url.href,newTab:false };
    return { href:url.href,newTab:false,embed:true };
  }

  let openFrame;
  // Opaque per-tab route for DX's in-header Apps. The URL carries only a random
  // navigation id, never the destination or a credential. Restore only after the
  // existing DX authorization gate confirms the same verified user.
  const ROUTE_PARAM = 'clcInside', ROUTE_KEY = 'clc_dx_inside_route_v1';
  function dxRouteHost() {
    return (/(?:^|\.)clc-dx04\.pages\.dev$/.test(location.hostname) || !!CP.mount) &&
      /^\/(?:index\.html)?$/.test(CP.v(location.pathname));
  }
  function routeOwner() {
    const user = window.auth?.currentUser;
    return dxRouteHost() && window.canViewAdmin === true && !window.clcGuestView &&
      user?.emailVerified === true && user.uid ? user.uid : '';
  }
  function routeURL() { return new URL(location.href); }
  function readRoute() {
    if (!dxRouteHost()) return null;
    const token = routeURL().searchParams.get(ROUTE_PARAM);
    if (!token) return null;
    try {
      const record = JSON.parse(sessionStorage.getItem(ROUTE_KEY) || 'null');
      if (!record || record.token !== token || record.path !== location.pathname ||
          record.owner !== routeOwner() || !record.owner || !webURL(record.href)) return null;
      return record;
    } catch (_) { return null; }
  }
  function notifyRoute() {
    try {
      if (window.parent !== window && parent.CLCTrack?.syncRoute) parent.CLCTrack.syncRoute();
      else if (window.parent !== window && parent.lfShellSyncUrl) parent.lfShellSyncUrl();
    } catch (_) {}
  }
  function rememberRoute(destination, title) {
    const owner = routeOwner();
    if (!owner) return null;
    try {
      const token = crypto.randomUUID ? crypto.randomUUID() : Date.now().toString(36) + '-' + Math.random().toString(36).slice(2);
      const record = { token, owner, path: location.pathname, href: destination.href, title };
      sessionStorage.setItem(ROUTE_KEY, JSON.stringify(record));
      return record;
    } catch (_) { return null; }
  }
  function clearRouteURL() {
    if (!dxRouteHost()) return;
    const url = routeURL();
    if (!url.searchParams.has(ROUTE_PARAM)) return;
    url.searchParams.delete(ROUTE_PARAM);
    const state = { ...history.state };
    delete state.clcAppEntriesFrame;
    try { history.replaceState(state, '', url.href); } catch (_) {}
    notifyRoute();
  }
  function restoreRoute() {
    if (openFrame || !routeOwner()) return;
    const record = readRoute();
    if (record) showInHeader({ href: record.href, embed:true }, null, record);
    else if (routeURL().searchParams.has(ROUTE_PARAM)) clearRouteURL();
  }
  window.addEventListener('clc-admin-changed', () => setTimeout(restoreRoute, 0));
  document.addEventListener('DOMContentLoaded', () => setTimeout(restoreRoute, 0));
  // A previous App history entry may be revisited with browser Forward.
  window.addEventListener('popstate', () => setTimeout(() => { restoreRoute(); notifyRoute(); }, 0));
  const useHeaderMenu = location.origin === 'https://clc-ya-portal.pages.dev' ||
    location.origin === 'https://clc-sr-portal.pages.dev' ||
    (location.origin === 'https://clc-dx04.pages.dev' && /^\/(?:ya|sr)(?:\/|$)/.test(location.pathname)) ||
    (!!(window.CLCPath && window.CLCPath.mount) && /^\/(?:ya|sr)(?:\/|$)/.test(window.CLCPath.v(location.pathname)));
  function showInHeader(destination, trigger, restoredRoute = null) {
    const header = document.getElementById('clc-header');
    if (!header || !header.getBoundingClientRect().height) return false;
    const folder=trigger?.closest?.('dialog.af-folder-dialog');
    if(folder?.open){
      folder.dispatchEvent(new Event('clc-folder-launch'));
      // Mixed cached versions must not leave a native modal above the new frame.
      if(folder.open)folder.close();
    }
    openFrame?.();
    const section = document.createElement('section');
    section.setAttribute('aria-label','站內網站');
    section.style.cssText = 'position:fixed;inset-inline:0;bottom:0;z-index:30;display:flex;flex-direction:column;background:var(--bg,Canvas);color:var(--text,CanvasText)';
    let closeButton;
    // 同網域的 LF 頁面（QT、小組教材）不放「在瀏覽器另開／關閉」那一條：它們有自己的上方列，用返回鍵關（2026-11-30 Henry 回報多一條）
    // 自家站台（Hymn System 等）：和同網域一樣不放那一條，登入與 Header 照常（2026-12-07 Henry：不要再出現「在瀏覽器另開」）
    const FIRST_PARTY = ['https://hymn-system.pages.dev', 'https://clc-ya-portal.pages.dev', 'https://clc-sr-portal.pages.dev', 'https://linfamily.pages.dev', 'https://clc-dx04.pages.dev', SMALL_GROUP_ORIGIN];
    const destOrigin = new URL(destination.href).origin;
    const sameSite = destOrigin === location.origin || FIRST_PARTY.includes(destOrigin);
    if (!useHeaderMenu && !sameSite) {
      const tools = document.createElement('div');
      tools.style.cssText = 'display:flex;justify-content:flex-end;gap:14px;padding:6px 14px;border-bottom:1px solid #8a8a8a44';
      const direct = document.createElement('a');
      direct.textContent = '在瀏覽器另開 ↗';
      direct.href = destination.href;
      direct.target = '_blank';
      direct.rel = 'noopener noreferrer';
      closeButton = document.createElement('button');
      closeButton.type = 'button';
      closeButton.textContent = '關閉';
      closeButton.onclick = dismiss;
      tools.append(direct, closeButton);
      section.append(tools);
    }
    const frame = document.createElement('iframe');
    frame.title = restoredRoute?.title || trigger?.textContent?.trim() || '站內網站';
    frame.referrerPolicy = 'strict-origin-when-cross-origin';
    frame.setAttribute('sandbox','allow-scripts allow-same-origin allow-forms allow-popups allow-downloads');
    frame.setAttribute('allow','fullscreen');
    frame.style.cssText = 'display:block;flex:1;min-height:0;width:100%;border:0;background:white';
    if (!document.getElementById('appFrame')) {
      // DX、YA、SR 的 Header 都從 appFrame 讀取站內開啟的網址；關閉 section 時一併移除。
      frame.id = 'appFrame';
      frame.dataset.src = destination.href;
    }
    section.append(frame);
    const oldOverflow = document.body.style.overflow;
    const route = restoredRoute || rememberRoute(destination, frame.title);
    function saveCurrentPage() {
      if (!route || routeURL().searchParams.get(ROUTE_PARAM) !== route.token) return;
      try {
        const current = new URL(frame.contentWindow.location.href);
        if (current.origin !== new URL(route.href).origin || !['https:','http:'].includes(current.protocol) || current.username || current.password) return;
        route.href = current.href;
        sessionStorage.setItem(ROUTE_KEY, JSON.stringify(route));
      } catch (_) {} // Cross-origin App: retain the launch URL.
    }
    frame.addEventListener('load', saveCurrentPage);
    window.addEventListener('pagehide', saveCurrentPage);
    function position() { section.style.top = Math.max(0,header.getBoundingClientRect().bottom)+'px'; }
    const observer = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(position);
    function dismiss() {
      const goBack = history.state?.clcAppEntriesFrame;
      closeFrame();
      if (goBack) history.back();
      else clearRouteURL();
    }
    function escape(event) { if (event.key === 'Escape') dismiss(); }
    function closeFrame() {
      section.remove();
      document.body.style.overflow = oldOverflow;
      observer?.disconnect();
      window.removeEventListener('resize',position);
      document.removeEventListener('keydown',escape);
      window.removeEventListener('popstate',closeFrame);
      openFrame = null;
      window.removeEventListener('pagehide', saveCurrentPage);
      frame.removeEventListener('load', saveCurrentPage);
      if (trigger?.isConnected) trigger.focus();
    }
    openFrame = closeFrame;
    position();
    observer?.observe(header);
    window.addEventListener('resize',position);
    document.addEventListener('keydown',escape);
    document.body.style.overflow = 'hidden';
    // 讓手機的返回鍵先關閉內嵌頁，原本站首頁仍在上一筆紀錄（DX 也一樣，不然返回會直接離開 DX）。
    if (route) {
      try {
        const url = routeURL();
        const current = url.searchParams.get(ROUTE_PARAM);
        if (restoredRoute && !history.state?.clcAppEntriesFrame) {
          // The track recreated the station frame. Rebuild its explicit Home -> App entry.
          url.searchParams.delete(ROUTE_PARAM);
          history.replaceState(history.state, '', url.href);
        }
        url.searchParams.set(ROUTE_PARAM, route.token);
        if (history.state?.clcAppEntriesFrame && current === route.token) {
          history.replaceState(history.state, '', url.href);
        } else if (history.state?.clcAppEntriesFrame) {
          history.replaceState({ ...history.state, clcAppEntriesFrame:true }, '', url.href);
        } else {
          history.pushState({ ...history.state, clcAppEntriesFrame:true }, '', url.href);
        }
        notifyRoute();
      } catch (_) {}
    } else if (!history.state?.clcAppEntriesFrame) {
      try { history.pushState({ ...history.state, clcAppEntriesFrame:true }, ''); } catch (_) {}
    }
    window.addEventListener('popstate',closeFrame);
    frame.src = destination.href;
    document.body.append(section);
    section.tabIndex = -1;
    (closeButton || section).focus({ preventScroll:true });
    return true;
  }

  function applyLink(link, destination) {
    link.href = destination.href;
    link.removeAttribute('target');
    link.removeAttribute('rel');
    if (destination.newTab || destination.embed) { link.target = '_blank'; link.rel = 'noopener noreferrer'; }
    if (link.clcEmbedListener) link.removeEventListener('click',link.clcEmbedListener);
    if (!destination.embed) return;
    link.clcEmbedListener = event => {
      if (event.defaultPrevented || event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
      if (showInHeader(destination,link)) event.preventDefault();
    };
    link.addEventListener('click',link.clcEmbedListener);
  }

  function mount(link, rows, appName, standaloneHref) {
    if (standaloneHref && standaloneHref !== '#') {
      // The tile href may point to a launcher shell. Keep the App's own URL for the popup.
      try {
        const url = new URL(standaloneHref, location.href);
        if (/^https?:$/.test(url.protocol) && !url.username && !url.password) windowTargets.set(link, url.href);
      } catch (_) {}
    }
    if (rows.length < 2) return link;
    const button = link;
    if (button.clcEmbedListener) {
      button.removeEventListener('click',button.clcEmbedListener);
      delete button.clcEmbedListener;
    }
    button.classList.add('dk-entry-trigger');
    button.removeAttribute('target');
    button.removeAttribute('rel');
    button.setAttribute('href', '#');
    button.setAttribute('role', 'button');
    button.setAttribute('aria-label', appName);
    button.setAttribute('aria-expanded', 'false');
    badge(button.querySelector('[data-dk-app-icon]'));
    button.addEventListener('keydown', event => {
      if (event.key === ' ') { event.preventDefault(); button.click(); }
    });
    button.addEventListener('click', event => {
      event.preventDefault();
      if (active?.button === button) { close(); return; }
      close(false);
      const menu = document.createElement('div');
      menu.className = 'dk-menu dk-entry-menu';
      for (const row of rows) {
        const anchor = document.createElement('a');
        applyLink(anchor, row);
        anchor.textContent = row.name;
        anchor.addEventListener('click', () => close());
        menu.append(anchor);
      }
      button.after(menu);
      const icon = button.querySelector('[data-dk-app-icon]') || button;
      const { left, bottom } = icon.getBoundingClientRect();
      pulse(icon);
      menu.style.left = Math.max(8, Math.min(left, innerWidth - menu.offsetWidth - 8)) + 'px';
      menu.style.top = Math.max(8, Math.min(bottom + 4, innerHeight - menu.offsetHeight - 8)) + 'px';
      button.setAttribute('aria-expanded', 'true');
      active = { button, menu };
      if (!reducedMotion()) menu.animate(motion, { duration: 170, easing: 'ease-out' });
    });
    return button;
  }

  function edit(app, url, normalize, save) {
    close(false);
    const dialog = document.createElement('dialog');
    dialog.className = 'dk-confirm dk-entry-dialog';
    dialog.setAttribute('aria-label', '新增選項');
    dialog.innerHTML = '<form><h2>新增選項</h2><div data-rows></div><div role="alert"></div><div class="dk-actions"><button type="button">取消</button><button type="submit" data-primary>儲存</button></div></form>';
    const form = dialog.querySelector('form');
    const rows = entries(app);
    const fields = [];
    for (let i = 0; i < Math.max(4, rows.length); i++) {
      const fieldset = document.createElement('fieldset');
      fieldset.innerHTML = '<legend></legend><div class="dk-entry-fields"><label>網址<input inputmode="url"></label><label>選單名稱<input></label></div>';
      fieldset.querySelector('legend').textContent = '選項 ' + (i + 1);
      const [address, name] = fieldset.querySelectorAll('input');
      address.value = rows[i]?.url || (i === 0 ? url : '');
      name.value = rows[i]?.name || (i === 0 ? app.name : '');
      const mode = modeField(fieldset, rows[i] || (i === 0 ? app : null));
      fields.push({ address, name, mode, previous: rows[i] || (i === 0 ? app : null) });
      form.querySelector('[data-rows]').append(fieldset);
    }
    let saving = false;
    form.querySelector('[type=button]').onclick = () => dialog.close();
    dialog.addEventListener('cancel', event => { if (saving) event.preventDefault(); });
    dialog.addEventListener('close', () => dialog.remove(), { once: true });
    form.addEventListener('submit', async event => {
      event.preventDefault();
      if (saving) return;
      const error = form.querySelector('[role=alert]');
      const next = [];
      for (const { address, name, mode, previous } of fields) {
        if (!address.value.trim() && !name.value.trim()) continue;
        const normalized = normalize(address.value);
        let parsed;
        try { parsed = new URL(normalized, location.href); } catch (_) {}
        if (!normalized || !parsed || !['https:', 'http:'].includes(parsed.protocol) || !name.value.trim()) {
          error.textContent = '請為每個使用中的選項填寫有效網址和選單名稱。';
          (!normalized || !parsed ? address : name).focus();
          return;
        }
        next.push({ name: name.value.trim(), url: normalized, openMode: modeValue(mode, normalized, previous) });
      }
      if (!next.length) { error.textContent = '請至少保留一個入口。'; return; }
      saving = true;
      form.querySelectorAll('button').forEach(button => button.disabled = true);
      error.textContent = '';
      try { await save(next); dialog.close(); }
      catch (err) {
        console.warn('入口儲存失敗', err);
        error.textContent = '儲存失敗，請確認權限與連線後再試一次。';
        form.querySelectorAll('button').forEach(button => button.disabled = false);
        saving = false;
      }
    });
    document.body.append(dialog);
    dialog.showModal();
  }

  window.clcAppEntries = { libraryIcon, entries, mount, edit, pulse, badge, manage, closeManagement, modeField, modeValue, resolveLink, applyLink };
})();
