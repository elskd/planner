import { chromium, webkit } from 'playwright';
import assert from 'node:assert/strict';
import { mkdir } from 'node:fs/promises';
const out='visual-artifacts';await mkdir(out,{recursive:true});
const habit={id:'habit-fixture',title:'Рано вставать',target:1,unit:'раз',kind:'check',frequency:'daily',logs:{},createdAt:Date.now(),icon:'icon:Sun',category:'Режим сна'};
const goals=['Заработать 150к','Пройти обучение','Очень длинное название цели для проверки переноса и выравнивания'].map((title,i)=>({id:'goal'+i,title,description:'',deadline:'',results:[],taskIds:[],status:'active'}));
for(const [name,launcher] of Object.entries({chromium,webkit}).filter(([n])=>!process.env.VISUAL_ENGINE||n===process.env.VISUAL_ENGINE)){
 const browser=await launcher.launch();
 try{for(const appearance of ['classic','editorial','digital'])for(const theme of ['light','dark'])for(const width of [390,1024,1440]){
  const context=await browser.newContext({viewport:{width,height:900},colorScheme:theme});const page=await context.newPage();const id=[name,appearance,theme,width].join('-');
  try{
   await context.route('https://**/*.supabase.co/**',route=>route.abort());await context.route('https://*.supabase.co/**',route=>route.abort());
   await page.addInitScript(({appearance,theme,habit,goals})=>{localStorage.setItem('itgirl-interface-style-v1',appearance);localStorage.setItem('itgirl-last-page','today');localStorage.setItem('itgirl-foundation-v1',JSON.stringify({tasks:[],habits:[habit],goals,goalLinks:[{id:'habit-goal',goalId:'goal0',sourceType:'habit',sourceId:habit.id,createdAt:Date.now()}],folders:[],lists:[],theme,accent:'#F4CEDD',size:'normal',density:'normal'}));localStorage.setItem('itgirl-cloud-session',JSON.stringify({access_token:'fixture',refresh_token:'fixture',expires_at:Math.floor(Date.now()/1000)+3600,expires_in:3600,user:{id:'fixture',email:'fixture@example.invalid'}}))},{appearance,theme,habit,goals});
   await page.goto('http://127.0.0.1:4173/planner/#today');await page.locator('.workspace').waitFor();
   // Guard both the shared habit picker and its task-editor reference against nested borders.
   await page.locator('button[title="Новая задача"]').click();
   const taskForm=page.locator('.clean-task-form');await taskForm.waitFor();
   const rows=taskForm.locator('.gt-group .gt-row').filter({has:page.locator('.clean-field')});assert.equal(await rows.count(),2);
   for(const row of await rows.all()){const geometry=await row.evaluate(el=>{const f=el.querySelector('.clean-field'),b=f.querySelector('button'),g=el.parentElement;const r=el.getBoundingClientRect(),l=el.querySelector('.gt-label').getBoundingClientRect(),br=b.getBoundingClientRect();return {group:getComputedStyle(g).borderTopWidth,field:getComputedStyle(f).borderTopWidth,button:getComputedStyle(b).borderTopWidth,fieldBg:getComputedStyle(f).backgroundColor,center:Math.abs((l.top+l.bottom-br.top-br.bottom)/2),gap:br.left-l.right,overflow:br.right>r.right+1}});assert.ok(geometry.group==='1px'&&geometry.field==='0px'&&geometry.button==='0px'&&geometry.center<=2&&geometry.gap>=-1&&!geometry.overflow,id+' task grouped field '+JSON.stringify(geometry))}
   await page.screenshot({path:out+'/'+id+'-task.png',fullPage:false,animations:'disabled'});
   await taskForm.getByRole('button',{name:'Отмена',exact:true}).click();await taskForm.waitFor({state:'hidden'});
   const edit=async()=>{await page.locator('.habit-row').filter({hasText:habit.title}).click({button:'right'});await page.getByRole('menuitem',{name:'Редактировать'}).click();await page.locator('.habit-editor-form').waitFor()};
   await edit();
   const form=page.locator('.habit-editor-form'),trigger=form.getByRole('button',{name:'Связанные цели'}),row=form.locator('.gt-row'),group=form.locator('.gt-group');
   assert.equal((await trigger.innerText()).trim(),goals[0].title);
   const geom=await row.evaluate(el=>{const a=el.querySelector('.gt-label').getBoundingClientRect(),b=el.querySelector('button').getBoundingClientRect(),r=el.getBoundingClientRect(),g=el.parentElement;return {gap:b.left-a.right,center:Math.abs((a.top+a.bottom-b.top-b.bottom)/2),height:r.height,border:getComputedStyle(g).borderTopWidth,radius:getComputedStyle(g).borderRadius,overflow:b.right>r.right+1||a.left<r.left-1}});assert.ok(geom.gap>=-1&&geom.center<=2&&geom.height>=44&&geom.border==='1px'&&!geom.overflow,id+JSON.stringify(geom));
   await page.screenshot({path:out+'/'+id+'-edit.png',fullPage:false,animations:'disabled'});
   await trigger.click();const search=page.getByRole('textbox',{name:'Поиск',exact:true});await search.waitFor();const bounds=await search.boundingBox();assert.ok(bounds&&bounds.x>=0&&bounds.x+bounds.width<=width+1&&bounds.y>=0&&bounds.y+bounds.height<=901,id+' picker overflow');
   assert.equal(await page.getByRole('checkbox',{name:goals[0].title,exact:true}).getAttribute('aria-checked'),'true');
   await page.screenshot({path:out+'/'+id+'-menu.png',fullPage:false,animations:'disabled'});
   await search.fill('обучение');assert.equal(await page.getByRole('checkbox',{name:goals[0].title,exact:true}).count(),0);
   await page.getByRole('checkbox',{name:goals[1].title,exact:true}).click();
   await page.keyboard.press('Escape');await search.waitFor({state:'hidden'});assert.equal((await trigger.innerText()).trim(),'Выбрано: 2');
   await form.getByRole('button',{name:'Сохранить',exact:true}).click();await form.waitFor({state:'hidden'});
   await edit();assert.equal((await trigger.innerText()).trim(),'Выбрано: 2');
   await trigger.click();await page.getByRole('checkbox',{name:'Без связи',exact:true}).click();await page.keyboard.press('Escape');assert.equal((await trigger.innerText()).trim(),'Без связи');
   await form.getByRole('button',{name:'Отмена',exact:true}).click();await form.waitFor({state:'hidden'});
   await page.locator('button[title="Добавить привычку"]').click();await form.waitFor();assert.equal((await trigger.innerText()).trim(),'Без связи');await page.screenshot({path:out+'/'+id+'-new.png',fullPage:false,animations:'disabled'});await trigger.click();await search.waitFor();await page.screenshot({path:out+'/'+id+'-new-menu.png',fullPage:false,animations:'disabled'});await page.keyboard.press('Escape');await form.getByRole('button',{name:'Отмена',exact:true}).click();await form.waitFor({state:'hidden'});
  }catch(e){await page.screenshot({path:out+'/'+id+'-failure.png',fullPage:false,animations:'disabled'}).catch(()=>{});throw e}finally{await context.close()}
 }}finally{await browser.close()}
}
console.log('Habit goal pickers passed visual geometry and linking checks');
