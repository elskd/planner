export type Priority='MIT'|'High'|'Buffer'|'Urgent'|'';
export type Subtask={id:string;title:string;completed:boolean};
export type Task={telegramReminderOffsets?:number[];telegramSnoozeAt?:string;telegramSnoozeSchedule?:string;skipped?:boolean;planFocusId?:string;planningPeriodId?:string;completedAt?:number;excludedGoalIds?:string[];reminder?:string;reminderSent?:string;tags?:string[];endDate?:string;repeat?:'daily'|'weekly'|'monthly'|'yearly'|'weekdays';seriesId?:string;traitIds?:string[];xp?:number;subtasks?:Subtask[];id:string;title:string;date:string;start:string;end:string;priority:Priority;listId:string;folderId:string;completed:boolean;notes:string;createdAt:number};
export type Habit={skipped?:string[];icon?:string;traitIds?:string[];xp?:number;kind?:'check'|'count'|'quantity';category?:string;frequency?:'daily'|'days'|'week'|'month';days?:number[];frequencyTarget?:number;id:string;title:string;target:number;unit:string;logs:Record<string,number>;createdAt:number};
export type Folder={color?:string;pinned?:boolean;id:string;name:string;expanded:boolean};
export type TaskList={pinned?:boolean;color?:string;xp?:number;id:string;name:string;folderId:string};
export type Mode='light'|'dark'|'system';
export type Goal={status?:'active'|'achieved'|'archived';categoryId?:string;startDate?:string;createdAt?:number;order?:number;progressMode?:'kr'|'weighted';actions?:GoalAction[];completedAt?:number;completionSnapshot?:{progress:number;kr:number;ap:number;showedUp:number;completedResults?:number;totalResults?:number;actions?:GoalAction[];tasks?:Task[];habits?:Habit[];regularActions?:RegularAction[]};traitIds?:string[];parentId?:string;habitIds?:string[];group?:string;xp?:number;id:string;title:string;description:string;deadline:string;results:{id:string;title:string;target:number;value:number;kind?:'check'|'number';start?:number;unit?:string;completed?:boolean;history?:GoalResultHistory[]}[];taskIds:string[]};
export type Note={id:string;title:string;body:string;folderId:string;pinned:boolean;updatedAt:number};
export type NoteFolder={id:string;name:string;parentId:string};
export type Character={name:string;photo:string;taskXP:number;habitXP:number;goalXP:number;levelXP:number;traits:{id:string;name:string;color:string;source:'task'|'habit'|'goal'}[]};
export type PlanItem={id:string;title:string;completed:boolean;date:string};
export type PeriodPlan={focusCompleted?:boolean;id:string;focus:string;items:PlanItem[]};
export type Routine={trackingStart?:string;id:string;title:string;listId?:string;icon:string;days:number[];items:{id:string;title:string}[];logs:Record<string,string[]>};
export type TrashedTask=Task & {deletedAt:number};
export type Store={gratitude?:Record<string,{items:string[];createdAt:number}>;habitCategoryEmojis?:Record<string,string>;challenges?:import('./challengeModel').Challenge[];challengeLegacyIds?:string[];trash?:TrashedTask[];routines?:Routine[];priorityColors?:Partial<Record<'MIT'|'High'|'Buffer'|'Urgent',{bg:string;fg:string}>>;goalCategories?:GoalCategory[];mainGoalId?:string;goalLinks?:GoalLink[];goalAttendance?:GoalAttendance[];regularActions?:RegularAction[];plans?:PeriodPlan[];tagNames?:string[];homePage?:string;mobileTabs?:string[];character?:Character;notes?:Note[];noteFolders?:NoteFolder[];goals?:Goal[];tasks:Task[];habits:Habit[];folders:Folder[];lists:TaskList[];theme:Mode;accent:string;size:'normal'|'large';density:'normal'|'compact'};
export const INITIAL:Store={tasks:[],trash:[],habits:[],folders:[],lists:[],theme:'light',accent:'#F4CEDD',size:'normal',density:'normal'};
// A damaged or missing cache must not become a deletion of all cloud records.
function validCollection(value:unknown):boolean{
 if(!Array.isArray(value))return false;
 const ids=new Set<string>();
 return value.every(row=>{if(!row||typeof row.id!=='string'||!row.id||ids.has(row.id))return false;ids.add(row.id);return true});
}
function confirmedLocalBase():Partial<Store>|null{
 try{
  const session=JSON.parse(localStorage.getItem('itgirl-cloud-session')||'null');
  if(typeof session?.user?.id!=='string'||!session.user.id)return null;
  const row=JSON.parse(localStorage.getItem('itgirl-cloud-base-'+session.user.id)||'null');
  if(!Number.isSafeInteger(row?.revision)||row.revision<1)return null;
  const data=row.data;
  if(!data||!['tasks','habits','folders','lists'].every(k=>validCollection(data[k])))return null;
  return data;
 }catch{return null}
}
export function load():Store{
 const base=confirmedLocalBase();
 let raw:string|null=null;
 try{
  raw=localStorage.getItem('itgirl-foundation-v1');
  if(raw){
   const o=JSON.parse(raw) as Partial<Store>;
   if(o&&typeof o==='object'&&!Array.isArray(o)){
    const damaged=!['tasks','habits','folders','lists'].every(k=>validCollection(o[k as keyof Store]));
    if(damaged&&base){try{if(!localStorage.getItem('itgirl-foundation-corrupt-cache'))localStorage.setItem('itgirl-foundation-corrupt-cache',raw)}catch{}return {...INITIAL,...base}}
    return {...INITIAL,...(damaged?base:null),...o,
     tasks:validCollection(o.tasks)?o.tasks!:base?.tasks||[],
     trash:validCollection(o.trash)?o.trash!:base?.trash||[],
     habits:validCollection(o.habits)?o.habits!:base?.habits||[],
     folders:validCollection(o.folders)?o.folders!:base?.folders||[],
     lists:validCollection(o.lists)?o.lists!:base?.lists||[]};
   }
  }
 }catch{}
 if(raw!==null){try{if(!localStorage.getItem('itgirl-foundation-corrupt-cache'))localStorage.setItem('itgirl-foundation-corrupt-cache',raw)}catch{}}
 return base?{...INITIAL,...base}:INITIAL;
}
export function localDate(d=new Date()):string{return [d.getFullYear(),String(d.getMonth()+1).padStart(2,'0'),String(d.getDate()).padStart(2,'0')].join('-')}
export function asDate(s:string):Date{const [y,m,d]=s.split('-').map(Number);return new Date(y,m-1,d)}
export function monday(d:Date):Date{const x=new Date(d.getFullYear(),d.getMonth(),d.getDate());x.setDate(x.getDate()-((x.getDay()+6)%7));return x}
export function dayOffset(d:Date,n:number):Date{const x=new Date(d);x.setDate(x.getDate()+n);return x}
export const uid=()=>crypto.randomUUID();
export const PRIORITIES:Priority[]=['MIT','High','Buffer','Urgent',''];

// Goals 2.0 fields are optional to preserve existing local and cloud records.
export type GoalCategory={id:string;name:string;order:number;collapsed?:boolean;hidden?:boolean};
export type GoalResultHistory={id:string;at:number;previous:number;value:number};
export type GoalAction={id:string;title:string;kind:'check'|'number'|'habit'|'regular';group?:string;deadline?:string;note?:string;completed?:boolean;start?:number;target?:number;value?:number;unit?:string;plannerId?:string;habitFrequency?:Habit['frequency'];habitDays?:number[];habitFrequencyTarget?:number;regularPeriod?:RegularAction['period'];regularTarget?:number};
export type RegularAction={id:string;title:string;category?:string;period:'day'|'week'|'month';target?:number;logs:Record<string,number>;createdAt:number;showedUpMode?:'each'|'day'|'none'};
export type GoalLink={id:string;goalId:string;sourceType:'list'|'task'|'habit'|'regular'|'routine';sourceId:string;createdAt:number};
export type GoalAttendance={id:string;goalId:string;sourceType:'task'|'habit'|'regular';sourceId:string;date:string;count:number;title?:string;dailyCredit?:number};


