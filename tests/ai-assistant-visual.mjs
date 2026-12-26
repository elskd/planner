import {chromium,webkit} from 'playwright';
import assert from 'node:assert/strict';
import {mkdir} from 'node:fs/promises';
await mkdir('visual-artifacts',{recursive:true});
const engine=process.env.VISUAL_ENGINE||'chromium',browser=await ({chromium,webkit})[engine].launch();
try{
 for(const width of [390,1440])for(const appearance of ['classic','editorial','digital']){
  const ctx=await browser.newContext({viewport:{width,height:900}});
  const page=await ctx.newPage();let mem='',sent=[],history=new Map();
  try{
   await ctx.route('https://*.supabase.co/**',r=>r.abort());
   await ctx.route('https://*.supabase.co/functions/v1/planner-ai',async r=>{
    const headers={'access-control-allow-origin':'*','access-control-allow-headers':'authorization, apikey, content-type','access-control-allow-methods':'POST, OPTIONS'};
    if(r.request().method()==='OPTIONS')return r.fulfill({status:204,headers});
    const body=r.request().postDataJSON();let result={};
    if(body.action==='workspace')result={memory:mem,budget:{limit_microusd:5000000,used_microusd:85,settled_microusd:85,month_start:'2026-12-01'}};
    else if(body.action==='models')result={models:['gpt-6.1-terra','gpt-6-luna'],default_model:'gpt-6.1-terra',voice_available:true};
    else if(body.action==='history')result={turns:history.get(body.chat)||[],more:false};
    else if(body.action==='memory'){mem=body.content;result={memory:mem};}
    else if(body.action==='conversation'){
     sent.push(body);const turn={id:'fixture-'+sent.length,created_at:new Date().toISOString(),user_text:body.message,assistant_text:'Синтетический ответ для проверки.',model:body.model,attachments:body.attachments.map(x=>x.name),proposals:[{id:'11111111-1111-4111-8111-111111111111',title:'Проверочная задача',date:'',goal_id:''}]};
     history.set(body.chat,[...(history.get(body.chat)||[]),turn]);result={turn};
    }else if(body.action==='clear'){history.delete(body.chat);result={cleared:true};}
    await r.fulfill({status:200,headers,json:result});
   });
   await page.addInitScript(({appearance})=>{
    localStorage.setItem('itgirl-interface-style-v1',appearance);
    localStorage.setItem('itgirl-foundation-v1',JSON.stringify({tasks:[],habits:[],folders:[],lists:[],theme:'light',accent:'#F4CEDD',size:'normal',density:'normal'}));
    localStorage.setItem('itgirl-cloud-session',JSON.stringify({access_token:'fixture',refresh_token:'fixture',expires_at:Math.floor(Date.now()/1000)+3600,expires_in:3600,user:{id:'fixture',email:'fixture@example.invalid'}}));
   },{appearance});
   await page.goto('http://127.0.0.1:4173/planner/#assistant');
   await page.getByRole('heading',{name:'ИИ-помощник',exact:true}).waitFor();
   await page.getByRole('button',{name:'Не хочется ничего делать',exact:true}).click();
   await page.getByText('Синтетический ответ для проверки.',{exact:true}).waitFor();
   assert.equal(sent[0].chat,'choose');assert.equal(sent[0].model,'gpt-6.1-terra');assert.equal(sent[0].context,'');
   const add=page.getByRole('button',{name:'Добавить',exact:true}); // click waits for the budget refresh to finish
   await add.click();await page.getByRole('button',{name:'Добавлено',exact:true}).waitFor();
   await page.getByRole('button',{name:'Память',exact:true}).click();
   await page.getByRole('textbox',{name:'Общая память помощника'}).fill('Синтетическая память');
   await page.getByRole('button',{name:'Сохранить',exact:true}).click();
   await page.getByText('Общая память сохранена.').waitFor();
   assert.equal(mem,'Синтетическая память');
   await page.getByRole('button',{name:'Закрыть память'}).click();
   await page.locator('.ai-tabs>button').last().click();
   await page.getByText('С чего начнём?',{exact:true}).waitFor();
   await page.getByRole('button',{name:'Модель OpenAI'}).click();
   await page.getByRole('button',{name:'GPT-6 Luna',exact:true}).click();
   await page.locator('.ai-composer input[type=file]').setInputFiles({name:'fixture.txt',mimeType:'text/plain',buffer:Buffer.from('Synthetic file')});
   await page.getByRole('textbox',{name:'Сообщение помощнику'}).fill('Проверка файла');
   await page.getByRole('button',{name:'Отправить сообщение'}).click();
   await page.getByText('Синтетический ответ для проверки.',{exact:true}).waitFor();
   assert.equal(sent[1].model,'gpt-6-luna');assert.equal(sent[1].chat,'free');assert.equal(sent[1].attachments[0].name,'fixture.txt');
   await page.locator('.ai-tabs>button').first().click();
   await page.getByText('Синтетический ответ для проверки.',{exact:true}).waitFor();
   assert.ok(await page.getByRole('button',{name:'Добавлено',exact:true}).isVisible());
   assert.equal(await page.locator('.ai-tabs>button').count(),5);
   const boxes=await page.locator('.ai-tabs>button').evaluateAll(nodes=>nodes.map(n=>n.getBoundingClientRect().y));
   assert.ok(boxes.every(y=>Math.abs(y-boxes[0])<2),'chat tabs wrap');
   assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+2),'document overflow');
   await page.screenshot({path:'visual-artifacts/'+engine+'-'+appearance+'-'+width+'.png',fullPage:true});
   console.log('PASS',engine,appearance,width);
  }finally{await ctx.close();}
 }
}finally{await browser.close();}
