// DX04／YA／SR 左右滑換站用的「假頁面」。clc-sso.js 會自動載入，各站不用另外引用。
// 離開某站首頁時把當下畫面存一份（只存 HTML／CSS，不存程式），滑到那一站時先顯示這份畫面，
// 真的頁面載好後再淡入取代。假頁面放在不執行程式的 iframe 裡，不連 Firebase。
(function () {
  if (window.CLCSiteSnap) return;
  const KEYS = ['dx', 'ya', 'sr'], PREFIX = 'clc_snap_', MAX = 1500000;
  const DROP = 'script, noscript, iframe, template, dialog, object, embed, #clc-site-transition, #clc-site-vt, .clc-edge-arrow, .clc-hmenu, .clc-hmenu-toast, link[rel="preload"], link[rel="modulepreload"], link[rel="manifest"], link[rel="prefetch"]';
  const built = {};

  const visible = c => c && c !== 'transparent' && !/rgba\(.*,\s*0\)$/.test(c);
  function pageBg() {
    const b = getComputedStyle(document.body).backgroundColor, h = getComputedStyle(document.documentElement).backgroundColor;
    return visible(b) ? b : visible(h) ? h : '';
  }

  // i：0 DX、1 YA、2 SR。bodyCss／htmlOverflow：滑動中 body 被改過時，傳入原本的值。
  function save(i, bodyCss, htmlOverflow) {
    try {
      const doc = document.documentElement.cloneNode(true);
      doc.querySelectorAll(DROP).forEach(n => n.remove());
      const body = doc.querySelector('body');
      if (body && bodyCss) Object.assign(body.style, bodyCss);
      if (htmlOverflow !== undefined) doc.style.overflowX = htmlOverflow;
      doc.querySelectorAll('[autofocus]').forEach(n => n.removeAttribute('autofocus'));
      const head = doc.querySelector('head') || doc;
      const base = document.createElement('base'); base.href = location.href; head.prepend(base);
      const st = document.createElement('style');
      st.textContent = '*,*::before,*::after{animation:none!important;transition:none!important}html,body{overflow:hidden!important}';
      head.append(st);
      const html = '<!doctype html>' + doc.outerHTML;
      if (html.length > MAX) return;
      localStorage.setItem(PREFIX + KEYS[i], JSON.stringify({ html, y: Math.round(scrollY), bg: pageBg(), at: Date.now() }));
    } catch (_) {}
  }

  function read(i) {
    try { return JSON.parse(localStorage.getItem(PREFIX + KEYS[i]) || 'null'); } catch (_) { return null; }
  }

  // 回傳已排版好、藏起來的 iframe（沒有存過畫面就回傳 null）。同一份畫面只建一次。
  function frame(i) {
    const s = read(i);
    if (!s || !s.html) return null;
    let f = built[i];
    if (f && f.isConnected && f.dataset.at === String(s.at)) return f;
    if (f) f.remove();
    f = document.createElement('iframe');
    f.className = 'clc-snap-frame';
    f.setAttribute('aria-hidden', 'true'); f.setAttribute('sandbox', 'allow-same-origin'); f.tabIndex = -1;
    f.dataset.at = String(s.at);
    f.style.cssText = `position:fixed;left:0;top:0;width:100vw;height:${innerHeight}px;border:0;margin:0;padding:0;z-index:0;pointer-events:none;visibility:hidden;background:${s.bg || 'transparent'};will-change:transform;`;
    f.addEventListener('load', () => { try { f.contentWindow.scrollTo(0, s.y || 0); } catch (_) {} });
    f.srcdoc = s.html;
    document.documentElement.appendChild(f);
    built[i] = f;
    return f;
  }

  function clear() {
    KEYS.forEach(k => { try { localStorage.removeItem(PREFIX + k); } catch (_) {} });
    Object.keys(built).forEach(k => { built[k].remove(); delete built[k]; });
  }

  window.CLCSiteSnap = { save, frame, read, clear };
})();
