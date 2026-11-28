import assert from 'node:assert/strict';
import {spawn} from 'node:child_process';
import {mkdir} from 'node:fs/promises';
import {chromium} from 'playwright';

const server=spawn(process.execPath,['tools/serve.mjs'],{env:{...process.env,PORT:'4173'},stdio:'inherit'});
const url='http://127.0.0.1:4173';
let browser;
try {
 for(let i=0;i<50;i++){try{if((await fetch(url)).ok)break}catch{}await new Promise(r=>setTimeout(r,100))}
 browser=await chromium.launch({headless:true,args:['--enable-webgl','--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader','--disable-dev-shm-usage']});
 const page=await browser.newPage({viewport:{width:1000,height:650},deviceScaleFactor:1});
 page.setDefaultTimeout(90000);
 const errors=[];page.on('pageerror',e=>errors.push(String(e)));page.on('console',m=>{if(m.type()==='error')errors.push(m.text())});
 await page.addInitScript(()=>localStorage.setItem('endless-slope.settings',JSON.stringify({quality:'low',audio:false,fx:true,reduced:true,gear:'board'})));
 await page.goto(url,{waitUntil:'domcontentloaded'});
 await page.waitForFunction(()=>document.body.dataset.ready==='true'||document.body.dataset.ready==='error');
 assert.equal(await page.locator('body').getAttribute('data-ready'),'true',await page.locator('#load-message').textContent());
 assert.equal(await page.locator('body').getAttribute('data-state'),'home');
 await mkdir('artifacts',{recursive:true});
 await page.screenshot({path:'artifacts/home.png'});
 await page.locator('[data-gear="ski"]').click();
 assert.equal(await page.locator('[data-gear="ski"]').getAttribute('aria-pressed'),'true');
 await page.locator('#zen').click();
 await page.waitForFunction(()=>Number(document.querySelector('#distance').dataset.meters)>1.5);
 assert.equal(await page.locator('body').getAttribute('data-state'),'playing');
 await page.screenshot({path:'artifacts/descent.png'});
 await page.keyboard.press('Escape');
 await page.waitForFunction(()=>document.body.dataset.state==='paused');
 await page.locator('#resume').click();
 assert.equal(await page.locator('body').getAttribute('data-state'),'playing');
 await page.locator('#settings').click();
 await page.waitForFunction(()=>document.body.dataset.state==='settings');
 await page.locator('#fx').uncheck({force:true});
 await page.locator('#done-settings').click();
 assert.equal(await page.locator('body').getAttribute('data-state'),'paused');
 await page.locator('#quit').click();
 assert.equal(await page.locator('body').getAttribute('data-state'),'home');
 assert.equal(await page.evaluate(()=>JSON.parse(localStorage.getItem('endless-slope.settings')).fx),false);
 // Verify the production high preset as well as the low-power path.
 await page.locator('#settings').click();
 await page.locator('#quality').selectOption('high');
 await page.locator('#fx').check({force:true});
 await page.locator('#done-settings').click();
 await page.screenshot({path:'artifacts/home-high.png'});
 await page.locator('#zen').click();
 await page.waitForFunction(()=>Number(document.querySelector('#distance').dataset.meters)>1.5);
 await page.screenshot({path:'artifacts/descent-high.png'});
 assert.equal(await page.locator('body').getAttribute('data-ready'),'true');
 assert.deepEqual(errors,[],'Browser errors: '+errors.join('; '));
 console.log('Chromium smoke passed: WebGL context, home, gear, moving descent, pause, settings, persistence.');
} finally {await browser?.close();server.kill()}
