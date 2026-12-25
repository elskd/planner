import { chromium, webkit } from 'playwright';
import assert from 'node:assert/strict';
import { mkdir, readFile } from 'node:fs/promises';
const output='visual-artifacts';
await mkdir(output,{recursive:true});
const base='http://127.0.0.1:4173/planner/';
const errors=[];
async function row(page,selector,count){
 const items=page.locator(selector+' > button');
 assert.equal(await items.count(),count,selector+' count');
 const boxes=await items.evaluateAll(nodes=>nodes.map(n=>{const r=n.getBoundingClientRect();return {x:r.x,y:r.y,w:r.width,h:r.height}}));
 assert.ok(boxes.every(b=>b.w>0&&b.h>0&&Math.abs(b.y-boxes[0].y)<2),selector+' wraps: '+JSON.stringify(boxes));
 assert.ok(boxes.every((b,i)=>!i||b.x>=boxes[i-1].x+boxes[i-1].w-2),selector+' overlaps');
}
// Exercise export and restore through actual settings controls in a separate,
 // disposable browser context. Never connect to the user's account or database.
async function backupRoundTrip(browser,appearance,mode,width,name){
 const context=await browser.newContext({viewport:{width,height:900},colorScheme:mode,acceptDownloads:true});
 const page=await context.newPage();
 const project=JSON.stringify([{id:'backup-project',title:'Проект проверки',description:'',start:'',end:'',steps:[]}]);
 const note='Заметка проверки';
 try{
 await context.route('https://*.supabase.co/**',r=>r.abort());
 await page.addInitScript(({appearance,mode,project,note})=>{
   if(sessionStorage.getItem('backup-fixture-initialized'))return;
   sessionStorage.setItem('backup-fixture-initialized','yes');
   localStorage.setItem('itgirl-interface-style-v1',appearance);
   localStorage.setItem('itgirl-foundation-v1',JSON.stringify({tasks:[],habits:[],folders:[],lists:[],theme:mode,accent:'#F4CEDD',size:'normal',density:'normal'}));
   localStorage.setItem('ig-section-projects',project);
   localStorage.setItem('ig-dashboard-note',note);
   localStorage.setItem('itgirl-cloud-session',JSON.stringify({access_token:'fixture',refresh_token:'fixture',expires_at:Math.floor(Date.now()/1000)+3600,expires_in:3600,user:{id:'fixture',email:'fixture@example.invalid'}}));
 },{appearance,mode,project,note});
 await page.goto(base+'#settings');
 await page.locator('.settings-panel').waitFor();
 const download=page.waitForEvent('download');
 await page.getByRole('button',{name:'Экспорт данных',exact:true}).click();
 const saved=await readFile(await (await download).path(),'utf8');
 const backup=JSON.parse(saved);
 assert.equal(backup.version,2);
 assert.equal(backup.device['ig-section-projects'],project);
 assert.equal(backup.device['ig-dashboard-note'],note);
 assert.equal(backup.device['itgirl-cloud-session'],undefined);
 await page.evaluate(()=>{localStorage.removeItem('ig-section-projects');localStorage.setItem('ig-dashboard-note','Другая заметка')});
 await page.getByRole('button',{name:'Импорт данных',exact:true}).click();
 await page.locator('input[type=file]').waitFor();
 await page.screenshot({path:output+'/'+name+'-backup-import.png'});
 page.once('dialog',dialog=>dialog.accept());
 const load=page.waitForEvent('load');
 await page.locator('input[type=file]').setInputFiles({name:'fixture.json',mimeType:'application/json',buffer:Buffer.from(saved)});
 await load;
 await page.locator('.workspace').waitFor();
 const restored=await page.evaluate(()=>({project:localStorage.getItem('ig-section-projects'),note:localStorage.getItem('ig-dashboard-note'),token:JSON.parse(localStorage.getItem('itgirl-cloud-session')).access_token}));
 assert.deepEqual(restored,{project,note,token:'fixture'});
 }finally{await context.close()}
}
for(const [engine,launcher] of Object.entries({chromium,webkit}).filter(([engine])=>!process.env.VISUAL_ENGINE||engine===process.env.VISUAL_ENGINE)){
 const browser=await launcher.launch();
 try{
 for(const appearance of ['classic','editorial','digital'])for(const mode of ['light','dark'])for(const width of (process.env.VISUAL_WIDTHS||'390,1024,1440').split(',').map(Number)){
 const name=[engine,appearance,mode,width].join('-');
 const context=await browser.newContext({viewport:{width,height:900},colorScheme:mode});
 const page=await context.newPage();
 try{
 await context.route('https://*.supabase.co/**',r=>r.abort());
 await page.addInitScript(({appearance,mode})=>{localStorage.setItem('itgirl-interface-style-v1',appearance);localStorage.setItem('itgirl-foundation-v1',JSON.stringify({tasks:[],habits:[],folders:[],lists:[],theme:mode,accent:'#F4CEDD',size:'normal',density:'normal'}));localStorage.setItem('itgirl-cloud-session',JSON.stringify({access_token:'fixture',refresh_token:'fixture',expires_at:Math.floor(Date.now()/1000)+3600,expires_in:3600,user:{id:'fixture',email:'fixture@example.invalid'}}))},{appearance,mode});
 await page.goto(base);
 await page.locator('.workspace').waitFor({timeout:15000});
 // Discover navigation directly from the rendered app, not a fixed list of sections.
 const routes=await page.evaluate(()=>Array.from(new Set(Array.from(document.querySelectorAll('a[href^="#"]')).map(a=>a.getAttribute('href')).filter(h=>h&&h.length>1))));
 // The app also uses button-based navigation; derive its static route registry from source.
 const source=await import('node:fs/promises').then(fs=>fs.readFile('src/App.tsx','utf8'));
 const registry=source.match(/const NAV[^\n]+/g)?.[0]||'';
 for(const m of registry.matchAll(/key:\s*['"]([^'"]+)['"]/g))routes.push('#'+m[1]);
 assert.ok(routes.includes('#goals')&&routes.includes('#planner'),'Navigation discovery failed');
 for(const route of new Set(routes)){
 // A hash-only navigation stays in the mounted SPA; its internal route is initialized only on reload.
 // Force a new document per route so the screenshots actually exercise that route.
 await page.goto(base+'?visual-audit='+encodeURIComponent(route)+route);
 await page.locator('.workspace').waitFor();
 assert.equal(new URL(page.url()).hash,route,'Route did not mount: '+route);
 await page.evaluate(m=>document.documentElement.dataset.theme=m,mode);
 const slug=route.replace(/[^a-z0-9_-]/gi,'_');
 // Explore nested shared navigation as well as top-level tabs. Re-discover after every click.
 const seen=new Set();
 async function explore(depth=0){
 if(depth>8)throw Error(route+' navigation nesting exceeds safety limit');
 const groups=page.locator('.workspace [data-ui-subsections], .workspace [data-ui-segment], .workspace .tabs');
 const groupCount=await groups.count();
 for(let g=0;g<groupCount;g++){
 const group=groups.nth(g);
 if(!await group.isVisible())continue;
 const buttons=group.locator(':scope > button');
 const count=await buttons.count();
 if(!count)continue;
 const labels=await buttons.allTextContents();
 const signature=JSON.stringify([route,g,labels]);
 if(seen.has(signature))continue;
 seen.add(signature);
 for(let b=0;b<count;b++){
 if(!await buttons.nth(b).isEnabled())continue;
 await buttons.nth(b).click();
 const boxes=await buttons.evaluateAll(nodes=>nodes.map(n=>{const r=n.getBoundingClientRect();return {x:r.x,y:r.y,w:r.width,h:r.height}}));
 assert.ok(boxes.every(v=>v.w>0&&v.h>0&&Math.abs(v.y-boxes[0].y)<2),route+' navigation wraps '+JSON.stringify(boxes));
 await page.screenshot({path:output+'/'+name+'-'+slug+'-'+seen.size+'-'+g+'-'+b+'.png',fullPage:true});
 assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+2),route+' document overflow');
 await explore(depth+1);
 }
 }
 }
 await explore();
 if(route==='#goals'){
 await page.locator('.goal-subsections>button').first().click();
 await row(page,'.goal-status-switch>.inner-segment',3);
 await page.locator('.goal-subsections>button').nth(1).click();
 if(await page.locator('.goal-step-filter').count())await row(page,'.goal-step-filter',5);
 }
 await page.screenshot({path:output+'/'+name+'-'+slug+'.png',fullPage:true});
 assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+2),route+' document overflow');
 }
 await backupRoundTrip(browser,appearance,mode,width,name);
 }catch(e){errors.push(name+': '+e.message);await page.screenshot({path:output+'/'+name+'-failure.png',fullPage:true}).catch(()=>{});}
 finally{await context.close();}
 }
 }finally{await browser.close();}
}
assert.equal(errors.length,0,errors.join('\n'));
console.log('Goals visual geometry gate passed');
