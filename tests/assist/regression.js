// 小助理鈕＋LF 外殼回歸測試（電腦、手機各跑一次）
const { chromium, devices, setup } = require('./h');
const H = 'https://clc-dx04.pages.dev';
let fail = 0; const ok = (tag, name, cond, extra) => { if (!cond) fail++; console.log((cond ? '✓ ' : '✗ ') + tag + ' ' + name + (extra ? '  ' + extra : '')); };
(async () => {
  const b = await chromium.launch();
  for (const mobile of [false, true]) {
    const tag = mobile ? '[手機]' : '[電腦]';
    const ctx = await b.newContext(mobile ? devices['iPhone 13'] : { viewport: { width: 1200, height: 800 } }); await setup(ctx);
    const p = await ctx.newPage(); const errs = []; p.on('pageerror', e => errs.push(e.message));
    const tap = (sel, f = p) => mobile ? f.tap(sel) : f.click(sel);
    const items = () => p.$$eval('.cab-item.cab-in:not(.cab-far)', n => n.filter(e => !/複製網址/.test(e.textContent)).length);   // 收起時按鈕會淡出 0.5 秒才移除，只算還展開著的；邊緣露一點的、內建「複製網址」不算
    const fr = () => p.frame({ url: /\/(sr|ya)\// });
    const extra = () => p.evaluate(() => { const a = CLCAssist.get({ key: 'clc_assist' }); window.hits = [];
      a.add({ id: 'music', order: 1, label: '音樂', icon: '♪', onSelect: () => hits.push('music') });
      a.add({ id: 'dump', order: 2, label: 'Brain Dump', icon: 'M', onSelect: () => hits.push('dump') }); });

    // A. LF 外殼：點連結開框、框裡換兩頁
    await p.goto(H + '/lf/t.html'); await p.waitForTimeout(1200);
    await tap('#go'); await p.waitForTimeout(1000);
    ok(tag, '點連結開框', await p.evaluate(() => !document.getElementById('lfShell').hidden));
    await tap('#n', fr()); await p.waitForTimeout(800); await tap('#n', fr()); await p.waitForTimeout(800);
    await extra(); await p.waitForTimeout(200);
    await tap('.cab-main'); await p.waitForTimeout(400);
    ok(tag, '框裡：選單展開 3 顆', (await items()) === 3);
    await tap('h1', fr()); await p.waitForTimeout(400);
    ok(tag, '框裡：點頁面空白處收回選單', (await items()) === 0);
    await tap('.cab-main'); await p.waitForTimeout(400);
    await tap('.cab-item:has-text("音樂")'); await p.waitForTimeout(300);
    ok(tag, '框裡：選單點 🎵 有反應', (await p.evaluate(() => hits.join())) === 'music');
    await tap('.cab-main'); await p.waitForTimeout(400);
    await tap('.cab-item:has-text("Brain Dump")'); await p.waitForTimeout(300);
    ok(tag, '框裡：選單點 🎙 有反應', (await p.evaluate(() => hits.join())) === 'music,dump');
    await tap('.cab-main'); await p.waitForTimeout(400);
    await tap('.cab-item:has-text("回")'); await p.waitForTimeout(800);
    ok(tag, '框裡換過頁後 🏠 回 LF 桌面', await p.evaluate(() => document.getElementById('lfShell').hidden), p.url());
    await tap('.cab-main'); await p.waitForTimeout(400);
    await tap('h1'); await p.waitForTimeout(300);
    ok(tag, 'LF 桌面：點外面收回選單', (await items()) === 0);

    // B. 帶 ?app= 一進來就開框，🏠 關框
    await p.goto(H + '/lf/t.html?app=' + encodeURIComponent(H + '/sr/a.html')); await p.waitForTimeout(1500);
    ok(tag, '?app= 一進來就開框', await p.evaluate(() => !document.getElementById('lfShell').hidden));
    await tap('.cab-main'); await p.waitForTimeout(400);   // 只有 🏠 一個選項時也先展開（一律顯示 PINKY-L）
    ok(tag, '只有一個選項也顯示 PINKY-L 並展開', (await p.$('.cab-main .cab-eve')) && (await items()) === 1);
    ok(tag, '展開時 PINKY-L 頭像實心、底座半透明', await p.$eval('.cab-main', e => {
      const button = getComputedStyle(e), head = getComputedStyle(e.firstElementChild), base = getComputedStyle(e, '::after');
      return button.opacity === '1' && button.width === '60px' && head.opacity === '1'
        && base.backgroundColor === 'rgba(102, 102, 108, 0.86)';
    }));
    await tap('.cab-item:has-text("回")'); await p.waitForTimeout(800);
    ok(tag, '?app= 開的框按 🏠 關框', await p.evaluate(() => document.getElementById('lfShell').hidden));

    // C. 單獨開的 SR 頁（lf-back.js）：🏠 🎵，點外面收回，🏠 回 LF
    await p.goto(H + '/sr/a.html?lfhome=' + encodeURIComponent(H + '/lf/')); await p.waitForTimeout(1200);
    await tap('.cab-main'); await p.waitForTimeout(400);
    ok(tag, 'SR 單頁：選單有 🏠🎵', (await items()) >= 2);
    await tap('h1'); await p.waitForTimeout(300);
    ok(tag, 'SR 單頁：點外面收回', (await items()) === 0);
    await tap('.cab-main'); await p.waitForTimeout(400);
    await tap('.cab-item:has-text("音樂")'); await p.waitForTimeout(800);
    ok(tag, 'SR 單頁：🎵 回 LF 並把這頁開在框裡', /\/lf\//.test(p.url()) && await p.evaluate(() => !!document.getElementById('lfShell') && !document.getElementById('lfShell').hidden), p.url().slice(0, 90));
    await p.goto(H + '/sr/a.html?lfhome=' + encodeURIComponent(H + '/lf/')); await p.waitForTimeout(1200);
    await tap('.cab-main'); await p.waitForTimeout(400);
    await tap('.cab-item:has-text("回")'); await p.waitForTimeout(800);
    ok(tag, 'SR 單頁：🏠 回 LF', /\/lf\/(t\.html)?(\?|$)/.test(p.url()) && await p.evaluate(() => !document.getElementById('lfShell') || document.getElementById('lfShell').hidden), p.url().slice(0, 90));

    // D. 拖曳到右邊、還原位置
    await p.goto(H + '/sr/a.html?lfhome=' + encodeURIComponent(H + '/lf/')); await p.waitForTimeout(1200);
    const r = await p.$eval('.cab-main', e => { const b = e.getBoundingClientRect(); return { x: b.left + b.width / 2, y: b.top + b.height / 2 }; });
    const vw = p.viewportSize().width;
    if (mobile) {
      const cdp = await ctx.newCDPSession(p);
      const t = (type, x, y) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: type === 'touchEnd' ? [] : [{ x, y }] });
      await t('touchStart', r.x, r.y); await p.waitForTimeout(450);
      for (let i = 1; i <= 10; i++) { await t('touchMove', r.x + (vw - 20 - r.x) * i / 10, r.y - 100 * i / 10); await p.waitForTimeout(20); }
      await t('touchEnd'); await p.waitForTimeout(600);
    } else {
      await p.mouse.move(r.x, r.y); await p.mouse.down();
      for (let i = 1; i <= 10; i++) await p.mouse.move(r.x + (vw - 20 - r.x) * i / 10, r.y - 100 * i / 10);
      await p.mouse.up(); await p.waitForTimeout(600);
    }
    const saved = await p.evaluate(() => localStorage.getItem('clc_assist'));
    ok(tag, '拖曳到右邊並記住', !!saved && /right/.test(saved), saved);
    await tap('.cab-main'); await p.waitForTimeout(400);
    ok(tag, '拖曳後點一下仍可展開', (await items()) >= 2);
    await tap('h1'); await p.waitForTimeout(300);
    if (!mobile) {
      await p.click('.cab-main', { button: 'right' }); await p.waitForTimeout(300);
      const c = await p.$('.cab-ctx'); if (c) await c.click(); await p.waitForTimeout(400);
      ok(tag, '右鍵還原位置', !(await p.evaluate(() => localStorage.getItem('clc_assist'))));
    }
    // D2. 拖到畫面中間＝不吸附、變全身貓（零件圖要上線後才載得到）；拖回邊緣＝變回小頭
    if (!mobile) {
      await p.evaluate(() => localStorage.removeItem('clc_assist')); await p.reload(); await p.waitForTimeout(1200);
      const q = await p.$eval('.cab-main', e => { const b = e.getBoundingClientRect(); return { x: b.left + b.width / 2, y: b.top + b.height / 2 }; });
      await p.mouse.move(q.x, q.y); await p.mouse.down(); for (let i = 1; i <= 10; i++) await p.mouse.move(q.x + (600 - q.x) * i / 10, q.y - 200 * i / 10); await p.mouse.up(); await p.waitForTimeout(1500);
      ok(tag, '拖到中間不吸附並變全身貓', await p.evaluate(() => /"edge":""/.test(localStorage.getItem('clc_assist') || '') && !!document.querySelector('.cab-main .cab-cat-svg')));
      const q2 = await p.$eval('.cab-main', e => { const b = e.getBoundingClientRect(); return { x: b.left + b.width / 2, y: b.top + b.height / 2 }; });
      await p.mouse.move(q2.x, q2.y); await p.mouse.down(); for (let i = 1; i <= 10; i++) await p.mouse.move(q2.x - (q2.x - 30) * i / 10, q2.y); await p.mouse.up(); await p.waitForTimeout(800);
      ok(tag, '拖回邊緣吸邊並變回小頭', await p.evaluate(() => /"edge":"left"/.test(localStorage.getItem('clc_assist') || '') && !document.querySelector('.cab-main.cab-cat') && !Array.from(document.querySelectorAll('.cab-main .cab-cat-svg')).some(el => getComputedStyle(el).display !== 'none')));
      await p.evaluate(() => localStorage.removeItem('clc_assist'));
    }
    // E. 返回鍵：開框→返回→再開框→返回，一次就回 LF 桌面（不能先停在白頁，2026-11-30 回報）
    await p.goto(H + '/lf/t.html'); await p.waitForTimeout(1000);
    for (let i = 1; i <= 2; i++) {
      await tap('#go'); await p.waitForTimeout(900);
      await p.goBack(); await p.waitForTimeout(700);
      ok(tag, `第 ${i} 次開框，返回一次就關框`, await p.evaluate(() => document.getElementById('lfShell').hidden && !/[?&]app=/.test(location.search)), p.url().slice(0, 90));
    }
    await tap('#go'); await p.waitForTimeout(900); await tap('#n', fr()); await p.waitForTimeout(900);
    await p.goBack(); await p.waitForTimeout(700);
    ok(tag, '框裡換頁後返回一次回上一頁', /\/sr\/a\.html/.test(fr()?.url() || '') && await p.evaluate(() => !document.getElementById('lfShell').hidden), fr()?.url());
    // F. 框裡頁面一開始就在讀取：只留 LF 的骨架，不另外跳經文等待（不閃兩次）
    await p.goto(H + '/lf/t.html'); await p.waitForTimeout(800);
    await p.evaluate(() => { const a = document.createElement('a'); a.id = 'gw'; a.href = '/sr/w.html'; a.textContent = 'w'; document.body.prepend(a); });
    await tap('#gw'); let sawVerse = false, holding = false;
    for (let i = 0; i < 10; i++) { await p.waitForTimeout(100); const f = p.frame({ url: /\/sr\/w/ }); if (f && await f.$('#clc-sso-busy').catch(() => null)) sawVerse = true; if (i === 8) holding = await p.evaluate(() => document.getElementById('lfShell').classList.contains('lf-loading')); }
    await p.waitForTimeout(800);
    ok(tag, '框裡第一次載入：不跳經文等待、骨架等到讀完', !sawVerse && holding && await p.evaluate(() => !document.getElementById('lfShell').classList.contains('lf-loading')));
    await p.goBack(); await p.waitForTimeout(500);
    // G. 站卡（2026-12-01 Henry 定案）：滑過來的新頁第一個畫面就是同一張站卡（霧化＋壓暗都畫在圖裡，沒有另外的暗層或濾鏡），
    //    蓋板在時頁面自己的經文等待不跳出來，好了一次淡出；直接開首頁、有站卡也一樣
    const IMG = 'data:image/gif;base64,R0lGODlhAQABAIAAAAUEBAAAACwAAAAAAQABAAACAkQBADs=';
    await p.goto(H + '/sr/a.html'); await p.waitForTimeout(300);
    const vw0 = await p.evaluate(() => innerWidth);
    await p.addInitScript(() => { if(sessionStorage.getItem('snapshot-fixture')==='1' && /^\/(sr|ya)\/(?:e\.html|index\.html)?$/.test(location.pathname)) { window.CLCVault={entry:'sr'}; window.auth={currentUser:{email:'snapshot@example.test',emailVerified:true}}; } });
    await p.evaluate(({ img, w }) => { sessionStorage.setItem('snapshot-fixture','1'); localStorage.setItem('clc_card_sr', JSON.stringify([{ w, h: 800, bg: '#112233', img, at: Date.now(), revision:'dx-card-20261212-1',owner:'sr:snapshot@example.test' }]));
      sessionStorage.setItem('clc_site_enter', JSON.stringify({ at: Date.now(), verse: 2 })); sessionStorage.setItem('clc_verse_next', '2'); }, { img: IMG, w: vw0 });
    await p.addInitScript(() => { if (!/^\/sr\/(e\.html)?$/.test(location.pathname)) return; window.__busy = false;
      new MutationObserver(() => { const c = document.getElementById('clc-site-enter'); if (c && window.__first === undefined) window.__first = { img: /gif/.test(c.style.backgroundImage), bg: c.style.backgroundColor, layers: c.children.length, filter: c.style.filter || '', verse: !!c.querySelector('[data-v]') }; if (c && document.getElementById('clc-sso-busy')) window.__busy = true; }).observe(document, { childList: true, subtree: true }); });
    await p.goto(H + '/sr/e.html', { waitUntil: 'commit' });
    await p.waitForSelector('#clc-site-enter', { state: 'attached' });
    const first = await p.evaluate(() => window.__first || {});
    await p.waitForTimeout(2500);
    ok(tag, '站卡：滑過來第一個畫面就是站卡＋經文，只有一層（沒有另外的暗層、濾鏡）', first.img && first.bg === 'rgb(17, 34, 51)' && first.layers === 1 && first.verse && !first.filter, JSON.stringify(first));
    ok(tag, '站卡：蓋板在時不跳第二層等待、好了全部收掉', await p.evaluate(() => !window.__busy && !document.getElementById('clc-site-enter') && !document.getElementById('clc-sso-busy')));
    ok(tag, '站卡：滑動用的畫面和進站的是同一張', await p.evaluate(() => { const a = CLCSiteEnter.cover(2, 2); return /gif/.test(a.style.backgroundImage) && a.style.backgroundColor === 'rgb(17, 34, 51)' && a.children.length === 1; }));
    await p.goto(H + '/sr/', { waitUntil: 'commit' });
    await p.waitForSelector('#clc-site-enter', { state: 'attached', timeout: 3000 }).catch(() => {});
    const home = await p.evaluate(() => window.__first || {});
    ok(tag, '站卡：直接開首頁也先貼站卡', home.img && home.layers === 1, JSON.stringify(home));
    await p.waitForTimeout(2000);
    const painted = await p.evaluate(() => new Promise(r => { const s = document.createElement('script'); s.src = '/clc-site-snap.js?v=t'; s.onload = () => { CLCSiteSnap.save(2); const c = CLCSiteEnter.card(2); r({ jpeg: !!c && /^data:image\/jpeg/.test(c.img), size: c ? c.img.length : 0 }); }; document.head.appendChild(s); }));
    ok(tag, '站卡：離開首頁時畫出霧化圖、存起來', painted.jpeg && painted.size < 200000, JSON.stringify(painted));
    await p.goto(H + '/sr/index.html', { waitUntil: 'commit' }); await p.waitForTimeout(2500);
    ok(tag, '站卡：背景影片還沒好也照樣進站（影片之後再出來）', await p.evaluate(() => !document.getElementById('clc-site-enter') && !document.documentElement.classList.contains('clc-site-entering')));
    await p.evaluate(() => { localStorage.removeItem('clc_card_ya'); });
    await p.goto(H + '/ya/index.html', { waitUntil: 'commit' }); await p.waitForTimeout(200);
    ok(tag, '站卡：第一次來（這台沒有站卡）用網站寫進 HTML 的預設站卡', await p.evaluate(() => { const c = document.getElementById('clc-site-enter'); return !!c && /gif/.test(c.style.backgroundImage) && c.style.backgroundColor === 'rgb(51, 68, 85)'; }));
    await p.evaluate(() => { localStorage.removeItem('clc_card_sr'); });
    await p.goto(H + '/sr/', { waitUntil: 'commit' }); await p.waitForTimeout(400);
    ok(tag, '站卡：沒有站卡的直接開首頁不蓋', await p.evaluate(() => !document.getElementById('clc-site-enter')));

    await p.evaluate(() => { sessionStorage.removeItem('snapshot-fixture'); });

    // I. LF 框裡換站：不換頁，新站在背後的框載好前舊框一直蓋著（零時差），好了才淡出；返回回上一站
    await p.goto(H + '/lf/t.html'); await p.waitForTimeout(800);
    await tap('#go'); await p.waitForTimeout(1200);
    const swap = await p.evaluate(async () => {
      const sh = document.getElementById('lfShell'), old = sh.querySelector('iframe:last-of-type');
      old.contentWindow.sessionStorage.setItem('clc_site_enter', JSON.stringify({ at: Date.now(), swap: true, verse: 1 }));
      const started = window.lfShellSwap(location.origin + '/ya/s.html');
      const gaps = []; let revealedAt = 0; const t0 = Date.now();
      while (Date.now() - t0 < 4500) {
        await new Promise(r => setTimeout(r, 50));
        const frames = [...sh.querySelectorAll('iframe')], top = frames[frames.length - 1];
        if (old.isConnected && top === old && +getComputedStyle(old).opacity < .99 && !revealedAt) revealedAt = Date.now() - t0;
        if (!frames.some(f => /\/(sr|ya)\//.test(f.contentWindow.location.href) && +getComputedStyle(f).opacity > .99)) gaps.push(Date.now() - t0);
      }
      const frames = [...sh.querySelectorAll('iframe')];
      return { started, revealedAt, gaps: gaps.length, count: frames.length, url: frames[0].contentWindow.location.pathname, busy: !!frames[0].contentDocument.getElementById('clc-sso-busy') };
    });
    ok(tag, 'LF 框裡換站：舊框蓋到新站好了才淡出、全程沒有空白', swap.started && swap.revealedAt >= 1400 && !swap.gaps && swap.count === 1 && swap.url === '/ya/s.html' && !swap.busy, JSON.stringify(swap));
    await p.goBack(); await p.waitForTimeout(1500);
    ok(tag, 'LF 框裡換站後返回：回上一站', await p.evaluate(() => !document.getElementById('lfShell').hidden && /\/sr\/a\.html/.test(document.querySelector('#lfShell iframe').contentWindow.location.pathname)), p.url().slice(0, 100));

    // K. 換站軌道 /sites/（2026-12-01 Henry 定案）：三站並排、瀏覽器原生左右滑。能換站的人才打開左右滑、才載旁邊兩站；
    //    換站不加瀏覽紀錄；開了 App（離開首頁）就鎖住；直接開的入口是 DX（看到 DX 的歡迎頁，不回 LF）
    await p.goto(H + '/lf/t.html'); await p.evaluate(() => {
      // Test-only local Firebase fixture, as in vault.test.js. No live account or token.
      const key = 'firebase:authUser:AIzaSyDbLv-XgOD7Q3J_wl81eXOuK9rqNAdzxM8:[DEFAULT]';
      localStorage.removeItem('clc_vault_locked_dx');
      localStorage.setItem('clc_vault_dx', JSON.stringify({[key]:JSON.stringify({uid:'fixture-dx',email:'fixture@example.test'})}));
      sessionStorage.setItem('lfHome', location.origin + '/lf/'); sessionStorage.setItem('clc_entry_site', 'lf');
    });
    await p.goto(H + '/sites/?site=sr'); await p.waitForTimeout(1500);
    const tr = await p.evaluate(async () => {
      const wait = ms => new Promise(r => setTimeout(r, ms)), t = document.getElementById('clcTrack'), h0 = history.length;
      const r = { entry: sessionStorage.getItem('clc_entry_site'), lfHome: sessionStorage.getItem('lfHome'), frames0: t.querySelectorAll('iframe').length, on0: t.classList.contains('on') };
      CLCTrack.frame('sr').contentWindow.isSuperuser = true; CLCTrack.frame('sr').contentWindow.clcSiteRoleState = 'superuser'; await wait(600);
      r.childOnlyLocked = !t.classList.contains('on') && !CLCTrack.frame('ya');
      // Real DX entry checks both DX and current station; the root frame is deliberately loaded before neighboring YA.
      CLCTrack.frame('dx').contentWindow.isSuperuser = true; CLCTrack.frame('dx').contentWindow.clcSiteRoleState = 'superuser'; await wait(2800);
      r.frames = t.querySelectorAll('iframe').length; r.on = t.classList.contains('on'); r.native = getComputedStyle(t).scrollSnapType.includes('mandatory') && getComputedStyle(t).overflowX === 'auto';
      t.scrollLeft = t.clientWidth * 2; t.dispatchEvent(new Event('scroll')); t.dispatchEvent(new Event('scrollend')); await wait(600);
      r.site = CLCTrack.current(); r.url = location.search; r.hist = history.length === h0; r.centered = Math.abs(t.scrollLeft - t.clientWidth) < 2;
      // 軌道裡的站要顯示 header（site-header.v1.js 的 CLC_EMBEDDED 必須是 false；2026-12-01 曾讓 YA、SR header 不見）
      const src = await (await fetch('/shared/header/site-header.v1.js')).text();
      const iife = /window\.CLC_EMBEDDED = (\(function \(\) \{[\s\S]*?\}\)\(\));/.exec(src)[1];
      r.header = CLCTrack.frame('dx').contentWindow.eval(iife) === false;
      CLCTrack.frame('dx').contentWindow.isSuperuser = true; CLCTrack.frame('dx').contentWindow.clcSiteRoleState = 'superuser';
      CLCTrack.frame('dx').contentWindow.location.href = '/sr/a.html'; await wait(1200);
      r.locked = !t.classList.contains('on');
      return r;
    });
    ok(tag, '換站軌道：直接開的入口是 DX（不回 LF）', tr.entry === 'dx' && !tr.lfHome, JSON.stringify(tr));
    ok(tag, '換站軌道：能換站的人才打開左右滑、才載旁邊兩站；原生捲動', !tr.on0 && tr.frames0 === 2 && tr.childOnlyLocked && tr.on && tr.frames === 3 && tr.native, JSON.stringify(tr));
    ok(tag, '換站軌道：滑到下一站、回到中間、網址換站、不加瀏覽紀錄', tr.site === 'dx' && /site=dx/.test(tr.url) && tr.hist && tr.centered, JSON.stringify(tr));
    ok(tag, '換站軌道：開了 App（離開首頁）就不能左右滑', tr.locked, JSON.stringify(tr));
    ok(tag, '換站軌道：框裡的站照常顯示 header（不當成被嵌入）', tr.header, JSON.stringify(tr));
    // header 還沒出來前，那一站不淡入（2026-12-01 Henry：要 header 先出來，不能內容先出）
    await p.goto(H + '/sites/?site=ya'); await p.waitForTimeout(300);
    const hd = await p.evaluate(async () => {
      const wait = ms => new Promise(r => setTimeout(r, ms)), f = CLCTrack.frame('ya'), s = f.parentElement;
      for (let i = 0; i < 40 && !f.contentDocument.body; i++) await wait(50);
      const d = f.contentDocument, h = d.createElement('div'); h.id = 'clc-header'; d.body.prepend(h);
      await wait(1500); const before = s.classList.contains('ready');
      h.innerHTML = '<div style="height:56px">header</div>'; await wait(1200);
      return { before, after: s.classList.contains('ready') };
    });
    ok(tag, '換站軌道：header 出來前不淡入、出來後才淡入', !hd.before && hd.after, JSON.stringify(hd));
    // Refresh: save the active same-station route; wait for station authorization on reload.
    await p.goto(H + '/sites/?site=sr'); await p.waitForTimeout(1000);
    await p.evaluate(() => {
      const w = CLCTrack.frame('sr').contentWindow;
      w.location.href = '/sr/a.html?year=2026#part';
    });
    await p.waitForTimeout(1200);
    const savedPage = await p.evaluate(() => new URLSearchParams(location.search).get('page'));
    ok(tag, '換站軌道：保存當前子頁、查詢及錨點', savedPage === '/sr/a.html?year=2026#part', savedPage);
    await p.reload(); await p.waitForTimeout(1200);
    const beforeRole = await p.evaluate(() => CLCTrack.frame('sr').contentWindow.location.pathname);
    await p.evaluate(() => {
      const w = CLCTrack.frame('sr').contentWindow;
      const root = CLCTrack.frame('dx').contentWindow;
      w.isSuperuser = true; w.clcSiteRoleState = 'superuser';
      root.isSuperuser = true; root.clcSiteRoleState = 'superuser';
    });
    await p.waitForTimeout(1200);
    const restoredPage = await p.evaluate(() => {
      const u = CLCTrack.frame('sr').contentWindow.location;
      return u.pathname + u.search + u.hash;
    });
    ok(tag, '換站軌道：重整先驗權限，再恢復同站子頁', beforeRole === '/sr/' && restoredPage === '/sr/a.html?year=2026#part', JSON.stringify({beforeRole,restoredPage}));
    await p.goto(H + '/sites/?site=sr&page=' + encodeURIComponent('https://example.org/private'));
    await p.waitForTimeout(800);
    const rejected = await p.evaluate(() => !new URLSearchParams(location.search).has('page') && CLCTrack.frame('sr').contentWindow.location.pathname === '/sr/');
    ok(tag, '換站軌道：拒絕外部頁面還原', rejected);
    // L. 直接開首頁（能換站的人）：手機換到軌道、記下記號；電腦不換（用邊緣箭頭）。LF 裡開這三站：手機開軌道（帶 LF 入口）
    await p.goto(H + '/');
    await p.evaluate(() => { localStorage.removeItem('clc_track_ok'); window.isSuperuser = true; const s = document.createElement('script'); s.src = '/clc-sso.js?v=t'; s.dataset.clcSite = 'dx'; document.head.appendChild(s); });
    await p.waitForTimeout(4500);
    const go = await p.evaluate(() => ({ path: location.pathname, site: new URLSearchParams(location.search).get('site'), mark: localStorage.getItem('clc_track_ok') }));
    ok(tag, mobile ? '手機直接開 DX 首頁：換到換站軌道' : '電腦直接開 DX 首頁：不換到軌道', mobile ? go.path === '/sites/' && go.site === 'dx' && go.mark === '1' : go.path === '/', JSON.stringify(go));
    await p.goto(H + '/lf/t.html'); await p.waitForTimeout(800);
    await p.evaluate(() => { localStorage.removeItem('clc_track_ok'); window.isSuperuser = true; window.lfRoleState = 'superuser'; const a = document.createElement('a'); a.id = 'gh'; a.href = '/ya/'; a.textContent = 'ya'; document.body.prepend(a); });
    await tap('#gh'); await p.waitForTimeout(1200);
    const lfo = await p.evaluate(() => { const u = new URL(document.querySelector('#lfShell iframe').contentWindow.location.href); return { path: u.pathname, site: u.searchParams.get('site'), lf: u.searchParams.get('lfhome') }; });
    ok(tag, mobile ? 'LF 裡開 YA 首頁（手機）：開換站軌道、帶 LF 入口' : 'LF 裡開 YA 首頁（電腦）：照舊開 YA', mobile ? lfo.path === '/sites/' && lfo.site === 'ya' && /\/lf\/$/.test(lfo.lf || '') : lfo.path === '/ya/', JSON.stringify(lfo));
    await p.evaluate(() => localStorage.removeItem('clc_track_ok'));
    // 轉送頁面最前面插的換站轉址（_worker.js TRACK_GO）不能留全域變數：曾因 var p 跟 LF open.html 的 const p 撞名，QT、查經整頁空白
    const tg = eval(require('fs').readFileSync(require('path').join(__dirname, '../../_worker.js'), 'utf8').match(/const TRACK_GO = ('.*?');\n/s)[1]);
    await p.goto(H + '/lf/t.html'); await p.waitForTimeout(300);
    const tgOk = await p.evaluate(code => { const keys = new Set(Object.keys(window)); const s = document.createElement('script'); s.textContent = code.replace(/<\/?script[^>]*>/g, ''); document.head.appendChild(s); const leaked = Object.keys(window).filter(k => !keys.has(k)); const t = document.createElement('script'); t.textContent = 'const p = 1, h = 2; window.__tgOk = p + h;'; document.head.appendChild(t); return { leaked, after: window.__tgOk }; }, tg);
    ok(tag, '換站轉址小程式不留全域變數（LF open.html 的 const p 不會壞）', !tgOk.leaked.length && tgOk.after === 3, JSON.stringify(tgOk));

    // J. 一般開頁（不是換站）的經文等待維持原樣（霧化、會出現）
    await p.goto(H + '/sr/w.html'); await p.waitForTimeout(300);
    ok(tag, '一般開頁：經文等待照舊（霧化）', await p.evaluate(() => { const b = document.getElementById('clc-sso-busy'); return !!b && /blur/.test(b.style.backdropFilter || b.style.webkitBackdropFilter); }));
    // H. 手機：框裡頁面下拉重新整理（瀏覽器內建的在 iframe 裡不會動，2026-12-01 回報 YA 不能下拉）
    if (mobile) {
      await p.goto(H + '/lf/t.html'); await p.waitForTimeout(800);
      await tap('#go'); await p.waitForTimeout(1200);
      await fr().evaluate(() => { window.__mark = 1; });
      const cdp2 = await ctx.newCDPSession(p);
      const t2 = (type, y) => cdp2.send('Input.dispatchTouchEvent', { type, touchPoints: type === 'touchEnd' ? [] : [{ x: 200, y }] });
      await t2('touchStart', 200); for (let i = 1; i <= 10; i++) { await t2('touchMove', 200 + 20 * i); await p.waitForTimeout(16); } await t2('touchEnd'); await p.waitForTimeout(1200);
      ok(tag, '框裡下拉重新整理', await fr().evaluate(() => !window.__mark).catch(() => false));
    }
    ok(tag, '沒有 JS 錯誤', !errs.length, errs.join(' | ').slice(0, 200));
    await ctx.close();
  }
  await b.close();
  console.log(fail ? '❌ 失敗 ' + fail + ' 項' : '✅ 全部通過'); process.exit(fail ? 1 : 0);
})();
