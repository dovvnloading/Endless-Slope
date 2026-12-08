// Check the published game in a disposable browser profile. This never touches
// an existing player's storage, service workers, records, or preferences.
import assert from 'node:assert/strict';
import {mkdir,readFile,writeFile} from 'node:fs/promises';
import {chromium} from 'playwright';

const app='https://dovvnloading.github.io/Endless-Slope/';
const expectedCommit=process.env.EXPECTED_RELEASE_COMMIT;
assert.match(expectedCommit||'',/^[a-f0-9]{40}$/i,'EXPECTED_RELEASE_COMMIT must be a full Git SHA');
const expectedVersion=JSON.parse(await readFile('package.json','utf8')).version;
const url=app+'?release='+expectedCommit,errors=[];
const report={url,expected:{version:expectedVersion,commit:expectedCommit},stages:[]};
const state=page=>page.locator('body').getAttribute('data-state');
const meters=page=>page.locator('#distance').getAttribute('data-meters').then(Number);
let browser,page;
await mkdir('artifacts',{recursive:true});
try{
 browser=await chromium.launch({headless:true,args:['--enable-webgl','--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader','--disable-dev-shm-usage']});
 const context=await browser.newContext({viewport:{width:1000,height:650},deviceScaleFactor:1,serviceWorkers:'block',extraHTTPHeaders:{'Cache-Control':'no-cache'}});
 context.setDefaultTimeout(60000);context.setDefaultNavigationTimeout(60000);
 // Omit camera deliberately: a fresh player must receive the Classic default.
 await context.addInitScript(()=>localStorage.setItem('endless-slope.settings',JSON.stringify({quality:'low',audio:false,fx:true,reduced:true,gear:'board'})));

 const deadline=Date.now()+90000;let release=null,last='No response',attempts=0;
 while(Date.now()<deadline){
  attempts++;
  try{
   const response=await context.request.get(app+'release.json?release='+expectedCommit,{timeout:Math.max(1,Math.min(10000,deadline-Date.now()))});
   if(response.ok()){
    const value=await response.json();last=JSON.stringify(value);
    if(value.version===expectedVersion&&value.commit===expectedCommit){release=value;break}
   }else last='HTTP '+response.status();
  }catch(error){last=String(error)}
  const remaining=deadline-Date.now();if(remaining>0)await new Promise(done=>setTimeout(done,Math.min(5000,remaining)));
 }
 report.releaseAttempts=attempts;report.release=release;
 assert.ok(release,'Published release did not match the expected version/commit within 90 seconds: '+last);
 report.stages.push('public release.json matches the deployed commit and package version');

 page=await context.newPage();
 page.on('pageerror',error=>errors.push(String(error)));
 page.on('console',message=>{if(message.type()==='error')errors.push(message.text())});
 await page.goto(url,{waitUntil:'domcontentloaded'});
 await page.waitForFunction(()=>['true','error'].includes(document.body.dataset.ready));
 assert.equal(await page.locator('body').getAttribute('data-ready'),'true',await page.locator('#load-message').textContent());
 assert.equal(await state(page),'home');
 const footer=(await page.locator('.version').textContent()).trim();
 assert.ok(footer.startsWith('BUILD '+release.version+' ·'),'The visible footer must match release.json: '+footer);
 report.footer=footer;

 await page.locator('#settings').click();assert.equal(await state(page),'settings');
 assert.equal(await page.locator('#camera').inputValue(),'classic');
 await page.locator('#camera').selectOption('classic');
 assert.equal(await page.locator('body').getAttribute('data-camera'),'classic');
 await page.locator('#done-settings').click();assert.equal(await state(page),'home');
 await page.locator('#settings').click();
 assert.equal(await page.locator('#camera').inputValue(),'classic');
 await page.locator('#camera').selectOption('alpine');
 assert.equal(await page.locator('body').getAttribute('data-camera'),'alpine');
 await page.locator('#done-settings').click();assert.equal(await state(page),'home');
 report.stages.push('fresh Classic default; Classic selection retained; optional Alpine selected');

 await page.locator('#zen').click();assert.equal(await state(page),'playing');
 assert.equal(await page.locator('.descent-keys').isVisible(),true,'The live Zen run must show the descent keyboard guide');
 assert.equal(await page.locator('.park-keys').isVisible(),false,'The live descent must not show overlapping trick keys');
 const before=await meters(page);
 await page.waitForFunction(distance=>Number(document.querySelector('#distance').dataset.meters)>distance+1,before);
 report.descent={before,after:await meters(page)};
 assert.equal((await page.locator('#mode-label').textContent()).trim(),'ZEN');
 report.stages.push('Zen descent advances on the published game');

 await page.locator('#photo').click();assert.equal(await state(page),'photo');
 const frozen=await meters(page);
 assert.equal(await page.locator('#photo-camera').inputValue(),'inherit');
 await page.locator('#photo-camera').selectOption('classic');
 assert.equal(await page.locator('#photo-camera').inputValue(),'classic');
 await page.locator('#photo-camera').selectOption('alpine');
 assert.equal(await page.locator('#photo-camera').inputValue(),'alpine');
 assert.equal(await meters(page),frozen,'Photo camera changes must keep the descent frozen');
 await page.locator('#photo-exit').click();assert.equal(await state(page),'paused');
 assert.equal(await page.locator('body').getAttribute('data-camera'),'alpine');
 await page.locator('#resume').click();assert.equal(await state(page),'playing');
 report.stages.push('Photo Studio switches cameras without advancing distance; exit pauses and resume returns to riding');
 await page.screenshot({path:'artifacts/live-descent.png'});
 assert.equal(await page.locator('body').getAttribute('data-ready'),'true');
 assert.deepEqual(errors,[],'Unexpected errors on the live game');
 report.passed=true;
 console.log('Live deployment passed:',release.version,release.commit,'— Alpine/Classic, Zen, frozen Photo Studio and clean runtime.');
}catch(error){
 report.passed=false;report.error=String(error);
 if(page)await page.screenshot({path:'artifacts/live-error.png'}).catch(()=>{});
 throw error;
}finally{
 report.errors=errors;
 await browser?.close();
 await writeFile('artifacts/live-review.json',JSON.stringify(report,null,2)+'\n');
}
