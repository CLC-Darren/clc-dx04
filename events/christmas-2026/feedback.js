import {canViewEvent,canSubmitEvent} from './event-access.js?v=20261229';

// The deep link is resolved only after Firestore reveals the page and feedback panel.
function installFeedbackAnchor(panel){
  let armed=location.hash==='#feedback',frame=0,observer=null,stopTimer=0,started=false;
  function stop(){
    armed=false;started=false;
    if(frame)cancelAnimationFrame(frame);frame=0;
    observer?.disconnect();observer=null;
    clearTimeout(stopTimer);stopTimer=0;
  }
  function schedule(){
    if(!armed||frame||location.hash!=='#feedback'||panel.hidden)return;
    frame=requestAnimationFrame(()=>{
      frame=0;
      if(!armed||location.hash!=='#feedback'||panel.hidden||!panel.getClientRects().length)return;
      // Instant positioning avoids a long animated sweep from the top on mobile.
      panel.scrollIntoView({block:'start',behavior:'instant'});
      if(!started){
        started=true;
        // Meal/photo snapshots can expand sections above the form after first paint.
        // Follow layout changes briefly, but never fight a user's scrolling or typing.
        if(typeof ResizeObserver==='function'){
          observer=new ResizeObserver(schedule);
          observer.observe(document.querySelector('main')||panel);
        }
        stopTimer=setTimeout(stop,5000);
      }
    });
  }
  for(const type of ['wheel','touchstart','pointerdown','keydown'])window.addEventListener(type,stop,{passive:true});
  window.addEventListener('hashchange',()=>{stop();armed=location.hash==='#feedback';schedule()});
  window.addEventListener('load',schedule,{once:true});
  return schedule;
}

export function createFeedbackController({db,sdk,isAdmin,toast,requestDelete}){
  const $=id=>document.getElementById(id);
  const ref=sdk.collection(db,'christmas2026','main','feedback');
  const panel=$('feedback'),form=$('feedbackForm'),text=$('feedbackText'),name=$('feedbackName'),submit=$('feedbackSubmit');
  const scrollFeedback=installFeedbackAnchor(panel);
  const status=$('feedbackStatus'),retry=$('feedbackRetry'),review=$('feedbackReview'),editor=$('feedbackEdit');
  const editText=$('feedbackEditText'),editName=$('feedbackEditName'),editStatus=$('feedbackEditStatus'),approve=$('feedbackApprove'),hide=$('feedbackHide'),cancel=$('feedbackCancel'),remove=$('feedbackDelete');
  let mode='',stop=null,epoch=0,rows=[],ready=false,sending=false,editing=null,editBusy=false;
  const readable=()=>canViewEvent(isAdmin()),fillable=()=>canSubmitEvent(isAdmin());
  function controls(){
    panel.hidden=!readable();
    form.hidden=!fillable();
    $('feedbackClosed').hidden=fillable()||!readable();
    submit.disabled=!ready||sending||!fillable();
    text.disabled=name.disabled=sending||!fillable();
    review.hidden=!isAdmin();
    $('feedbackRejectedWrap').hidden=!isAdmin()||!rows.some(r=>r.status==='rejected');
    editor.hidden=!isAdmin()||!editing;
    editText.disabled=editName.disabled=approve.disabled=hide.disabled=cancel.disabled=remove.disabled=editBusy||!isAdmin()||!ready;
  }
  function resetEdit(){
    editing=null;editText.value='';editName.value='';editStatus.textContent='';editBusy=false;controls();
  }
  function edit(row){
    if(!isAdmin()||!ready||editBusy)return;
    if(editing&&(editText.value!==editing.text||editName.value!==(editing.name||''))&&!confirm('放棄尚未儲存的回饋修改？'))return;
    editing={...row};editText.value=row.text;editName.value=row.name||'';editStatus.textContent='';
    $('feedbackEditLabel').textContent=row.status==='approved'?'編輯已公開回饋':'審核／編輯回饋';
    approve.textContent=row.status==='approved'?'確認儲存':'核准並公開';
    hide.textContent=row.status==='approved'?'取消公開':'不公開';
    hide.hidden=row.status==='rejected';
    controls();editText.focus();
  }
  function list(id,items,empty){
    const target=$(id);target.replaceChildren();
    if(!items.length){const p=document.createElement('p');p.className='empty';p.textContent=empty;target.append(p);return}
    for(const row of items){
      const article=document.createElement('article');article.className='feedback-item';
      const p=document.createElement('p');p.textContent=row.name?row.name+'\n'+row.text:row.text;article.append(p);
      if(isAdmin()){
        const button=document.createElement('button');button.type='button';button.className='secondary-btn';button.textContent=row.status==='pending'?'審核':'編輯';
        button.addEventListener('click',()=>edit(row));article.append(button);
      }
      target.append(article);
    }
  }
  function render(){
    list('feedbackApproved',rows.filter(r=>r.status==='approved'),ready?'目前尚無已核准的回饋。':'');
    list('feedbackPending',isAdmin()?rows.filter(r=>r.status==='pending'):[],ready?'目前沒有待審核回饋。':'');
    list('feedbackRejected',isAdmin()?rows.filter(r=>r.status==='rejected'):[],'');
    controls();
  }
  function sync(force=false){
    controls();
    scrollFeedback();
    const next=!readable()?'hidden':isAdmin()?'admin':'public';
    if(!force&&next===mode)return;
    mode=next;const generation=++epoch;stop?.();stop=null;rows=[];ready=false;
    resetEdit();render();retry.hidden=true;status.textContent='';
    if(next==='hidden')return;
    status.textContent='讀取回饋中…';
    const source=next==='admin'?ref:sdk.query(ref,sdk.where('status','==','approved'));
    stop=sdk.onSnapshot(source,{includeMetadataChanges:true},snap=>{
      if(generation!==epoch||snap.metadata?.fromCache)return;
      rows=snap.docs.map(d=>({...d.data(),id:d.id})).sort((a,b)=>(b.createdAt?.seconds||0)-(a.createdAt?.seconds||0));
      ready=true;status.textContent='';retry.hidden=true;render();
    },error=>{
      if(generation!==epoch)return;
      rows=[];ready=false;resetEdit();render();retry.hidden=false;
      status.textContent=error.code==='permission-denied'?'無法讀取回饋，請管理員確認已發布新版 Firestore Rules。':'讀取回饋失敗，請重試。';
    });
  }
  retry.addEventListener('click',()=>sync(true));
  form.addEventListener('submit',async event=>{
    event.preventDefault();
    const value=text.value.trim(),author=name.value.trim();
    if(!ready||sending||!fillable()||!value||value.length>1500)return;
    if(author.length>50){toast('姓名最多 50 字。');return}
    sending=true;controls();
    try{
      await sdk.addDoc(ref,{text:value,...(author?{name:author}:{}),status:'pending',createdAt:sdk.serverTimestamp(),updatedAt:sdk.serverTimestamp()});
      text.value='';name.value='';toast('回饋已送出，待管理員審核後公開。');
    }catch(error){toast('回饋送出失敗：'+(error.code==='permission-denied'?'填報已關閉或規則尚未更新':error.message))}
    finally{sending=false;controls()}
  });
  async function save(next){
    if(!isAdmin()||!ready||!editing||editBusy)return;
    const baseline=editing,value=editText.value.trim(),author=editName.value.trim(),generation=epoch;
    if(!value||value.length>1500){editStatus.textContent='請輸入 1–1500 字。';return}
    if(author.length>50){editStatus.textContent='姓名最多 50 字。';return}
    if(next==='rejected'&&!confirm(baseline.status==='approved'?'確定取消公開這則回饋？':'確定將這則回饋標記為不公開？'))return;
    editBusy=true;controls();editStatus.textContent='儲存中…';
    try{
      await sdk.runTransaction(db,async tx=>{
        if(!isAdmin()||generation!==epoch)throw Error('權限已變更');
        const item=sdk.doc(ref,baseline.id),snap=await tx.get(item),current=snap.data();
        if(!current||current.status!==baseline.status||current.text!==baseline.text||(current.name||'')!==(baseline.name||'')||!current.updatedAt?.isEqual(baseline.updatedAt))throw Error('其他管理員已修改，請取消並重新選取');
        tx.update(item,{text:value,...(author||baseline.name?{name:author}:{}),status:next,updatedAt:sdk.serverTimestamp()});
      });
      if(generation===epoch){resetEdit();toast(next==='approved'?'回饋已儲存並公開。':'回饋已儲存，不對訪客公開。')}
    }catch(error){if(generation===epoch)editStatus.textContent='儲存失敗：'+(error.code==='permission-denied'?'權限不足':error.message)}
    finally{if(generation===epoch){editBusy=false;controls()}}
  }
  editor.addEventListener('submit',event=>{event.preventDefault();save('approved')});
  hide.addEventListener('click',()=>save('rejected'));
  cancel.addEventListener('click',()=>{if(!editBusy)resetEdit()});
  remove.addEventListener('click',()=>{
    if(!isAdmin()||!ready||!editing||editBusy)return;
    requestDelete(editing.id);
  });
  function hasRecord(id){return isAdmin()&&rows.some(row=>row.id===id)}
  function removedRecord(id){
    rows=rows.filter(row=>row.id!==id);
    if(editing?.id===id)resetEdit();
    render();
  }
  return {sync,hasRecord,removedRecord};
}
