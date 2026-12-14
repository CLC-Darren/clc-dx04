// 共用桌面卡片 v1（LF、DX 首頁）：待辦事項區域、時鐘與天氣。選單、刪除提示、新增／刪除／改名／存檔都在這裡，各站只傳資料位置。
// 需要：desktop.v1.js（clcDesktop）、dashboard-todos.js（clcMountTodos）、Firebase compat。外觀：desk-cards.v1.css。
//
// const kit = clcDeskCards(rootEl, {
//   desk: { cols, cell, ratio, margin, waitLayout },  // 直接交給 clcDesktop
//   canEdit: () => bool,
//   home: () => docRef,                // 卡片清單 { cards:[{id,type,title}] }（DX＝整站一份；LF＝每人一份）
//   todos: { collection: () => colRef, db: () => firestore, access, account, orderNamespace, transcribeUrl }, // 每筆待辦一份文件
//   seed: async () => cards | null | false, // 卡片清單還不存在時第一次的內容（null＝defaultCards；false＝不要建立，站台自己寫）
//   defaultCards: [{ id, type, title }],
//   todoClass: 'lf-todo-card',         // 待辦卡片另外加的 class（選填）
//   layout: { ref: mode => docRef, cacheKey: (mode, key) => 'localStorage 名稱' }, // 排列存檔（desktop／phone 各一份 { layout }）：本機快取、未上傳標記、補傳、雲端同步都在這裡
//   apps: { add(cell), menu(id) => [...], label(id), remove(id) },  // App 由各站自己管
//   noticeEl: el,                      // 存檔失敗提示條（沒給＝自動放在桌面上方）
//   onChange: () => {}                 // 卡片有增減時（例如更新工具列）
// });
// kit.start(key)：登入者變了就呼叫（'' ＝登出）。kit.desk＝桌面引擎；kit.addItems(cell)＝「＋」選單。
// 選單：App → apps.menu；卡片 → 只有刪除（改名在標題上直接改）；空白處／＋ → 新增 App／新增待辦事項區域／新增時鐘與天氣／往上整理。
(function () {
  'use strict';
  const CARD_TYPES = {
    clock: { label: '時鐘與天氣', w: 4, h: 2, minW: 3, minH: 1, maxW: 5, maxH: 2 },
    todo: { label: '代辦事項', w: 4, h: 4, minW: 3, minH: 2 }
  };
  const CLOCK_HTML = '<div class="dkc-clock-inner"><div class="clock-main">'
    + '<p><span data-widget-field="clockTime">--:--</span><span data-widget-field="clockSec">:--</span></p>'
    + '<p data-widget-field="clockDate">&nbsp;</p></div>'
    + '<div class="clock-weather"><div data-widget-field="wxIcon"></div><div>'
    + '<p><span data-widget-field="wxTemp">--°</span><span data-widget-field="wxDesc">讀取天氣中…</span></p>'
    + '<p data-widget-field="wxMeta">板橋</p>'
    + '<button data-widget-field="wxRefresh" type="button" hidden aria-label="重新讀取天氣">↻ 重新整理</button>'
    + '</div></div></div>';

  // ---------- 時鐘與天氣（第一張時鐘卡片出現時才開始） ----------
  // 時鐘與日期（台北時間）：以 Cloudflare 伺服器時間校正，不受本機時鐘誤差影響
  function clockEngine() {
    const clocks = [];
    function paintTime(clock, now) {
      const parts = Object.fromEntries(fmtTime.formatToParts(now).map(p => [p.type, p.value]));
      clock.clockTime.textContent = parts.hour + ':' + parts.minute;
      clock.clockSec.textContent = ':' + parts.second;
      clock.clockDate.textContent = fmtDate.format(now);
    }
    const tz = 'Asia/Taipei';
    const fmtTime = new Intl.DateTimeFormat('zh-TW', { timeZone: tz, hour: '2-digit', minute: '2-digit', second: '2-digit', hourCycle: 'h23' });
    const fmtDate = new Intl.DateTimeFormat('zh-TW', { timeZone: tz, year: 'numeric', month: 'long', day: 'numeric', weekday: 'long' });
    let offset = 0; // 伺服器時間 − 本機時間（毫秒）
    async function syncTime() {
      try {
        const t0 = Date.now();
        const res = await fetch('/manifest.json?t=' + t0, { method: 'HEAD', cache: 'no-store' });
        const t1 = Date.now();
        const server = Date.parse(res.headers.get('date'));
        if (!isNaN(server)) offset = server + 500 - (t0 + t1) / 2; // Date 只到秒，補半秒
      } catch (_) { /* 連不到時沿用本機時間 */ }
    }
    function tick() {
      const now = new Date(Date.now() + offset);
      for (const clock of clocks) paintTime(clock, now);
      setTimeout(tick, 1000 - (now.getTime() % 1000) + 5);
    }

    // 天氣：Open-Meteo（免金鑰），位置為板橋，每 30 分鐘更新。
    const LAT = 25.0143, LON = 121.4672, PLACE = '板橋';
    const icons = {
      sun: '<circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4"/>',
      partly: '<path d="M8 3v1.5M3.5 8H2M4.8 4.8l1 1M12.5 5.5A4 4 0 0 0 5 8.5"/><path d="M8 20h9a4 4 0 0 0 .5-8 5.5 5.5 0 0 0-10.6 1.5A3.3 3.3 0 0 0 8 20z"/>',
      cloud: '<path d="M7 19h10a4.5 4.5 0 0 0 .6-9 6 6 0 0 0-11.6 1.7A3.7 3.7 0 0 0 7 19z"/>',
      fog: '<path d="M7 14h10a4 4 0 0 0 .5-8 5.5 5.5 0 0 0-10.6 1.5A3.3 3.3 0 0 0 7 14zM4 18h16M7 21h10"/>',
      rain: '<path d="M7 15h10a4 4 0 0 0 .5-8 5.5 5.5 0 0 0-10.6 1.5A3.3 3.3 0 0 0 7 15zM8 18l-1 3M12 18l-1 3M16 18l-1 3"/>',
      storm: '<path d="M7 14h10a4 4 0 0 0 .5-8 5.5 5.5 0 0 0-10.6 1.5A3.3 3.3 0 0 0 7 14zM12 15l-2 4h4l-2 4"/>'
    };
    function describe(code) {
      if (code === 0) return ['晴', 'sun'];
      if (code <= 2) return ['晴時多雲', 'partly'];
      if (code === 3) return ['陰', 'cloud'];
      if (code <= 48) return ['有霧', 'fog'];
      if (code <= 57) return ['毛毛雨', 'rain'];
      if (code <= 67) return ['雨', 'rain'];
      if (code <= 77) return ['雪', 'cloud'];
      if (code <= 82) return ['陣雨', 'rain'];
      return ['雷雨', 'storm'];
    }
    let loading = false, retryTimer = null;
    let weather = { description: '讀取天氣中…', temperature: '--°', failed: false };
    function paintWeather(clock) {
      const { wxIcon, wxTemp, wxDesc, wxMeta, wxRefresh } = clock;
      if (weather.icon) wxIcon.innerHTML =
        '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" class="w-full h-full" aria-hidden="true">' + icons[weather.icon] + '</svg>';
      wxTemp.textContent = weather.temperature;
      wxDesc.textContent = weather.description;
      wxMeta.textContent = '';
      const lines = [PLACE, weather.range, weather.details].filter(Boolean);
      for (const [index, text] of lines.entries()) {
        const line = document.createElement('span');
        line.className = 'clock-weather-detail';
        line.textContent = text;
        if (index) {
          const separator = document.createElement('span');
          separator.className = 'clock-weather-separator';
          separator.textContent = ' · ';
          wxMeta.append(separator);
        }
        wxMeta.append(line);
      }
      wxRefresh.hidden = !weather.failed;
      wxRefresh.disabled = loading;
      wxRefresh.textContent = loading ? '讀取中…' : '↻ 重新整理';
    }
    async function load() {
      if (loading) return;
      loading = true;
      clearTimeout(retryTimer);
      clocks.forEach(paintWeather);
      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), 15000);
      const url = 'https://api.open-meteo.com/v1/forecast?latitude=' + LAT + '&longitude=' + LON +
        '&current=temperature_2m,apparent_temperature,weather_code,relative_humidity_2m' +
        '&daily=temperature_2m_max,temperature_2m_min,precipitation_probability_max&forecast_days=1&timezone=Asia%2FTaipei';
      try {
        const res = await fetch(url, { signal: controller.signal });
        if (!res.ok) throw new Error(res.status);
        const d = await res.json();
        const c = d.current, day = d.daily;
        const [text, icon] = describe(c.weather_code);
        weather = {
          icon, description: text, failed: false, temperature: Math.round(c.temperature_2m) + '°',
          range: '高 ' + Math.round(day.temperature_2m_max[0]) + '°　低 ' + Math.round(day.temperature_2m_min[0]) + '°',
          details: '降雨 ' + (day.precipitation_probability_max[0] ?? 0) + '% · 濕度 ' + c.relative_humidity_2m + '%'
        };
      } catch (err) {
        console.warn('天氣讀取失敗', err);
        weather = { ...weather, icon: 'cloud', description: '天氣暫時無法讀取', failed: true };
        retryTimer = setTimeout(load, 2 * 60 * 1000);
      } finally {
        clearTimeout(timeout);
        loading = false;
        clocks.forEach(paintWeather);
      }
    }
    // 桌面上的時鐘天氣卡片（可放好幾張）；回傳移除函式
    const mount = widget => {
      const fields = ['clockTime', 'clockSec', 'clockDate', 'wxIcon', 'wxTemp', 'wxDesc', 'wxMeta', 'wxRefresh'];
      const clock = Object.fromEntries(fields.map(id => [id, widget.querySelector('[data-widget-field="' + id + '"]')]));
      clocks.push(clock);
      clock.wxRefresh.addEventListener('click', load);
      paintTime(clock, new Date(Date.now() + offset));
      paintWeather(clock);
      return () => { const i = clocks.indexOf(clock); if (i >= 0) clocks.splice(i, 1); };
    };
    tick();
    syncTime();
    load();
    setInterval(syncTime, 10 * 60 * 1000);
    setInterval(load, 30 * 60 * 1000);
    return mount;
  }
  let mountClock = null;

  window.clcDeskCards = function (root, o) {
    const canEdit = () => !o.canEdit || !!o.canEdit();
    const ts = () => firebase.firestore.FieldValue.serverTimestamp();
    const apps = o.apps || {};
    const mounted = new Map(); // 卡片 id → { el, dispose }
    let cards = [], loaded = false, key = '', unsub = null, seeding = false, deleting = false;

    const noticeEl = o.noticeEl || (() => {
      const p = document.createElement('p');
      p.className = 'dkc-notice'; p.hidden = true; p.setAttribute('role', 'alert');
      root.before(p); return p;
    })();
    noticeEl.classList.add('dkc-notice');
    function notice(msg) { noticeEl.textContent = msg || ''; noticeEl.hidden = !msg; }
    function errText(err) {
      return err && err.code === 'permission-denied'
        ? '權限不足（請確認已登入，並已發布最新的 firestore.rules）。' : '連線失敗，請稍後再試。';
    }
    const cardOf = id => cards.find(c => c.id === id);
    const cardName = c => (c && (c.title || CARD_TYPES[c.type]?.label)) || '這張卡片';

    function addItems(cell) {
      if (!canEdit()) return [];
      const list = [];
      if (apps.add) list.push({ label: '新增 APP', run: () => apps.add(cell) });
      list.push(
        { label: '新增待辦事項區域', run: () => addCard('todo', cell) },
        { label: '新增時鐘與天氣', run: () => addCard('clock', cell) },
        { label: '往上整理', run: () => desk.compact() });
      return list;
    }

    let folderEpoch=0, folderSession=0, folderAck=0, folderPending=0, folderConfirmed=[];
    const folderCache = () => o.layout?.cacheKey('desktop', key) + ':folders:dirty';
    function saveFolders(next){
      if(!key||!loaded||!canEdit())return Promise.resolve();
      const account=key,session=folderSession,epoch=++folderEpoch,ref=o.home();folderPending++;
      const ck=folderCache(), value=JSON.stringify(next);
      if(o.layout)ls.set(ck,value);
      return ref.set({folders:next,updatedAt:ts()},{merge:true}).then(()=>{
        if(o.layout && epoch===folderEpoch && session===folderSession && ls.get(ck)===value)ls.del(ck);
        if(key===account&&session===folderSession&&epoch>=folderAck){folderAck=epoch;folderConfirmed=next;if(epoch===folderEpoch)notice('');}
      },err=>{
        if(key===account&&session===folderSession&&epoch===folderEpoch){desk.setFolders(folderConfirmed);notice('資料夾儲存失敗：'+errText(err));}
      }).finally(()=>{if(key===account&&session===folderSession)folderPending=Math.max(0,folderPending-1);});
    }
    const desk = window.clcDesktop(root, Object.assign({}, o.desk, {
      canEdit,
      saveFolders, folderCanEdit:()=>!!key&&loaded&&canEdit(),
      label: id => apps.label?.(id) || cardName(cardOf(id)),
      appMenu: id => apps.label?.(id),
      menu: ({ id, type, cell }) => {
        if (!canEdit()) return [];
        if (type === 'app') return apps.menu ? apps.menu(id) : [];
        if (id) return []; // 卡片：只有刪除
        return addItems(cell);
      },
      deleteMessage: id => cardOf(id)?.type === 'todo'
        ? '確認刪除「' + cardName(cardOf(id)) + '」？這會一併刪除區域內的所有待辦事項。' : '',
      onDelete: (id, type) => type === 'card' ? deleteCard(id) : apps.remove?.(id),
      saveLayout: o.layout ? saveLayout : o.saveLayout,
      error: err => notice('桌面排列儲存失敗：' + errText(err))
    }));

    // ---------- 待辦（dashboard-todos.js；每筆待辦一份文件） ----------
    let mountTodo = null;
    const todoApi = window.clcMountTodos({
      find: (w, id) => w.querySelector('[data-todo-field="' + id + '"]') || w.querySelector('#' + id),
      register: (_, init) => { mountTodo = init; }
    }, o.todos || {});

    function cardEl(c) {
      const el = document.createElement('section');
      el.className = 'dkc dash-widget';
      el.dataset.widget = c.type;
      el.dataset.widgetId = c.id;
      const grip = document.createElement('div'); // 頂端小橫條：按住移動
      grip.className = 'dkc-grip dk-handle';
      grip.title = '拖曳移動';
      el.append(grip);
      if (c.type === 'clock') {
        el.classList.add('dkc-clock');
        el.setAttribute('aria-label', '時間與天氣');
        el.insertAdjacentHTML('beforeend', CLOCK_HTML);
        el.querySelector('.clock-main').classList.add('dk-handle');
      } else {
        if (o.todoClass) el.classList.add(...o.todoClass.split(' '));
        el.append(window.clcBuildTodoFields(c.id === 'todo' ? undefined : c.id));
        const h = el.querySelector('h2');
        h.textContent = cardName(c);
        // 標題：電腦點兩下、手機單擊＝改名；手機長按標題跟卡片其他地方一樣＝選單／拖曳（判斷表在 desktop.v1.js ZONES）
        window.clcTodoTitleEdit(h, { canEdit, save: t => setTitle(c.id, t) });
        el.setAttribute('aria-labelledby', h.id);
      }
      return el;
    }
    function syncCards() {
      for (const [id, m] of mounted) {
        if (cards.some(c => c.id === id)) continue;
        try { m.dispose?.(); } catch (_) {}
        desk.drop(id); mounted.delete(id);
      }
      for (const c of cards) {
        const m = mounted.get(c.id);
        if (m) { const h = m.el.querySelector('h2'); if (h && !h.isContentEditable) h.textContent = cardName(c); continue; }
        const el = cardEl(c), t = CARD_TYPES[c.type];
        desk.put(c.id, el, { type: 'card', w: t.w, h: t.h, minW: t.minW, minH: t.minH, maxW: t.maxW, maxH: t.maxH,
          searchText: () => el.textContent + ' ' + Array.from(el.querySelectorAll('textarea,input'), x => x.value).join(' ') });
        const dispose = c.type === 'clock' ? (mountClock ||= clockEngine())(el) : mountTodo?.(el, c.id);
        mounted.set(c.id, { el, dispose });
      }
      o.onChange?.();
    }
    function save() {
      if (!key || !loaded) return Promise.resolve();
      return o.home().set({ cards, updatedAt: ts() }, { merge: true })
        .then(() => notice(''), err => notice('卡片儲存失敗：' + errText(err)));
    }
    function addCard(type, cell) {
      if (!key || !loaded || !canEdit()) return;
      const id = (type === 'todo' ? 'area-' : 'clock-') + crypto.randomUUID();
      if (cell) desk.placeNext(cell);
      cards = cards.concat({ id, type, title: '' });
      syncCards(); save();
      if (type === 'todo') requestAnimationFrame(() => mounted.get(id)?.el.querySelector('textarea')?.focus({ preventScroll: true }));
    }
    function setTitle(id, t) {
      cards = cards.map(x => x.id === id ? { ...x, title: t.trim().slice(0, 30) } : x);
      syncCards(); return save();
    }
    // 刪除：時鐘直接拿掉；待辦區域連同裡面所有待辦一起刪
    async function deleteCard(id) {
      const card = cardOf(id);
      if (!card || !key || !loaded || !canEdit()) return;
      if (card.type !== 'todo') { cards = cards.filter(c => c.id !== id); syncCards(); save(); return; }
      if (deleting) return;
      deleting = true;
      const account = key, db = o.todos.db(), home = o.home();
      const byId = o.todos.collection().orderBy(firebase.firestore.FieldPath.documentId());
      const prefix = '~' + id + '~';
      const area = id === 'todo' ? byId.endBefore('~') : byId.startAt(prefix).endBefore(prefix + '');
      const size = 400;
      try {
        while (key === account) {
          const snap = await area.limit(size).get({ source: 'server' });
          if (key !== account) return;
          if (snap.size === size) {
            const batch = db.batch(); snap.docs.forEach(d => batch.delete(d.ref)); await batch.commit();
            continue;
          }
          await db.runTransaction(async tx => {
            const cur = await tx.get(home);
            const saved = cur.exists ? cur.data().cards || [] : [];
            snap.docs.forEach(d => tx.delete(d.ref));
            tx.set(home, { cards: saved.filter(c => c.id !== id), updatedAt: ts() }, { merge: true });
          });
          return;
        }
      } catch (err) {
        if (key === account) notice('待辦區域刪除未完成，可再試一次：' + errText(err));
      } finally { deleting = false; }
    }

    async function seed() {
      if (seeding) return;
      seeding = true;
      const account = key;
      try {
        const got = o.seed ? await o.seed() : null;
        if (got === false || key !== account) return; // seed 回傳 false＝站台自己會建立（例如 LF 合併兩個帳號）
        const list = got || (o.defaultCards || []).map(c => ({ ...c }));
        await o.home().set({ cards: list.filter(c => c && c.id && CARD_TYPES[c.type] && !c.hidden)
          .map(c => ({ id: String(c.id), type: c.type, title: String(c.title || '').slice(0, 30) })), createdAt: ts(), updatedAt: ts() });
      } catch (err) { notice('桌面卡片建立失敗：' + errText(err)); }
      finally { seeding = false; }
    }
    function start(next) {
      next = next || '';
      if (next === key) return;
      unsub?.(); unsub = null;
      desk.resetLayouts?.();
      key = next; loaded = false; cards = [];folderSession++;folderEpoch++;folderAck=0;folderPending=0;folderConfirmed=[];desk.setFolders?.([],true);
      watchLayouts();
      syncCards(); notice('');
      todoApi?.refresh?.();
      if (!key) return;
      const active = key, activeSession = layoutSession;
      unsub = o.home().onSnapshot(snap => {
        if (key !== active || layoutSession !== activeSession) return;
        if (snap.metadata.hasPendingWrites) return;
        if (!snap.exists) { if (!snap.metadata.fromCache) seed(); return; }
        cards = (Array.isArray(snap.data().cards) ? snap.data().cards : []).filter(c => c && c.id && CARD_TYPES[c.type] && !c.hidden);
        loaded = true;
        if(!folderPending){
          folderConfirmed=Array.isArray(snap.data().folders)?snap.data().folders:[];
          let replay;
          try { replay=o.layout && JSON.parse(ls.get(folderCache())); } catch (_) {}
          if(Array.isArray(replay) && canEdit() && !folderAck){
            desk.setFolders?.(replay);
            saveFolders(replay);
          } else desk.setFolders?.(folderConfirmed);
        }
        syncCards();
      }, err => { console.warn('桌面卡片讀取失敗', err); notice('桌面卡片讀不到：' + errText(err)); });
    }

    // ---------- 排列存檔（LF、DX 共用；全站只有這一份邏輯，各站只給資料位置） ----------
    // 存檔：先寫本機快取＋「還沒上傳」標記，雲端確認後才清標記（拖完馬上點 App 換頁時雲端寫入常被中斷）。
    // 讀取：先用本機快取（不跳一下）；有未上傳標記＝本機比雲端新 → 補傳、不讓雲端舊的蓋回來。
    const L = o.layout, MODES = ['desktop', 'phone'];
    const LAST = L && 'clc_desk_last:' + L.cacheKey('desktop', '*');
    const ls = { get: k => { try { return localStorage.getItem(k); } catch (_) { return null; } },
      set: (k, v) => { try { localStorage.setItem(k, v); } catch (_) {} }, del: k => { try { localStorage.removeItem(k); } catch (_) {} } };
    let layoutUnsubs = [], layoutSession = 0, layoutWriteSeq = 0;
    // A write promise can resolve before its listener catches up.
    const awaitingEcho = new Map();
    function canonical(value) {
      return JSON.stringify(value, (_, v) => v && typeof v === 'object' && !Array.isArray(v)
        ? Object.fromEntries(Object.keys(v).sort().map(k => [k,v[k]])) : v);
    }
    function pushLayout(mode, map, t) {
      const ck = L.cacheKey(mode, key);
      const pending = {value:canonical(map), acknowledged:false};
      awaitingEcho.set(ck, pending);
      const dk = L.cacheKey(mode, key) + ':dirty';
      return L.ref(mode).set({ layout: map, updatedAt: ts() }).then(() => {
        pending.acknowledged = true;
        if (ls.get(dk) === t) ls.del(dk);
      }, err => {
        pending.failed = true;
        throw err;
      });
    }
    function saveLayout(mode, map) {
      if (!key) return;
      const t = Date.now() + ':' + (++layoutWriteSeq), ck = L.cacheKey(mode, key);
      ls.set(ck, JSON.stringify(map)); ls.set(ck + ':dirty', t);
      return pushLayout(mode, map, t);
    }
    // Firestore retries outstanding writes itself. Retry rejected writes only.
    function reconnectLayouts() {
      if (!L || !key) return;
      for (const mode of MODES) {
        const ck = L.cacheKey(mode,key), dirty = ls.get(ck + ':dirty');
        if (!dirty || !awaitingEcho.get(ck)?.failed) continue;
        let map;
        try { map = JSON.parse(ls.get(ck)); } catch (_) { continue; }
        if (map) pushLayout(mode,map,dirty).catch(err => console.warn('桌面排列補傳失敗',err));
      }
    }
    if (L) globalThis.addEventListener?.('online', reconnectLayouts);
    function watchLayouts() {
      layoutUnsubs.forEach(f => f()); layoutUnsubs = [];
      const session = ++layoutSession;
      awaitingEcho.clear();
      if (!L || !key) return;
      ls.set(LAST, key);
      MODES.forEach(mode => {
        const ck = L.cacheKey(mode, key);
        let cached = null; try { cached = JSON.parse(ls.get(ck) || 'null'); } catch (_) {}
        if (cached) desk.setLayout(mode, cached);
        const dirty = ls.get(ck + ':dirty');
        if (cached && dirty) pushLayout(mode, cached, dirty).catch(err => console.warn('桌面排列補傳失敗', err));
        layoutUnsubs.push(L.ref(mode).onSnapshot({includeMetadataChanges:true}, function receive(snap) {
          if (session !== layoutSession || snap.metadata.hasPendingWrites) return;
          const data = snap.exists ? snap.data() : null;
          const stamp = data?.updatedAt?.toMillis?.();
          if (awaitingEcho.has(ck)) {
            const pending = awaitingEcho.get(ck);
            if (snap.metadata.fromCache) return;
            if (canonical(data?.layout) !== pending.value) {
              // A concurrent writer may supersede the edit before its echo arrives.
              // Verify the current document directly before accepting a mismatch.
              const ref = L.ref(mode);
              if (pending.acknowledged && ref.get && !pending.checking) {
                pending.checking = true;
                ref.get({source:'server'}).then(current => {
                  if (session !== layoutSession || awaitingEcho.get(ck) !== pending ||
                      current.metadata.hasPendingWrites || current.metadata.fromCache) return;
                  awaitingEcho.delete(ck);
                  receive(current);
                }).catch(() => {}).finally(() => { pending.checking = false; });
              }
              return;
            }
            awaitingEcho.delete(ck);
          }
          if (Number.isFinite(stamp) && !snap.metadata.fromCache) {
            if (stamp < Number(ls.get(ck + ':confirmed'))) return;
            ls.set(ck + ':confirmed', String(stamp));
          }
          // Never overwrite a local edit made after the listener was attached.
          if (ls.get(ck + ':dirty')) return;
          // Firestore may initially emit an older cached document (or a cache miss).
          // Keep our latest local layout until a server-confirmed snapshot arrives.
          if (snap.metadata.fromCache && ls.get(ck)) return;
          if (snap.metadata.fromCache && !snap.exists) return;
          const map = snap.exists ? snap.data().layout || null : null;
          if (map) ls.set(ck, JSON.stringify(map));
          desk.setLayout(mode, map);
        }, err => { if (session !== layoutSession) return; console.warn('桌面排列讀取失敗（沿用這台裝置的排列）', err); if (!ls.get(ck)) desk.setLayout(mode, null); }));
      });
    }
    // 開頁面（還沒登入完成）先用上次登入者在這台裝置的排列，loading 畫面就是最新排列
    if (L) { const u = ls.get(LAST); if (u) MODES.forEach(m => { try { const c = JSON.parse(ls.get(L.cacheKey(m, u)) || 'null'); if (c) desk.setLayout(m, c); } catch (_) {} }); }

    return { desk, addItems, start, notice, errText, isCard: id => !!cardOf(id), cardName: id => cardName(cardOf(id)) };
  };
})();
