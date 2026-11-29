/* 共用桌面自動測試（LF、DX 首頁）。每次改 shared/desktop/*、dashboard-todos.js 都要跑，沒過不推。
 * 用法（內建瀏覽器 javascript_tool，或 DevTools）：
 *   await import('https://clc-dx04.pages.dev/shared/desktop/selftest.js?v=' + Date.now());
 *   await clcDeskSelftest();              // 全部（依目前寬度自動判斷電腦／手機）
 *   await clcDeskSelftest({ skip: ['add'] });
 *   重新整理或換頁回來後：await clcDeskSelftest({ only: ['reload'] })  // 比對排列沒變、載入時沒多寫
 * 會動到真實桌面：拖／拉後都會放回原位；新增的測試區域會刪掉。測完關掉窗格。
 * 回傳 { pass, fail: [...], log: [...] }，只回文字，省 token。
 */
(function () {
  const sleep = ms => new Promise(r => setTimeout(r, ms));
  const root = () => document.querySelector('.dk-root');
  const cards = () => [...root().querySelectorAll('.grid-stack-item.dk-card')].filter(el => el.offsetParent);
  const pos = el => ({ x: +el.getAttribute('gs-x'), y: +el.getAttribute('gs-y'), w: +el.getAttribute('gs-w'), h: +el.getAttribute('gs-h') });
  const center = el => { const r = el.getBoundingClientRect(); return [r.left + r.width / 2, r.top + r.height / 2]; };
  const mouse = (type, t, x, y, extra) => t.dispatchEvent(new MouseEvent(type, Object.assign({ bubbles: true, cancelable: true, clientX: x, clientY: y, button: 0, buttons: type === 'mouseup' ? 0 : 1, view: window }, extra)));
  async function drag(el, dx, dy, steps = 12) {
    const [x, y] = center(el);
    mouse('mousedown', el, x, y);
    for (let i = 1; i <= steps; i++) { mouse('mousemove', document, x + dx * i / steps, y + dy * i / steps); await sleep(16); }
    mouse('mouseup', document, x + dx, y + dy); await sleep(500);
  }
  function touch(type, el, x, y) {
    const t = new Touch({ identifier: 1, target: el, clientX: x, clientY: y });
    el.dispatchEvent(new TouchEvent(type, { bubbles: true, cancelable: true, touches: type === 'touchend' ? [] : [t], targetTouches: type === 'touchend' ? [] : [t], changedTouches: [t] }));
  }
  async function longPress(el, x, y, ms = 650) { touch('touchstart', el, x, y); await sleep(ms); touch('touchend', el, x, y); await sleep(250); }
  async function tap(el) { const [x, y] = center(el); el.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, pointerType: 'touch', clientX: x, clientY: y })); touch('touchstart', el, x, y); await sleep(60); touch('touchend', el, x, y); el.dispatchEvent(new PointerEvent('click', { bubbles: true, cancelable: true, pointerType: 'touch', clientX: x, clientY: y })); await sleep(250); }
  const layoutKeys = () => Object.keys(localStorage).filter(k => /layout_(desktop|phone)/.test(k) && !/dirty/.test(k));
  const dirtyKeys = () => Object.keys(localStorage).filter(k => /layout_(desktop|phone).*dirty/.test(k));
  const cached = id => layoutKeys().map(k => { try { return JSON.parse(localStorage[k])[id]; } catch (_) { return null; } }).filter(Boolean);
  const closeAll = () => { document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' })); document.querySelectorAll('dialog[open]').forEach(d => d.close()); };
  async function waitFor(fn, ms = 6000) { const t = Date.now(); while (Date.now() - t < ms) { const v = fn(); if (v) return v; await sleep(150); } return null; }
  // 找一個空白格（桌面最下面一排再下一排，最左邊）
  function blankPoint() {
    const r = root().getBoundingClientRect(), items = [...root().querySelectorAll('.grid-stack-item')];
    const bottom = Math.max(r.top, ...items.map(el => el.getBoundingClientRect().bottom));
    return [r.left + 30, Math.min(bottom + 30, innerHeight - 20)];
  }

  window.clcDeskSelftest = async function (o = {}) {
    const out = { mode: innerWidth < 700 ? 'phone' : 'desktop', width: innerWidth, pass: 0, fail: [], log: [] };
    const ok = (name, cond, info) => { if (cond) out.pass++; else out.fail.push(name + (info ? '：' + info : '')); };
    const run = n => (!o.only || o.only.includes(n)) && !(o.skip || []).includes(n);
    if (!root()) { out.fail.push('找不到 .dk-root'); return out; }
    closeAll();
    const card = cards()[0];

    // 1. 小橫條中心、四角沒被蓋住；小橫條不蓋到標題
    if (run('hit')) for (const el of cards()) {
      const id = el.getAttribute('gs-id'), grip = el.querySelector('.dkc-grip');
      if (grip) { const [x, y] = center(grip), hit = document.elementFromPoint(x, y); ok('小橫條點得到 ' + id, hit && hit.closest('.dkc-grip') === grip, hit && hit.className); }
      const h2 = el.querySelector('h2'); if (h2 && h2.textContent.trim()) { const [x, y] = center(h2), hit = document.elementFromPoint(x, y); ok('標題沒被蓋住 ' + id, hit && h2.contains(hit), hit && hit.className); }
      if (out.mode === 'desktop') for (const c of ['se', 'sw', 'ne', 'nw']) {
        const hd = el.querySelector('.ui-resizable-' + c); if (!hd) { ok(c + ' 角存在 ' + id, false); continue; }
        const [x, y] = center(hd), hit = document.elementFromPoint(x, y); ok(c + ' 角點得到 ' + id, hit === hd || hd.contains(hit), hit && hit.className);
      }
    }

    // 2. 拖小橫條移動 → 存檔（本機快取＋雲端確認）→ 5 秒內不被蓋回 → 拖回
    if (run('drag') && card && out.mode === 'desktop') {
      const id = card.getAttribute('gs-id'), p0 = pos(card), grip = card.querySelector('.dkc-grip');
      const cw = card.getBoundingClientRect().width / p0.w;
      await drag(grip, cw * (p0.x > 0 ? -1 : 1), 0);
      const p1 = pos(card); ok('拖曳後位置改變', p1.x !== p0.x, JSON.stringify([p0, p1]));
      await sleep(600);
      ok('排列寫入本機快取', cached(id).some(c => c.x === p1.x), JSON.stringify(cached(id)));
      ok('雲端確認後清掉未上傳標記', !!(await waitFor(() => !dirtyKeys().length, 8000)), dirtyKeys().join());
      await sleep(5000); ok('5 秒內沒被蓋回', pos(card).x === p1.x, JSON.stringify(pos(card)));
      await drag(card.querySelector('.dkc-grip'), cw * (p0.x - pos(card).x), 0); ok('拖回原位', pos(card).x === p0.x);
    }

    // 3. 拉右下角調大小 → 存檔 → 拉回
    if (run('resize') && card && out.mode === 'desktop') {
      const id = card.getAttribute('gs-id'), p0 = pos(card), se = card.querySelector('.ui-resizable-se');
      const cw = card.getBoundingClientRect().width / p0.w;
      if (se) {
        await drag(se, cw, 0); const p1 = pos(card); ok('調大小後寬度改變', p1.w === p0.w + 1, JSON.stringify([p0, p1]));
        await sleep(600); ok('尺寸寫入本機快取', cached(id).some(c => c.w === p1.w));
        await drag(card.querySelector('.ui-resizable-se'), -cw, 0); ok('尺寸拉回', pos(card).w === p0.w);
      } else ok('右下角存在', false);
    }

    // 4. 重新整理／換頁回來：位置跟離開前一樣，載入時沒有多寫排列
    if (run('reload')) {
      const prev = JSON.parse(sessionStorage.getItem('clcDeskSelftest') || 'null');
      const now = Object.fromEntries([...root().querySelectorAll('.grid-stack-item')].map(el => [el.getAttribute('gs-id'), pos(el)]));
      if (prev) {
        const moved = Object.keys(prev).filter(k => now[k] && JSON.stringify(now[k]) !== JSON.stringify(prev[k]));
        ok('回來後位置不變', !moved.length, moved.join());
        ok('載入時沒有多寫排列', !dirtyKeys().length, dirtyKeys().join());
        sessionStorage.removeItem('clcDeskSelftest');
      } else { sessionStorage.setItem('clcDeskSelftest', JSON.stringify(now)); out.log.push('已記下目前排列：跳到 /sg-discussion/ 再回來，跑 clcDeskSelftest({ only: [\'reload\'] })'); }
    }

    // 5. 手機手勢（TouchEvent）
    if (run('touch') && out.mode === 'phone') {
      const [bx, by] = blankPoint(), blank = document.elementFromPoint(bx, by) || root();
      await longPress(blank, bx, by); ok('長按空白處出新增選單', !!document.querySelector('.dk-menu'), ''); closeAll(); await sleep(250);
      if (card) {
        const body = card.querySelector('.grid-stack-item-content'), r = body.getBoundingClientRect();
        await longPress(body, r.left + 12, r.bottom - 12); ok('長按卡片空白處出選單', !!document.querySelector('.dk-menu')); closeAll(); await sleep(250);
        const h2 = card.querySelector('h2');
        if (h2) {
          const [x, y] = center(h2);
          await longPress(h2, x, y); ok('長按標題＝選單（不進入改名）', !!document.querySelector('.dk-menu') && !h2.isContentEditable); closeAll(); await sleep(250);
          await tap(h2); ok('單擊標題＝改名', h2.isContentEditable); h2.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true })); h2.blur(); await sleep(200);
        }
        const todo = card.querySelector('.todo-text');
        if (todo) { await tap(todo); ok('單擊待辦＝修改', !!card.querySelector('.todo-row input, .todo-row textarea, .todo-row [contenteditable="true"]')); document.activeElement?.blur?.(); closeAll(); await sleep(300); }
      }
      const app = root().querySelector('.dk-app a[href]'); ok('App 點得到', !!app && document.elementFromPoint(...center(app))?.closest('a') === app);
      const tabs = [...document.querySelectorAll('[role="tab"], .clc-tb-tab, .lf-tab')].filter(t => t.offsetParent);
      ok('分頁列點得到', !tabs.length || tabs.every(t => { const h = document.elementFromPoint(...center(t)); return h && (t === h || t.contains(h)); }));
      ok('沒有開著的 dialog', !document.querySelector('dialog[open]'));
    }

    // 6. 新增待辦區域放在按的那格 → 刪除（確認框文字）→ 卡片消失
    if (run('add')) {
      const before = new Set(cards().map(el => el.getAttribute('gs-id')));
      const [bx, by] = blankPoint(), target = document.elementFromPoint(bx, by) || root();
      if (out.mode === 'phone') await longPress(target, bx, by); else { target.dispatchEvent(new MouseEvent('contextmenu', { bubbles: true, cancelable: true, clientX: bx, clientY: by, button: 2 })); await sleep(200); }
      const btn = [...document.querySelectorAll('.dk-menu button')].find(b => b.textContent.includes('新增待辦事項區域'));
      ok('選單有「新增待辦事項區域」', !!btn);
      if (btn) {
        btn.click();
        const el = await waitFor(() => cards().find(c => !before.has(c.getAttribute('gs-id'))));
        ok('新卡片出現', !!el);
        if (el) {
          const r = el.getBoundingClientRect(); ok('放在按的那格', Math.abs(r.left - bx) < r.width / pos(el).w && by >= r.top - 10, JSON.stringify(pos(el)));
          ok('新卡片 4×4', pos(el).w === 4 && pos(el).h === 4, JSON.stringify(pos(el)));
          const [cx, cy] = [r.left + 20, r.bottom - 20];
          if (out.mode === 'phone') await longPress(el.querySelector('.grid-stack-item-content'), cx, cy);
          else { el.querySelector('.grid-stack-item-content').dispatchEvent(new MouseEvent('contextmenu', { bubbles: true, cancelable: true, clientX: cx, clientY: cy, button: 2 })); await sleep(200); }
          const del = [...document.querySelectorAll('.dk-menu button')].find(b => b.textContent === '刪除'); ok('卡片選單有「刪除」', !!del);
          if (del) {
            del.click(); await sleep(200);
            const d = document.querySelector('dialog.dk-confirm[open]'); ok('刪除確認框', !!d && /一併刪除區域內的所有待辦事項/.test(d.textContent), d && d.textContent);
            if (d) { d.returnValue = 'yes'; d.close('yes'); }
            ok('卡片刪掉', !!(await waitFor(() => !el.isConnected || !el.offsetParent)));
          }
        }
      }
      closeAll();
    }
    out.ok = !out.fail.length;
    return out;
  };
})();
