import {INITIAL, type Store} from './model';

// Explicit allow-list: exclude cloud session credentials, account IDs, sync baselines
// and unrelated websites' storage. Keep device preferences and legacy user records.
export const BACKUP_KEYS = [
 'ig-section-projects','ig-section-challenges','ig-section-year','ig-section-her',
 'itgirl-goal-covers-v1','ig-dashboard-note','ig-dashboard-inspiration','ig-dashboard-v1',
 'itgirl-interface-style-v1','itgirl-calendar-view','itgirl-goal-uncategorized-fold',
 'ig-project-view','ig-project-prefs','planner.planWorkspace.settings.v1','planner.taskWorkspace.settings.v1',
 'ig-task-sub','itgirl-today-habit-view','itgirl-today-routine-grouped','itgirl-planner-tab',
 'itgirl-today-sort','ig-pane-left','ig-pane-right','ig-plan-mode','ig-plan-day-sort',
] as const;
const FOUNDATION='itgirl-foundation-v1';
type StorageLike=Pick<Storage,'getItem'|'setItem'|'removeItem'>;
export type PlannerBackup = {version:1|2; exportedAt?:string; data:Store; device?:Record<string,string|null>};
const object=(x:unknown):x is Record<string,unknown>=>x!==null&&typeof x==='object'&&!Array.isArray(x);
const identified=(x:unknown)=>object(x)&&typeof x.id==='string'&&x.id.length>0;

export function makeBackup(store:Store, storage:StorageLike, now=new Date()):PlannerBackup {
 return {version:2, exportedAt:now.toISOString(),data:store,device:Object.fromEntries(BACKUP_KEYS.map(key=>[key,storage.getItem(key)]))};
}

export function parseBackup(text:string):PlannerBackup {
 const parsed:unknown=JSON.parse(text);
 if(!object(parsed)||(parsed.version!==1&&parsed.version!==2)||!object(parsed.data))throw Error('format');
 const d=parsed.data;
 if(!['tasks','habits','folders','lists'].every(k=>Array.isArray(d[k])&&(d[k] as unknown[]).every(identified)))throw Error('records');
 if(!(d.tasks as unknown[]).every(t=>object(t)&&typeof t.title==='string'&&typeof t.completed==='boolean')||!(d.habits as unknown[]).every(h=>object(h)&&typeof h.title==='string'&&object(h.logs)))throw Error('records');
 const device:Record<string,string|null>={};
 if(parsed.version===2){
  if(!object(parsed.device))throw Error('device');
  for(const key of BACKUP_KEYS){
   if(!(key in parsed.device))continue; // tolerate earlier v2 files and preserve omitted keys
   const value=parsed.device[key];
   if(value!==null&&typeof value!=='string')throw Error('device');
   if(typeof value==='string'&&key.startsWith('ig-section-')){
    const records:unknown=JSON.parse(value);
    if(!Array.isArray(records)||!records.every(r=>identified(r)&&object(r)&&typeof r.title==='string'&&Array.isArray(r.steps)))throw Error('section');
   }
   if(typeof value==='string'&&key==='itgirl-goal-covers-v1'&&!object(JSON.parse(value)))throw Error('covers');
   device[key]=value;
  }
 }
 return {version:parsed.version,data:{...INITIAL,...d} as Store,...(parsed.version===2?{device}:{})};
}

// Apply only after the user confirms an import. Roll back every already-written key
// on quota/IO failure and do not touch the live React state until this succeeds.
export function persistBackup(backup:PlannerBackup,storage:StorageLike):void{
 const changes:Record<string,string|null>={[FOUNDATION]:JSON.stringify(backup.data)};
 if(backup.version===2&&backup.device)for(const key of BACKUP_KEYS)if(key in backup.device)changes[key]=backup.device[key];
 const prior=Object.fromEntries(Object.keys(changes).map(k=>[k,storage.getItem(k)]));
 const written:string[]=[];
 const write=(key:string,value:string|null)=>value===null?storage.removeItem(key):storage.setItem(key,value);
 try{for(const [key,value] of Object.entries(changes)){write(key,value);written.push(key)}}
 catch(error){for(const key of written.reverse())write(key,prior[key]);throw error}
}
