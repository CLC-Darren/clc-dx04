/* CLC 共用桌面格子引擎 v1（gridstack.js）
 * 用法見 /shared/README.md。各站自己存資料：引擎只回報排列（saveLayout）與刪除（onDelete）。
 * 排列：{ desktop:{id:{x,y,w,h}}, phone:{...} }；手機第一次沒有排列時，依電腦版順序自動換算。
 */
(function () {
  'use strict';
  var GS_VER = '10.3.1', CDN = 'https://cdn.jsdelivr.net/npm/gridstack@' + GS_VER + '/dist/';
  var gsReady = null;
  function loadGridstack() {
    if (window.GridStack) return Promise.resolve();
    if (gsReady) return gsReady;
    ['gridstack.min.css', 'gridstack-extra.min.css'].forEach(function (f) {
      var l = document.createElement('link'); l.rel = 'stylesheet'; l.href = CDN + f; document.head.appendChild(l);
    });
    gsReady = new Promise(function (ok, fail) {
      var s = document.createElement('script'); s.src = CDN + 'gridstack-all.js';
      s.onload = function () { ok(); }; s.onerror = fail; document.head.appendChild(s);
    });
    return gsReady;
  }

  window.clcDesktop = function (root, opts) {
    opts = opts || {};
    var COLS = Object.assign({ desktop: 10, phone: 4 }, opts.cols);
    var phoneMq = matchMedia(opts.phoneQuery || '(max-width: 699px)');
    var items = new Map();   // id → { type, el, content, opt }
    var order = [];          // 加入順序（沒有排列時用）
    var layouts = { desktop: null, phone: null };
    var mode = phoneMq.matches ? 'phone' : 'desktop';
    var loaded = { desktop: !opts.waitLayout, phone: !opts.waitLayout };
    var grid = null, saveT = null, justDragged = 0, placeAt = null, menuEl = null, dlg = null;

    // App Folder v1: keep original app records and grid IDs; only the visible anchor becomes a folder tile.
    var folderApi = opts.saveFolders && window.clcAppFolder, folderState = [], folderIndex = new Map(), folderUI = null;
    var folderSyncPending = false, folderMuteSave = false, folderGeneration = 0;
    function folderFor(id) { return folderIndex.get(id); }
    function folderHidden(id) { var f = folderFor(id); return !!f && f.anchor !== id; }
    function folderApps() {
      return order.filter(function(id){return items.get(id)?.type === 'app';}).map(function(id){
        var it=items.get(id);
        return {id:id,name:opts.appMenu?.(id)||it.content.querySelector('[data-dk-app-name]')?.textContent||id,
          makeIcon:function(){return it.content.querySelector('[data-dk-app-icon]')?.cloneNode(true);},
          makeTile:it.opt.folderTile || function(){return null;},
          launch:function(){it.content.click();}};
      });
    }
    function folderCanEdit(){return !!folderApi && canEdit() && (!opts.folderCanEdit || opts.folderCanEdit());}
    if(folderApi) folderUI=folderApi.mount({canEdit:folderCanEdit,getFolders:function(){return folderState;},getApps:folderApps,
      memberActions:function(id){return opts.menu?opts.menu({id:id,type:'app',cell:null}):[];},
      removeApp:opts.onDelete?function(id){return opts.onDelete(id,'app');}:null,
      externalAppAt:function(x,y){
        if(!folderCanEdit()||!grid||!Number.isFinite(x)||!Number.isFinite(y))return null;
        var bounds=root.getBoundingClientRect();
        if(x<Math.max(0,bounds.left)||x>Math.min(window.innerWidth,bounds.right)||y<Math.max(0,bounds.top)||y>Math.min(window.innerHeight,bounds.bottom))return null;
        for(var n of grid.engine.nodes){
          if(items.get(n.id)?.type!=='app'||folderFor(n.id)||folderState.some(function(f){return f.members.includes(n.id);}))continue;
          var el=n.el,face=el?.querySelector('[data-dk-app-icon]'),name=el?.querySelector('[data-dk-app-name]');
          if(!face||!el.isConnected)continue;
          var r=face.getBoundingClientRect(),label=name?.getBoundingClientRect();
          if(!r.width||!r.height)continue;
          var hit=function(a){return a&&a.width&&a.height&&x>=a.left&&x<=a.right&&y>=a.top&&y<=a.bottom;};
          if(hit(r)||hit(label))return {id:n.id,element:el,rect:r};
        }
        return null;
      },
      desktopDropTarget:function(id,x,y,origin){
        if(!folderCanEdit()||!grid||!Number.isFinite(x)||!Number.isFinite(y))return null;
        for(var n of grid.engine.nodes){
          var f=folderFor(n.id);if(!f||f.id===origin||f.anchor!==n.id)continue;
          var icon=n.el?.querySelector('.af-mini'),r=icon?.getBoundingClientRect();
          if(r&&r.width&&r.height&&x>=r.left&&x<=r.right&&y>=r.top&&y<=r.bottom)return {folderId:f.id};
        }
        return null;
      },
      placeDroppedApp:function(id,x,y){
        if(!folderCanEdit()||!grid||!loaded[mode]||folderFor(id)||!Number.isFinite(x)||!Number.isFinite(y))return;
        var r=root.getBoundingClientRect();if(x<r.left||x>r.right||y<r.top||y>r.bottom)return;
        var n=grid.engine.nodes.find(function(n){return n.id===id;}),c=cellAt(x,y);
        if(!n||!c||!Number.isFinite(c.x)||!Number.isFinite(c.y))return;
        var bottom=grid.engine.nodes.reduce(function(m,o){return o===n?m:Math.max(m,o.y+o.h);},0);
        var before=new Map(grid.engine.nodes.map(function(o){return [o.id,{x:o.x,y:o.y,w:o.w,h:o.h}];}));
        grid.update(n.el,{x:Math.max(0,Math.min(grid.getColumn()-1,c.x)),y:Math.max(0,Math.min(bottom+2,c.y))});
        folderApi.settlePushed?.(grid.engine.nodes,before,n,grid.getColumn(),function(o,p){grid.update(o.el,p);});
        delete temp[id];justDragged=Date.now();derived=false;queueSave();flushSave();
      },
      getMetrics:function(){var icon=root.querySelector('.dk-app [data-dk-app-icon],.dk-app .af-mini');return {icon:icon?.offsetWidth||icon?.getBoundingClientRect().width||0};},
      getTrigger:function(fid){var f=folderState.find(function(x){return x.id===fid;});if(!f)return null;var view=f.members.map(folderFor).find(function(x){return x&&x.id===fid;});return items.get(view?.anchor||f.anchor)?.el?.querySelector('.af-tile');},
      onChange:function(next){if(!folderCanEdit())return;setFolders(next);return opts.saveFolders(next);}});
    function paintFolder(id,o){
      if(!o.el||o.type!=='app')return;
      var c=o.el.firstElementChild, f=folderFor(id);
      if(f&&f.anchor===id&&folderUI){
        c.replaceChildren(folderUI.tile(f.id));
      }else if(c.firstElementChild!==o.content){c.replaceChildren(o.content);}
    }
    function rebuildFolders(reset){
      if(!folderApi)return;
      var old=folderIndex, next=new Map(), available=new Set(folderApps().map(function(a){return a.id;}));
      folderState.forEach(function(f){
        var members=f.members.filter(function(id){return available.has(id);});
        if(members.length<2)return;
        var view=Object.assign({},f,{anchor:members.includes(f.anchor)?f.anchor:members[0]});
        members.forEach(function(id){next.set(id,view);});
      });
      var structure=function(m){return JSON.stringify(Array.from(m.entries()).map(function(p){return [p[0],p[1].id,p[1].anchor];}).sort());};
      folderIndex=next;
      if(reset){folderGeneration++;clearTimeout(saveT);saveT=null;folderUI.close();}
      var changed=structure(old)!==structure(next);
      if(changed&&grid){
        folderMuteSave=!!reset;
        try{relayout();}finally{folderMuteSave=false;}
      }
      if(changed||next.size||old.size)items.forEach(function(o,id){if(!folderHidden(id))paintFolder(id,o);});
    }
    function setFolders(next,reset){
      if(!folderApi)return;
      folderState=folderApi.normalize(next);
      rebuildFolders(reset);
    }
    function scheduleFolderSync(){
      if(!folderApi||folderSyncPending)return;folderSyncPending=true;
      Promise.resolve().then(function(){folderSyncPending=false;rebuildFolders(false);});
    }
    root.classList.add('grid-stack', 'dk-root');
    // 手指還是滑鼠：一開始看裝置（任何一種是觸控就算），之後每次按下依實際輸入切換 .dk-touch（CSS 依此決定調整大小的方式）
    root.classList.toggle('dk-touch', matchMedia('(pointer:coarse), (any-pointer:coarse)').matches);
    function guardTouch(e) {
      var touch = e.type === 'touchstart' || e.pointerType === 'touch' || e.pointerType === 'pen';
      if (e.type === 'pointerdown' || touch) root.classList.toggle('dk-touch', touch);
      // 手指：卡片沒被長按選取時，邊緣不能直接拉大小（這次按下的事件不交給 gridstack）
      var h = touch && e.target.closest && e.target.closest('.ui-resizable-handle');
      if (h && !(h.parentElement && h.parentElement.classList.contains('dk-sel'))) e.stopPropagation();
    }
    root.addEventListener('pointerdown', guardTouch, { capture: true, passive: true });
    root.addEventListener('touchstart', guardTouch, { capture: true, passive: true });
    root.addEventListener('pointermove', function (e) { if (e.pointerType === 'mouse' && root.classList.contains('dk-touch')) root.classList.remove('dk-touch'); }, { passive: true }); // 觸控筆電：滑鼠一移動就換回電腦的拉邊方式

    function norm(m) { return m ? JSON.stringify(m.__byW || null) + JSON.stringify(Object.keys(m).filter(function (k) { return k.slice(0, 2) !== '__'; }).sort().map(function (k) { var p = m[k] || {}; return [k, p.x, p.y, p.w, p.h]; })) : ''; }
    // opts.cell[mode]：格子固定寬（px）→ 欄數＝畫面放得下幾格（電腦版 App 大小不隨視窗變）；沒設就用固定欄數 COLS
    var CELL = opts.cell || {}, curCols = 0, temp = {};
    function calcCols() {
      if (!CELL[mode]) return COLS[mode];
      var w = root.clientWidth || window.innerWidth;
      return Math.max(opts.minCols || 4, Math.floor(w / CELL[mode]));
    }
    function cols() { return curCols || COLS[mode]; }
    // gridstack 10 的 CSS 只到 12 欄：其他欄數自己補寬度與位置，不然格子寬度會是 0
    function colCss(n) {
      if (n <= 12 || document.getElementById('dk-gs-' + n)) return;
      var s = '.gs-' + n + '>.grid-stack-item{width:' + (100 / n) + '%}';
      for (var i = 1; i <= n; i++) s += '.gs-' + n + '>.grid-stack-item[gs-x="' + i + '"]{left:' + (100 * i / n) + '%}.gs-' + n + '>.grid-stack-item[gs-w="' + i + '"]{width:' + (100 * i / n) + '%}';
      var st = document.createElement('style'); st.id = 'dk-gs-' + n; st.textContent = s; document.head.appendChild(st);
    }

    function marg() { var m = opts.margin == null ? 6 : opts.margin; return typeof m === 'object' ? m[mode] : m; }
    function clampPos(p, o) {
      var c = cols(), w = o.type === 'app' ? 1 : Math.max(minW(o), Math.min(p.w || 2, c, o.opt.maxW || c)), h = o.type === 'app' ? 1 : Math.max(minH(o), Math.min(p.h || 1, o.opt.maxH || 99));
      return { x: Math.max(0, Math.min(p.x, c - w)), y: Math.max(0, p.y), w: w, h: h };
    }
    // 卡片最小尺寸由每種卡片自己決定（像 Android widget）：put 的 o.minW / o.minH，可到 1×1；沒指定時 2×1
    function minW(o) { return Math.min(cols(), Math.max(1, o.opt.minW || 2)); }
    function minH(o) { return Math.max(1, o.opt.minH || 1); }
    function defSize(o) {
      if (o.type === 'app') return { w: 1, h: 1 };
      var c = cols(); return { w: Math.min(c, Math.max(minW(o), o.opt.w || 4)), h: Math.max(minH(o), o.opt.h || 3) };
    }
    // 手機第一次：用電腦版的順序（上到下、左到右）
    // ⚠ 這段規則有回歸測試 shared/desktop/test/layout-per-width.test.js，改了必跑；不要改回「只存一份」或「照順序重排」（各壞過一次）
    // 每種視窗寬度（欄數）各記一份排列，存在 __byW { 欄數: 排列 }（直立窄視窗、全螢幕寬視窗各自記住）。
    // 這個欄數沒調整過：用「最接近、比它窄」的那份（一定放得下，看起來不會亂跳）；都沒有才用比它寬的那份（放不下的暫時往下補）。
    // 借來的排列不存；使用者在這裡動了才存：還塞得進借來那份的欄數就更新那份，否則另存成這個欄數的一份。
    // 外層（__ 開頭以外）＝最近一次存的排列，給舊程式（離線清單、手機第一次排序）用。舊資料的 __byCols 已停用、不讀。
    var fromBy = false, srcCols = 0;
    function strip(m) { var o = {}; Object.keys(m || {}).forEach(function (k) { if (k.slice(0, 2) !== '__') o[k] = m[k]; }); return o; }
    function currentMap() {
      var m = layouts[mode], c = cols(); fromBy = false; srcCols = 0;
      if (m) {
        var by = m.__byW || {}, ks = Object.keys(by).map(Number).filter(function (k) { return k > 0 && by[k]; });
        if (!ks.length) return strip(m); // 舊資料：只有一份
        var lo = ks.filter(function (k) { return k <= c; }), k = lo.length ? Math.max.apply(null, lo) : Math.min.apply(null, ks);
        srcCols = k; fromBy = k !== c;
        return Object.assign({}, by[k]);
      }
      if (mode === 'phone' && layouts.desktop) {
        var src = layouts.desktop, ids = Object.keys(src).filter(function (k) { return k.slice(0, 2) !== '__'; }).sort(function (a, b) { return (src[a].y - src[b].y) || (src[a].x - src[b].x); });
        return { __order: ids };
      }
      return {};
    }

    function wrap(id, o) {
      var it = document.createElement('div'); it.className = 'grid-stack-item dk-item dk-' + o.type; it.setAttribute('gs-id', id);
      var c = document.createElement('div'); c.className = 'grid-stack-item-content';
      if (o.type === 'app') c.classList.add('dk-handle');
      c.appendChild(o.content); it.appendChild(c); o.el = it; paintFolder(id,o); return it;
    }
    function add(id, pos) {
      var o = items.get(id); if (!o.el) wrap(id, o); else paintFolder(id,o);
      var s = defSize(o), it = o.el;
      ['gs-x', 'gs-y', 'gs-auto-position'].forEach(function (a) { it.removeAttribute(a); });
      delete temp[id];
      if (pos && pos.x + (o.type === 'app' ? 1 : Math.max(minW(o), pos.w || 2)) > cols()) { temp[id] = pos; pos = null; } // 窄視窗放不下：暫時往下補，不存
      if (pos) { pos = clampPos(pos, o); it.setAttribute('gs-x', pos.x); it.setAttribute('gs-y', pos.y); s = { w: pos.w, h: pos.h }; }
      else if (placeAt && grid.isAreaEmpty(placeAt.x, placeAt.y, s.w, s.h)) { it.setAttribute('gs-x', placeAt.x); it.setAttribute('gs-y', placeAt.y); placeAt = null; }
      else it.setAttribute('gs-auto-position', 'true');
      it.setAttribute('gs-w', s.w); it.setAttribute('gs-h', s.h);
      if (o.type === 'app') it.setAttribute('gs-no-resize', 'true'); else { it.setAttribute('gs-min-w', minW(o)); it.setAttribute('gs-min-h', minH(o)); if (o.opt.maxW) it.setAttribute('gs-max-w', o.opt.maxW); if (o.opt.maxH) it.setAttribute('gs-max-h', o.opt.maxH); it.removeAttribute('gs-no-resize'); } // 最大尺寸（可選）：put 的 o.maxW / o.maxH
      root.appendChild(it); grid.makeWidget(it);
      if (o.type === 'app') grid.update(it, { noResize: true, w: 1, h: 1, minW: 1, maxW: 1, minH: 1, maxH: 1 }); // App 圖示固定 1×1，不能拖拉放大
    }
    // 依目前裝置的排列重排全部
    function relayout() {
      if (!grid) return;
      flushSave(); // 先把還沒存的排列存掉，再清空重排（原本在 removeAll 之後才存，會把「空白桌面」存進雲端）
      curCols = calcCols(); // 先定欄數，才知道要用哪一份排列
      var m = currentMap(), ord = m.__order;
      derived = fromBy; // 借別的欄數的排列先不存；先設好：重排時的 change 不要存
      grid.batchUpdate();
      grid.removeAll(false);
      colCss(curCols); temp = {};
      grid.column(cols(), 'none');
      var ids = order.filter(function(id){return !folderHidden(id);});
      order.forEach(function(id){if(folderHidden(id))items.get(id)?.el?.remove();});
      if (ord) ids.sort(function (a, b) { var i = ord.indexOf(a), j = ord.indexOf(b); return (i < 0 ? 1e9 : i) - (j < 0 ? 1e9 : j); });
      ids.filter(function (id) { return !ord && m[id]; }).forEach(function (id) { add(id, m[id]); });
      ids.filter(function (id) { return ord || !m[id]; }).forEach(function (id) { add(id, null); });
      grid.batchUpdate(false);
      sizeCells();
      // Until this owner and mode have a baseline, edits cannot be persisted safely.
      if (opts.waitLayout) {
        grid.enableMove(loaded[mode]);
        grid.enableResize(loaded[mode]);
      }
      // Rendering a partial grid must never persist its temporary positions.
    }
    function merged() { // 暫時補位的格子存回原本位置
      var m = snapshot(); Object.keys(temp).forEach(function (id) { if (m[id]) m[id] = temp[id]; }); return m;
    }
    function flushSave() { if (saveT) { clearTimeout(saveT); saveT = null; doSave(); } }
    function snapshot() {
      var out = {};
      (grid ? grid.engine.nodes : []).forEach(function (n) { if (n.id) out[n.id] = { x: n.x, y: n.y, w: n.w, h: n.h }; });
      return out;
    }
    var derived = false;
    function queueSave() {
      if (folderMuteSave || !loaded[mode] || derived) return; // 照順序自動排的（這個欄數沒調整過）不存，使用者動過才存 // 雲端排列還沒讀到，不要蓋掉
      clearTimeout(saveT);
      saveT = setTimeout(doSave, 400);
    }
    function doSave() {
      saveT = null;
      {
        var m = merged(), c = cols(), all = layouts[mode] || {}, by = Object.assign({}, all.__byW || {});
        // 存到哪一份：借來的那份比較窄、而且現在的排列還塞得進去 → 更新那份；否則存成這個欄數自己的一份
        var key = srcCols && srcCols < c && Object.keys(m).every(function (k) { return m[k].x + m[k].w <= srcCols; }) ? srcCols : c;
        // 還沒載入的項目（例如待辦卡片比 App 晚到）保留原本存的位置，不要因為「這時候還不在桌面上」就被存掉；真的刪除的在 drop() 已經拿掉
        var prev = by[key] || (Object.keys(by).length ? {} : strip(all));
        Object.keys(prev).forEach(function (k) { if (!(k in m) && (!items.has(k) || folderHidden(k))) m[k] = prev[k]; });
        if (order.length && !Object.keys(m).length) return; // 保險：桌面上明明有東西卻抓到空白排列，不存
        by[key] = m;
        var out = Object.assign({}, m, { __byW: by });
        if (key !== c) { srcCols = key; } else { srcCols = c; fromBy = false; }
        layouts[mode] = out;
        if (opts.saveLayout) Promise.resolve(opts.saveLayout(mode, out)).catch(function (e) { console.warn('排列儲存失敗', e); opts.error && opts.error(e); });
      }
    }
    function sizeCells() {
      if (!grid) return;
      // 格子寬＝root 寬／欄數（root 的最大寬度由各站 CSS 決定）；高＝寬 × ratio（App 圖示＋名稱）
      var w = root.clientWidth || window.innerWidth, cw = CELL[mode] || w / cols();
      grid.cellHeight(Math.round(cw * (opts.ratio || 1)));
      grid.margin(marg()); root.style.setProperty('--dk-m', marg() + 'px'); // 給手機選取框、圓點對齊卡片邊緣用
    }

    // ---------- 選單與刪除確認 ----------
    function closeMenu() { window.clcAppEntries?.closeManagement(); if (appIconMotion) { appIconMotion.cancel(); appIconMotion = null; } if (menuEl) { var m = menuEl; menuEl = null; m.classList.add('dk-menu-out'); setTimeout(function () { m.remove(); }, 160); } } // 收合動畫
    var appIconMotion = null;
    function openMenu(x, y, id, cell) {
      closeMenu();
      var item = id && items.get(id);
      var list = (opts.menu ? opts.menu({ id: id, type: item ? item.type : null, cell: cell }) : []) || [];
      var group=folderFor(id);
      if(folderCanEdit()&&item?.type==='app'&&!group&&!folderState.some(function(f){return f.members.includes(id);})){
        var trigger=item.content;
        list=list.concat([{label:'建立資料夾',run:function(){folderUI.openPicker({sourceId:id},trigger);}}]);
        // Folder membership changes use drag gestures or the folder's existing add picker.
      }
      if(group&&group.anchor===id&&folderUI){list=[{label:'解除資料夾',run:function(){folderUI.change({type:'dissolve',folderId:group.id});}}];}
      var appName = group ? (group.name||'資料夾') : item && item.type === 'app' && opts.appMenu && opts.appMenu(id);
      var appIcon = appName && item.el.querySelector('[data-dk-app-icon]');
      if (appIcon && window.clcAppEntries?.manage) {
        window.clcAppEntries.manage({ name: appName, icon: appIcon, touch: lp.touch, actions: list,
          remove: opts.onDelete ? function () { opts.onDelete(id, item.type); } : null });
        return;
      }
      if (id && !group && opts.onDelete) list = list.concat([{ label: '刪除', danger: true, run: function () { confirmDelete(id); } }]);
      if (!list.length) return;
      if (id && lp.touch) select(items.get(id) && items.get(id).el); // 手機：長按選取的卡片出現調整大小的圓點
      menuEl = document.createElement('div'); menuEl.className = 'dk-menu'; menuEl.setAttribute('role', 'menu');
      if (appName) {
        menuEl.classList.add('dk-app-menu');
        menuEl.setAttribute('aria-label', appName);
        var header = document.createElement('div'); header.className = 'dk-app-menu-header';
        var title = document.createElement('strong'); title.textContent = appName;
        header.appendChild(title);
        menuEl.appendChild(header);
      }
      list.forEach(function (m) {
        var b = document.createElement('button'); b.type = 'button'; b.setAttribute('role', 'menuitem'); b.textContent = m.label;
        if (m.danger) b.className = 'dk-danger';
        b.addEventListener('click', function () { if (cell) placeAt = cell; closeMenu(); m.run(); });
        menuEl.appendChild(b);
      });
      document.body.appendChild(menuEl);
      // 用實際大小（offset），不用 getBoundingClientRect：選單出現時有縮放動畫（.92），量到的會偏小，放在卡片上方就會壓到卡片
      var r = { width: menuEl.offsetWidth, height: menuEl.offsetHeight }, top = y;
      // 卡片：像 Android，選單放卡片下方，放不下放上方；都放不下就捲一點讓卡片和選單都看得到；卡片比螢幕高才浮在手指旁
      var card = item && item.el;
      if (appName && card) {
        var bounds = card.getBoundingClientRect();
        var icon = card.querySelector('[data-dk-app-icon]');
        var label = card.querySelector('[data-dk-app-name]');
        var iconBounds = icon && icon.getBoundingClientRect();
        x = iconBounds ? iconBounds.left : bounds.left;
        top = iconBounds ? iconBounds.bottom + 4 : label ? label.getBoundingClientRect().top : bounds.bottom - 20;
        if (icon && !matchMedia('(prefers-reduced-motion: reduce)').matches) {
          if (appIconMotion) appIconMotion.cancel();
          appIconMotion = icon.animate([
            { translate: '0 0' }, { translate: '0 -4px', offset: .4 },
            { translate: '0 1px', offset: .72 }, { translate: '0 0' }
          ], { duration: lp.touch ? 620 : 230, iterations: lp.touch ? Infinity : 1, easing: 'ease-in-out' });
        }
      } else if (card && lp.touch) {
        // 手機長按：貼著卡片正下方、左邊切齊（量看得到的卡片框 .grid-stack-item-content，不含格子間距，才不會凸出約 10px）
        // 電腦右鍵不走這裡：選單出現在滑鼠位置（x, y 原值）
        var vis = card.querySelector('.grid-stack-item-content') || card;
        var c = vis.getBoundingClientRect(), g = 8;
        if (c.bottom + g + r.height <= innerHeight - g) top = c.bottom + g;
        else if (c.top - g - r.height >= g) top = c.top - g - r.height;
        else if (c.height + g + r.height <= innerHeight - 2 * g) {
          // 捲動的是桌面外面那層（LF 是 section，不是整個視窗），找到真正會捲的那層來捲
          var sp = root.parentElement, dy = c.bottom + g + r.height - (innerHeight - g);
          while (sp && sp !== document.body && !(sp.scrollHeight > sp.clientHeight + 1 && /(auto|scroll)/.test(getComputedStyle(sp).overflowY))) sp = sp.parentElement;
          if (sp && sp !== document.body) sp.scrollTop += dy; else scrollBy(0, dy);
          c = vis.getBoundingClientRect(); top = c.bottom + g;
        }
        x = c.left; // 像 Android：選單跟卡片左邊切齊
        menuEl.style.transformOrigin = (top < c.top ? 'bottom ' : 'top ') + 'left';
      }
      menuEl.style.left = Math.max(8, Math.min(x, innerWidth - r.width - 8)) + 'px';
      menuEl.style.top = Math.max(8, Math.min(top, innerHeight - r.height - 8)) + 'px';
    }
    var selEl = null;
    function select(el) { if (selEl) selEl.classList.remove('dk-sel'); selEl = el && el.classList.contains('dk-card') ? el : null; if (selEl) selEl.classList.add('dk-sel'); }
    document.addEventListener('touchstart', function (e) { if (selEl && !selEl.contains(e.target) && !(menuEl && menuEl.contains(e.target))) select(null); }, { capture: true, passive: true });
    function confirmDelete(id) {
      if (!dlg) {
        dlg = document.createElement('dialog'); dlg.className = 'dk-confirm';
        dlg.setAttribute('aria-label', '刪除確認');
        dlg.innerHTML = '<form method="dialog"><h2>刪除確認</h2><p></p><div class="dk-actions"><button value="no" autofocus>取消</button><button value="yes" class="dk-danger">刪除</button></div></form>';
        document.body.appendChild(dlg);
      }
      var name = opts.label ? opts.label(id) : '';
      dlg.querySelector('p').textContent = (opts.deleteMessage && opts.deleteMessage(id)) || ('確認刪除' + (name ? '「' + name + '」' : '') + '？');
      dlg.returnValue = '';
      dlg.onclose = function () { if (dlg.returnValue === 'yes') opts.onDelete(id, items.get(id) && items.get(id).type); };
      dlg.showModal();
    }
    function hitId(t) { var it = t && t.closest && t.closest('.dk-item'); return it && root.contains(it) ? it.getAttribute('gs-id') : null; }
    function cellAt(x, y) { try { var c = grid.getCellFromPixel({ left: x, top: y }, false); return { x: c.x, y: c.y }; } catch (_) { return null; } }
    function canEdit() { return !opts.canEdit || opts.canEdit(); }

    document.addEventListener('pointerdown', function (e) { if (menuEl && !menuEl.contains(e.target) && !lp.armed) closeMenu(); }, true);
    document.addEventListener('keydown', function (e) { if (e.key === 'Escape') closeMenu(); });
    root.addEventListener('contextmenu', function (e) {
      if (e.target.closest('input,textarea,[contenteditable="true"]')) return;
      e.preventDefault();
      if (lp.touch || e.pointerType === 'touch' || Date.now() - (lp.at || 0) < 1500 || !canEdit()) return; // 觸控長按由下面處理（Android 長按另外送 contextmenu，不能當成滑鼠右鍵）
      var id = hitId(e.target); openMenu(e.clientX, e.clientY, id, id ? null : cellAt(e.clientX, e.clientY));
    });
    // 拖完放手不要觸發點擊（開 App）
    root.addEventListener('click', function (e) { if (Date.now() - justDragged < 350) { e.preventDefault(); e.stopPropagation(); } }, true);

    // ---------- 手機：長按 0.5 秒 → 選單（卡片出現調整大小的圓點）；手指一移動 → 收選單、變拖曳 ----------
    var lp = { timer: 0, armed: false, drag: false, touch: false, sx: 0, sy: 0, handle: null, id: null };
    function mouse(type, target, x, y) {
      target.dispatchEvent(new MouseEvent(type, { bubbles: true, cancelable: true, clientX: x, clientY: y, button: 0, buttons: type === 'mouseup' ? 0 : 1, view: window }));
    }
    // GridStack 10.3.1 skips native buttons in its mouse-down handler. Forward only the
    // collapsed folder button to the stable existing App handle (same path as touch long-press).
    // Keep the real button for click/keyboard activation; ordinary Apps and widget controls are untouched.
    root.addEventListener('mousedown', function (e) {
      if (e.button !== 0 || !grid || !loaded[mode] || !folderCanEdit() || lp.touch) return;
      var tile = e.target.closest('button.af-tile[data-folder-id]');
      var id = tile && hitId(tile), f = id && folderFor(id);
      if (!f || f.anchor !== id || f.id !== tile.dataset.folderId) return;
      var handle = tile.closest('.dk-handle');
      if (handle) mouse('mousedown', handle, e.clientX, e.clientY);
    }, true);
    // ===== 誰接手指：全站只在這張表判斷（手機照 Android、電腦照 Windows 滑鼠），不要在別的檔案另加例外 =====
    // 由上往下比對，第一個符合的就是答案。own＝這區自己處理，桌面長按層不攔。
    //   resize：調整大小圓點（手機要先長按選取卡片才出現）→ gridstack
    //   input ：輸入框、正在修改的文字 → 瀏覽器原生
    //   todo  ：待辦項目 → 單擊＝修改、長按＝排序／跨區拖移（dashboard-todos 的 clcReorder）
    //   item  ：卡片其他任何地方（含標題、小橫條）、App → 長按 0.5 秒：不動放開＝選單，手指一動＝拖整張卡片
    //   blank ：桌面空白格 → 長按＝新增選單（放在按的那格）
    // 單擊（不長按）：標題＝改名（clcTodoTitleEdit）、待辦＝修改、App＝開，都由各自的 click 處理。
    // 電腦（滑鼠）：小橫條＝拖、邊角＝調大小、右鍵＝選單、待辦單擊＝修改、標題點兩下＝改名。
    var ZONES = (opts.zones || []).concat([
      ['resize', '.ui-resizable-handle'],
      ['input', 'input,textarea,select,[contenteditable="true"]'],
      ['todo', '.todo-row'],
      ['item', '.dk-item'],
    ]);
    function zoneOf(t) {
      for (var i = 0; i < ZONES.length; i++) if (t.closest && t.closest(ZONES[i][1])) return ZONES[i][0];
      return 'blank';
    }
    root.addEventListener('touchstart', function (e) {
      lp.touch = true; lp.at = Date.now();
      if (e.touches.length !== 1 || !canEdit()) return;
      var z = zoneOf(e.target);
      if (z === 'resize') { clearTimeout(lp.timer); lp.armed = false; lp.own = false; return; } // 交給 gridstack，不算長按
      if (z !== 'item' && z !== 'blank') return; // own：這區自己處理
      var t = e.touches[0], handle = e.target.closest('.dk-handle');
      var inItem = e.target.closest('.dk-item');
      if (handle) e.stopPropagation(); // gridstack 不直接接手觸控；長按後才交給它
      lp.sx = t.clientX; lp.sy = t.clientY; lp.own = !!handle; lp.handle = handle || (inItem && inItem.querySelector('.dk-handle')); lp.id = hitId(e.target); lp.armed = false; lp.drag = false;
      clearTimeout(lp.timer);
      lp.timer = setTimeout(function () {
        lp.armed = true; if (navigator.vibrate) navigator.vibrate(12);
        openMenu(lp.sx, lp.sy, lp.id, lp.id ? null : cellAt(lp.sx, lp.sy));
      }, opts.longPress || 500);
    }, { capture: true, passive: true });
    root.addEventListener('touchmove', function (e) {
      var t = e.touches[0]; if (!t) return;
      var moved = Math.abs(t.clientX - lp.sx) + Math.abs(t.clientY - lp.sy);
      if (!lp.armed) { if (moved > 10) clearTimeout(lp.timer); if (lp.own) e.stopPropagation(); return; }
      e.preventDefault(); e.stopPropagation();
      if (!lp.handle) return;
      if (!lp.drag && moved > 12) { // 像 Android：選單出來後手指移動超過一點點 → 選單收起、變成拖曳
        closeMenu();
        lp.drag = true; mouse('mousedown', lp.handle, lp.sx, lp.sy);
      }
      if (lp.drag) mouse('mousemove', document, t.clientX, t.clientY);
    }, { capture: true, passive: false });
    function touchEnd(e) {
      clearTimeout(lp.timer);
      if (lp.armed) {
        if (e.cancelable) e.preventDefault(); e.stopPropagation();
        if (lp.drag) { var t = e.changedTouches[0]; mouse('mouseup', document, t.clientX, t.clientY); }
      }
      lp.armed = false; lp.drag = false; lp.handle = null;
      setTimeout(function () { lp.touch = false; }, 600);
    }
    root.addEventListener('touchend', touchEnd, { capture: true, passive: false });
    root.addEventListener('touchcancel', touchEnd, { capture: true, passive: false });

    // ---------- 啟動 ----------
    var ready = loadGridstack().then(function () {
      grid = GridStack.init({
        column: cols(), cellHeight: 100, margin: marg(), float: true, animate: true,
        handle: '.dk-handle', resizable: { handles: 'ne,e,se,s,sw,w,nw' } // 不用上緣 n：它整條蓋在卡片頂端小橫條（拖曳把手）上，會拉不動
      }, root);
      root.style.setProperty('--dk-m', marg() + 'px');
      // 拖曳時最多只能放到「目前最下面一排」再往下 2 排；要更下面就再拖一次（手機、電腦都一樣）。新增的卡片不受限制。
      function setMaxRow(n) { grid.opts.maxRow = n; if (grid.engine) grid.engine.maxRow = n; }
      // 拖曳／調整大小開始：記下每一格原本的位置；拖曳另外算出「最多到哪一排」（不算正在拖的這張）
      var pre = null, limitY = null, folderTargets = [], intent = null, intentTimer = null, intentOffset = null, lastDragPoint = null, blockedMove = null, folderCancelled = false, mergeSource = null, livePreview = null;
      function clearLivePreview(){if(livePreview){livePreview.view.clear();livePreview=null;}}
      function clearFolderHover(){
        clearLivePreview();mergeSource=null;
        clearTimeout(intentTimer);intentTimer=null;
        folderTargets.forEach(function(t){t.el?.classList.remove('af-drop-target','af-merge-pending','af-merge-ready');});
        intent=null;intentOffset=null;lastDragPoint=null;blockedMove=null;
      }
      function updateFolderHover(e){
        if(!folderTargets.length||!intentOffset||!folderApi?.dragIntent||folderCancelled)return;
        if(Number.isFinite(e?.clientX)&&Number.isFinite(e?.clientY))lastDragPoint={x:e.clientX+intentOffset.x,y:e.clientY+intentOffset.y};
        if(!lastDragPoint)return;
        var targets=folderTargets.map(function(t){
          var r=t.el?.querySelector('.af-mini,[data-dk-app-icon]')?.getBoundingClientRect();
          return {id:t.id,folder:t.folder,rect:r};
        }).filter(function(t){return t.rect&&t.rect.width&&t.rect.height;});
        var previous=intent;
        intent=folderApi.dragIntent(intent,lastDragPoint,targets,Date.now());
        var candidate=intent.ready&&mergeSource&&folderCanEdit()?folderTargets.find(function(t){return t.id===intent.target;}):null;
        if(livePreview&&(!candidate||livePreview.id!==candidate.id||!livePreview.view.element.isConnected))clearLivePreview();
        if(candidate&&!livePreview){var view=folderUI.previewMerge(mergeSource.id,candidate.id,candidate.el,mergeSource.el);if(view)livePreview={id:candidate.id,view:view};}
        if(intent.ready&&!previous?.ready)navigator.vibrate?.(12);
        clearTimeout(intentTimer);intentTimer=null;
        if(intent.guard&&!intent.ready&&Number.isFinite(intent.since)){
          intentTimer=setTimeout(function(){updateFolderHover(null);},Math.max(1,intent.delay-(Date.now()-intent.since)+1));
        }
      }
      // Capture runs BEFORE GridStack's own document mousemove listener (also covers synthetic touch events).
      document.addEventListener('mousemove',function(e){if(folderTargets.length)updateFolderHover(e);},true);
      document.addEventListener('keydown',function(e){if(e.key==='Escape'&&folderTargets.length){folderCancelled=true;clearFolderHover();}},true);
      window.addEventListener('blur',function(){if(folderTargets.length){folderCancelled=true;clearFolderHover();}});
      // 注意：gridstack 的 dragstart／dragstop 等事件每種只能掛一個處理函式（後掛的會蓋掉前面的），所以全部寫在同一個裡
      grid.on('dragstart resizestart', function (e, el) {
        closeMenu(); // 開始移動或調整大小就收起選單
        var me = el && el.gridstackNode, b = 0; pre = new Map();
        clearFolderHover();folderTargets=[];folderCancelled=false;
        if(e.type==='dragstart'&&me&&folderCanEdit()&&items.get(me.id)?.type==='app'&&!folderFor(me.id)){
          mergeSource={id:me.id,el:el};
          var src=el.querySelector('[data-dk-app-icon]')?.getBoundingClientRect();
          if(src&&src.width&&Number.isFinite(e.clientX)&&Number.isFinite(e.clientY)){
            intentOffset={x:src.left+src.width/2-e.clientX,y:src.top+src.height/2-e.clientY};
            grid.engine.nodes.forEach(function(n){if(n===me||items.get(n.id)?.type!=='app')return;var icon=n.el.querySelector('.af-mini,[data-dk-app-icon]');if(!icon)return;folderTargets.push({id:n.id,el:n.el,folder:!!folderFor(n.id)});});
            updateFolderHover(e);
          }
        }
        grid.engine.nodes.forEach(function (n) { pre.set(n, { x: n.x, y: n.y, w: n.w, h: n.h }); if (n !== me) b = Math.max(b, n.y + n.h); });
        limitY = e.type === 'dragstart' && me ? Math.max(b + 2, me.y) : null; // 這張的上緣最多到其他東西最下面再往下 2 排
        dragNode = limitY != null ? me : null;
        if (limitY != null) setMaxRow(limitY + me.h);
      });
      // gridstack 的 maxRow 會跟著「目前最下面一排」一起變大（拖下去一排，限制就多一排），慢慢往下拖等於沒有限制；
      // 所以拖曳中每一步直接把位置夾在限制內，畫面上就拖不下去
      var dragNode = null, moveCheck = grid.engine.moveNodeCheck;
      grid.engine.moveNodeCheck = function (n, o) {
        if (n === dragNode && limitY != null && o && o.y > limitY) o = Object.assign({}, o, { y: limitY });
        if(n===dragNode&&folderTargets.length&&!folderCancelled){
          // GridStack calls this BEFORE it displaces occupied cells. Never depend on its post-move drag event.
          if(intent?.guard){blockedMove=o?{x:o.x,y:o.y}:null;return false;}
          blockedMove=null;
        }
        return moveCheck.call(this, n, o);
      };
      function overlaps(n, x, y) {
        return grid.engine.nodes.some(function (o) { return o !== n && x < o.x + o.w && x + n.w > o.x && y < o.y + o.h && y + n.h > o.y; });
      }
      if(folderApi)grid.on('drag',function(e){updateFolderHover(e);});
      grid.on('dragstop resizestop', function (e, el) {
        var me = el && el.gridstackNode;
        setMaxRow(0);
        if(e.type==='dragstop'&&folderTargets.length)updateFolderHover(e);
        var target=!folderCancelled&&intent?.ready?folderTargets.find(function(t){return t.id===intent.target;}):null, before=pre, sourceId=me&&me.id, oldTemp=Object.assign({},temp), deferred=blockedMove,cancelled=folderCancelled;
        clearFolderHover();folderTargets=[];folderCancelled=false;
        if(target&&sourceId&&folderCanEdit()){
          var targetId=target.id, generation=folderGeneration, dragMode=mode;
          var positions=new Map();before?.forEach(function(p,n){positions.set(n.id,p);});
          pre=null;limitY=null;dragNode=null;justDragged=Date.now();
          setTimeout(function(){
            if(generation!==folderGeneration||dragMode!==mode||!folderCanEdit()||!items.has(sourceId)||!items.has(targetId))return;
            // Cancel transient collision positions, restore the pre-drag desktop, then group.
            clearTimeout(saveT);saveT=null;grid.batchUpdate();grid.removeAll(false);
            order.filter(function(id){return !folderHidden(id);}).forEach(function(id){add(id,positions.get(id)||null);});
            grid.batchUpdate(false);temp=oldTemp;derived=false;
            var existing=folderFor(targetId);
            if(existing){folderUI.change({type:'add',folderId:existing.id,members:[sourceId]});}
            else {var fid='af-'+crypto.randomUUID();folderUI.change({type:'create',id:fid,source:sourceId,target:targetId});if(folderFor(targetId)?.id===fid)folderUI.open(fid,items.get(targetId)?.el?.querySelector('.af-tile'));}
          },0);
          return;
        }
        // A short hover is ordinary placement, not a folder. Apply a deferred collision only on release.
        if(!cancelled&&deferred&&me&&Number.isFinite(deferred.x)&&Number.isFinite(deferred.y))grid.update(me.el,{x:deferred.x,y:deferred.y});
        // 保險：拖曳中沒擋住的話，放手時拉回到限制內
        if (me && limitY != null && me.y > limitY && !overlaps(me, me.x, limitY)) grid.update(me.el, { y: limitY });
        dragNode = null;
        // 被擠開往下掉的格子：先往上找最近的空位補進去，沒有才留在下面（自己留的空格不動）
        if (pre && folderApi?.settlePushed) {
          var oldById = new Map(); pre.forEach(function(p,n){oldById.set(n.id,p);});
          folderApi.settlePushed(grid.engine.nodes,oldById,me,grid.getColumn(),function(n,pos){grid.update(n.el,pos);});
        } else if (pre) {
          var cols = grid.getColumn();
          grid.engine.nodes.filter(function (n) { var p = pre.get(n); return n !== me && p && n.y > p.y; })
            .sort(function (a, b) { return pre.get(a).y - pre.get(b).y; })
            .forEach(function (n) {
              var p = pre.get(n), best = null, bd = 1e9;
              for (var y = p.y; y >= 0; y--) for (var x = 0; x + n.w <= cols; x++) {
                var d = (p.y - y) * cols + Math.abs(x - p.x);
                if (d < bd && !overlaps(n, x, y)) { best = { x: x, y: y }; bd = d; }
              }
              if (best) grid.update(n.el, best);
            });
        }
        pre = null; limitY = null;
        justDragged = Date.now(); derived = false; if (el) delete temp[el.getAttribute('gs-id')]; queueSave(); flushSave(); // User edit: persist locally before a remote refresh or navigation
      });
      // GridStack also emits change during restore. Persist only explicit edits.
      relayout();
    }).catch(function (e) { console.warn('gridstack 載入失敗', e); opts.error && opts.error(e); });

    phoneMq.addEventListener('change', function () {
      // Flush the outgoing mode before changing it; otherwise relayout saves the old grid under the new mode.
      flushSave();
      if (grid && Object.keys(snapshot()).length) layouts[mode] = layouts[mode] || snapshot();
      mode = phoneMq.matches ? 'phone' : 'desktop'; relayout();
    });
    // 拉視窗：每一格當下就重算欄數（不等停手），拉的時候關動畫，App 不會先變形再彈回
    addEventListener('pagehide', flushSave); // 拖完馬上點 App 離開：把排隊中的存檔立刻送出
    var rF = 0, rT = 0;
    addEventListener('resize', function () {
      if (!grid || rF) return;
      rF = requestAnimationFrame(function () {
        rF = 0; grid.setAnimation(false); clearTimeout(rT);
        rT = setTimeout(function () { grid.setAnimation(true); }, 300);
        if (calcCols() !== curCols) relayout(); else sizeCells();
      });
    // 桌面本身寬度變了（側邊欄、載入時寬度還沒定、捲軸出現）也要重算欄數，不只視窗 resize
    if (window.ResizeObserver) { var roW = 0; new ResizeObserver(function (es) { var w = Math.round(es[0].contentRect.width); if (w && w !== roW) { var first = !roW; roW = w; if (!first) dispatchEvent(new Event('resize')); } }).observe(root); }
    });

    return {
      ready: ready,
      mode: function () { return mode; },
      // 放入或更新一格：type 'app'（固定 1×1）或 'card'（可調大小，最小 2×1）
      put: function (id, content, o) {
        o = o || {};
        var cur = items.get(id);
        if (cur) {
          if (cur.content !== content) { cur.content.replaceWith(content); cur.content = content; }
          cur.opt = o; if(folderFor(id))scheduleFolderSync(); return;
        }
        items.set(id, { type: o.type || 'app', content: content, opt: o, el: null }); order.push(id);
        if (grid && !folderHidden(id)) { var placed = placeAt, m = currentMap(); add(id, m.__order ? null : m[id]); if (placed && !placeAt) { derived = false; queueSave(); flushSave(); } }
        if(o.type==='app'||!o.type)scheduleFolderSync(); // 新加入（還沒有位置紀錄）的：放好就存，重新整理才不會跑位
      },
      drop: function (id) {
        var o = items.get(id); if (!o) return;
        if (grid && o.el && grid.engine.nodes.some(function(n){return n.el===o.el;})) grid.removeWidget(o.el, true); else o.el?.remove();
        items.delete(id); order = order.filter(function (x) { return x !== id; });
        if(o.type==='app')scheduleFolderSync();
        ['desktop', 'phone'].forEach(function (md) { // 刪掉的不再保留位置（每個欄數的那份都拿掉）
          var L = layouts[md]; if (!L) return;
          L = Object.assign({}, L); delete L[id];
          if (L.__byW) { var by = {}; Object.keys(L.__byW).forEach(function (k) { by[k] = Object.assign({}, L.__byW[k]); delete by[k][id]; }); L.__byW = by; }
          layouts[md] = L;
        });
      },
      has: function (id) { return items.has(id); },
      ids: function () { return order.slice(); },
      // 往上整理：把空出來的列往上補齊（排得太長時用），存成這台裝置模式（手機／電腦）的新排列
      compact: function () { if (!grid || !loaded[mode]) return; derived = false; grid.compact(); queueSave(); flushSave(); },
      // 雲端排列進來（另一台裝置改的）
      resetLayouts: function () {
        clearTimeout(saveT); saveT = null; placeAt = null; temp = {};
        layouts = {desktop:null, phone:null};
        loaded = {desktop:false, phone:false};
        relayout();
      },
      setLayout: function (m, map) {
        map = map && typeof map === 'object' ? map : null;
        var first = !loaded[m]; loaded[m] = true;
        if (!first && norm(layouts[m]) === norm(map)) return;
        if (m === mode && saveT) { clearTimeout(saveT); saveT = null; } // 雲端／本機排列進來：以它為準，取消重排時排隊中的自動存檔
        layouts[m] = map;
        if (m === mode || (mode === 'phone' && !layouts.phone)) relayout();
      },
      // 搜尋：每格自己提供可搜尋文字（put 的 o.searchText）
      search: function (q) {
        q = String(q || '').trim().toLowerCase(); var hits = [];
        root.classList.toggle('dk-searching', !!q);
        order.forEach(function (id) {
          var o = items.get(id), txt = o.opt.searchText ? o.opt.searchText() : (o.content.textContent || '');
          var ok = !q || String(txt).toLowerCase().indexOf(q) >= 0;
          var f=folderFor(id);if(q&&f&&String(f.name||'資料夾').toLowerCase().includes(q))ok=true;
          if (o.el && !f) o.el.classList.toggle('dk-dim', !ok);
          if (q && ok) hits.push(id);
        });
        folderIndex.forEach(function(f,id){if(f.anchor===id)items.get(id)?.el?.classList.toggle('dk-dim',!!q&&!f.members.some(function(m){return hits.includes(m);}));});
        return hits;
      },
      element: function (id) { var o = items.get(id); return o && o.el; },
      setFolders: setFolders,
      activateFolderApp: function(id){var f=folderFor(id);if(!f||!folderUI)return false;folderUI.open(f.id,items.get(f.anchor)?.el?.querySelector('.af-tile'));return true;},
      placeNext: function (cell) { placeAt = cell; },
      openMenu: openMenu, closeMenu: closeMenu, relayout: relayout
    };
  };
})();
