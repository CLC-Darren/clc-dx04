// The public worker caches code only. Personal snapshots require explicit device consent.
(() => {
  'use strict';
  const {project,equal,commit,slots,samePos} = DeskMerge;
  const shell = document.getElementById('offline-desktop');
  const dx = document.currentScript.dataset.site === 'dx' || !!window.dxOfflineConfig;
  const prefix = dx ? 'dx04:desk:v1:'+(window.CLCVault?.entry || 'dx')+':' : 'lf:desk:v1:';
  const day = 86400000;
  const fresh = at => at > 0 && at <= Date.now() && Date.now()-at < day;
  const read = key => { try {return JSON.parse(localStorage.getItem(key));} catch {return null;} };
  const write = (key,value) => localStorage.setItem(key,JSON.stringify(value));
  const el = (tag,text) => Object.assign(document.createElement(tag),{textContent:text || ''});
  const button = (name,onclick) => Object.assign(el('button',name),{type:'button',onclick});
  const dialog = document.createElement('dialog');
  dialog.id = 'desk-sync';
  const style = el('style',`
    #desk-sync{color:CanvasText;background:Canvas;border:1px solid #8886;border-radius:18px;
      margin:auto;width:min(94vw,38rem);max-height:88dvh;padding:1.2rem;overflow:auto;font:16px/1.6 system-ui}
    #desk-sync::backdrop{background:#001a2477}
    #desk-sync button,#desk-sync input,#desk-sync select{background:Canvas;color:CanvasText;border:1px solid #8888;
      border-radius:9px;margin:3px;padding:.4rem .65rem;font:inherit;max-width:95%}
    #desk-sync button{cursor:pointer;color:light-dark(#00685e,#77e2cc)}
    #desk-sync button:disabled{opacity:.55}
    #desk-sync article{border-top:1px solid #8885;padding:.65rem 0;overflow-wrap:anywhere}
    #desk-sync h2{font-size:1.25rem;font-weight:bold}
    #desk-sync small{display:block;opacity:.85}#desk-sync [role=status]{padding:.6rem 0}
    #desk-sync form{padding:.8rem 0}#desk-sync label{display:block}
  `);
  document.head.append(style);
  document.body.append(dialog);
  const close = button('關閉',()=>dialog.close());
  close.style.float = 'right';
  const status = el('p');
  status.setAttribute('role','status');
  const panel = el('div');
  dialog.append(close,el('h2','離線桌面'),status,panel);
  let active, editing, timer, retry, notice = '';
  const valid = s => s && s.allow && s === active && s.auth.currentUser?.uid === s.uid && fresh(s.at);
  const jobs = s => Object.keys(localStorage).filter(k => k.startsWith(s.key+':job:'))
    .map(k=>read(k)).filter(j=>j && ['card','todo','layout'].includes(j.kind) && typeof j.id==='string' && !j.id.includes('/'));
  const jobKey = (s,j) => s.key+':job:'+j.kind+':'+j.id;
  function cache(s) {
    const copy=read(s.key+':copy');
    return fresh(copy?.at) ? copy : null;
  }
  const enabled = s => localStorage.getItem(s.key+':enabled') === '1';
  function stop() {
    clearTimeout(timer); clearTimeout(retry);
    active?.off.forEach(f=>f());
    const trigger=document.getElementById('desk-sync-open');
    if (trigger && dx) trigger.hidden=true;
    active = null; editing = false; notice = '';
    dialog.close(); panel.replaceChildren(); status.textContent = '';
    if (shell && dx) { shell.hidden = true; document.getElementById('offline-apps').replaceChildren(); }
  }
  function clear(uid) {
    if (!uid) return;
    if (active?.uid === uid) stop();
    for (const k of Object.keys(localStorage)) if (k.startsWith(prefix+uid+':')) localStorage.removeItem(k);
  }
  function showApps(s) {
    if (!shell || !dx) return;
    const list = document.getElementById('offline-apps');
    list.replaceChildren();
    const saved = read(prefix+s.uid+':apps');
    if (!fresh(saved?.at)) {shell.hidden=true; return;}
    for (const app of saved.items) {
      const li = el('li');
      const link = el('a',app.name);
      try {
        const target = new URL(app.href,location.href);
        if (!app.href || !/^https?:$/.test(target.protocol) || target.username || target.password) continue;
        link.href = target.href; link.rel = 'noopener noreferrer';
      } catch {continue;}
      li.append(link); list.append(li);
    }
    shell.hidden = !list.childElementCount;
  }
  function saveApps(user,items,at) {
    if (!user?.emailVerified || !fresh(at) || !window.canViewAdmin || window.auth.currentUser !== user) return;
    const mode = matchMedia('(max-width:699px)').matches ? 'phone' : 'desktop';
    const positions = read('dx_layout_'+mode);
    const safe = [];
    for (const item of items) {
      try {
        if (!item.href || item.href === '#') continue;
        const u = new URL(item.href,location.href);
        if (!/^https?:$/.test(u.protocol) || u.username || u.password) continue;
        // No query strings, fragments, session links or wrapper URLs in the offline launcher.
        if (u.search || u.hash) continue;
        const pos = positions?.[item.id];
        safe.push({id:item.id,name:String(item.name).slice(0,100),href:u.href,order:pos ? pos.y*100+pos.x : 100000+safe.length});
      } catch {}
    }
    write(prefix+user.uid+':apps',{at,items:safe.sort((a,b)=>a.order-b.order)});
  }
  function refresh(s) {
    if (!valid(s) || !s.cards || !s.todos || !enabled(s)) return;
    try {write(s.key+':copy',{at:Date.now(),cards:s.cards,todos:s.todos,layouts:s.layouts});}
    catch {notice='儲存空間不足，無法更新離線副本。';}
    render();
  }
  function watch(s) {
    if (!valid(s) || !enabled(s) || s.off.length || !navigator.onLine) return;
    s.cards=s.todos=null; s.layouts={};
    const fail = e => {
      if (!valid(s)) return;
      if (e.code==='permission-denied') {clear(s.uid); alert('帳號已無法讀取桌面，已清除這台裝置的離線副本。');return;}
      s.off.splice(0).forEach(f=>f()); notice='無法更新，已保留本機變更。'; render();
    };
    const listen = (ref,apply) => s.off.push(ref.onSnapshot({includeMetadataChanges:true},snap=>{
      if (!valid(s) || snap.metadata.fromCache || snap.metadata.hasPendingWrites) return;
      apply(snap); refresh(s);
    },fail));
    for (const mode of ['desktop','phone']) listen(s.layout(mode),snap=>{
      const layout=snap.data()?.layout;
      const widths=Object.keys(layout?.__byW || {}).filter(k=>/^\d+$/.test(k));
      s.layouts[mode]=Object.fromEntries((widths.length?widths:['']).map(k=>[k,slots(k?layout.__byW[k]:layout)]));
    });
    listen(s.home,snap=>{
      s.cards=(snap.data()?.cards || []).filter(c=>!c.hidden && ['todo','clock'].includes(c.type))
        .map(c=>({id:c.id,type:c.type,value:project({title:c.title})}));
    });
    listen(s.todosRef,snap=>{s.todos=snap.docs.map(d=>({id:d.id,value:project(d.data())}));});
  }
  function setValue(s,job,value) {
    if (!valid(s) || !enabled(s) || s.busy) return;
    const key = jobKey(s,job);
    if ((read(key)?.rev || null) !== (job.rev || null)) {
      alert('另一分頁已更新這一筆，請重新確認。'); editing=false; render(); return;
    }
    try {
      if (job.kind==='layout' ? Object.keys(value).every(id=>samePos(value[id],job.base[id])) : equal(job.base,value)) localStorage.removeItem(key);
      else write(key,{kind:job.kind,id:job.id,type:job.type,width:job.width,base:job.base,local:value,rev:crypto.randomUUID()});
    } catch {alert('無法儲存，請檢查裝置空間。');return;}
    editing=false; notice=''; render(); flush(s);
  }
  function patchCopy(s,j,value) {
    const copy = cache(s);
    if (!copy) return;
    if (j.kind==='layout') {
      if (copy.layouts?.[j.id]) copy.layouts[j.id][j.width]=value;
      write(s.key+':copy',copy); return;
    }
    const key = j.kind==='card'?'cards':'todos';
    copy[key]=copy[key].filter(x=>x.id!==j.id);
    if (value) copy[key].push({id:j.id,type:j.type,value});
    write(s.key+':copy',copy);
  }
  async function flush(s) {
    if (!valid(s) || !enabled(s) || !navigator.onLine || s.busy || editing) return;
    const pending = jobs(s).filter(j=>!j.conflict);
    if (!pending.length) return;
    s.busy=true; render();
    try {
      await s.auth.currentUser.getIdToken(true);
      if (!valid(s)) return;
      if (!dx && s.owner !== 'darren') {
        const role = (await s.db.collection('admin_users').doc(s.auth.currentUser.email.toLowerCase()).get({source:'server'})).data();
        if (!valid(s)) return;
        if (!role || role.active===false || !['user','admin','viewer'].includes(role.role) ||
            role.forceLogoutAt?.toMillis() > Number(localStorage.getItem('linfamily_login_at') || 0)) {
          clear(s.uid); return;
        }
      }
      let failed=false;
      for (const job of pending) {
        const key = jobKey(s,job);
        const guard = () => valid(s) && enabled(s) && read(key)?.rev === job.rev;
        if (!guard()) continue;
        let result;
        try {
          result = await commit(s.db,{home:s.home,todos:s.todosRef,layout:s.layout},job,
            ()=>firebase.firestore.FieldValue.serverTimestamp(),guard);
        } catch (err) {
          if (!valid(s) || !navigator.onLine || err.code==='permission-denied') throw err;
          failed=true;
          continue;
        }
        if (!guard()) continue;
        if (result.conflict) write(key,{...job,conflict:true,remote:result.remote,rev:crypto.randomUUID()});
        else {patchCopy(s,job,result.value);localStorage.removeItem(key);}
      }
      if (failed) throw Error('some changes still pending');
      notice=''; s.backoff=0;
    } catch (err) {
      if (!valid(s)) return;
      notice='同步暫停，變更仍在本機。請確認網路及帳號權限。';
      s.backoff=Math.min(60000,(s.backoff || 1500)*2);
    } finally {
      s.busy=false;
      if (valid(s)) {
        render(); clearTimeout(retry);
        if (jobs(s).some(j=>!j.conflict)) retry=setTimeout(()=>flush(s),s.backoff || 250);
      }
    }
  }
  function editor(s,j) {
    editing=true;
    const form=el('form'), v=j.local, card=j.kind==='card';
    const field=(label,type,value,max)=>{
      const line=el('label',label);
      const input=Object.assign(el('input'),{type,value});
      if (max) input.maxLength=max;
      line.append(input); form.append(line); return input;
    };
    const title=field(card?'卡片名稱':'待辦事項','text',v.title,card?30:200);
    title.required=!card;
    let due,time,tag,done;
    if (!card) {
      due=field('日期','date',v.due);
      time=field('時間','time',v.time);
      tag=field('標籤','text',v.tag,20);
      done=field('已完成','checkbox',''); done.checked=v.done;
    }
    form.append(Object.assign(el('button','儲存'),{type:'submit'}),button('取消',()=>{editing=false;render();flush(s);}));
    form.onsubmit=e=>{
      e.preventDefault();
      if (!card && !title.value.trim()) return title.focus();
      setValue(s,j,project(card?{title:title.value.trim()}:
        {title:title.value.trim(),due:due.value,time:time.value,tag:tag.value.trim(),done:done.checked}));
    };
    panel.replaceChildren(form);title.focus();
  }
  function describe(v) {
    return !v?'已刪除':[v.title || '預設名稱',v.due,v.time,v.tag,v.done?'已完成':''].filter(Boolean).join(' · ');
  }
  function layoutControls(s,copy,queue) {
    const apps=dx?read(prefix+s.uid+':apps')?.items:window.CLCLFOfflineDesk?.read(localStorage,s.uid)?.items;
    const names=new Map((apps || []).map(a=>[a.id,a.name]));
    for (const mode of ['desktop','phone']) {
      const job=queue.find(j=>j.kind==='layout' && j.id===mode);
      const label=mode==='phone'?'手機':'電腦';
      if (job) {
        const msg=job.conflict?'雲端位置已變動，請採用最新排列後再交換。':'排列待同步';
        panel.append(el('small',label+' · '+msg),button(job.conflict?'採用最新排列':'取消排列變更',()=>{
          if (read(jobKey(s,job))?.rev!==job.rev) return render();
          if (job.conflict) patchCopy(s,job,job.remote);
          localStorage.removeItem(jobKey(s,job));render();
        }));
        if (job.conflict) continue;
      }
      for (const [width,base] of Object.entries(copy.layouts?.[mode] || {})) {
        if (job && job.width!==width) continue;
        const positions=job?.local || base;
        const ids=Object.keys(positions).filter(id=>names.has(id)).sort((a,b)=>
          positions[a][1]-positions[b][1] || positions[a][0]-positions[b][0]);
        if (ids.length<2) continue;
        const group=el('details');
        group.append(el('summary',label+(width?' · '+width+' 欄':'')+' · 交換 App 位置'));
        const choices=['第一個 App','第二個 App'].map((name,i)=>{
          const select=el('select');
          select.setAttribute('aria-label',name);
          for (const id of ids) select.add(new Option(names.get(id),id));
          select.selectedIndex=i;group.append(select);return select;
        });
        group.append(button('交換位置',()=>{
          const [a,b]=choices.map(c=>c.value);
          if (a===b) return;
          setValue(s,job || {kind:'layout',id:mode,width,base},{...positions,[a]:positions[b],[b]:positions[a]});
        }));
        panel.append(group);
      }
    }
  }
  function render() {
    const s=active;
    if (!valid(s)) return;
    const queue=jobs(s), conflicts=queue.filter(j=>j.conflict).length;
    const trigger=document.getElementById('desk-sync-open');
    if (trigger) trigger.textContent='離線桌面'+(queue.length?'（'+queue.length+' 筆待處理）':'');
    if (!dialog.open || editing) return;
    panel.replaceChildren();
    if (!enabled(s)) {
      status.textContent='僅在信任的裝置啟用。卡片名稱與待辦會存放在此瀏覽器，授權有效 24 小時。登出會清除副本和未同步變更。';
      panel.append(button('在這台裝置啟用',()=>{
        try {write(s.key+':enabled',1);watch(s);render();} catch {status.textContent='瀏覽器無法儲存資料。';}
      }));
      return;
    }
    const copy=cache(s);
    status.textContent=[navigator.onLine?'連線中':'離線',s.busy?'正在同步':queue.length?'待同步 '+queue.length+' 筆':'沒有待同步變更',
      conflicts?'衝突 '+conflicts+' 筆':'',notice].filter(Boolean).join(' · ');
    if (!copy) panel.append(el('p','請保持連線，等候伺服器確認第一份副本。'));
    else {
      panel.append(el('small','副本更新於 '+new Date(copy.at).toLocaleString('zh-TW')));
      const rows=new Map();
      for (const kind of ['card','todo']) for (const item of copy[kind+'s']) {
        rows.set(kind+item.id,{...item,kind,base:item.value,local:item.value});
      }
      layoutControls(s,copy,queue);
      for (const j of queue.filter(j=>j.kind!=='layout')) rows.set(j.kind+j.id,j);
      const areas=[...rows.values()].filter(j=>j.kind==='card' && j.type==='todo' && j.local);
      const add=area=>{
        const id=(area==='todo'?'':'~'+area+'~')+crypto.randomUUID();
        editor(s,{kind:'todo',id,base:null,local:project({})});
      };
      if (!areas.length) panel.append(el('small','請先在線上桌面新增待辦卡片。'));
      for (const area of areas) panel.append(button('＋ '+(area.local.title || '待辦事項'),()=>add(area.id)));
      for (const j of [...rows.values()].sort((a,b)=>Number(!!b.conflict)-Number(!!a.conflict))) {
        const row=el('article');
        const area=areas.find(a=>j.id.startsWith('~'+a.id+'~') || (a.id==='todo' && !j.id.startsWith('~')));
        row.append(el('small',(j.kind==='card'?'桌面卡片':area?.local.title || '待辦事項')+(j.rev?' · 待同步':'')));
        row.append(el('div',describe(j.local)));
        if (j.conflict) {
          row.append(el('p','雲端已變更 · '+describe(j.remote)));
          row.append(button('採用雲端',()=>{
            if (read(jobKey(s,j))?.rev!==j.rev) return render();
            patchCopy(s,j,j.remote);localStorage.removeItem(jobKey(s,j));render();
          }));
          if (j.remote || j.kind!=='card') row.append(button('保留我的修改',()=>{
            const mine=j.local && j.remote && j.base ? {...j.remote} : j.local;
            if (mine && j.base && j.remote) for (const k of Object.keys(j.local)) {
              if (j.local[k]!==j.base[k]) mine[k]=j.local[k];
            }
            setValue(s,{...j,base:j.remote},mine);
          }));
        } else if (j.local) {
          row.append(button('編輯',()=>editor(s,j)));
          if (j.kind==='todo') row.append(button(j.local.done?'重新開啟':'完成',()=>setValue(s,j,{...j.local,done:!j.local.done})),
            button('刪除',()=>{if(confirm('確定刪除此待辦？'))setValue(s,j,null);}));
        } else row.append(button('復原刪除',()=>setValue(s,j,j.base)));
        panel.append(row);
      }
    }
    panel.append(button('重新同步',()=>{watch(s);flush(s);}),button('清除此裝置副本',()=>{
      if (!confirm('清除卡片及待辦副本？尚未上傳的變更也會移除。')) return;
      if (s.busy) return alert('同步中，請稍後再試。');
      s.off.splice(0).forEach(f=>f());
      for (const key of Object.keys(localStorage)) if(key.startsWith(s.key+':')) localStorage.removeItem(key);
      s.cards=s.todos=null;s.layouts={}; render();
    }));
    if (s.busy) panel.querySelectorAll('button').forEach(b=>b.disabled=true);
  }
  function open() {
    if (!valid(active)) return alert('請先連線登入並確認桌面權限。');
    editing=false;dialog.showModal();render();
  }
  function expire(s) {
    clearTimeout(timer);
    timer=setTimeout(()=>{
      if (active!==s) return;
      stop();
      if (shell) location.reload();
    },Math.max(0,s.at+day-Date.now()));
  }
  function start(auth,db,user,owner,at,allow=true) {
    if (!user?.emailVerified || user.uid!==auth.currentUser?.uid || !fresh(at)) return;
    const key=prefix+user.uid+':'+owner;
    if (active?.key===key && active.allow===allow && fresh(active.at)) {
      if (active.at===at || active.at>at) return;
      active.at=at;
      if (!shell) write(prefix+user.uid+':session',{owner,at,allow});
      expire(active);
      return;
    }
    stop();
    const parent=dx?null:db.collection('users').doc(owner);
    const s=active={auth,db,uid:user.uid,key,owner,at,allow,off:[],layouts:{},
      layout:id=>(dx?db.collection('dx04_desktop'):parent.collection('desktop')).doc(id),
      home:(dx?db.collection('dx04_desktop'):parent.collection('desktop')).doc('home'),
      todosRef:dx?db.collection('dx04_todos'):parent.collection('todos')};
    if (!shell) write(prefix+user.uid+':session',{owner,at,allow});
    showApps(s);
    expire(s);
    const trigger=document.getElementById('desk-sync-open');
    if (trigger) trigger.hidden=!allow;
    if (!allow) return;
    watch(s);flush(s);render();
    if (shell && enabled(s) && (cache(s) || jobs(s).length)) open();
  }
  window.DeskSync={start,clear,stop,open,saveApps};
  dialog.onclose=()=>{editing=false;flush(active);};
  addEventListener('online',()=>{watch(active);flush(active);render();});
  addEventListener('offline',render);
  addEventListener('pageshow',()=>{
    if (active && !fresh(active.at)) stop();
    else {watch(active);flush(active);}
  });
  addEventListener('storage',e=>{
    const s=active;
    if (!s) return;
    if (!e.key || (e.key===prefix+s.uid+':session' && !e.newValue)) return stop();
    if (e.key===s.key+':enabled' && !e.newValue) {
      s.off.splice(0).forEach(f=>f());s.cards=s.todos=null;s.layouts={};editing=false;
    }
    if (e.key.startsWith(s.key+':')) render();
  });
  addEventListener('clc-entry-logout',()=>clear(active?.uid));
  if (shell) {
    if (dx && !firebase.apps.length) firebase.initializeApp(window.dxOfflineConfig);
    const trigger=button('離線桌面',open);
    trigger.id='desk-sync-open';trigger.hidden=true;shell.before(trigger);
    if (dx && window.CLCVault) firebase.auth().setPersistence(firebase.auth.Auth.Persistence.SESSION).catch(()=>{});
    firebase.auth().onAuthStateChanged(user=>{
      stop();trigger.hidden=true;
      if (!user?.emailVerified || (dx && window.CLCVault && (CLCVault.dxLocked?.() || CLCVault.stale?.()))) return;
      const session=read(prefix+user.uid+':session');
      if (session && fresh(session.at)) start(firebase.auth(),firebase.firestore(),user,session.owner,session.at,session.allow);
    });
  }
})();
