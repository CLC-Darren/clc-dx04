const assert=require('node:assert/strict'),{pathToFileURL}=require('node:url'),path=require('node:path'),{chromium}=require('playwright');
(async()=>{const browser=await chromium.launch({headless:true});try{
 const page=await browser.newPage();await page.goto(pathToFileURL(path.join(__dirname,'site-switch.browser.html')).href);
 await page.waitForFunction(()=>!document.querySelector('#result').textContent.includes('RUNNING'));
 const result=await page.locator('#result').textContent();assert.match(result,/^PASS:/);console.log(result);
}finally{await browser.close();}})().catch(e=>{console.error(e);process.exitCode=1;});
