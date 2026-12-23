import assert from 'node:assert/strict';
import {makeBackup,parseBackup,persistBackup} from '../src/backup';
import {INITIAL} from '../src/model';
class MemoryStorage {
 values=new Map<string,string>(); failKey='';
 getItem(k:string){return this.values.get(k)??null}
 setItem(k:string,v:string){if(k===this.failKey)throw Error('quota');this.values.set(k,v)}
 removeItem(k:string){this.values.delete(k)}
}
const old=new MemoryStorage();
const project=JSON.stringify([{id:'p',title:'Проект',steps:[{id:'step',title:'Действие',done:true}]}]);
old.setItem('ig-section-projects',project);old.setItem('ig-section-year',JSON.stringify([{id:'y',title:'Цикл',steps:[]}]));old.setItem('ig-dashboard-note','Моя заметка');old.setItem('itgirl-goal-covers-v1','{"g":"image"}');old.setItem('itgirl-interface-style-v1','digital');old.setItem('itgirl-cloud-session','secret');
const backup=parseBackup(JSON.stringify(makeBackup(INITIAL,old)));
assert.equal(backup.device?.['ig-section-projects'],project);assert.equal(backup.device?.['itgirl-cloud-session'],undefined);
const restored=new MemoryStorage();restored.setItem('itgirl-cloud-session','different');restored.setItem('ig-section-challenges','[]');persistBackup(backup,restored);
assert.equal(restored.getItem('ig-section-projects'),project);assert.equal(restored.getItem('ig-section-year'),old.getItem('ig-section-year'));assert.equal(restored.getItem('ig-dashboard-note'),'Моя заметка');assert.equal(restored.getItem('itgirl-goal-covers-v1'),'{"g":"image"}');assert.equal(restored.getItem('itgirl-interface-style-v1'),'digital');assert.equal(restored.getItem('itgirl-cloud-session'),'different');assert.equal(restored.getItem('ig-section-challenges'),null);
persistBackup(parseBackup(JSON.stringify({version:1,data:INITIAL})),restored);assert.equal(restored.getItem('ig-section-projects'),project);
assert.throws(()=>parseBackup(JSON.stringify({version:2,data:INITIAL,device:{'ig-section-projects':'not json'}})));
assert.throws(()=>parseBackup(JSON.stringify({version:2,data:{...INITIAL,tasks:[{}]},device:{}})));
const tampered=parseBackup(JSON.stringify({version:2,data:INITIAL,device:{'itgirl-cloud-session':'hijack'}}));persistBackup(tampered,restored);assert.equal(restored.getItem('itgirl-cloud-session'),'different');
const failing=new MemoryStorage();failing.setItem('itgirl-foundation-v1','before');failing.setItem('ig-section-projects','before-project');failing.failKey='ig-section-year';assert.throws(()=>persistBackup(backup,failing));assert.equal(failing.getItem('itgirl-foundation-v1'),'before');assert.equal(failing.getItem('ig-section-projects'),'before-project');
console.log('Backup regression tests passed: round trip, legacy files, credential isolation, invalid records, rollback.');
