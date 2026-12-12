// 站卡的「畫圖」：離開 DX／YA／SR 首頁時，照畫面上的位置、顏色自己畫一張霧化圖（瀏覽器不能截圖）。
// 霧化、壓暗、圓角都直接畫進圖裡，顯示時不再另外加濾鏡或暗層，所以滑動中和進站後是同一張、亮度一樣（2026-12-01 Henry 定案）。
// 存取和顯示在 clc-site-enter.js（CLCSiteEnter）。clc-sso.js 會自動載入這支，各站不用另外引用。
(function () {
  if (window.CLCSiteSnap) return;
  const DIM = 'rgba(9,10,15,.45)', K = .5, BLUR = 5; // 半解析度畫，霧化 5px（＝原尺寸 10px）
  const DROP = 'script, noscript, iframe, video, audio, template, dialog, object, embed, #clc-site-transition, #clc-site-enter, #clc-site-enter-css, .clc-site-cover, #dx04-welcome-overlay, #clc-sso-busy, [aria-busy="true"], [data-clc-nosnap], .clc-edge-arrow, .clc-hmenu, .clc-hmenu-toast';
  try { indexedDB.deleteDatabase('clc_site_snap'); } catch (_) {} // 舊版存在 IndexedDB 的「小網頁」快照，不再使用

  const visible = c => c && c !== 'transparent' && !/rgba\(.*,\s*0\)$/.test(c);
  function pageBg() {
    const b = getComputedStyle(document.body).backgroundColor, h = getComputedStyle(document.documentElement).backgroundColor;
    return visible(b) ? b : visible(h) ? h : '#0f1117';
  }
  const firstColor = bgi => { const m = /(rgba?\([^)]*\)|#[0-9a-f]{3,8})/i.exec(bgi || ''); return m && visible(m[1]) ? m[1] : ''; };

  // 圓角：computed 值可能是百分比（例如 26% / 22%），要換成 px
  const radius = (v, r) => { const t = String(v || '').split(' ')[0], n = parseFloat(t) || 0; return /%$/.test(t) ? Math.min(r.width, r.height) * n / 100 : n; };
  const masked = cs => (cs.maskImage && cs.maskImage !== 'none') || (cs.webkitMaskImage && cs.webkitMaskImage !== 'none');
  // 畫面有捲動過就不存：站卡要是「打開時」的樣子（從頂端），不然進站時 App 格子會上下跳一格（2026-12-01 Henry 回報）
  function scrolled() {
    if ((window.scrollY || 0) > 2) return true;
    const H = innerHeight;
    for (const el of document.body.querySelectorAll('main, section, div')) {
      if (el.scrollTop > 2 && el.clientHeight > H * .4 && /auto|scroll/.test(getComputedStyle(el).overflowY)) return true;
    }
    return false;
  }

  function paint(noImages, publicCard = false) {
    const W = innerWidth, H = innerHeight, bg = pageBg();
    const c = document.createElement('canvas'); c.width = Math.round(W * K); c.height = Math.round(H * K);
    const g = c.getContext('2d'); g.scale(K, K);
    g.fillStyle = bg; g.fillRect(0, 0, W, H);
    const offX = document.body.getBoundingClientRect().left; // 滑動中 body 被移動過：扣回來
    const sameOrigin = src => /^(data:|blob:)/.test(src) || (() => { try { return new URL(src, location.href).origin === location.origin; } catch (_) { return false; } })();
    const path = (r, rad) => { g.beginPath(); if (g.roundRect) g.roundRect(r.left - offX, r.top, r.width, r.height, Math.max(0, rad || 0)); else g.rect(r.left - offX, r.top, r.width, r.height); };
    // 先收集，再照「疊放順序」畫：z-index 是負的（背景影片、黑色遮罩那一層）先畫，才不會蓋在內容上面把整張變黑（YA 首頁）；
    // 透明度要乘上外層的（外層透明 0 的整塊不畫）
    const info = new Map(); // el → { a: 累計透明度, back: 是否在負 z-index 那層 }
    const infoOf = el => {
      if (!el || el === document.body || el === document.documentElement) return { a: 1, back: false };
      let v = info.get(el); if (v) return v;
      const cs = getComputedStyle(el), up = infoOf(el.parentElement);
      const z = parseInt(cs.zIndex, 10);
      v = { a: up.a * (cs.opacity === '' ? 1 : +cs.opacity), back: up.back || (cs.position !== 'static' && z < 0), cs };
      info.set(el, v); return v;
    };
    const items = [];
    const all = document.body.querySelectorAll('*');
    for (let n = 0; n < all.length && n < 4000; n++) {
      const el = all[n];
      if (el.closest(DROP) || el.closest('svg') && el.tagName.toLowerCase() !== 'svg') continue;
      const r = el.getBoundingClientRect();
      if (r.width < 1 || r.height < 1 || r.bottom < 0 || r.top > H || r.right - offX < 0 || r.left - offX > W) continue;
      const v = infoOf(el), cs = v.cs;
      if (cs.visibility === 'hidden' || cs.display === 'none' || v.a < .02) continue;
      items.push({ el, r, cs, a: v.a, back: v.back });
    }
    items.sort((x, y) => (y.back ? 1 : 0) - (x.back ? 1 : 0)); // 穩定排序：負 z-index 的先畫，其餘照原本順序
    const range = document.createRange();
    let chars = 0;
    for (const { el, r, cs, a } of items) {
      const alpha = Math.max(.05, a);
      g.globalAlpha = alpha;
      // App 圖示常用遮罩（mask，例如 SR 的圓角方形）而不是 border-radius：當成圓角方形
      let rad = radius(cs.borderTopLeftRadius, r);
      if (!rad && masked(cs)) rad = Math.min(r.width, r.height) * .23;
      const fill = visible(cs.backgroundColor) ? cs.backgroundColor : firstColor(cs.backgroundImage);
      if (fill) { g.fillStyle = fill; path(r, rad); g.fill(); }
      const bw = parseFloat(cs.borderTopWidth) || 0;
      if (bw && cs.borderTopStyle !== 'none' && visible(cs.borderTopColor)) { g.strokeStyle = cs.borderTopColor; g.lineWidth = bw; path(r, rad); g.stroke(); }
      const tag = el.tagName;
      if (tag === 'IMG' && el.complete && el.naturalWidth) {
        // 圓角常常設在外層（overflow:hidden 的方塊，或遮罩），照最近一層有圓角的外框裁切
        let cr = r, crad = rad;
        for (let p = el.parentElement, k = 0; !crad && p && k < 4; p = p.parentElement, k++) {
          const pc = getComputedStyle(p), pb = p.getBoundingClientRect();
          const pr = radius(pc.borderTopLeftRadius, pb) || (masked(pc) ? Math.min(pb.width, pb.height) * .23 : 0);
          if (pr && (pc.overflow !== 'visible' || masked(pc))) { cr = pb; crad = pr; }
        }
        if (!noImages && sameOrigin(el.currentSrc || el.src)) { g.save(); path(cr, crad); g.clip(); g.drawImage(el, r.left - offX, r.top, r.width, r.height); g.restore(); }
        else { g.fillStyle = 'rgba(128,128,128,.5)'; path(cr, crad); g.fill(); } // 外部圖片不能畫進來：同形狀的色塊
      } else if (tag.toLowerCase() === 'svg') { g.globalAlpha = alpha * .6; g.fillStyle = cs.color; path(r, Math.min(r.width, r.height) / 4); g.fill(); }
      // 文字：用原本的字型、顏色畫出來（一行一行／一個字一個字照實際位置）
      g.globalAlpha = alpha; g.fillStyle = cs.color; g.textBaseline = 'middle';
      g.font = `${cs.fontStyle} ${cs.fontWeight} ${cs.fontSize} ${cs.fontFamily}`;
      try { g.letterSpacing = cs.letterSpacing === 'normal' ? '0px' : cs.letterSpacing; } catch (_) {}
      const upper = cs.textTransform === 'uppercase';
      if (publicCard) continue; // public fallback is layout-only; never draw private text or photos
      for (const t of el.childNodes) {
        if (t.nodeType !== 3 || chars > 4000) continue;
        const s = t.textContent;
        if (!s.trim()) continue;
        range.selectNodeContents(t);
        const rects = range.getClientRects();
        if (!rects.length || rects[0].bottom < 0 && rects[rects.length - 1].top > H) continue;
        const put = (txt, q) => { if (q && q.width && q.bottom > 0 && q.top < H) g.fillText(upper ? txt.toUpperCase() : txt, q.left - offX, q.top + q.height / 2, q.width + 2); };
        if (rects.length === 1) { put(s.trim(), rects[0]); chars += s.length; continue; }
        // 換行的文字：一個字一個字照位置畫（中文沒有空白可以斷）
        for (let i = 0; i < s.length && chars < 4000; i++) {
          if (/\s/.test(s[i])) continue;
          range.setStart(t, i); range.setEnd(t, i + 1);
          put(s[i], range.getClientRects()[0]); chars++;
        }
      }
    }
    g.globalAlpha = 1;
    // 霧化＋壓暗畫進圖裡（四邊多畫一點，邊緣才不會被霧化成淡色）
    const out = document.createElement('canvas'); out.width = c.width; out.height = c.height;
    const o = out.getContext('2d');
    o.fillStyle = bg; o.fillRect(0, 0, out.width, out.height);
    o.filter = `blur(${BLUR}px)`; o.drawImage(c, -BLUR * 2, -BLUR * 2, out.width + BLUR * 4, out.height + BLUR * 4);
    o.filter = 'none'; o.fillStyle = DIM; o.fillRect(0, 0, out.width, out.height);
    let img = '';
    try { img = out.toDataURL('image/jpeg', .72); } catch (_) { return noImages ? null : paint(true, publicCard); } // 有圖片讓畫布不能輸出：不畫圖片再試一次
    return { img, bg };
  }

  // i：0 DX、1 YA、2 SR。滑動中 body 被移動過也沒關係（paint 會扣回來）。
  function save(i) {
    try {
      if (!window.CLCSiteEnter) return;
      if (scrolled()) return; // 捲動過：保留上一張（頂端的樣子）
      const p = paint();
      if (!p) return;
      if (window.CLCSiteEnter.putCard(i, { w: innerWidth, h: innerHeight, bg: p.bg, img: p.img, at: Date.now() })) upload(i);
    } catch (_) {} // 畫到外部圖片等：這次不存
  }
  // YA、SR 的站卡也上傳一份到網站，當作第一次來的人的預設站卡（_worker.js /api/site-card）。只有 Superuser、最多 6 小時一次。
  const uploading = new Set();
  function upload(i) {
    if (!i || !window.isSuperuser || !window.CLCSnapshotEngine) return;
    const form = innerWidth < 768 ? 'phone' : 'desktop', mark = 'clc_card_up_' + i + '_' + form + '_' + window.CLCSiteEnter.revision;
    let tok = null;
    try {
      if (Date.now() - (+localStorage.getItem(mark) || 0) < 6 * 3600000) return;
      const o = JSON.parse(localStorage.getItem('clc_sso_google') || 'null');
      if (o && o.t && o.exp > Date.now() + 60000) tok = o.t;
    } catch (_) {}
    if (!tok || uploading.has(mark)) return;
    const p = paint(true,true); if(!p) return;
    uploading.add(mark);
    fetch(window.CLCPath ? window.CLCPath.r('/api/site-card') : '/api/site-card', { method: 'POST', keepalive: p.img.length < 60000, headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ idToken: tok, site: ['dx', 'ya', 'sr'][i], form, img: p.img, bg: p.bg, revision:window.CLCSiteEnter.revision }) }).then(r=>window.CLCSnapshotEngine.markUploaded(localStorage,mark,r)).catch(()=>{}).finally(()=>uploading.delete(mark));
  }
  function clear() { try { window.CLCSiteEnter && window.CLCSiteEnter.clearCards(); } catch (_) {} }

  window.CLCSiteSnap = { save, clear, paint };
})();
