import { chromium, webkit } from 'playwright';
import assert from 'node:assert/strict';
import { mkdir } from 'node:fs/promises';
const out='visual-artifacts';await mkdir(out,{recursive:true});
const today=new Date().toLocaleDateString('sv-SE');
const task={id:'fixture-task',title:'Задача для проверки корзины',date:today,start:'',end:'',priority:'',listId:'fixture-list',folderId:'',completed:false,notes:'Проверка',createdAt:Date.now()};
for(const [engine,launcher] of Object.entries({chromium,webkit}).filter(([n])=>!process.env.VISUAL_ENGINE||n===process.env.VISUAL_ENGINE)){
 const browser=await launcher.launch();
 try{for(const appearance of ['classic','editorial','digital'])for(const theme of ['light','dark'])for(const width of (process.env.VISUAL_WIDTHS||'390,1024,1440').split(',').map(Number)){
 const context=await browser.newContext({viewport:{width,height:900},colorScheme:theme});const page=await context.newPage();const id=[engine,appearance,theme,width].join('-');
 try{
 await context.route('https://*.supabase.co/**',r=>r.abort());
 await page.addInitScript(({appearance,theme,task})=>{localStorage.setItem('itgirl-interface-style-v1',appearance);localStorage.setItem('itgirl-foundation-v1',JSON.stringify({tasks:[task],habits:[],folders:[],lists:[{id:'fixture-list',name:'Мой список',folderId:''}],theme,accent:'#F4CEDD',size:'normal',density:'normal'}));localStorage.setItem('itgirl-cloud-session',JSON.stringify({access_token:'fixture',refresh_token:'fixture',expires_at:Math.floor(Date.now()/1000)+3600,expires_in:3600,user:{id:'fixture',email:'fixture@example.invalid'}}))},{appearance,theme,task});
 await page.goto('http://127.0.0.1:4173/planner/#today');await page.locator('.workspace').waitFor();
 const sidebar=page.locator('.sidebar');
 const swipe=async (x,y,dx,dy)=>page.evaluate(async ({x,y,dx,dy})=>{const target=document.elementFromPoint(x,y)||document.body;const fire=(name,a,b)=>{const event=new Event(name,{bubbles:true,cancelable:true});Object.defineProperty(event,'touches',{value:name==='touchend'?[]:[{clientX:a,clientY:b}]});target.dispatchEvent(event)};fire('touchstart',x,y);for(let i=1;i<=5;i++){fire('touchmove',x+dx*i/5,y+dy*i/5);await new Promise(r=>setTimeout(r,15))}fire('touchend',x+dx,y+dy)},{x,y,dx,dy});
 if(width<=740){await swipe(8,250,10,160);assert.equal(await sidebar.isVisible(),false);await swipe(8,250,180,4);await sidebar.waitFor({state:'visible'});await page.screenshot({path:out+'/'+id+'-menu.png'});}
 else await sidebar.waitFor({state:'visible'});
 const list=sidebar.getByRole('button',{name:'Мой список',exact:true});const trash=sidebar.getByRole('button',{name:'Корзина',exact:true});
 const positions=await Promise.all([list.boundingBox(),trash.boundingBox()]);assert.ok(positions[1].y>positions[0].y);
 await list.click();await page.locator('.task-swipe-shell[data-task-id="fixture-task"]').waitFor();await page.evaluate(()=>window.dispatchEvent(new CustomEvent('planner:delete-task',{detail:{id:'fixture-task',direct:true}})));
 await page.locator('.task-swipe-shell[data-task-id="fixture-task"]').waitFor({state:'detached'});
 if(width<=740)await page.getByRole('button',{name:'Открыть меню',exact:true}).click();await trash.click();
 await page.locator('.trash-row').waitFor();await page.screenshot({path:out+'/'+id+'-trash.png'});
 assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+2));
 await page.getByRole('button',{name:'Удалить навсегда '+task.title}).click();await page.getByRole('dialog').getByRole('button',{name:'Отмена'}).click();await page.getByRole('button',{name:'Восстановить '+task.title}).click();
 await page.getByText('Корзина пуста').waitFor();
 if(width<=740){await swipe(8,250,180,4);await page.locator('.page-heading h1').filter({hasText:'Мой список'}).waitFor();}
 else await list.click();
 await page.locator('.task-swipe-shell[data-task-id="fixture-task"]').waitFor();
 }catch(e){await page.screenshot({path:out+'/'+id+'-failure.png'}).catch(()=>{});throw e}finally{await context.close()}
 }}finally{await browser.close()}
}
console.log('Trash and mobile navigation visual checks passed');
