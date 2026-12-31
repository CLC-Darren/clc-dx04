(() => {
'use strict';
const dialog = document.getElementById('witnessDialog');
const openButton = document.getElementById('openWitnesses');
const closeButton = document.getElementById('closeWitnesses');
openButton.addEventListener('click', () => { dialog.showModal(); closeButton.focus(); });
closeButton.addEventListener('click', () => dialog.close());
dialog.addEventListener('click', e => { if (e.target === dialog) { const r=dialog.getBoundingClientRect(); if(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom) dialog.close(); } });
dialog.addEventListener('close', () => openButton.focus());
})();