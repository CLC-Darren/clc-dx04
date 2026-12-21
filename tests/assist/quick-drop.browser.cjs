// Isolated Quick Drop fixture; no live Firebase, R2 or production data.
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const {chromium}=require('playwright');
const root=path.resolve(__dirname,'../..');
const widget=fs.readFileSync(path.join(root,'shared/widgets/quick-drop/quick-drop.v1.js'),'utf8');
const confirm=fs.readFileSync(path.join(root,'shared/dialog/confirm.v1.js'),'utf8');
const expires=Date.now()+86400000*20;
const files=[{id:'photo',name:'photo.jpg',size:100,expires,keep:false,thumb:true},{id:'keep',name:'important.pdf',size:30,expires:null,keep:true},{id:'doc',name:'normal.pdf',size:10,expires,keep:false}];
const notes=[{id:'n1',text:'important note',created:1,expires:null,keep:true},{id:'n2',text:'temporary note',created:2,expires,keep:false},{id:'n3',text:'newer note',created:3,expires,keep:false}];
const jpeg=Buffer.from('R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7','base64'); // tiny valid GIF for mock decode
(async()=>{
 const browser=await chromium.launch({headless:true,args:['--no-sandbox']});
 try{
  const page=await browser.newPage({viewport:{width:360,height:780},isMobile:true,hasTouch:true});
  const uploads=[];
  let removed=0,thumbRequests=0,originalRequests=0,role=true,renames=0;
  await page.route('https://linfamily.pages.dev/**',async route=>{await route.fulfill({contentType:'text/html; charset=utf-8',body:'<!doctype html><html><head><meta charset="UTF-8"><meta name="viewport" content="width=device-width,initial-scale=1"></head><body><button id="open">Quick Drop</button></body></html>'})});
  await page.route('https://clc-dx04.pages.dev/shared/**',async route=>{await route.fulfill({contentType:'application/javascript; charset=utf-8',body:route.request().url().includes('confirm.v1.js')?confirm:widget})});
  await page.route('https://fixture.invalid/**',async route=>{
    const req=route.request(),url=new URL(req.url()),p=url.pathname,m=req.method();
    const headers={'Access-Control-Allow-Origin':'*','Access-Control-Allow-Headers':'Authorization,X-Quick-Drop-Site,Content-Type','Access-Control-Allow-Methods':'GET,POST,PUT,DELETE,OPTIONS'};
    if(m==='OPTIONS'){await route.fulfill({status:204,headers});return;}
    let data={ok:true};
    if(p==='/list')data={write:role,used:140,files};
    else if(p==='/start'&&m==='POST'){uploads.push(['start',req.postDataJSON().name]);data={id:'intake',partSize:1024};}
    else if(p==='/part/intake/1'&&m==='PUT')uploads.push(['part']);
    else if(p==='/finish/intake'&&m==='POST')uploads.push(['finish']);
    else if(p==='/notes'&&m==='GET')data={write:role,notes:[...notes].sort((a,b)=>Number(b.keep)-Number(a.keep))};
    else if(p==='/notes'&&m==='POST'){notes.push({id:'n4',text:req.postDataJSON().text,created:Date.now(),expires,keep:false});}
    else if(p==='/thumb/photo'){thumbRequests++;await route.fulfill({headers,contentType:'image/gif',body:jpeg});return;}
    else if(p.startsWith('/rename/')&&m==='PUT'){
      const f=files.find(x=>x.id===p.split('/').pop()),body=req.postDataJSON();
      assert.equal(role,true);assert.equal(body.expectedName,f.name);renames++;f.name=body.name;data={ok:true,name:f.name};
    }
    else if(p.startsWith('/ticket/'))data={ticket:'mock-ticket'};
    else if(p==='/download/mock-ticket'){originalRequests++;await route.fulfill({headers,contentType:'image/gif',body:jpeg});return;}
    else if(p.startsWith('/keep-file/')||p.startsWith('/keep-note/')){const [,op,id,k]=p.split('/');const item=(op==='keep-file'?files:notes).find(x=>x.id===id);item.keep=k==='1';item.expires=item.keep?null:expires;item.keptAt=Date.now();}
    else if(p==='/clear'&&m==='DELETE'){for(let i=files.length-1;i>=0;i--)if(!files[i].keep){files.splice(i,1);removed++;}data={count:removed};}
    else if(p==='/notes'&&m==='DELETE'){throw Error('Bulk clear endpoint must not be used');}
    else if(p.startsWith('/notes/')&&m==='DELETE'){const i=notes.findIndex(x=>x.id===decodeURIComponent(p.split('/').pop()));if(i>=0)notes.splice(i,1);}
    else if(m==='DELETE'&&p.startsWith('/delete/')){removed++;files.splice(files.findIndex(x=>x.id===p.split('/').pop()),1);}
    await route.fulfill({headers,contentType:'application/json',body:JSON.stringify(data)});
  });
  await page.goto('https://linfamily.pages.dev/fixture');
  await page.evaluate(()=>{window.CLC_QUICK_DROP_ENDPOINT='https://fixture.invalid';const native=HTMLDialogElement.prototype.showModal;HTMLDialogElement.prototype.showModal=function(){if(!('stack'in this.dataset))document.querySelectorAll('dialog[open]').forEach(d=>{if(d!==this&&!d.contains(this))d.close()});return native.call(this);};window.confirm=()=>{throw Error('Native confirm must not be used')};});
  await page.addScriptTag({url:'https://clc-dx04.pages.dev/shared/widgets/quick-drop/quick-drop.v1.js'});
  await page.evaluate(()=>document.querySelector('#open').onclick=()=>CLCQuickDrop.open({site:'lf',getUser:()=>({uid:'fixture',getIdToken:async()=> 'mock'})}));
  await page.click('#open');
  const q=page.locator('#lfQuickDrop');
  await q.getByText('important.pdf',{exact:false}).waitFor();
  const rows=q.locator('.qd-row');
  assert.match(await rows.first().innerText(),/important.pdf/);
  const photo=rows.filter({hasText:'photo.jpg'});
  assert.deepEqual(await photo.locator('.qd-row-actions button').evaluateAll(bs=>bs.map(b=>b.getAttribute('aria-label'))),['Keep','下載']);
  await photo.locator('.qd-file-icon img').waitFor();assert.ok(thumbRequests>0);assert.equal(originalRequests,0);
  const fixedFrameHeight=Math.round((await q.boundingBox()).height);
  await page.setViewportSize({width:1280,height:800});
  await photo.getByRole('button',{name:'預覽 photo.jpg'}).click();const preview=page.locator('dialog[aria-label="圖片預覽"]');await preview.waitFor();assert.equal(await q.evaluate(d=>d.open),true);
  const desktopPreview=await preview.boundingBox();assert.equal(Math.round(desktopPreview.width),1280);assert.equal(Math.round(desktopPreview.height),800);
  assert.equal(await preview.evaluate(d=>getComputedStyle(d).backgroundColor),'rgba(0, 0, 0, 0.84)');
  await preview.locator('.qd-preview-stage').click({position:{x:8,y:8}});await preview.waitFor({state:'hidden'});assert.equal(await q.evaluate(d=>d.open),true);
  await page.setViewportSize({width:360,height:780});
  await photo.getByRole('button',{name:'預覽 photo.jpg'}).click();await preview.waitFor();
  const mobilePreview=await preview.boundingBox();assert.equal(Math.round(mobilePreview.width),360);assert.equal(Math.round(mobilePreview.height),780);
  await preview.getByRole('button',{name:'返回 Quick Drop'}).click();await preview.waitFor({state:'hidden'});
  await photo.getByRole('button',{name:'Keep',exact:true}).click();await photo.getByRole('button',{name:'取消 Keep'}).waitFor();
  // Desktop Windows-style context menu and F2, with extension kept out of the editable field.
  await page.setViewportSize({width:1280,height:800});
  const doc=rows.filter({hasText:'normal.pdf'});
  await doc.locator('.qd-filename').click({button:'right'});
  await q.getByRole('menuitem',{name:'重新命名'}).click();
  const renameInput=q.getByRole('textbox',{name:'新檔名'});
  assert.equal(await renameInput.inputValue(),'normal');
  assert.deepEqual(await renameInput.evaluate(el=>[el.selectionStart,el.selectionEnd]),[0,6]);
  await renameInput.fill('cancelled');await renameInput.press('Escape');await renameInput.waitFor({state:'detached'});assert.equal(renames,0);
  await doc.locator('.qd-filename').click();await page.keyboard.press('F2');await renameInput.fill('bad/name');await renameInput.press('Enter');assert.equal(renames,0);assert.match(await q.locator('.qd-rename-error').innerText(),/有效檔名/);
  await renameInput.fill('changed');await renameInput.press('Enter');await q.getByText('changed.pdf',{exact:true}).waitFor();assert.equal(renames,1);
  // Real touch input via Chromium CDP: long press, then tap the context action.
  await page.setViewportSize({width:360,height:780});
  const changed=rows.filter({hasText:'changed.pdf'}).locator('.qd-filename');
  await changed.scrollIntoViewIfNeeded();const box=await changed.boundingBox();
  const cdp=await page.context().newCDPSession(page);const point={x:Math.round(box.x+box.width/2),y:Math.round(box.y+box.height/2)};
  await cdp.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[point]});
  await page.waitForTimeout(650);
  await cdp.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});
  await q.getByRole('menuitem',{name:'重新命名'}).tap();
  await renameInput.fill('normal');await q.getByRole('button',{name:'儲存',exact:true}).tap();
  await q.getByText('normal.pdf',{exact:true}).waitFor();assert.equal(renames,2);
  const trash=q.getByRole('button',{name:'選取要刪除的檔案'}),all=q.getByRole('checkbox',{name:'全選一般檔案'}),remove=q.getByRole('button',{name:/刪除所選/});
  assert.equal(await q.getByRole('button',{name:'全部清除'}).count(),0);
  const pinBox=await photo.getByRole('button',{name:'取消 Keep'}).boundingBox(),dlBox=await photo.getByRole('button',{name:'下載'}).boundingBox();assert.equal(pinBox.y,dlBox.y);
  await trash.click();assert.equal(await remove.isDisabled(),true);await all.check();assert.equal(await q.getByRole('checkbox',{name:'選取 normal.pdf'}).isChecked(),true);assert.equal(await q.getByRole('checkbox',{name:'選取 important.pdf'}).isChecked(),false);assert.equal(await q.getByRole('checkbox',{name:'選取 photo.jpg'}).isChecked(),false);
  await q.getByRole('checkbox',{name:'選取 important.pdf'}).check();await remove.click();const modal=page.locator('.clc-confirm-dialog');await modal.waitFor();assert.equal(await q.evaluate(d=>d.open),true);assert.match(await modal.innerText(),/含 1 個 Keep/);
  await modal.getByRole('button',{name:'取消'}).click();await modal.waitFor({state:'detached'});assert.equal(removed,0);
  await q.getByRole('button',{name:'取消',exact:true}).click();await trash.click();assert.equal(await remove.isDisabled(),true);await all.check();await remove.click();await modal.getByRole('button',{name:'刪除',exact:true}).click();await q.getByText('normal.pdf',{exact:false}).waitFor({state:'detached'});assert.equal(removed,1);
  assert.equal(await q.getByRole('checkbox',{name:'全選一般檔案'}).count(),0);
  await q.getByRole('tab',{name:'Notes'}).click();await q.getByText('important note').waitFor();
  assert.equal(Math.round((await q.boundingBox()).height),fixedFrameHeight);
  assert.match(await q.locator('.qd-note').first().innerText(),/important note/);
  assert.deepEqual(await q.locator('.qd-note-text').allTextContents(),['important note','newer note','temporary note']);
  const input=q.getByRole('textbox',{name:'輸入留言'}),send=q.getByRole('button',{name:'送出',exact:true});
  assert.equal(await send.isDisabled(),true);
  await input.fill('just sent');
  for(const height of [780,320]){await page.setViewportSize({width:360,height});const ib=await input.boundingBox(),sb=await send.boundingBox(),lb=await q.locator('.qd-note-list').boundingBox();assert.ok(ib&&sb&&lb);assert.ok(sb.x>=ib.x&&sb.x+sb.width<=ib.x+ib.width&&sb.y>=ib.y&&sb.y+sb.height<=ib.y+ib.height);assert.ok(ib.y+ib.height<=lb.y);assert.ok(sb.y+sb.height<=height);}
  await send.click();await q.getByText('just sent',{exact:true}).waitFor();assert.deepEqual(await q.locator('.qd-note-text').allTextContents(),['important note','just sent','newer note','temporary note']);assert.equal(await input.inputValue(),'');
  await page.setViewportSize({width:360,height:780});
  const noteTrash=q.getByRole('button',{name:'選取要刪除的留言'}),noteAll=q.getByRole('checkbox',{name:'全選一般留言'});
  assert.equal(await q.getByRole('button',{name:'全部清除'}).count(),0);
  assert.equal(await q.locator('.qd-note button[aria-label="刪除"]').count(),0);
  await noteTrash.click();assert.equal(await remove.isDisabled(),true);await noteAll.check();
  assert.equal(await q.getByRole('checkbox',{name:'選取 important note'}).isChecked(),false);
  assert.equal(await q.getByRole('checkbox',{name:'選取 temporary note'}).isChecked(),true);
  await q.getByRole('checkbox',{name:'選取 important note'}).check();await remove.click();await modal.waitFor();assert.match(await modal.innerText(),/含 1 則 Keep/);
  await modal.getByRole('button',{name:'取消'}).click();await modal.waitFor({state:'detached'});assert.equal(notes.length,4);
  await q.getByRole('button',{name:'取消',exact:true}).click();await noteTrash.click();await noteAll.check();await remove.click();await modal.getByRole('button',{name:'刪除',exact:true}).click();await q.getByText('temporary note').waitFor({state:'detached'});
  assert.equal(await noteAll.count(),0);
  assert.equal(notes.length,1);
  await q.getByRole('button',{name:'關閉 Quick Drop'}).click();await q.waitFor({state:'hidden'});
  role=false;await page.click('#open');await q.getByText('important.pdf',{exact:false}).waitFor();assert.equal(await q.locator('.qd-row-actions button[aria-label="刪除"]').count(),0);
  assert.equal(await q.locator('.qd-pin').count(),0);assert.equal(await trash.isDisabled(),true);
  assert.equal(await q.locator('.qd-row[data-renameable]').count(),0);
  await rows.first().locator('.qd-filename').click({button:'right'});assert.equal(await q.getByRole('menuitem',{name:'重新命名'}).count(),0);
  const pasteFile=()=>q.evaluate(dialog=>{
    const clipboardData=new DataTransfer();
    clipboardData.items.add(new File(['sample'],'pasted.txt',{type:'text/plain'}));
    return dialog.dispatchEvent(new ClipboardEvent('paste',{clipboardData,bubbles:true,cancelable:true}));
  });
  assert.equal(await pasteFile(),true);
  assert.deepEqual(uploads,[]);
  await q.getByRole('button',{name:'關閉 Quick Drop'}).click();
  role=true;
  await page.click('#open');
  async function waitForUploadReady(){
    await page.waitForFunction(()=>document.querySelector('#lfQuickDrop [data-q="choose"]')?.disabled===false);
  }
  await waitForUploadReady();
  await q.locator('input[type=file]').setInputFiles({name:'picked.txt',mimeType:'text/plain',buffer:Buffer.from('sample')});
  await q.getByText('已上傳：picked.txt',{exact:true}).waitFor();
  await waitForUploadReady();
  await q.locator('.qd-drop').evaluate(drop=>{
    const dataTransfer=new DataTransfer();
    dataTransfer.items.add(new File(['sample'],'dropped.txt',{type:'text/plain'}));
    drop.dispatchEvent(new DragEvent('drop',{dataTransfer,bubbles:true,cancelable:true}));
  });
  await q.getByText('已上傳：dropped.txt',{exact:true}).waitFor();
  await waitForUploadReady();
  assert.equal(await pasteFile(),false);
  await q.getByText('已上傳：pasted.txt',{exact:true}).waitFor();
  assert.deepEqual(uploads,[
    ['start','picked.txt'],['part'],['finish'],
    ['start','dropped.txt'],['part'],['finish'],
    ['start','pasted.txt'],['part'],['finish']
  ]);
  console.log('Quick Drop isolated browser regression passed');
 } finally {await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});

