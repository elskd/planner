export type Priority='MIT'|'High'|'Buffer'|'Urgent'|'';
export type Subtask={id:string;title:string;completed:boolean};
export type Task={reminder?:string;reminderSent?:string;tags?:string[];endDate?:string;repeat?:'daily'|'weekly'|'monthly'|'yearly'|'weekdays';seriesId?:string;traitIds?:string[];xp?:number;subtasks?:Subtask[];id:string;title:string;date:string;start:string;end:string;priority:Priority;listId:string;folderId:string;completed:boolean;notes:string;createdAt:number};
export type Habit={skipped?:string[];icon?:string;traitIds?:string[];xp?:number;kind?:'check'|'count'|'quantity';category?:string;frequency?:'daily'|'days'|'week'|'month';days?:number[];frequencyTarget?:number;id:string;title:string;target:number;unit:string;logs:Record<string,number>;createdAt:number};
export type Folder={color?:string;pinned?:boolean;id:string;name:string;expanded:boolean};
export type TaskList={pinned?:boolean;color?:string;xp?:number;id:string;name:string;folderId:string};
export type Mode='light'|'dark'|'system';
export type Goal={traitIds?:string[];parentId?:string;habitIds?:string[];group?:string;xp?:number;id:string;title:string;description:string;deadline:string;results:{id:string;title:string;target:number;value:number}[];taskIds:string[]};
export type Note={id:string;title:string;body:string;folderId:string;pinned:boolean;updatedAt:number};
export type NoteFolder={id:string;name:string;parentId:string};
export type Character={name:string;photo:string;taskXP:number;habitXP:number;goalXP:number;levelXP:number;traits:{id:string;name:string;color:string;source:'task'|'habit'|'goal'}[]};
export type PlanItem={id:string;title:string;completed:boolean;date:string};
export type PeriodPlan={id:string;focus:string;items:PlanItem[]};
export type Store={plans?:PeriodPlan[];tagNames?:string[];homePage?:string;mobileTabs?:string[];character?:Character;notes?:Note[];noteFolders?:NoteFolder[];goals?:Goal[];tasks:Task[];habits:Habit[];folders:Folder[];lists:TaskList[];theme:Mode;accent:string;size:'normal'|'large';density:'normal'|'compact'};
export const INITIAL:Store={tasks:[],habits:[],folders:[],lists:[],theme:'light',accent:'#F4CEDD',size:'normal',density:'normal'};
export function load():Store{try{const raw=localStorage.getItem('itgirl-foundation-v1');if(raw){const o=JSON.parse(raw) as Partial<Store>;return {...INITIAL,...o,tasks:Array.isArray(o.tasks)?o.tasks:[],habits:Array.isArray(o.habits)?o.habits:[],folders:Array.isArray(o.folders)?o.folders:[],lists:Array.isArray(o.lists)?o.lists:[]}}}catch{}return INITIAL}
export function localDate(d=new Date()):string{return [d.getFullYear(),String(d.getMonth()+1).padStart(2,'0'),String(d.getDate()).padStart(2,'0')].join('-')}
export function asDate(s:string):Date{const [y,m,d]=s.split('-').map(Number);return new Date(y,m-1,d)}
export function monday(d:Date):Date{const x=new Date(d.getFullYear(),d.getMonth(),d.getDate());x.setDate(x.getDate()-((x.getDay()+6)%7));return x}
export function dayOffset(d:Date,n:number):Date{const x=new Date(d);x.setDate(x.getDate()+n);return x}
export const uid=()=>crypto.randomUUID();
export const PRIORITIES:Priority[]=['MIT','High','Buffer','Urgent',''];
