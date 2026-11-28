// CLC DX04 全站設定：畫面用 LF 共用後台（shared/admin/admin.v1.js），這裡只寫設定與資料讀寫。
// 只有 Superuser（header.js 的 ADMIN_WHITELIST）可以看、可以改。
(function () {
  'use strict';
  const SUPERUSERS = (window.ADMIN_WHITELIST || []).map(x => String(x).trim().toLowerCase());
  const db = window.db, now = () => firebase.firestore.FieldValue.serverTimestamp();
  const users = () => db.collection('admin_users'), names = () => db.collection('admin_user_names');
  const secRef = () => db.collection('dx04_settings').doc('security');
  if (location.hash === '#security') history.replaceState(null, '', '#sleep');
  const SLEEP = [0, 5, 10, 15, 30, 60].map(v => ({ value: v, label: v ? v + ' 分鐘' : '關閉' }));
  const LOGOUT = [[0, '關閉'], [30, '30 分鐘'], [60, '1 小時'], [240, '4 小時'], [480, '8 小時'], [1440, '1 天']].map(([value, label]) => ({ value, label }));
  let sec = {};

  const ui = LFAdmin.mount(document.getElementById('dxAdmin'), {
    brand: 'DX', title: '全站設定', backHref: 'index.html', underHeader: true, themeToggle: false,
    categories: [
      {
        id: 'users', icon: '👤', title: '權限管理', type: 'users',
        desc: '新增 DX04 授權管理員。新增者需使用相同 Google Email 登入；這裡不會建立密碼或寄送邀請信。',
        superusers: SUPERUSERS,
        roles: [{ value: 'admin', label: '管理員（可編輯）', short: 'Admin' }, { value: 'viewer', label: '檢視者（唯讀）', short: 'Viewer' }],
        async load() {
          const [u, n] = await Promise.all([users().get(), names().get().catch(() => null)]);
          const nm = new Map(n ? n.docs.map(d => [d.id, d.data().name]) : []);
          const list = u.docs.map(d => Object.assign({ email: d.id.trim().toLowerCase() }, d.data(), { name: nm.get(d.id) || '' }));
          list.forEach(x => { if (x.role !== 'viewer') x.role = 'admin'; });
          SUPERUSERS.forEach(e => { if (!list.some(x => x.email === e)) list.push({ email: e, name: nm.get(e) || '' }); });
          return list;
        },
        async add(d) {
          const ref = users().doc(d.email);
          if ((await ref.get()).exists) throw new Error('這個帳號已在名單中');
          const batch = db.batch();
          batch.set(ref, { role: d.role, active: d.active, updatedAt: now() });
          if (d.name) batch.set(names().doc(d.email), { name: d.name });
          await batch.commit();
        },
        async update(email, p) {
          if ('name' in p) await names().doc(email).set({ name: p.name });
          const rest = Object.assign({}, p); delete rest.name;
          if (Object.keys(rest).length && !SUPERUSERS.includes(email)) await users().doc(email).update(Object.assign(rest, { updatedAt: now() }));
        },
        async remove(email) { const b = db.batch(); b.delete(users().doc(email)); b.delete(names().doc(email)); await b.commit(); },
        forceLogout: email => users().doc(email).update({ forceLogoutAt: now(), updatedAt: now() })
      },
      {
        id: 'sleep', icon: '🔒', title: '休眠與登出', type: 'form',
        desc: '套用所有使用者，以「最後一次操作」起算（App 關著的時間也算）。從 DX 進來時套用，包含從 DX 點進去的 YA、SR；從 LinFamily 進來時照 LF 的設定；YA、SR 用自己的連結開不受管制。休眠回 DX 的歡迎動畫，登出回 DX。',
        sections: [
          { title: '💻 電腦', fields: [
            { key: 'sleepMin', label: '休眠', hint: '多久沒操作就回到動態首頁', type: 'select', options: SLEEP, def: 0 },
            { key: 'logoutMin', label: '自動登出', hint: '多久沒操作就全站登出', type: 'select', options: LOGOUT, def: 0 }] },
          { title: '📱 手機／平板', fields: [
            { key: 'mSleepMin', label: '休眠', hint: '多久沒操作就回到動態首頁', type: 'select', options: SLEEP, def: 0 },
            { key: 'mLogoutMin', label: '自動登出', hint: '選「關閉」就是永不登出', type: 'select', options: LOGOUT, def: 0 }] }
        ],
        async load() {
          const d = (await secRef().get()).data() || {};
          sec = Object.assign({}, d, { mSleepMin: d.mSleepMin ?? d.sleepMin ?? 0, mLogoutMin: d.mLogoutMin ?? d.logoutMin ?? 0 });
          return sec;
        },
        async save(p) {
          await secRef().set(Object.assign({}, p, { updatedAt: now() }), { merge: true });
          Object.assign(sec, p);
          try {
            localStorage.setItem('clc_security_dx', JSON.stringify({ sleepMin: sec.sleepMin || 0, logoutMin: sec.logoutMin || 0 }));
            localStorage.setItem('clc_security_dx_m', JSON.stringify({ sleepMin: sec.mSleepMin || 0, logoutMin: sec.mLogoutMin || 0 }));
          } catch (_) {}
        }
      }
    ]
  });

  if (!window.auth) return ui.setAccess(false, '登入服務尚未載入，請重新整理。');
  window.auth.onAuthStateChanged(u => {
    const ok = !!(u && u.email && SUPERUSERS.includes(u.email.toLowerCase()));
    ui.setAccess(ok, ok ? '' : (u ? '只有 Superuser 可以使用全站設定。' : '請先從右上角用 Superuser 帳號登入。'));
  });
})();
