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
for(const [engine,launcher] of Object.entries({chromium,webkit})){
 const browser=await launcher.launch();
 try{
 for(const appearance of ['classic','editorial','digital'])for(const mode of ['light','dark'])for(const width of [390,1024,1440]){
 const name=[engine,appearance,mode,width].join('-');
 const context=await browser.newContext({viewport:{width,height:900},colorScheme:mode});
 const page=await context.newPage();
 try{
 await page.addInitScript(a=>localStorage.setItem('itgirl-interface-style-v1',a),appearance);
 await page.goto(base+'#goals');
 await page.locator('.goal-subsections').waitFor({timeout:15000});
 // Force theme for isolated geometry checks; no personal storage or credentials.
 await page.evaluate(m=>document.documentElement.dataset.theme=m,mode);
 await page.screenshot({path:output+'/'+name+'-goals.png',fullPage:true});
 await row(page,'.goal-subsections',3);
 await row(page,'.goal-status-switch>.inner-segment',3);
 await page.locator('.goal-subsections>button').nth(1).click();
 await page.screenshot({path:output+'/'+name+'-steps.png',fullPage:true});
 await row(page,'.goal-subsections',3);
 if(await page.locator('.goal-step-filter').count())await row(page,'.goal-step-filter',5);
 await page.locator('.goal-subsections>button').nth(2).click();
 await page.screenshot({path:output+'/'+name+'-wins.png',fullPage:true});
 await row(page,'.goal-subsections',3);
 assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+2),'document overflow');
 }catch(e){errors.push(name+': '+e.message);await page.screenshot({path:output+'/'+name+'-failure.png',fullPage:true}).catch(()=>{});}
 finally{await context.close();}
 }
 }finally{await browser.close();}
}
assert.equal(errors.length,0,errors.join('\n'));
console.log('Goals visual geometry gate passed');
