import type {Store} from './model';
import {localDate,uid} from './model';
export type ChallengeType='amount'|'count'|'daily'|'checklist'|'avoid';
export type LinkKind='task'|'habit'|'routine'|'regular'|'project';
export type ChallengeLink={id:string;kind:LinkKind;sourceId:string;title:string;projectDone?:number};
export type ChallengeStep={id:string;title:string;done:boolean;target?:number;value?:number;groupId?:string;doneDate?:string};
export type ChallengeLog={id:string;date:string;value:number;note:string};
export type Milestone={id:string;title:string;target:number};
export type ChallengeEvent={id:string;date:string;text:string};
export type Outcome='achieved'|'failed'|'stopped';
export type Challenge={
 id:string;title:string;description:string;category?:string;start:string;end:string;cover?:string;type:ChallengeType;initial:number;target:number;unit:string;source:'manual'|'linked';steps:ChallengeStep[];links:ChallengeLink[];logs:ChallengeLog[];milestones:Milestone[];events:ChallengeEvent[];paused?:boolean;archived?:boolean;outcome?:Outcome;snapshot?:{date:string;value:number;target:number;percent:number;early:boolean};reflection?:{rating:number;answers:string[]};pride?:boolean;milestonePride?:string[];legacy?:unknown;
};
export const TYPES:Record<ChallengeType,string>={amount:'Числовая цель',count:'Количество действий',daily:'Ежедневное выполнение',checklist:'План / чек-лист',avoid:'Отказ от действия'};
export const LINK_TYPES:Record<LinkKind,string>={task:'Задачи',habit:'Привычки',routine:'Рутины',regular:'Регулярные действия',project:'Проекты'};
export const num=(x:number)=>Number.isFinite(x)?x:0;
export const fmt=(x:number)=>new Intl.NumberFormat('ru-RU',{maximumFractionDigits:2}).format(num(x));
const stamp=(d:string)=>Date.parse(d+'T00:00:00Z');
export const days=(a:string,b:string)=>Math.max(0,Math.round((stamp(b)-stamp(a))/86400000)+1)||0;
export const shift=(d:string,n:number)=>new Date(stamp(d)+n*86400000).toISOString().slice(0,10);
export const dateLabel=(d:string)=>d?d.split('-').reverse().join('.'):'—';
export const event=(text:string):ChallengeEvent=>({id:uid(),date:localDate(),text});
export function createChallenge(today=localDate()):Challenge{return {id:uid(),title:'',description:'',category:'',start:today,end:shift(today,29),type:'amount',initial:0,target:250000,unit:'₽',source:'manual',steps:[],links:[],logs:[],milestones:[],events:[]}}
type Project={id:string;title:string;steps?:ChallengeStep[]};
export function projects():Project[]{try{const p=JSON.parse(localStorage.getItem('ig-section-projects')||'[]');return Array.isArray(p)?p:[]}catch{return []}}
export function sources(s:Store):ChallengeLink[]{return [ ...s.tasks.map(x=>({kind:'task' as const,sourceId:x.id,title:x.title})),...s.habits.map(x=>({kind:'habit' as const,sourceId:x.id,title:x.title})),...(s.routines||[]).map(x=>({kind:'routine' as const,sourceId:x.id,title:x.title})),...(s.regularActions||[]).map(x=>({kind:'regular' as const,sourceId:x.id,title:x.title})),...projects().map(x=>({kind:'project' as const,sourceId:x.id,title:x.title}))].map(x=>({...x,id:x.kind+':'+x.sourceId}))}
function taskDay(t:Store['tasks'][number]){return t.completedAt?localDate(new Date(t.completedAt)):t.date}
const range=(d:string,a:string,b:string)=>d>=a&&d<=b;
export function linkValue(l:ChallengeLink,s:Store,a:string,b:string,quantity=false):number{
 if(l.kind==='task'){const t=s.tasks.find(t=>t.id===l.sourceId);return t?.completed&&range(taskDay(t),a,b)?1:0}
 if(l.kind==='habit'){const h=s.habits.find(h=>h.id===l.sourceId);return h?Object.entries(h.logs).filter(([d])=>range(d,a,b)&&!h.skipped?.includes(d)).reduce((n,[,v])=>n+(quantity?num(v):v>=h.target?1:0),0):0}
 if(l.kind==='routine'){const r=s.routines?.find(r=>r.id===l.sourceId);return r?Object.entries(r.logs).filter(([d])=>range(d,a,b)).filter(([,v])=>r.items.length>0&&r.items.every(i=>v.includes(i.id))).length:0}
 if(l.kind==='regular'){const r=s.regularActions?.find(r=>r.id===l.sourceId);return r?Object.entries(r.logs).filter(([d])=>range(d,a,b)).reduce((n,[,v])=>n+Math.max(0,num(v)),0):0}
 const p=projects().find(x=>x.id===l.sourceId);return p?p.steps?.filter(x=>x.done||(x.target!==undefined&&(x.value||0)>=x.target)).length||0:l.projectDone||0;
}
export function targetOf(c:Challenge){return c.type==='daily'||c.type==='avoid'?days(c.start,c.end):c.type==='checklist'?c.steps.length+(c.source==='linked'?c.links.length:0):c.target}
export function valueAt(c:Challenge,s:Store,date:string):number{
 const end=date<c.end?date:c.end, logs=c.logs.filter(l=>range(l.date,c.start,end));
 if(c.type==='checklist')return c.steps.reduce((n,x)=>n+(x.doneDate&&x.doneDate>end?0:x.target?Math.max(0,Math.min(1,(x.value||0)/x.target)):Number(x.done)),0)+(c.source==='linked'?c.links.filter(l=>linkValue(l,s,c.start,end)>0).length:0);
 if(c.type==='daily'||c.type==='avoid'){
 const marked=new Map<string,number>();logs.forEach(l=>marked.set(l.date,l.value));if(c.source==='linked'&&c.type==='daily'&&c.links.length){for(let i=0;i<Math.min(days(c.start,end),3660);i++){const d=shift(c.start,i);if(c.links.every(l=>linkValue(l,s,d,d)>0))marked.set(d,1)}}return [...marked.values()].filter(v=>v>0).length;
 }
 return c.initial+logs.reduce((n,l)=>n+num(l.value),0)+(c.source==='linked'?c.links.reduce((n,l)=>n+linkValue(l,s,c.start,end,c.type==='amount'),0):0)
}
export function metrics(c:Challenge,s:Store,today=localDate(),freeze=true){
 const total=days(c.start,c.end),elapsed=Math.min(total,days(c.start,today)),remaining=Math.max(0,total-elapsed),target=targetOf(c),initial=c.type==='amount'||c.type==='count'?c.initial:0;
 const value=freeze&&c.snapshot?c.snapshot.value:valueAt(c,s,today),goal=freeze&&c.snapshot?c.snapshot.target:target,delta=goal-initial,done=value-initial,percent=freeze&&c.snapshot?c.snapshot.percent:delta>0?done>=delta?100:Math.min(99,Math.round(Math.max(0,done/delta*100))):0;
 const need=Math.max(0,goal-value),expected=initial+delta*(total?elapsed/total:0),pace=elapsed?done/elapsed:0;
 return {total,elapsed,remaining,value,target:goal,percent,need,expected,pace,required:remaining?need/remaining:0,forecast:initial+pace*total,lag:value-expected,timePercent:total?Math.round(elapsed/total*100):0};
}
export function status(c:Challenge,today=localDate()):Outcome|'paused'|'upcoming'|'active' {return c.outcome??(c.archived?'stopped':c.paused?'paused':today<c.start?'upcoming':today>c.end?'failed':'active')}
export const STATUS={active:'В процессе',upcoming:'Предстоит',paused:'На паузе',achieved:'Выполнен',failed:'Не выполнен',stopped:'Прерван'};
export function finish(c:Challenge,s:Store,outcome:Outcome,today=localDate()):Challenge{const m=metrics(c,s,today,false);return {...c,outcome,paused:false,snapshot:{date:today,value:m.value,target:m.target,percent:m.percent,early:outcome==='achieved'&&today<c.end},events:[...c.events,event(STATUS[outcome])]}}
export function settleChallenges(s:Store,today=localDate()):Store {
 let changed=false;const challenges=s.challenges?.map(c=>{if(c.outcome||c.archived||c.paused)return c;const links=c.links.map(l=>{if(l.kind!=='project'||!projects().some(p=>p.id===l.sourceId))return l;const projectDone=linkValue(l,s,c.start,today);return projectDone===l.projectDone?l:{...l,projectDone}});if(links.some((l,i)=>l!==c.links[i])){changed=true;c={...c,links}}const m=metrics(c,s,today);if(today>=c.start){const events=[...c.events];if(!events.some(e=>e.id===c.id+':start'))events.push({id:c.id+':start',date:c.start,text:'Челлендж начат'});for(const milestone of c.milestones){const id=c.id+':milestone:'+milestone.id;if(m.value>=milestone.target&&!events.some(e=>e.id===id))events.push({id,date:today,text:'Достигнут этап: '+milestone.title})}if(events.length!==c.events.length){changed=true;c={...c,events}}}if(today>=c.start&&m.target>0&&m.value>=m.target){changed=true;return finish(c,s,'achieved',today)}if(today>c.end){changed=true;return finish(c,s,'failed',c.end)}return c});return changed?{...s,challenges}:s;
}
export function legacyImport(s:Store,raw:unknown,today=localDate()):Store{
 if(!Array.isArray(raw))return s;const seen=new Set([...(s.challengeLegacyIds||[]),...(s.challenges||[]).map(c=>c.id)]);const ids=[...(s.challengeLegacyIds||[])];const additions:Challenge[]=[];
 for(const x of raw){if(!x||typeof x.id!=='string'||typeof x.title!=='string'||seen.has(x.id))continue;seen.add(x.id);ids.push(x.id);const c:Challenge={...createChallenge(today),id:x.id,title:x.title,description:typeof x.description==='string'?x.description:'',category:x.category||'',cover:x.cover,start:x.start||today,end:x.end||shift(today,29),type:'checklist',initial:0,target:0,unit:'',steps:Array.isArray(x.steps)?x.steps.filter((t:ChallengeStep)=>typeof t.id==='string'&&typeof t.title==='string'):[],archived:!!x.archived,events:[event('Перенесён из прежнего раздела')],legacy:x};if(x.status==='done')additions.push(finish(c,s,'achieved',today));else additions.push(c)}
 return additions.length?{...s,challenges:[...(s.challenges||[]),...additions],challengeLegacyIds:ids}:s;
}
