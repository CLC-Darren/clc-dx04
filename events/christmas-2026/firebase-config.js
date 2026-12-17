// Firebase Web App 公開設定（2026/11/30 起改用 CLC DX04 的 Firebase 專案 clc-dx04）
// 這些值不是密碼；不要把 Admin SDK 私密金鑰放在前端。
// 資料放在 Firestore 的 christmas2026/main/...，規則在 DX04 根目錄 firestore.rules 的「Events」段落。
export const firebaseConfig = {
  apiKey: "AIzaSyDbLv-XgOD7Q3J_wl81eXOuK9rqNAdzxM8",
  authDomain: "clc-dx04.firebaseapp.com",
  projectId: "clc-dx04",
  appId: "1:333844280279:web:84e6f122ae00bf010dd192"
};

// 用獨立的 Firebase App 名稱，聖誕站的登入／登出不會影響 DX04 本身的登入。
export const firebaseAppName = "christmas2026";

// 管理者＝DX04 的 Superuser（與 DX04 firestore.rules 的 bootstrapAdmin 相同）。
// DX04 後台另外設的 admin 也能通過 Rules，但畫面上的管理按鈕只看這份名單。
// 名單由 Identity Engine 產生（DX04L/shared-engines auth/identity/people.json），不要手改。
export const superusers = /*@identity superusers:dx*/['darren710404@gmail.com', 'darren.lin@twclc.org', 'henrylin710404@gmail.com']/*@end*/;
