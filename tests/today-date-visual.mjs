import { chromium, webkit } from 'playwright';
import assert from 'node:assert/strict';
import { mkdir } from 'node:fs/promises';
const out='visual-artifacts';await mkdir(out,{recursive:true});
const local=d=>[d.getFullYear(),String(d.getMonth()+1).padStart(2,'0'),String(d.getDate()).padStart(2,'0')].join('-');
const now=new Date(),prev=new Date(now);prev.setDate(now.getDate()-1);
const today=local(now),yesterday=local(prev);
const task=(id,title,date)=>({id,title,date,start:'',end:'',priority:'',listId:'',folderId:'',completed:false,notes:'',createdAt:Date.now()});
const tasks=[task('today-test','Today fixture',today),task('yesterday-test','Yesterday fixture',yesterday)];
for(const [name,launcher] of Object.entries({chromium,webkit}).filter(([n])=>!process.env.VISUAL_ENGINE||n===process.env.VISUAL_ENGINE)){
 const browser=await launcher.launch();
 try{for(const appearance of ['classic','editorial','digital'])for(const theme of ['light','dark'])for(const width of [390,1024,1440]){
  const context=await browser.newContext({viewport:{width,height:900},colorScheme:theme});const page=await context.newPage();const id=[name,appearance,theme,width].join('-');
  try{
   await context.route('https://**/*.supabase.co/**',route=>route.abort());await context.route('https://*.supabase.co/**',route=>route.abort());
   await page.addInitScript(({appearance,theme,tasks})=>{localStorage.setItem('itgirl-interface-style-v1',appearance);localStorage.setItem('itgirl-last-page','today');localStorage.setItem('itgirl-foundation-v1',JSON.stringify({tasks,habits:[],folders:[],lists:[],theme,accent:'#F4CEDD',size:'normal',density:'normal'}));localStorage.setItem('itgirl-cloud-session',JSON.stringify({access_token:'fixture',refresh_token:'fixture',expires_at:Math.floor(Date.now()/1000)+3600,expires_in:3600,user:{id:'fixture',email:'fixture@example.invalid'}}))},{appearance,theme,tasks});
   await page.goto('http://127.0.0.1:4173/planner/#today');await page.locator('.workspace').waitFor();
   const heading=page.locator('.page-heading'),trigger=heading.getByRole('button',{name:'Выбрать день'});await trigger.click();
   const picker=page.getByRole('dialog',{name:'Выбрать день'});await picker.waitFor();const bounds=await picker.boundingBox();assert.ok(bounds&&bounds.x>=0&&bounds.y>=0&&bounds.x+bounds.width<=width+1&&bounds.y+bounds.height<=901,id+' picker overflow');
   await page.screenshot({path:out+'/'+id+'-open.png',fullPage:false});
   const expected=prev.toLocaleDateString('ru-RU',{day:'numeric',month:'long',year:'numeric'});const day=picker.getByRole('button',{name:expected,exact:true});
   if(!await day.count()){await picker.getByRole('button',{name:'Предыдущий месяц'}).click()}
   await day.click();await picker.waitFor({state:'hidden'});
   assert.ok(await page.locator('.task-swipe-shell[data-task-id="yesterday-test"]').count());assert.equal(await page.locator('.task-swipe-shell[data-task-id="today-test"]').count(),0);
   const reset=heading.getByRole('button',{name:'Сегодня',exact:true});assert.equal(await reset.locator('svg').count(),1);await page.screenshot({path:out+'/'+id+'-selected.png',fullPage:false});await reset.click();
   assert.ok(await page.locator('.task-swipe-shell[data-task-id="today-test"]').count());assert.equal(await page.locator('.task-swipe-shell[data-task-id="yesterday-test"]').count(),0);
   assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+2),id+' document overflow');
  }catch(e){await page.screenshot({path:out+'/'+id+'-failure.png',fullPage:false}).catch(()=>{});throw e}finally{await context.close()}
 }}finally{await browser.close()}
}
console.log('Today date selector passed visual geometry and navigation checks');
