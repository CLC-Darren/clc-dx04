/*
  CLC App 登入跟著站台 v1 — clc-dx04/shared/auth/app-auth.v1.js（2026-12-02 Henry 定案）
  App 有自己的 Firebase 登入（具名 app）時用：App 打開時沒登入、所在站台（這個入口的保管箱）有登入
  → 自動取回登入，使用者不用再按。站台登出時保管箱會把 App 的登入一起清掉（vault.v1.js）。

  用法（App 初始化 Firebase 之後加一行；appSDK、authSDK 傳 App 自己 import 的 Firebase 模組）：
    import('https://clc-dx04.pages.dev/shared/auth/app-auth.v1.js?v=1')
      .then(m => m.adoptSiteLogin(appSDK, authSDK, auth)).catch(() => {});

  - 和站台同一個 Firebase 專案（例：聖誕活動用 clc-dx04）：直接複製站台的登入，不用連 Google。
  - 不同專案：用站台登入時存的 Google 憑證（1 小時內有效）登入；過期就照 App 原本的登入按鈕。
    該專案的 Firebase 要在 Google 登入白名單加上 DX04 的用戶端 ID。
  - App 自己登出不會影響站台（登入只往下帶）。
*/
const PREFIX = 'firebase:authUser:';
const TOKEN_KEY = 'clc_sso_google';
const TEMP = 'clc-site-adopt';

function siteRecord(apiKey) {
  const key = PREFIX + apiKey + ':[DEFAULT]';
  try { return sessionStorage.getItem(key); } catch (_) { return null; }
}

function freshGoogleToken() {
  try {
    const o = JSON.parse(localStorage.getItem(TOKEN_KEY) || 'null');
    return o && o.t && o.exp > Date.now() + 60000 ? o.t : null;
  } catch (_) { return null; }
}

// 回傳：'already'（本來就登入）、'copied'、'google'、''（站台沒登入或取不到）
export async function adoptSiteLogin(appSDK, authSDK, auth) {
  if (!window.CLCVault || !auth) return '';
  if (auth.authStateReady) await auth.authStateReady();
  if (auth.currentUser) return 'already';
  const apiKey = auth.app.options.apiKey;
  const rec = siteRecord(apiKey);
  if (rec) { // 同一個 Firebase 專案：複製站台的登入
    const tempKey = PREFIX + apiKey + ':' + TEMP;
    let tmp = null;
    try {
      const o = JSON.parse(rec); o.appName = TEMP;
      sessionStorage.setItem(tempKey, JSON.stringify(o));
      tmp = appSDK.initializeApp(auth.app.options, TEMP);
      const tmpAuth = authSDK.initializeAuth(tmp, { persistence: authSDK.browserSessionPersistence });
      await tmpAuth.authStateReady();
      if (tmpAuth.currentUser) { await authSDK.updateCurrentUser(auth, tmpAuth.currentUser); return 'copied'; }
    } catch (e) {
      console.warn('[CLC App] 取回站台登入失敗', e && (e.code || e.message));
    } finally {
      try { sessionStorage.removeItem(tempKey); } catch (_) {}
      if (tmp) { try { await appSDK.deleteApp(tmp); } catch (_) {} }
    }
    return '';
  }
  const t = freshGoogleToken(); // 不同專案：用站台登入時存的 Google 憑證
  const anySite = Object.keys(sessionStorage).some(k => k.indexOf(PREFIX) === 0 && /:\[DEFAULT\]$/.test(k));
  if (!t || !anySite) return '';
  try {
    await authSDK.signInWithCredential(auth, authSDK.GoogleAuthProvider.credential(t));
    return 'google';
  } catch (e) {
    console.warn('[CLC App] 用站台憑證登入失敗', e && (e.code || e.message));
    return '';
  }
}
