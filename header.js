// 全站字型：英文 Arial、中文微軟正黑體。粗體一律用 Arial Bold（Windows 會把 800／900 字重換成很粗的 Arial Black）。
(function () {
  if (document.getElementById('clcFontFace')) return;
  const css = '@font-face{font-family:"CLC Arial";src:local("Arial"),local("ArialMT");font-weight:100 549;font-style:normal}@font-face{font-family:"CLC Arial";src:local("Arial Bold"),local("Arial-BoldMT");font-weight:550 1000;font-style:normal}';
  window.CLC_FONT_FACE_CSS = css;
  const st = document.createElement('style'); st.id = 'clcFontFace'; st.textContent = css;
  (document.head || document.documentElement).appendChild(st);
})();
/**
 * CLC DX04 總控台 - 共用 Header (header.js)
 * 外觀與 YA 相同（Logo、深淺模式、尺寸與斷點）。
 * 登入與權限（Superuser／Admin／Viewer）沿用 YA：Superuser 為 ADMIN_WHITELIST，其餘存於 Firestore admin_users/{email}。
 */

// 名單由 Identity Engine 產生（shared/identity/；正本 DX04L/shared-engines auth/identity/people.json），不要手改。
window.ADMIN_WHITELIST = /*@identity superusers:dx*/['darren710404@gmail.com', 'darren.lin@twclc.org', 'henrylin710404@gmail.com']/*@end*/;

// ---------- 以未登入使用者身份檢視（DX04、YA、SR 共用同一個記號，同一個分頁內切站仍維持） ----------
// 只改畫面：登入狀態保留，但各頁一律當作未登入顯示；點右上角 🔐 或畫面下方的提示即可結束。
window.clcGuestView = (function () { try { return sessionStorage.getItem('clcGuestView') === '1'; } catch (_) { return false; } })();
window.clcEnterGuestView = function () {
  try { sessionStorage.setItem('clcGuestView', '1'); } catch (_) { alert('此瀏覽器無法切換檢視模式。'); return; }
  window.location.reload();
};
window.clcExitGuestView = function () {
  try { sessionStorage.removeItem('clcGuestView'); } catch (_) {}
  window.location.reload();
};
if (window.clcGuestView) {
  document.addEventListener('DOMContentLoaded', function () {
    if (document.getElementById('clcGuestViewBar')) return;
    const bar = document.createElement('button');
    bar.type = 'button';
    bar.id = 'clcGuestViewBar';
    bar.textContent = '👀 以未登入身份檢視中 · 點此結束';
    bar.style.cssText = 'position:fixed;left:50%;bottom:calc(16px + env(safe-area-inset-bottom,0px));transform:translateX(-50%);z-index:2147483000;padding:10px 18px;border:0;border-radius:9999px;background:#007E8A;color:#fff;font:700 13.5px/1.2 Arial,sans-serif;box-shadow:0 10px 30px rgba(0,0,0,.35);cursor:pointer;white-space:nowrap;';
    bar.addEventListener('click', window.clcExitGuestView);
    document.body.appendChild(bar);
  });
}

// 站台切換（僅 Superuser）：Logo 單擊回首頁，雙擊開啟其他站台選單。
// 三站（DX04、YA、SR）使用同一份 CLC_SITES，只有 CLC_SITE_KEY 不同；新增站台時三站都要加同一筆。
// 連結一律指向 DX04 底下的網址（同一個網域），在同一個視窗內切換。
window.CLC_SITE_KEY = 'dx04';
window.CLC_SITES = [
  { key: 'dx04', label: 'CLC DX04', url: 'https://clc-dx04.pages.dev/' },
  { key: 'ya', label: 'CLC YA', url: 'https://clc-dx04.pages.dev/ya/' },
  { key: 'sr', label: 'CLC SR', url: 'https://clc-dx04.pages.dev/sr/' }
];
// LF 網域掛載（linfamily.pages.dev/dx/）：留在同一個 LF 入口，不跳到 DX 網域（shared/auth/vault.v1.js 的 CLCPath）
if (window.CLCPath && window.CLCPath.mount) window.CLC_SITES.forEach(s => { s.url = s.url.replace('https://clc-dx04.pages.dev', window.CLCPath.mount); });

// 將文字放進 innerHTML 前先跳脫。
window.clcEscapeHtml = function(value) {
  return String(value ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
};

window.firebaseConfig = {
  apiKey: "AIzaSyDbLv-XgOD7Q3J_wl81eXOuK9rqNAdzxM8",
  authDomain: "clc-dx04.firebaseapp.com",
  projectId: "clc-dx04",
  storageBucket: "clc-dx04.firebasestorage.app",
  messagingSenderId: "333844280279",
  appId: "1:333844280279:web:84e6f122ae00bf010dd192",
  measurementId: "G-W0HTMJCYXN"
};

// 初始化 Firebase（保證只初始化一次）
if (!firebase.apps.length) {
  firebase.initializeApp(window.firebaseConfig);
}
window.auth = firebase.auth();
window.db = firebase.firestore();
// 有登入保管箱（shared/auth/vault.v1.js，入口＝App 沙盒）時存在分頁裡，由保管箱跟著入口保存；否則照舊
window.auth.setPersistence(firebase.auth.Auth.Persistence[window.CLCVault ? 'SESSION' : 'LOCAL']);

window.isAdmin = false;
window.currentAdminEmail = "";
window.currentAdminRole = "";
window.isSuperuser = false;
window.clcSiteRoleState = 'pending';
window.clcAuthState = 'pending';
window.isViewer = false;
window.canViewAdmin = false;

function renderHeaderComponent() {
  // 視窗標題列（安裝成 App 時）顏色＝Header 底色：標籤貼齊上緣、不再和同色（青色）的標題列連成一塊。DX、YA、SR、Hymn 一致（2026-12-07）。
  (function () { var m = document.querySelector('meta[name="theme-color"]'); if (!m) { m = document.createElement('meta'); m.name = 'theme-color'; document.head.appendChild(m); } m.content = '#090A0F'; })();
  const headerContainer = document.getElementById('clc-header');
  if (!headerContainer) return;

  if (!document.getElementById('clc-header-fixed-style')) {
    const style = document.createElement('style');
    style.id = 'clc-header-fixed-style';
    style.textContent = `
      html.dark #clc-header .clc-ic-moon, html:not(.dark) #clc-header .clc-ic-sun { display: none; } /* 深色時顯示「☀️ 切換淺色」，淺色時顯示「🌙 切換深色」 */
      #clc-header { box-sizing: border-box !important; border-bottom-width: 1px !important; }
      #clc-header > div { width: 100% !important; height: 46px !important; min-height: 46px !important; padding: 0 14px !important; box-sizing: border-box !important; display: flex !important; align-items: center !important; justify-content: space-between !important; }
      #clc-header .logo-badge { font-size: 13.5px; height: 34px; line-height: 34px; box-sizing: border-box; padding: 0 12px; border-radius: 9px; font-weight: 800; background: #007E8A; color: white; display: inline-flex; align-items: center; text-decoration: none; letter-spacing: .05em; }
      /* Logo＝從上緣垂下來的標籤（2026-11-30，和 shared/header 同步） */
      #clc-header #clcLogoWrap { align-self: flex-start !important; }
      #clc-header .logo-badge { height: 36px !important; line-height: 36px !important; border-radius: 0 0 10px 10px !important; padding: 0 14px !important; letter-spacing: .08em; }
      #clc-header .header-btn { width: 34px; min-width: 34px; height: 34px; border-radius: 9px; font-size: 15px; padding: 0; display: inline-flex; align-items: center; justify-content: center; cursor: pointer; }
      #clc-header #clcLogoLink { touch-action: manipulation; -webkit-tap-highlight-color: transparent; user-select: none; -webkit-user-select: none; -webkit-touch-callout: none; }
      #clc-header #siteSwitcher { top: 100%; width: 180px; margin-top: 7.5px; padding: 6px 0; border-radius: 11.25px; z-index: 100; }
      #clc-header #siteSwitcher a { display: block; padding: 9px 15px; font-size: 13.5px; font-weight: 700; }
      #clc-header #clcLoginPrompt { top: 100%; width: 210px; margin-top: 7.5px; padding: 12px 14px; border-radius: 11.25px; z-index: 100; font-size: 12.5px; line-height: 1.5; }
      #clc-header #clcLoginPrompt button { margin-top: 9px; width: 100%; height: 34px; border-radius: 9px; background: #007E8A; color: #fff; font-size: 13.5px; font-weight: 700; }
      #clc-header #installAppBtn { height: 34px; box-sizing: border-box; font-size: 12px; padding: 0 10px; border-radius: 9px; }
      #clc-header #adminActiveDot { width: 7px; height: 7px; top: 6px; right: 6px; }
      /* 下拉選單使用與 YA 相同的固定像素尺寸，避免各頁 html font-size 不同造成放大縮小。 */
      #clc-header #adminDropdown { margin-top: 7.5px; padding-block: 7.5px; }
      #clc-header #adminDropdown, .widget-context-menu {
        width: 210px; border-radius: 11.25px; border: 1px solid #e2e8f0;
        background: #fff; color: #334155; box-shadow: 0 25px 50px -12px #0004;
      }
      html.dark #clc-header #adminDropdown, html.dark .widget-context-menu {
        background: #161924; color: #e2e8f0; border-color: #ffffff1a;
      }
      #clc-header #adminDropdown > a,
      #clc-header #adminDropdown > button,
      .widget-context-menu > button { padding: 9.375px 15px; font-size: 13.125px; line-height: 18.75px; }
      #clc-header #adminDropdown #adminEmailDisplay { padding: 7.5px 15px; font-size: 11.25px; line-height: 15px; }
      #clc-header #adminDropdown > div:not(#adminEmailDisplay) { margin-top: 5.625px; margin-bottom: 5.625px; }
      @media (min-width: 640px) {
        #clc-header > div { height: 48px !important; min-height: 48px !important; padding: 0 20px !important; }
        #clc-header .logo-badge { font-size: 14px; height: 38px !important; line-height: 38px !important; padding: 0 16px !important; border-radius: 0 0 11px 11px !important; }
        #clc-header .header-btn { width: 36px; min-width: 36px; height: 36px; border-radius: 10px; font-size: 16px; }
        #clc-header #installAppBtn { height: 36px; font-size: 13px; padding: 0 12px; border-radius: 10px; }
        #clc-header #adminDropdown > a,
        #clc-header #adminDropdown > button,
        .widget-context-menu > button { font-size: 15px; }
      }
      /* 四站共用左右邊距（02 準則 §4-3）：手機 16、≥640 起 24，大螢幕不再加大。header 與各頁內容（.clc-pad）都用它，logo、皇冠才會和內容切齊。 */
      :root { --clc-pad: 16px; }
      @media (min-width: 640px) { :root { --clc-pad: 24px; } }
      #clc-header > div { padding-left: var(--clc-pad) !important; padding-right: var(--clc-pad) !important; }
      .clc-pad { padding-left: var(--clc-pad) !important; padding-right: var(--clc-pad) !important; }
    `;
    document.head.appendChild(style);
  }

  // 只有首頁顯示「📲 安裝」（與 YA 相同）。
  const homePath = window.location.pathname.replace(/\/+$/, '').replace(/\.html$/, '');
  const isHome = homePath === '' || homePath === '/index';
  // Header 固定深色：在容器加上 dark class，不隨深淺模式切換。
  headerContainer.className = "dark border-b border-white/10 backdrop-blur-xl bg-[#090A0F] text-slate-100 sticky top-0 z-50";
  headerContainer.style.colorScheme = "dark";
  headerContainer.style.backgroundColor = "#090A0F"; // 實心黑，淺色模式下不透出底色
  headerContainer.innerHTML = `
    <div>
      <div id="clcLogoWrap" class="relative">
        <a id="clcLogoLink" href="index.html" onclick="handleLogoClick(event)" class="flex items-center" aria-label="CLC DX04 首頁">
          <div class="logo-badge shadow-sm">CLC DX04</div>
        </a>
        <div id="siteSwitcher" class="hidden absolute left-0 bg-white dark:bg-[#161924] shadow-2xl border border-slate-200 dark:border-white/10 text-left">
          <div class="px-4 py-1.5 text-[11px] font-bold text-slate-400">切換站台</div>
          ${window.CLC_SITES.filter(s => s.key !== window.CLC_SITE_KEY).map(s => `
            <a href="${s.url}" class="text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-white/5 transition">${window.clcEscapeHtml(s.label)}</a>
          `).join('')}
        </div>
        <div id="clcLoginPrompt" class="hidden absolute left-0 bg-white dark:bg-[#161924] shadow-2xl border border-slate-200 dark:border-white/10 text-left text-slate-600 dark:text-slate-300">
          <div>登入管理員帳號後，才能切換站台。</div>
          <button type="button" onclick="clcLoginFromPrompt()">🔐 登入</button>
        </div>
      </div>
      <div class="flex items-center gap-1.5">
        ${isHome ? `<button id="installAppBtn" onclick="window.triggerPwaInstall && window.triggerPwaInstall()" class="inline-flex items-center bg-slate-200/70 hover:bg-slate-300/70 dark:bg-white/5 dark:hover:bg-white/10 text-slate-700 dark:text-slate-300 border border-slate-300/60 dark:border-white/10 font-semibold transition active:scale-95"><span class="mr-1">📲</span><span class="whitespace-nowrap">安裝</span></button>` : ''}
        <div class="relative">
          <button id="adminLoginBtn" onclick="toggleAdminDropdown()" title="管理員登入 / 狀態" class="header-btn relative bg-slate-200/70 hover:bg-slate-300/70 dark:bg-white/5 dark:hover:bg-white/10 text-slate-700 dark:text-slate-300 border border-slate-300/60 dark:border-white/10 transition active:scale-95">
            <span id="adminBtnIcon">🔐</span>
            <span id="adminActiveDot" class="hidden absolute rounded-full bg-amber-400 animate-pulse"></span>
          </button>
          <div id="adminDropdown" class="hidden absolute right-0 bg-white dark:bg-[#161924] shadow-2xl border border-slate-200 dark:border-white/10 z-50 text-left">
            <div id="adminEmailDisplay" class="font-bold text-slate-400 border-b border-slate-100 dark:border-white/5 truncate">管理員已登入</div>
            <button type="button" onclick="toggleTheme()" class="w-full text-left font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-white/5 transition"><span class="clc-ic-sun">☀️ 切換淺色</span><span class="clc-ic-moon">🌙 切換深色</span></button>
            <a href="${window.CLCPath ? window.CLCPath.r('/admin-users') : '/admin-users'}" class="block font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-white/5 transition">⚙️ 全站設定</a>
            <div class="border-t border-slate-100 dark:border-white/5"></div>
            <button onclick="handleAdminLogout()" class="w-full text-left text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-500/10 font-bold transition">🚪 登出管理員</button>
          </div>
        </div>
      </div>
    </div>
  `;
}

function applyAdminState(active, email, notify = true, viewer = false) {
  if (window.clcGuestView && active) { active = false; email = ''; viewer = false; }
  // active = 已授權可進入後台；viewer = 唯讀檢視者（可看後台、不可編輯）
  const viewerOnly = !!(active && viewer);
  window.isAdmin = !!active && !viewerOnly;
  window.isViewer = viewerOnly;
  window.canViewAdmin = !!active;
  window.currentAdminEmail = email;
  const superuser = window.isAdmin && window.ADMIN_WHITELIST.includes(String(email || '').toLowerCase());
  window.currentAdminRole = active ? (viewerOnly ? 'viewer' : (superuser ? 'superuser' : 'admin')) : '';
  window.isSuperuser = superuser;
  window.clcSiteRoleState = notify ? (superuser ? 'superuser' : 'denied') : 'pending';
  // 已登入但不是 Superuser：不分享登入給 YA、SR（跨站登入只給 Superuser）
  if (active && !superuser && window.CLCSSO && window.CLCSSO.blockShare) window.CLCSSO.blockShare();
  if (!superuser) {
    const switcher = document.getElementById('siteSwitcher');
    if (switcher) switcher.classList.add('hidden');
  }
  const icon = document.getElementById('adminBtnIcon');
  const dot = document.getElementById('adminActiveDot');
  const emailDisp = document.getElementById('adminEmailDisplay');

  if (icon && dot) {
    if (active) {
      icon.innerText = viewerOnly ? "👁️" : "👑";
      dot.classList.remove('hidden');
      if (emailDisp) emailDisp.innerText = email + (viewerOnly ? ' · Viewer（唯讀）' : (superuser ? ' · Superuser' : ' · Admin'));
    } else {
      icon.innerText = "🔐";
      dot.classList.add('hidden');
      const dropdown = document.getElementById('adminDropdown');
      if (dropdown) dropdown.classList.add('hidden');
    }
  }

  if (window.clcSetGateAccess) window.clcSetGateAccess(active, notify); // notify=false 是確認中的暫時狀態

  if (notify) {
    window.dispatchEvent(new CustomEvent('clc-admin-changed', {
      detail: { isAdmin: window.isAdmin, isViewer: window.isViewer, canView: !!active, email: email }
    }));
  }
}

// 回傳 'admin'（可編輯）、'viewer'（唯讀）或 null（無權限）。
window.clcGetAdminRole = async function(user) {
  if (!user || !user.email || !user.emailVerified) return null;
  const email = user.email.toLowerCase().trim();
  if (window.ADMIN_WHITELIST.includes(email)) return 'admin';
  try {
    const snap = await window.db.collection('admin_users').doc(email).get();
    if (!snap.exists) return null;
    const d = snap.data();
    if (d.active === false || (d.email && d.email !== email)) return null;
    return (d.role === 'admin' || d.role === 'viewer') ? d.role : null;
  } catch (err) { console.warn('管理員權限讀取失敗', err); return null; }
};

let clcAdminPermissionUnsubscribe = null;
let clcDeferredEntryAuth = false;
function handleDxAuthState(user) {
  window.clcAuthState = user ? 'signed-in' : 'signed-out';
  if (clcAdminPermissionUnsubscribe) {
    clcAdminPermissionUnsubscribe();
    clcAdminPermissionUnsubscribe = null;
  }
  // 舊持久化資料或 popup 尚未驗權不能開放 DX；成功建立入口後補回原本的權限監聽。
  if (window.CLCVault?.entry === 'dx' && window.CLCVault.entrySession?.() === false) {
    if (window.CLCVault.loginInProgress?.()) { clcDeferredEntryAuth = true; return; }
    if (user) { window.auth.signOut().catch(() => {}); }
    applyAdminState(false, '');
    return;
  }
  // 驗證過程先關閉操作權限，但不要發出暫時「未授權」事件讓後台誤跳轉。
  applyAdminState(false, '', false);
  if (!user || !user.email || !user.emailVerified) {
    applyAdminState(false, '');
    return;
  }
  const email = user.email.toLowerCase().trim();
  const fillGoogleName = async () => {
    try {
      const token = await user.getIdTokenResult();
      const name = token.claims.name;
      if (token.signInProvider !== 'google.com' || typeof name !== 'string' || !name.trim() || name.length > 100) return;
      const ref = window.db.collection('admin_user_names').doc(email);
      await window.db.runTransaction(async tx => {
        if (!(await tx.get(ref)).exists) tx.set(ref, { name });
      });
    } catch (err) {
      // Name lookup must never interrupt sign-in.
      console.warn('無法帶入 Google 姓名', err);
    }
  };
  let nameChecked = false;
  if (window.ADMIN_WHITELIST.includes(email)) {
    void fillGoogleName();
    applyAdminState(true, email);
    return;
  }
  // 動態 Admin 的停用與刪除立即同步到各分頁。
  clcAdminPermissionUnsubscribe = window.db.collection('admin_users').doc(email).onSnapshot(snap => {
    if (window.auth.currentUser?.uid !== user.uid) return;
    const data = snap.exists ? snap.data() : null;
    // 強制登出（全站設定 → 權限管理）：記號比這台裝置登入的時間新 → 全站登出
    let loginAt = 0; try { loginAt = Number(localStorage.getItem('clc_dx_login_at') || 0); if (!loginAt) { loginAt = Date.now(); localStorage.setItem('clc_dx_login_at', String(loginAt)); } } catch (_) {}
    if (data && data.forceLogoutAt && data.forceLogoutAt.toMillis && data.forceLogoutAt.toMillis() > loginAt) {
      try { localStorage.removeItem('clc_dx_login_at'); } catch (_) {}
      window.auth.signOut().finally(() => {
        if (window.CLCSSO) return window.CLCSSO.returnToLogin();
        location.replace('/');
      });
      return;
    }
    const allowed = !!(data && (data.role === 'admin' || data.role === 'viewer') && data.active !== false && (!data.email || data.email === email));
    if (allowed && !nameChecked && !snap.metadata.fromCache) { nameChecked = true; void fillGoogleName(); }
    applyAdminState(allowed, allowed ? email : '', true, allowed && data.role === 'viewer');
  }, err => {
    console.warn('無法驗證管理員權限：', err);
    if (window.auth.currentUser?.uid === user.uid) applyAdminState(false, '');
  });
}
window.auth.onAuthStateChanged(handleDxAuthState, err => {
  window.clcAuthState = 'unknown';
  console.warn('無法讀取登入狀態：', err);
  applyAdminState(false, '');
});

// Logo：一般使用者單擊立即回首頁；Superuser 第一下先等 280ms，
// 若期間再點一下即視為雙擊並開啟站台選單（不依賴 dblclick 事件，手機雙點也可用）。
let clcLogoClickTimer = null;
let clcLogoPressTimer = null;
let clcLogoLongPressed = false;
let clcLogoPressStart = null;
function clcShowSiteSwitcher(toggle) {
  const switcher = document.getElementById('siteSwitcher');
  if (!switcher) return;
  if (toggle) switcher.classList.toggle('hidden'); else switcher.classList.remove('hidden');
  if (!switcher.classList.contains('hidden')) {
    document.dispatchEvent(new CustomEvent('clc-menu-open', { detail: 'siteSwitcher' }));
  }
}
function handleLogoClick(e) {
  // 長按已開啟選單或登入提示，放開時不再回首頁。
  if (clcLogoLongPressed) { e.preventDefault(); clcLogoLongPressed = false; return; }
  const switcher = document.getElementById('siteSwitcher');
  if (!window.isSuperuser || !switcher) return; // 照舊回首頁
  e.preventDefault();
  const href = e.currentTarget.getAttribute('href');
  if (clcLogoClickTimer) {
    clearTimeout(clcLogoClickTimer);
    clcLogoClickTimer = null;
    clcShowSiteSwitcher(true);
    return;
  }
  clcLogoClickTimer = setTimeout(() => {
    clcLogoClickTimer = null;
    window.location.href = href;
  }, 350);
}
// 長按 Logo（手機）也開啟站台選單，僅 Superuser。
// 尚未登入時長按，改為顯示登入提示（手機只允許使用者親手按下按鈕時開啟 Google 登入視窗）。
function clcLoginFromPrompt() {
  const prompt = document.getElementById('clcLoginPrompt');
  if (prompt) prompt.classList.add('hidden');
  triggerAdminLogin();
}
function clcCancelLogoPress() {
  if (clcLogoPressTimer) { clearTimeout(clcLogoPressTimer); clcLogoPressTimer = null; }
}
document.addEventListener('pointerdown', function(e) {
  const link = e.target.closest && e.target.closest('#clcLogoLink');
  if (!link) return;
  const signedOut = !(window.auth && window.auth.currentUser);
  if (!window.isSuperuser && !signedOut) return; // 已登入但非 Superuser：維持原本行為
  if (e.pointerType !== 'touch' && e.pointerType !== 'pen') return; // 電腦用右鍵開選單，滑鼠按住不跳
  clcLogoLongPressed = false;
  clcCancelLogoPress();
  clcLogoPressStart = { x: e.clientX, y: e.clientY };
  clcLogoPressTimer = setTimeout(() => {
    clcLogoPressTimer = null;
    clcLogoLongPressed = true;
    if (clcLogoClickTimer) { clearTimeout(clcLogoClickTimer); clcLogoClickTimer = null; }
    if (window.isSuperuser) { clcShowSiteSwitcher(false); return; }
    const prompt = document.getElementById('clcLoginPrompt');
    if (prompt) {
      prompt.classList.remove('hidden');
      document.dispatchEvent(new CustomEvent('clc-menu-open', { detail: 'clcLoginPrompt' }));
    }
  }, 450);
});
document.addEventListener('pointermove', function(e) {
  if (clcLogoPressTimer && clcLogoPressStart &&
      Math.abs(e.clientX - clcLogoPressStart.x) + Math.abs(e.clientY - clcLogoPressStart.y) > 10) clcCancelLogoPress();
});
document.addEventListener('pointerup', clcCancelLogoPress);
document.addEventListener('pointercancel', clcCancelLogoPress);
document.addEventListener('contextmenu', function(e) {
  const link = e.target.closest && e.target.closest('#clcLogoLink');
  if (!link) return;
  // 手機長按時不要跳出系統的連結選單。
  if (clcLogoPressTimer || clcLogoLongPressed) { e.preventDefault(); return; }
  // 電腦：右鍵開站台選單（同手機長按）
  const signedOut = !(window.auth && window.auth.currentUser);
  if (!window.isSuperuser && !signedOut) return; // 已登入但非 Superuser：維持原本行為
  e.preventDefault(); e.stopImmediatePropagation();
  if (clcLogoClickTimer) { clearTimeout(clcLogoClickTimer); clcLogoClickTimer = null; }
  if (window.isSuperuser) { clcShowSiteSwitcher(false); return; }
  const prompt = document.getElementById('clcLoginPrompt');
  if (prompt) {
    prompt.classList.remove('hidden');
    document.dispatchEvent(new CustomEvent('clc-menu-open', { detail: 'clcLoginPrompt' }));
  }
});

function toggleAdminDropdown() {
  if (window.clcGuestView) { if (confirm('結束「以未登入使用者身份檢視」，回到原本的登入身分？')) window.clcExitGuestView(); return; }
  if (window.isAdmin || window.isViewer) {
    const dropdown = document.getElementById('adminDropdown');
    if (dropdown && !dropdown.classList.toggle('hidden')) {
      document.getElementById('adminLoginBtn')?.focus({ preventScroll: true });
      document.dispatchEvent(new CustomEvent('clc-menu-open', { detail: 'adminDropdown' }));
    }
  } else {
    triggerAdminLogin();
  }
}

async function triggerAdminLogin(options = {}) {
  if (window.CLCSSO?.requireEntryLogin?.()) return;
  if (window.clcGuestView) { window.clcExitGuestView(); return; }
  const reportError = message => {
    if (options.onError) options.onError(message);
    else alert(message);
  };
  const provider = new firebase.auth.GoogleAuthProvider();
  provider.setCustomParameters({ prompt: 'select_account' }); // 每次登入都跳出 Google 帳號選單（可選個人或工作帳號）
  try {
    if (window.CLCVault?.entry === 'dx' && window.CLCVault.beginEntryLogin && !window.CLCVault.beginEntryLogin()) {
      window.CLCSSO?.returnToLogin(); return;
    }
    const result = await window.auth.signInWithPopup(provider);
    const email = result.user.email.toLowerCase();
    const loginRole = await window.clcGetAdminRole(result.user);
    if (loginRole) {
      if (window.CLCVault?.entry === 'dx' && window.CLCVault.finishEntryLogin && !window.CLCVault.finishEntryLogin(result.user.uid)) {
        await window.auth.signOut(); reportError('登入狀態未能建立，請重新整理後再試。'); return;
      }
      window.dispatchEvent(new CustomEvent('clc-entry-login'));
      if (clcDeferredEntryAuth) { clcDeferredEntryAuth = false; handleDxAuthState(result.user); }
      applyAdminState(true, email, true, loginRole === 'viewer');
      // 跨站登入只給 Superuser：保存 Google 憑證並同時把 YA、SR 登入成同一個帳號（clc-sso.js；同步完成前畫面暫停操作）。
      // Admin、Viewer 不帶到 YA、SR。
      const idTok = result.credential && result.credential.idToken;
      if (window.CLCSSO) {
        if (loginRole === 'admin' && window.ADMIN_WHITELIST.includes(email) && idTok) {
          window.CLCSSO.saveGoogleIdToken(idTok);
          if (window.CLCSSO.syncDown) await window.CLCSSO.syncDown();
        } else if (window.CLCSSO.blockShare) window.CLCSSO.blockShare();
      }
      if (!options.quiet) alert(loginRole === 'viewer' ? `歡迎，${result.user.displayName || email}！目前為唯讀檢視權限。` : `歡迎回來，管理員 ${result.user.displayName || email}！`);
    } else {
      await window.auth.signOut();
      applyAdminState(false, "");
      reportError(`帳號【${email}】非授權管理員！`);
    }
  } catch (error) {
    console.error("登入錯誤:", error);
    if (!['auth/popup-closed-by-user', 'auth/cancelled-popup-request'].includes(error?.code)) {
      reportError('管理員登入未完成，請確認網路連線與瀏覽器是否允許 Google 登入彈出視窗。');
    }
  } finally { window.CLCVault?.cancelEntryLogin?.(); }
}

async function handleAdminLogout() {
  if (confirm("確定要登出管理員身分嗎？\n（DX04、YA、SR 會一起登出）")) {
    window.clcLogoutPending = true;
    try {
      await window.auth.signOut();
      applyAdminState(false, "");
      if (window.CLCSSO) await window.CLCSSO.returnToLogin();
      else window.location.replace('/');
    } catch (error) {
      window.clcLogoutPending = false;
      console.error('登出失敗：', error);
      alert('登出尚未完成，請重試。');
    }
  }
}

document.addEventListener('click', function(e) {
  const btn = document.getElementById('adminLoginBtn');
  const dropdown = document.getElementById('adminDropdown');
  if (btn && dropdown && !btn.contains(e.target) && !dropdown.contains(e.target)) {
    dropdown.classList.add('hidden');
  }
  const logoWrap = document.getElementById('clcLogoWrap');
  const switcher = document.getElementById('siteSwitcher');
  if (logoWrap && switcher && !logoWrap.contains(e.target)) {
    switcher.classList.add('hidden');
  }
  const loginPrompt = document.getElementById('clcLoginPrompt');
  if (logoWrap && loginPrompt && !logoWrap.contains(e.target)) {
    loginPrompt.classList.add('hidden');
  }
});

document.addEventListener('clc-menu-open', e => {
  for (const id of ['adminDropdown', 'siteSwitcher', 'clcLoginPrompt']) {
    if (id !== e.detail) document.getElementById(id)?.classList.add('hidden');
  }
});

function toggleTheme() {
  const html = document.documentElement;
  if (html.classList.contains('dark')) {
    html.classList.remove('dark');
    localStorage.setItem('theme', 'light');
  } else {
    html.classList.add('dark');
    localStorage.setItem('theme', 'dark');
  }
}

document.addEventListener('DOMContentLoaded', renderHeaderComponent);

// ---------- 長按 Header（電腦按右鍵）：複製網址、在新視窗開啟（DX04、YA、SR 三站相同） ----------
// Logo、按鈕、選單上不會跳出（維持原本功能）。DX04 裡開啟的外部網站，用的是那個網站自己的網址。
(function () {
  if (window.clcHeaderMenuInstalled) return;
  window.clcHeaderMenuInstalled = true;
  const EXCLUDE = '#clcLogoWrap, a, button, input, select, textarea, label, #adminDropdown, #siteSwitcher, #clcLoginPrompt';
  const LONG_PRESS = 550;
  const st = document.createElement('style');
  st.textContent = `
    #clc-header { -webkit-touch-callout:none; -webkit-user-select:none; user-select:none; }
    .clc-hmenu { position:fixed; z-index:2147483600; width:280px; max-width:calc(100vw - 16px); padding:4px; border-radius:8px; background:#fff; color:#1a1a1a; border:1px solid rgba(0,0,0,.12); box-shadow:0 8px 24px rgba(0,0,0,.18); font:14px/20px "Segoe UI",Arial,sans-serif; }
    html.dark .clc-hmenu { background:#2c2c2c; color:#fff; border-color:rgba(255,255,255,.1); box-shadow:0 8px 24px rgba(0,0,0,.5); }
    .clc-hmenu button { display:block; width:100%; padding:6px 12px; border:0; border-radius:4px; background:transparent; color:inherit; font:inherit; text-align:left; cursor:default; }
    .clc-hmenu button:hover, .clc-hmenu button:focus-visible { background:rgba(0,0,0,.06); outline:none; }
    .clc-hmenu .clc-hmenu-copy { display:flex; align-items:center; gap:12px; }
    .clc-hmenu .clc-hmenu-copy > span:first-child { flex:none; }
    .clc-hmenu .clc-hmenu-url { flex:1; min-width:0; overflow:hidden; white-space:nowrap; font-size:12px; opacity:.55; }
    .clc-hmenu .clc-hmenu-url.is-run { -webkit-mask-image:linear-gradient(90deg,transparent,#000 10px,#000 calc(100% - 10px),transparent); mask-image:linear-gradient(90deg,transparent,#000 10px,#000 calc(100% - 10px),transparent); }
    .clc-hmenu .clc-hmenu-url > span { display:inline-block; }
    .clc-hmenu .clc-hmenu-url.is-run > span { animation:clc-hmenuMarq linear infinite; }
    .clc-hmenu .clc-hmenu-url.is-run > span > span { padding-right:3em; }
    @keyframes clc-hmenuMarq { from { transform:translateX(0); } to { transform:translateX(-50%); } }
    @media (prefers-reduced-motion: reduce) { .clc-hmenu .clc-hmenu-url.is-run > span { animation:none; } }
    html.dark .clc-hmenu button:hover, html.dark .clc-hmenu button:focus-visible { background:rgba(255,255,255,.08); }
    .clc-hmenu-toast { position:fixed; left:50%; top:60px; transform:translateX(-50%); z-index:2147483600; padding:6px 14px; border-radius:6px; background:#2c2c2c; color:#fff; font:13px/18px "Segoe UI",Arial,sans-serif; box-shadow:0 6px 18px rgba(0,0,0,.3); pointer-events:none; }
  `;

  (document.head || document.documentElement).appendChild(st);

  // 目前這一頁「原本網站」的網址：DX04 裡的外部網站取內嵌網站的網址，其他直接用這一頁。
  function pageUrl() {
    const frame = document.getElementById('appFrame');
    if (frame && !frame.classList.contains('hidden') && (frame.dataset.src || frame.getAttribute('src'))) {
      try { const share = frame.contentWindow.CLC_SHARE_URL; if (share) return share; } catch (_) {}
      try { const href = frame.contentWindow.location.href; if (href && href !== 'about:blank') return href; } catch (_) {}
      return new URL(frame.dataset.src || frame.getAttribute('src'), location.href).href;
    }
    return window.CLC_SHARE_URL || location.href;
  }
  // 右鍵選單的網址使用各站自己的網域，並保留頁面路徑、查詢和錨點。
  // LF owns the shared resolver; load separately from auth and retain direct-page fallback.
  if (!window.CLCShareURL && !document.querySelector('script[data-clc-share-resolver]')) {
    const script = document.createElement('script');
    script.src = 'https://linfamily.pages.dev/shared/navigation/share-url.v1.js';
    script.async = true;
    script.dataset.clcShareResolver = '1';
    document.head.appendChild(script);
  }
  const ORIGINAL_HOSTS = {
    lf: 'https://linfamily.pages.dev',
    ya: 'https://clc-ya-portal.pages.dev',
    sr: 'https://clc-sr-portal.pages.dev',
    hymn: 'https://hymn-system.pages.dev'
  };
  const DX_HOST = 'clc-dx04.pages.dev';
  function originalUrl(href) {
    if (window.CLCShareURL) return window.CLCShareURL.resolve(href, location.href);
    let u = new URL(href, location.href);
    // LF 網域掛載（/dx/…）的頁面換成 DX 原網址再判斷（分享原生網址）
    const CP = window.CLCPath;
    if (CP && CP.mount && u.origin === location.origin && (u.pathname === CP.mount || u.pathname.indexOf(CP.mount + '/') === 0)) u = new URL('https://' + DX_HOST + CP.v(u.pathname) + u.search + u.hash);
    // A wrapper without the resolver is not a valid share destination.
    if ((u.origin === 'https://clc-dx04.pages.dev' || u.origin === ORIGINAL_HOSTS.lf) &&
        ((/^\/(?:lf\/?)?(?:index(?:\.html)?)?$/.test(u.pathname) && u.searchParams.has('app')) ||
         /^\/(?:lf\/)?open(?:\.html)?\/?$/.test(u.pathname) ||
         (u.origin === 'https://clc-dx04.pages.dev' && /^\/sites(?:\/index(?:\.html)?)?\/?$/.test(u.pathname)))) return null;
    const site = u.hostname === DX_HOST && u.pathname.match(/^\/(lf|ya|sr|hymn)(\/.*)?$/i);
    if (site || u.hostname === DX_HOST || Object.values(ORIGINAL_HOSTS).includes(u.origin)) {
      // 分享的連結不帶 LF App 的返回狀態。
      if (u.searchParams.has('lfhome')) u.searchParams.delete('lfhome');
    }
    const lfPath = site && site[1].toLowerCase() === 'lf' ? site[2] || '/' :
      u.origin === ORIGINAL_HOSTS.lf ? u.pathname : '';
    if (/^\/(?:index(?:\.html)?)?$/.test(lfPath)) return ORIGINAL_HOSTS.lf + '/' + u.search + u.hash;
    if (site) return ORIGINAL_HOSTS[site[1].toLowerCase()] + (site[2] || '/') + u.search + u.hash;
    return u.href;
  }
  let menu = null, toastTimer = null;
  function closeMenu() { if (menu) { menu.remove(); menu = null; } }
  function toast(msg) {
    document.querySelectorAll('.clc-hmenu-toast').forEach(el => el.remove());
    const t = document.createElement('div');
    t.className = 'clc-hmenu-toast'; t.setAttribute('role', 'status'); t.textContent = msg;
    document.body.appendChild(t);
    clearTimeout(toastTimer); toastTimer = setTimeout(() => t.remove(), 1800);
  }
  async function copyText(text) {
    try { await navigator.clipboard.writeText(text); return true; } catch (_) {}
    try {
      const ta = document.createElement('textarea');
      ta.value = text; ta.setAttribute('readonly', ''); ta.style.cssText = 'position:fixed;top:-1000px;opacity:0';
      document.body.appendChild(ta); ta.select();
      const ok = document.execCommand('copy'); ta.remove(); return ok;
    } catch (_) { return false; }
  }
  function openWindow(url) {
    const w = Math.min(1280, (screen.availWidth || 1280) - 40), h = Math.min(900, (screen.availHeight || 900) - 60);
    const left = Math.max(0, ((screen.availWidth || w) - w) / 2), top = Math.max(0, ((screen.availHeight || h) - h) / 2);
    const win = window.open(url, '_blank', `popup,width=${w},height=${h},left=${left},top=${top}`);
    if (win) { try { win.opener = null; } catch (_) {} }
    else toast('Pop-up blocked');
  }
  // 「Copy link」後面顯示這一頁的網址；太長時像跑馬灯一樣流過去（選單大小固定）。
  function urlMarquee(box, url) {
    const v = box.querySelector('.clc-hmenu-url'); if (!v) return;
    const text = url.replace(/^https?:\/\//, ''), inner = document.createElement('span'), a = document.createElement('span');
    a.textContent = text; inner.append(a); v.replaceChildren(inner);
    if (inner.scrollWidth <= v.clientWidth) return;
    const b = document.createElement('span'); b.textContent = text; b.setAttribute('aria-hidden', 'true');
    inner.append(b); v.classList.add('is-run');
    inner.style.animationDuration = Math.max(6, text.length * 0.22) + 's';
  }
  document.addEventListener('clc-menu-open', e => { if (e.detail !== 'headerLink') closeMenu(); });
  function showMenu(x, y) {
    document.dispatchEvent(new CustomEvent('clc-menu-open', { detail: 'headerLink' }));
    closeMenu();
    const link = originalUrl(pageUrl());
    if (!link) { toast('Link unavailable — try again'); return; }
    menu = document.createElement('div');
    menu.className = 'clc-hmenu'; menu.setAttribute('role', 'menu');
    menu.innerHTML = '<button type="button" role="menuitem" data-act="copy" class="clc-hmenu-copy"><span>Copy link</span><span class="clc-hmenu-url"></span></button><button type="button" role="menuitem" data-act="open">Open in new window</button>';
    menu.addEventListener('click', async e => {
      const b = e.target.closest('button'); if (!b) return;
      closeMenu();
      if (b.dataset.act === 'copy') toast(await copyText(link) ? 'Link copied' : 'Couldn\'t copy link');
      else openWindow(link);
    });
    document.body.appendChild(menu);
    urlMarquee(menu, link);
    const r = menu.getBoundingClientRect();
    menu.style.left = Math.max(8, Math.min(x, innerWidth - r.width - 8)) + 'px';
    menu.style.top = Math.max(8, Math.min(y, innerHeight - r.height - 8)) + 'px';
    menu.querySelector('button').focus({ preventScroll: true });
    if (navigator.vibrate) navigator.vibrate(10);
  }
  // 桌面卡片／App 正在選取、開選單或拖曳時不跳（避開物件，同 LF）
  const deskBusy = () => !!document.querySelector('.dk-menu:not(.dk-menu-out), .dk-sel, .ui-draggable-dragging, .ui-resizable-resizing');
  const inHeader = t => t && t.closest && t.closest('#clc-header') && !t.closest(EXCLUDE + ', .dk-item, .dk-menu, .todo-more') && !deskBusy();

  // 電腦：右鍵
  document.addEventListener('contextmenu', e => {
    if (!inHeader(e.target)) return;
    e.preventDefault();
    showMenu(e.clientX, e.clientY);
  });
  // 手機：長按
  let press = null, suppressClickUntil = 0;
  document.addEventListener('touchstart', e => {
    if (e.touches.length !== 1 || !inHeader(e.target)) return;
    const t = e.touches[0];
    press = { x: t.clientX, y: t.clientY, timer: setTimeout(() => { if (!press) return; suppressClickUntil = Date.now() + 700; showMenu(press.x, press.y + 12); press = null; }, LONG_PRESS) };
  }, { passive: true });
  document.addEventListener('touchmove', e => {
    if (!press) return;
    const t = e.touches[0];
    if (Math.hypot(t.clientX - press.x, t.clientY - press.y) > 10) { clearTimeout(press.timer); press = null; }
  }, { passive: true });
  ['touchend', 'touchcancel'].forEach(type => document.addEventListener(type, () => { if (press) { clearTimeout(press.timer); press = null; } }, { passive: true }));
  document.addEventListener('click', e => { if (Date.now() < suppressClickUntil && !(menu && menu.contains(e.target))) { e.preventDefault(); e.stopPropagation(); } }, true);
  // 關閉：點旁邊、Esc、捲動、縮放視窗
  document.addEventListener('pointerdown', e => { if (menu && !menu.contains(e.target)) closeMenu(); }, true);
  document.addEventListener('keydown', e => { if (e.key === 'Escape') closeMenu(); });
  window.addEventListener('scroll', closeMenu, { passive: true });
  window.addEventListener('resize', closeMenu);
})();

// 三站皇冠選單共用外部點擊收合；舊的同頁 click 處理仍保留作為載入前的防線。
(function () {
  if (window.CLC_CROWN_DISMISS_INSTALLED || document.getElementById('clc-crown-dismiss-loader')) return;
  const script = document.createElement('script');
  script.id = 'clc-crown-dismiss-loader';
  script.src = 'https://clc-dx04.pages.dev/shared/header/menu-dismiss.v1.js?v=1';
  (document.head || document.documentElement).appendChild(script);
})();


/* DX Header: pull down to refresh the active embedded App, never the covered desktop. */
(function () {
  if(window.__clcHeaderAppPull) return;
  window.__clcHeaderAppPull=true;
  const style=document.createElement('style');
  style.textContent='body:has(#appFrame:not(.hidden)) #clc-header{touch-action:pan-x} #clc-header-app-ptr{position:fixed;left:50%;top:8px;margin-left:-18px;width:36px;height:36px;display:grid;place-items:center;border-radius:50%;background:#E6E7E9;color:#4E8B7E;box-shadow:0 2px 10px #0003;font:700 20px/1 sans-serif;z-index:2147483500;pointer-events:none;opacity:0;transform:translateY(-50px)}';
  document.head.append(style);
  const active=()=>{const f=document.getElementById('appFrame');return f&&f.dataset.src&&!f.classList.contains('hidden')&&f.isConnected?f:null;};
  const canReload=frame=>{try{return frame.contentWindow.CLC_CAN_REFRESH?.()!==false;}catch(_){return true;}};
  let gesture=null,indicator=null;
  function reset(){
    gesture=null;
    if(indicator){indicator.style.opacity='0';indicator.style.transform='translateY(-50px)';}
  }
  document.addEventListener('touchstart',e=>{
    reset();
    const frame=active(),t=e.target;
    if(!frame||e.touches.length!==1||!t.closest?.('#clc-header')||t.closest('input,textarea,select,[contenteditable],#siteSwitcher,#adminDropdown,#clcLoginPrompt,.clc-hmenu'))return;
    gesture={frame,x:e.touches[0].clientX,y:e.touches[0].clientY,distance:0,pulling:false};
  },{passive:true});
  document.addEventListener('touchmove',e=>{
    if(!gesture)return;
    if(e.touches.length!==1||active()!==gesture.frame){reset();return;}
    const dx=e.touches[0].clientX-gesture.x,dy=e.touches[0].clientY-gesture.y;
    if(!gesture.pulling){
      if(Math.abs(dx)<8&&Math.abs(dy)<8)return;
      if(dy<=0||dy<Math.abs(dx)*1.25){reset();return;}
      gesture.pulling=true;
    }
    e.stopImmediatePropagation();
    if(e.cancelable)e.preventDefault();
    gesture.distance=Math.max(0,dy);
    if(!indicator){indicator=document.createElement('div');indicator.id='clc-header-app-ptr';indicator.textContent='↻';indicator.setAttribute('aria-hidden','true');document.body.append(indicator);}
    const d=Math.min(110,gesture.distance*0.6);
    indicator.style.opacity=String(Math.min(1,d/48));
    indicator.style.transform='translateY('+(d-40)+'px) rotate('+(d*4)+'deg)';
  },{passive:false});
  document.addEventListener('touchend',e=>{
    if(!gesture)return;
    const {frame,distance,pulling}=gesture;
    reset();
    if(!pulling)return;
    e.stopImmediatePropagation();
    if(distance<80||active()!==frame||!canReload(frame))return;
    try{frame.contentWindow.location.reload();}catch(_){try{frame.contentWindow.location.replace(frame.dataset.src);}catch(_){}}
  },{passive:true});
  document.addEventListener('touchcancel',reset,{passive:true});
})();
