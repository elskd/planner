import { chromium, webkit } from 'playwright';
import assert from 'node:assert/strict';
import { mkdir } from 'node:fs/promises';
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
for(const [engine,launcher] of Object.entries({chromium,webkit}).filter(([engine])=>!process.env.VISUAL_ENGINE||engine===process.env.VISUAL_ENGINE)){
 const browser=await launcher.launch();
 try{
 for(const appearance of ['classic','editorial','digital'])for(const mode of ['light','dark'])for(const width of (process.env.VISUAL_WIDTHS||'390,1024,1440').split(',').map(Number)){
 const name=[engine,appearance,mode,width].join('-');
 const context=await browser.newContext({viewport:{width,height:900},colorScheme:mode});
 const page=await context.newPage();
 try{
 await context.route('https://*.supabase.co/**',r=>r.abort());
 const aiHistory=new Map();let aiMemory='';
 await context.route('https://*.supabase.co/functions/v1/planner-ai',async route=>{
  const headers={'access-control-allow-origin':'*','access-control-allow-methods':'POST, OPTIONS','access-control-allow-headers':'authorization, apikey, content-type'};
  if(route.request().method()==='OPTIONS')return route.fulfill({status:204,headers});
  const body=route.request().postDataJSON();let result={};
  if(body.action==='workspace')result={memory:aiMemory,budget:{limit_microusd:5000000,used_microusd:85,settled_microusd:85,month_start:'2026-12-01'}};
  else if(body.action==='models')result={models:['gpt-6.1-terra','gpt-6-luna'],default_model:'gpt-6.1-terra',voice_available:true};
  else if(body.action==='history')result={turns:aiHistory.get(body.chat)||[],more:false};
  else if(body.action==='memory'){aiMemory=body.content;result={memory:aiMemory};}
  else if(body.action==='conversation'){
   const turn={id:'fixture-turn',user_text:body.message,assistant_text:'Синтетический ответ для проверки интерфейса.',model:body.model,created_at:new Date().toISOString(),attachments:[],proposals:[{id:'11111111-1111-4111-8111-111111111111',title:'Проверочная задача',date:'',goal_id:''}]};
   aiHistory.set(body.chat,[turn]);result={turn};
  }else if(body.action==='clear'){aiHistory.delete(body.chat);result={cleared:true};}
  return route.fulfill({status:200,headers,json:result});
 });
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
 for(const route of [...new Set(routes)].sort((a,b)=>a==='#challenges'?-1:b==='#challenges'?1:0)){
 // Force a full navigation: hash-only page.goto does not reinitialize the React route.
 await page.goto(base+'?visual='+encodeURIComponent(route)+route);
 await page.locator('.workspace').waitFor();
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
 if(route==='#assistant'){
 await page.locator('.ai-tabs>button').first().click();
 await page.getByRole('button',{name:'Не хочется ничего делать',exact:true}).click();
 await page.getByText('Синтетический ответ для проверки интерфейса.').waitFor();
 assert.equal(await page.getByRole('button',{name:'Добавить',exact:true}).count(),1);
 await page.getByRole('button',{name:'Добавить',exact:true}).click();
 await page.getByRole('button',{name:'Добавлено',exact:true}).waitFor();
 await page.getByRole('button',{name:'Память',exact:true}).click();
 await page.getByRole('textbox',{name:'Общая память помощника'}).fill('Синтетическая память');
 await page.getByRole('button',{name:'Сохранить',exact:true}).click();
 await page.getByText('Общая память сохранена.').waitFor();
 await page.getByRole('button',{name:'Закрыть память'}).click();
 await page.locator('.ai-tabs>button').last().click();
 await page.getByText('С чего начнём?',{exact:true}).waitFor();
 await page.locator('.ai-tabs>button').first().click();
 await page.getByText('Синтетический ответ для проверки интерфейса.').waitFor();
 }
 if(route==='#challenges'){
 if(width<=760)assert.ok(await page.evaluate(()=>{const header=document.querySelector('.workspace>.topline').getBoundingClientRect(),heading=document.querySelector('.workspace main>.page-heading h1').getBoundingClientRect();return heading.top>=header.bottom-1}),'Challenge heading overlaps header');
 await page.getByRole('button',{name:'Челлендж',exact:true}).click();
 await page.getByPlaceholder('Накопить 250 000 ₽ за месяц').fill('Накопить 250 000 ₽ за месяц');
 const dialog=page.getByRole('dialog',{name:'Новый челлендж'});
 const bounds=await dialog.locator('.ch-two .ch-date-field').evaluateAll(nodes=>nodes.map(n=>{const box=n.getBoundingClientRect(),label=n.parentElement.getBoundingClientRect(),input=n.querySelector('input').getBoundingClientRect();return {left:box.left,right:box.right,labelLeft:label.left,labelRight:label.right,inputRight:input.right}}));
 assert.equal(bounds.length,2);
 assert.ok(bounds.every(b=>b.left>=b.labelLeft-1&&b.right<=b.labelRight+1&&b.inputRight<=b.right+1),'date field overflow '+JSON.stringify(bounds));
 assert.ok(bounds[0].right<bounds[1].left,'date fields overlap');
 await dialog.getByLabel('Категория',{exact:true}).fill('Финансы');
 await dialog.getByRole('button',{name:'Далее',exact:true}).click();
 const target=dialog.getByLabel('Цель',{exact:true});
 await target.fill('');
 assert.equal(await target.inputValue(),'','numeric input cannot be cleared');
 await target.pressSequentially('0120000');
 assert.equal(await target.inputValue(),'120000','leading zero remains');
 await target.fill('250000');
 await dialog.getByRole('button',{name:'Далее',exact:true}).click();
 await dialog.getByRole('button',{name:'Далее',exact:true}).click();
 await page.getByRole('dialog',{name:'Новый челлендж'}).getByRole('button',{name:'Создать челлендж',exact:true}).click();
 await page.getByRole('button',{name:'Записать прогресс',exact:true}).click();
 await page.getByLabel('Значение',{exact:true}).fill('85000');
 await page.getByRole('button',{name:'Сохранить',exact:true}).click();
 await page.getByRole('button',{name:'Обзор',exact:true}).click();
 await page.locator('.ch-hero strong').first().waitFor();
 assert.match(await page.locator('.ch-hero strong').first().innerText(),/85\s000/);
 assert.equal(await page.locator('.ch-hero [role=progressbar]').first().getAttribute('aria-valuenow'),'34');
 assert.ok(await page.locator('.ch-panel').evaluate(n=>n.getBoundingClientRect().width<=innerWidth+2),'Challenge panel overflow');
 await page.screenshot({path:output+'/'+name+'-challenge-detail.png',fullPage:true});
 await page.getByRole('button',{name:'Закрыть',exact:true}).last().click();
 await page.getByRole('button',{name:'Список',exact:true}).click();
 await page.getByRole('button',{name:'Карточки',exact:true}).click();
 await page.getByRole('button',{name:'Галерея',exact:true}).click();
 await page.locator('.ch-card').first().waitFor();
 }
 if(route==='#goals'){
 await page.locator('.goal-subsections>button').first().click();
 await row(page,'.goal-status-switch>.inner-segment',3);
 await page.locator('.goal-subsections>button').nth(1).click();
 if(await page.locator('.goal-step-filter').count())await row(page,'.goal-step-filter',5);
 }
 await page.screenshot({path:output+'/'+name+'-'+slug+'.png',fullPage:true});
 assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+2),route+' document overflow');
 }
 }catch(e){errors.push(name+': '+e.message);await page.screenshot({path:output+'/'+name+'-failure.png',fullPage:true}).catch(()=>{});}
 finally{await context.close();}
 }
 }finally{await browser.close();}
}
assert.equal(errors.length,0,errors.join('\n'));
console.log('Goals visual geometry gate passed');
