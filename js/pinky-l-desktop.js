// Desktop assistant must not mount a modal while the DX entry gate is locked.
(function () {
  'use strict';
  // 從 LF 外殼開在框裡時，上層已經有 PINKY-L，這頁不再加自己的「小秘書」選項（否則框裡會多冒出第二隻貓）
  if (window.top !== window) return;
  function init() {
    const root = document.documentElement;
    let mounted = false;
    const observer = new MutationObserver(maybeMount);
    function maybeMount() {
      if (mounted || root.classList.contains('dx-locked') || root.classList.contains('dx-auth-pending') || document.getElementById('dx04-welcome-overlay')) return;
      mounted = true;
      observer.disconnect();
      const avatar = 'https://clc-dx04.pages.dev/shared/widgets/assist/pinky-l.webp?v=1';
      const open = () => window.open('https://linfamily.pages.dev/pinky/desktop/', '_blank', 'noopener,noreferrer');
      if (window.CLCAssist) CLCAssist.get({key:'clc_assist'}).add({id:'pinky-ai',order:3,label:'Pinky-L 小秘書',icon:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><path d="M4 4h16v12H9l-5 4z"/><path d="M8 9h8M8 12h5"/></svg>',onSelect:open});
      window.PinkyLIntro?.show({app:'dx-desktop',version:'20261206-1',role:'小秘書',avatarUrl:avatar,description:'從桌面 Pinky-L 選單開啟共用 AI 對話助手。可以用文字或語音提問，目前沿用 LF 授權帳號，不自動讀取 DX 私人資料。'});
    }
    observer.observe(root,{attributes:true,attributeFilter:['class'],childList:true});
    maybeMount();
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded',init,{once:true}); else init();
})();
