(() => {
"use strict";
const $=id=>document.getElementById(id);
const themeKey='clc-dx04-countdown-theme';
function setTheme(theme,save=false){
  const dark=theme==='dark'; document.documentElement.dataset.theme=dark?'dark':'light';
  $('themeToggle').setAttribute('aria-pressed',String(dark)); $('themeToggle').setAttribute('aria-label',dark?'切換淺色模式':'切換深色模式'); $('themeToggle').title=dark?'切換淺色模式':'切換深色模式'; $('themeLabel').textContent=dark?'淺色':'深色';
  if(save){try{localStorage.setItem(themeKey,dark?'dark':'light');}catch(_){}}
}
let savedTheme='light'; try{savedTheme=localStorage.getItem(themeKey)||'light';}catch(_){}
setTheme(savedTheme); $('themeToggle').addEventListener('click',()=>setTheme(document.documentElement.dataset.theme==='dark'?'light':'dark',true));
})();
