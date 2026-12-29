
import {asDate,dayOffset,localDate,monday,uid} from './model.ts';
import type {Store, Task, Goal, Priority} from './model.ts';
import {reconcileActivity} from './plannerActivity.ts';
import {dashboardPeriodCounts} from './dashboardProgress.ts';
import {calculateGoalProgress,displayProgress} from './goalProgress.ts';
function withRecurring(tasks:Task[],id:string,p:Partial<Task>):Task[]{const original=tasks.find(t=>t.id===id);const next=tasks.map(t=>t.id===id?{...t,...p}:t);if(!original||original.completed||original.skipped||(p.completed!==true&&p.skipped!==true)||!original.repeat||!original.date)return next;const d=asDate(original.date);if(original.repeat==='monthly'){const day=d.getDate();d.setDate(1);d.setMonth(d.getMonth()+1);d.setDate(Math.min(day,new Date(d.getFullYear(),d.getMonth()+1,0).getDate()))}else if(original.repeat==='yearly'){const day=d.getDate();d.setDate(1);d.setFullYear(d.getFullYear()+1);d.setDate(Math.min(day,new Date(d.getFullYear(),d.getMonth()+1,0).getDate()))}else if(original.repeat==='weekdays'){do{d.setDate(d.getDate()+1)}while(d.getDay()===0||d.getDay()===6)}else d.setDate(d.getDate()+(original.repeat==='daily'?1:7));const date=localDate(d),seriesId=original.seriesId||original.id;if(next.some(t=>(t.seriesId||t.id)===seriesId&&t.date===date))return next;return [...next.map(t=>t.id===id?{...t,seriesId}:t),{...original,id:uid(),seriesId,date,reminder:undefined,reminderSent:undefined,completed:false,skipped:false,completedAt:undefined,createdAt:Date.now(),subtasks:original.subtasks?.map(x=>({...x,id:uid(),completed:false}))}]}
const URL=Deno.env.get('SUPABASE_URL')!, KEY=Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!, TOKEN=Deno.env.get('TELEGRAM_BOT_TOKEN')!;
const APP='https://elskd.github.io/planner/';
const CORS={'Access-Control-Allow-Origin': 'https://elskd.github.io','Access-Control-Allow-Headers':'authorization, apikey, content-type, x-client-info','Access-Control-Allow-Methods':'POST, OPTIONS'};
const reply=(v:unknown,status=200)=>new Response(JSON.stringify(v),{status,headers:{...CORS,'Content-Type':'application/json'}});
const hash=async(s:string)=>Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(s)))).map(x=>x.toString(16).padStart(2,'0')).join('');
const eq=(s:unknown)=>'eq.'+encodeURIComponent(String(s));
async function db(path:string,method='GET',body?:unknown,prefer='return=representation'){
 const r=await fetch(URL+'/rest/v1/'+path,{method,headers:{apikey:KEY,Authorization:'Bearer '+KEY,'Content-Type':'application/json',Prefer:prefer},body:body===undefined?undefined:JSON.stringify(body)});
 if(!r.ok)throw Error('Database '+r.status); return r.status===204?[]:await r.json();
}
async function tg(method:string,body:unknown){if(!TOKEN)throw Error('Bot token missing');const r=await fetch('https://api.telegram.org/bot'+TOKEN+'/'+method,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)});const j=await r.json();if(!r.ok||!j.ok){if(method==='editMessageText'&&j.error_code===400){const reason=String(j.description||'').toLowerCase();if(reason.includes('message is not modified'))return null;if(reason.includes('message to edit not found')||reason.includes("message can't be edited")||reason.includes('message can not be edited'))throw Error('Telegram message not editable');}throw Error('Telegram '+r.status);}return j.result;}
const send=(chat:number|string,text:string,rows:any[][]=[])=>tg('sendMessage',{chat_id:chat,text:text.slice(0,3900),...(rows.length?{reply_markup:{inline_keyboard:rows}}:{})});
const btn=(text:string,callback_data:string)=>({text,callback_data});
const open={text:'Открыть планер',url:APP};
const defaults={enabled:true,daily:true,weekly:true,monthly:false,evening:false,reminders:true,habits:false,routines:false,overdue:false,planning:false,achievements:false,dailyTime:'10:00',weeklyTime:'21:00',weeklyDay:0,monthlyTime:'21:00',eveningTime:'21:00',habitTime:'18:00',routineTime:'20:00',timezone:'Europe/Moscow',quietStart:'23:00',quietEnd:'08:00',defaultOffset:-1,dailyHabits:true,dailyRoutines:true,dailyFocus:true,weeklyGoals:true};
type Settings=typeof defaults;
type Link={user_id:string;chat_id:number;settings:Partial<Settings>;pending?:any;linked_at?:string};
function settings(v:any):Settings {const out:any={...defaults};for(const k of Object.keys(defaults) as (keyof Settings)[]){const x=v?.[k];if(typeof x!==typeof defaults[k])continue;if(k==='timezone'){try{new Intl.DateTimeFormat('en',{timeZone:x});out[k]=x}catch{}}
 else if(typeof x==='string'){if(/^([01]\d|2[0-3]):[0-5]\d$/.test(x))out[k]=x}
 else if(k==='weeklyDay'){if(Number.isInteger(x)&&x>=0&&x<=6)out[k]=x}
 else if(k==='defaultOffset'){if([-1,0,5,10,15,30,60,120,1440].includes(x))out[k]=x}
 else out[k]=x;}return out;}
function clock(zone:string,at=new Date()){const p=Object.fromEntries(new Intl.DateTimeFormat('en-CA',{timeZone:zone,year:'numeric',month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit',hourCycle:'h23'}).formatToParts(at).map(x=>[x.type,x.value]));return {date:p.year+'-'+p.month+'-'+p.day,time:p.hour+':'+p.minute};}
const shift=(date:string,n:number)=>localDate(dayOffset(asDate(date),n));
function localInstant(value:string,zone:string){let guess=Date.parse(value+'Z');if(!Number.isFinite(guess))return NaN;for(let i=0;i<3;i++){const c=clock(zone,new Date(guess));guess+=Date.parse(value+'Z')-Date.parse(c.date+'T'+c.time+'Z');}return guess;}
const fmt=(t:Task,s:Store)=> (t.completed?'✓ ':t.skipped?'– ':'○ ')+t.title.slice(0,200)+(t.start?' · '+t.start:'')+(t.priority?' · '+t.priority:'')+(s.lists.find(l=>l.id===t.listId)?' · '+s.lists.find(l=>l.id===t.listId)!.name:'');
async function state(id:string):Promise<{data:Store;revision:number}>{const r=await db('planner_state?user_id='+eq(id)+'&select=data,revision');if(!r[0])throw Error('Sync planner first');return r[0];}
async function mutate(id:string,fn:(s:Store)=>Store){for(let i=0;i<6;i++){const r=await state(id);const next=fn(r.data);if(next===r.data)return next;const updated=await db('planner_state?user_id='+eq(id)+'&revision='+eq(r.revision),'PATCH',{data:next,revision:r.revision+1});if(updated.length)return next;}throw Error('Revision conflict');}
async function claim(key:string){const r=await db('planner_telegram_events?on_conflict=key','POST',{key},'resolution=ignore-duplicates,return=representation');return r.length>0;}
const userLink=async(id:string)=>(await db('planner_telegram_links?user_id='+eq(id)))[0] as Link|undefined;
const chatLink=async(id:number)=>(await db('planner_telegram_links?chat_id='+eq(id)))[0] as Link|undefined;
const patchLink=(id:string,v:unknown)=>db('planner_telegram_links?user_id='+eq(id),'PATCH',v);
function parse(text:string,day:string):Partial<Task>{let title=text.trim(),date='',start='',priority:Priority='';const d=title.match(/^(сегодня|завтра|послезавтра|в\s+(понедельник|вторник|среду|четверг|пятницу|субботу|воскресенье)|\d{4}-\d{2}-\d{2})\s+/i);
 if(d){const w=d[1].toLowerCase();if(w==='сегодня')date=day;else if(w==='завтра')date=shift(day,1);else if(w==='послезавтра')date=shift(day,2);else if(d[2]){const n=['воскресенье','понедельник','вторник','среду','четверг','пятницу','субботу'].indexOf(d[2].toLowerCase());date=shift(day,(n-asDate(day).getDay()+7)%7||7)}else if(/^\d{4}-\d{2}-\d{2}$/.test(w)&&localDate(asDate(w))===w)date=w;else throw Error('Invalid date');title=title.slice(d[0].length);}
 const time=title.match(/^(?:в\s+)?([01]?\d|2[0-3]):([0-5]\d)\s+/i);if(time){start=time[1].padStart(2,'0')+':'+time[2];date ||=day;title=title.slice(time[0].length);}
 const pr=title.match(/,\s*(mit|high|buffer|urgent|высокий приоритет|срочно|главная задача)\s*$/i);if(pr){priority=({'mit':'MIT','high':'High','buffer':'Buffer','urgent':'Urgent','высокий приоритет':'High','срочно':'Urgent','главная задача':'MIT'} as Record<string,Priority>)[pr[1].toLowerCase()];title=title.slice(0,-pr[0].length);}
 if(!title.trim()||title.length>500)throw Error('Invalid task');return {title:title.trim(),date,start,priority};}
const taskButtons=(t:Task)=>[[btn(t.completed?'↩️ Вернуть':'☑️ Выполнить',(t.completed?'undo:':'done:')+t.id),btn('✏️ Изменить','edit:'+t.id)],[btn('🗑️ Удалить','del:'+t.id),open]];
function goalPct(s:Store,day:string,x:Goal):number{const tasks=s.tasks,habits=s.habits,goals=s.goals||[];const progress=(x:Goal,seen:string[]=[]):number=>{if(x.status==='achieved'&&x.completionSnapshot)return x.completionSnapshot.progress;if(seen.includes(x.id))return 0;if(x.progressMode){const results=x.results.map(r=>r.kind==='check'?{kind:'check' as const,completed:r.completed??r.value>=r.target}:{kind:'number' as const,start:r.start??0,target:r.target,value:r.value});const actions=(x.actions??[]).map(a=>a.kind==='check'?{kind:'check' as const,completed:a.plannerId?(tasks.find(t=>t.id===a.plannerId)?.completed??a.completed??false):!!a.completed}:a.kind==='number'?{kind:'number' as const,start:a.start??0,target:a.target??1,value:a.value??a.start??0}:{kind:a.kind});const legacy=tasks.filter(t=>x.taskIds.includes(t.id)&&!(x.actions??[]).some(a=>a.plannerId===t.id)).map(t=>({kind:'check' as const,completed:t.completed}));return displayProgress(calculateGoalProgress(results,[...actions,...legacy],x.progressMode).overall);}const linked=tasks.filter(t=>x.taskIds.includes(t.id));const children=goals.filter(g=>g.parentId===x.id);const hs=habits.filter(h=>x.habitIds?.includes(h.id));const count=linked.length+children.length+hs.length;const action=count?(linked.filter(t=>t.completed).length+children.reduce((a,g)=>a+progress(g,[...seen,x.id])/100,0)+hs.reduce((a,h)=>a+Math.min(1,(h.logs[day]||0)/h.target),0))/count:0;const kr=x.results.length?x.results.reduce((a,r)=>a+Math.min(1,r.value/Math.max(1,r.target)),0)/x.results.length:0;return Math.round(100*(x.results.length?(kr===1?1:count?0.8*kr+0.2*action:kr):action))}; return progress(x);}
function daily(s:Store,day:string,c:Settings){const tasks=s.tasks.filter(t=>t.date===day);const h=s.habits.filter(h=>h.frequency!=='days'||h.days?.includes(asDate(day).getDay()));const r=(s.routines||[]).filter(r=>r.days.includes(asDate(day).getDay()));const g=s.goals?.find(g=>g.id===s.mainGoalId);const f=s.plans?.find(p=>p.id==='week:'+localDate(monday(asDate(day))));
 return ['It Girl Planner · '+day+' · '+asDate(day).toLocaleDateString('ru-RU',{weekday:'long'}),'Задачи: '+tasks.filter(t=>t.completed).length+'/'+tasks.length,...tasks.slice().sort((a,b)=>Number(b.priority==='MIT')-Number(a.priority==='MIT')||(a.start||'99').localeCompare(b.start||'99')).map(t=>fmt(t,s)),...(c.dailyHabits?['','Привычки: '+h.filter(h=>(h.logs[day]||0)>=h.target).length+'/'+h.length,...h.map(h=>((h.logs[day]||0)>=h.target?'✓ ':'○ ')+h.title)]:[]),...(c.dailyRoutines?['','Рутины: '+r.map(x=>x.title).join(', ')]:[]),...(c.dailyFocus?['','Фокус недели: '+(f?.focus||'—'),'Main Focus: '+(g?g.title+' · '+goalPct(s,day,g)+'%':'—')]:[])].join('\n');}
function morningBrief(s:Store,day:string,c:Settings){
 const tasks=s.tasks.filter(t=>t.date===day).sort((a,b)=>Number(b.priority==='MIT')-Number(a.priority==='MIT')||(a.start||'99').localeCompare(b.start||'99'));
 const h=s.habits.filter(h=>h.frequency!=='days'||h.days?.includes(asDate(day).getDay()));
 const r=(s.routines||[]).filter(r=>r.days.includes(asDate(day).getDay()));
 const g=s.goals?.find(g=>g.id===s.mainGoalId),f=s.plans?.find(p=>p.id==='week:'+localDate(monday(asDate(day))));
 const d=asDate(day).toLocaleDateString('ru-RU',{weekday:'long',day:'numeric',month:'long'});
 const block=(heading:string,lines:string[])=>'<b>'+todayEscape(heading)+'</b>\n<blockquote>'+lines.map(x=>todayEscape(compact(x,180))).join('\n')+'</blockquote>';
 const sections=['<b>Доброе утро, Эля!</b>\n'+todayEscape(d.charAt(0).toUpperCase()+d.slice(1)),block('Задачи · '+tasks.filter(t=>t.completed).length+'/'+tasks.length,tasks.length?tasks.slice(0,10).map(t=>fmt(t,s)):['На сегодня нет задач.'])];
 if(c.dailyHabits&&h.length)sections.push(block('Привычки · '+h.filter(x=>(x.logs[day]||0)>=x.target).length+'/'+h.length,h.slice(0,10).map(x=>((x.logs[day]||0)>=x.target?'✓ ':'○ ')+x.title)));
 if(c.dailyRoutines&&r.length)sections.push(block('Рутины',r.slice(0,5).map(x=>x.title)));
 if(c.dailyFocus&&f?.focus)sections.push(block('Фокус недели',[f.focus]));
 if(c.dailyFocus&&g)sections.push(block('Main Focus · '+goalPct(s,day,g)+'%',[g.title]));
 return sections.join('\n\n');
}
function report(s:Store,day:string,period:'week'|'month',c:Settings){const start=period==='week'?localDate(monday(asDate(day))):day.slice(0,7)+'-01';const data=dashboardPeriodCounts(s,start,day,day);const t=s.tasks.filter(t=>t.date>=start&&t.date<=day),done=t.filter(t=>t.completed),mit=t.filter(t=>t.priority==='MIT');const hab=dashboardPeriodCounts({...s,tasks:[],routines:[],regularActions:[]},start,day,day);const rout=dashboardPeriodCounts({...s,tasks:[],habits:[],regularActions:[]},start,day,day);
 const sum=(x:Record<string,{done:number,total:number}>)=>Object.values(x).reduce((a,v)=>({done:a.done+v.done,total:a.total+v.total}),{done:0,total:0});const hc=sum(hab),rc=sum(rout),p=sum(data);const pct=(v:{done:number,total:number})=>v.total?Math.round(v.done/v.total*100):0;
 const xp=done.reduce((n,t)=>n+(t.xp??s.lists.find(l=>l.id===t.listId)?.xp??s.character?.taskXP??10),0)+s.habits.reduce((n,h)=>n+Object.entries(h.logs).filter(([d])=>d>=start&&d<=day).reduce((a,[,v])=>a+Math.round((h.xp??s.character?.habitXP??10)*Math.min(1,v/h.target)),0),0);
 const wins=(s.goals||[]).filter(g=>g.completedAt&&localDate(new Date(g.completedAt))>=start&&localDate(new Date(g.completedAt))<=day);
 const best=Object.entries(data).filter(([,v])=>v.total).sort((a,b)=>pct(b[1])-pct(a[1]))[0];
 return [period==='week'?'Итоги недели':'Итоги месяца',start+' — '+day,'Задачи: '+done.length+'/'+t.length+' ('+pct({done:done.length,total:t.length})+'%)','MIT: '+mit.filter(t=>t.completed).length+'/'+mit.length,'Привычки: '+hc.done+'/'+hc.total,'Рутины: '+rc.done+'/'+rc.total,'Очки задач и привычек: '+xp,'Продуктивность: '+pct(p)+'%',...Object.entries(data).map(([d,v])=>d.slice(5)+' · '+pct(v)+'%'),...(best?['Лучший день: '+best[0]]:[]),...(c.weeklyGoals?['Цели:',...(s.goals||[]).filter(g=>!g.status||g.status==='active').map(g=>g.title+' · '+goalPct(s,day,g)+'%'),'Достижения: '+(wins.map(g=>g.title).join(', ')||'—')]:[])].join('\n');}

const todayEscape=(value:string)=>value.replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;');
function todayMessage(tasks:Task[],day:string,heading='Сегодня'){
 const pct=tasks.length?Math.round(tasks.filter(t=>t.completed).length*100/tasks.length):0;
 const filled=Math.round(pct/10);
 const line=(t:Task)=>{
  const title=t.title.replace(/\s+/g,' ').trim();
  const short=title.length>100?title.slice(0,99).replace(/[\uD800-\uDBFF]$/,'')+'…':title;
  const label=todayEscape((/^\d{2}:\d{2}$/.test(t.start)?t.start+' — ':'')+short);
  return t.completed?'✓ <s>'+label+'</s>':(t.skipped?'– ':'○ ')+label;
 };
 const mit=tasks.filter(t=>t.priority==='MIT'),other=tasks.filter(t=>t.priority!=='MIT');
 const main=mit.slice(0,30),rest=other.slice(0,30-main.length);
 const sections=[
  '<b>'+heading+', '+asDate(day).toLocaleDateString('ru-RU',{day:'numeric',month:'long'})+'</b>',
  pct+'%  '+'━'.repeat(filled)+'─'.repeat(10-filled),
  '<b>Главная задача</b>\n'+(main.length?main.map(line).join('\n'):'Не выбрана'),
  '<b>Задачи</b>\n'+(rest.length?rest.map(line).join('\n'):other.length?'':'Нет задач')
 ];
 const remaining=tasks.length-main.length-rest.length;
 if(remaining)sections[3]+='\nЕщё задач: '+remaining;
 return sections.join('\n\n');
}
async function sendToday(chat:number,s:Store,day:string,heading='Сегодня',messageId?:number){
 const tasks=s.tasks.filter(t=>t.date===day);
 await htmlSend(chat,todayMessage(tasks,day,heading),[[btn('+ Добавить','add'),open],...tasks.slice(0,20).map(t=>[btn((t.completed?'↩️ ':'☑️ ')+t.title.slice(0,35),(t.completed?'undo:':'done:')+t.id),btn('✏️','edit:'+t.id)])],messageId);
}
async function htmlSend(chat:number,text:string,rows:any[][]=[],messageId?:number){
 const body={chat_id:chat,text,parse_mode:'HTML',...(rows.length?{reply_markup:{inline_keyboard:rows}}:{})};
 if(typeof messageId==='number'&&Number.isSafeInteger(messageId)&&messageId>0){
  try{return await tg('editMessageText',{...body,message_id:messageId,reply_markup:{inline_keyboard:rows}});}
  catch(e){if(!(e instanceof Error)||e.message!=='Telegram message not editable')throw e;}
 }
 return tg('sendMessage',body);
}
function compact(value:string,max=100){const v=value.replace(/\s+/g,' ').trim();return v.length>max?v.slice(0,max-1).replace(/[\uD800-\uDBFF]$/,'')+'…':v;}
function taskLine(t:Task,max=100){const label=todayEscape((/^\d{2}:\d{2}$/.test(t.start)?t.start+' — ':'')+compact(t.title,max));return t.completed?'✓ <s>'+label+'</s>':(t.skipped?'– ':'○ ')+label;}
function taskCard(t:Task,s:Store,heading:string){
 const info=[t.date?'Дата: '+asDate(t.date).toLocaleDateString('ru-RU',{day:'numeric',month:'long',year:'numeric'}):'Без даты',t.priority?'Приоритет: '+compact(t.priority,30):'', 'Список: '+compact(s.lists.find(l=>l.id===t.listId)?.name||'Входящие',100)].filter(Boolean);
 return '<b>'+heading+'</b>\n\n'+taskLine(t,500)+'\n\n'+info.map(todayEscape).join('\n');
}
function dateLabel(date:string,day:string){
 if(!date||!/^\d{4}-\d{2}-\d{2}$/.test(date)||localDate(asDate(date))!==date)return 'Без даты';
 const label=asDate(date).toLocaleDateString('ru-RU',{day:'numeric',month:'long',...(date.slice(0,4)!==day.slice(0,4)?{year:'numeric' as const}:{})});
 return (date===day?'Сегодня, ':date===shift(day,1)?'Завтра, ':'')+label;
}
function reminderLabel(t:Task,c:Settings,day:string){
 if(!c.enabled||!c.reminders)return 'Уведомления отключены';
 if(!t.date)return 'Без напоминания';
 const a=t as Task&{telegramReminderOffsets?:number[]};
 const labels:string[]=[];
 if(t.reminder&&/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(t.reminder)&&Number.isFinite(localInstant(t.reminder,c.timezone))){
  const [date,time]=t.reminder.split('T');
  labels.push(dateLabel(date,day)+' в '+time.slice(0,5));
 }
 if(/^\d{2}:\d{2}$/.test(t.start)){
  const offsets=a.telegramReminderOffsets??(c.defaultOffset>=0&&!t.reminder?[c.defaultOffset]:[]);
  for(const n of [...new Set(offsets)].filter(n=>Number.isFinite(n)&&n>=0&&n<=1440).sort((a,b)=>a-b)){
   const mins=n%100>=11&&n%100<=14?'минут':n%10===1?'минуту':n%10>=2&&n%10<=4?'минуты':'минут';
   labels.push(n===0?'В момент начала':'За '+n+' '+mins);
  }
 }
 return labels.length?labels.join(', '):'Без напоминания';
}
function addedTaskCard(t:Task,s:Store,day:string,c:Settings){
 const title='○ '+todayEscape(compact(t.title,500));
 const info=['📅 '+dateLabel(t.date,day),'🕒 '+(/^\d{2}:\d{2}$/.test(t.start)?t.start:'Без времени'),'🔔 '+reminderLabel(t,c,day),'📁 '+compact(s.lists.find(l=>l.id===t.listId)?.name||'Входящие',100)];
 return '✅ <b>Задача добавлена</b>\n\n'+title+'\n\n'+info.map(todayEscape).join('\n');
}
async function list(chat:number,tasks:Task[],day:string,messageId?:number){
 const key=(t:Task)=>t.date&&/^\d{4}-\d{2}-\d{2}$/.test(t.date)&&localDate(asDate(t.date))===t.date?t.date:'';
 const ordered=[...tasks].sort((a,b)=>(key(a)||'9999-99-99').localeCompare(key(b)||'9999-99-99'));
 const shown=ordered.slice(0,30),groups=new Map<string,Task[]>();
 for(const t of shown){const date=key(t);const group=groups.get(date);if(group)group.push(t);else groups.set(date,[t]);}
 const sections=[...groups].map(([date,items])=>'<b>'+todayEscape(dateLabel(date,day))+'</b>\n'+items.map(t=>taskLine(t,72)).join('\n'));
 const text='<b>Активные задачи · '+tasks.length+'</b>\n\n'+(sections.length?sections.join('\n\n'):'Нет задач')+(tasks.length>shown.length?'\n\nЕщё задач: '+(tasks.length-shown.length):'');
 await htmlSend(chat,text,[[btn('+ Добавить','add'),open],...shown.slice(0,20).map(t=>[btn((t.completed?'↩️ ':'☑️ ')+t.title.slice(0,35),(t.completed?'undo:':'done:')+t.id),btn('✏️','edit:'+t.id)])],messageId);
}
function habitCounted(h:Store['habits'][number]){return h.kind==='count'||h.kind==='quantity'||(!h.kind&&h.target!==1)}
async function sendHabits(chat:number,s:Store,day:string,messageId?:number){
 const habits=s.habits.filter(h=>h.frequency!=='days'||h.days?.includes(asDate(day).getDay()));
 const done=(h:Store['habits'][number])=>(h.logs[day]||0)>=h.target;
 const count=habits.filter(done).length,pct=habits.length?Math.round(count*100/habits.length):0,filled=Math.round(pct/10);
 const groups=new Map<string,Store['habits']>();
 for(const h of habits){const key=h.category||'';const group=groups.get(key)||[];group.push(h);groups.set(key,group)}
 const header='<b>Привычки · '+asDate(day).toLocaleDateString('ru-RU',{day:'numeric',month:'long'})+'</b>\n\n'+pct+'%  '+'━'.repeat(filled)+'─'.repeat(10-filled)+'\nВыполнено '+count+' из '+habits.length;
 let body=header;const shown:Store['habits']=[];
 for(const [category,group] of groups){
  const emojis=s.habitCategoryEmojis;const emoji=category&&emojis&&Object.prototype.hasOwnProperty.call(emojis,category)&&typeof emojis[category]==='string'?compact(emojis[category],32):'';
  const heading='\n\n<b>'+todayEscape((emoji?emoji+' ':'')+compact(category||'Без категории',70))+'</b>';
  let section='';
  for(const h of group){const label=todayEscape(compact(h.title,75)+(habitCounted(h)?' · '+compact(String(h.logs[day]||0),12)+'/'+compact(String(h.target),12):''));const line='\n'+(done(h)?'✓ <s>'+label+'</s>':'○ '+label);if(shown.length>=30||body.length+heading.length+section.length+line.length>3950)break;section+=line;shown.push(h)}
  if(section)body+=heading+section;
  if(shown.length>=30)break;
 }
 if(!habits.length)body+='\n\nНет привычек';
 if(habits.length>shown.length)body+='\n\nЕщё привычек: '+(habits.length-shown.length);
 await htmlSend(chat,body,shown.slice(0,20).map(h=>{const counted=habitCounted(h),action=done(h)?'undo':counted?'inc':'done';return [btn((done(h)?'↩️ ':counted?'+ ':'☑️ ')+compact(h.title,35)+(counted&&!done(h)?' · '+(h.logs[day]||0)+'/'+h.target:''),'habit:'+h.id+':'+action+':'+day)]}),messageId);
}
async function updateTask(l:Link,id:string,mode:string,value?:any){return mutate(l.user_id,s=>{const t=s.tasks.find(t=>t.id===id);if(!t)return s;let tasks=s.tasks;let trash=s.trash;if(mode==='done'||mode==='undo'){if(t.completed===(mode==='done')&&!t.skipped)return s;tasks=withRecurring(tasks,id,{completed:mode==='done',skipped:false,completedAt:mode==='done'?Date.now():undefined});}else if(mode==='delete'){tasks=tasks.filter(t=>t.id!==id);trash=[...(trash||[]),{...t,deletedAt:Date.now()}];}else{tasks=tasks.map(x=>x.id===id?{...x,...value}:value?.priority==='MIT'&&x.date===(value.date??t.date)&&x.priority==='MIT'?{...x,priority:''}:x);}
 return reconcileActivity(s,{...s,tasks,trash});});}
async function refreshTaskMessage(chat:number,s:Store,t:Task,op:string,day:string,c:Settings,message:any){
 const messageId=message?.message_id;
 const first=typeof message?.text==='string'?message.text.split('\n')[0]:'';
 const sentDay=typeof message?.date==='number'&&message.date>0?clock(c.timezone,new Date(message.date*1000)).date:day;
 if(/^Сегодня(?:,| ·|$)/.test(first)){await sendToday(chat,s,sentDay,'Сегодня',messageId);return;}
 if(/^Завтра(?:,| ·|$)/.test(first)){await sendToday(chat,s,shift(sentDay,1),'Завтра',messageId);return;}
 const oldDate=first.match(/^(\d{4}-\d{2}-\d{2}) · \d+$/);
 if(oldDate){await sendToday(chat,s,oldDate[1],'Завтра',messageId);return;}
 if(/^Активные задачи(?: ·|$)/.test(first)){await list(chat,s.tasks.filter(x=>!x.completed),day,messageId);return;}
 await htmlSend(chat,taskCard(t,s,op==='done'?'Задача выполнена':'Задача возвращена'),taskButtons(t),messageId);
}
async function handle(u:any){const m=u.message,cb=u.callback_query;const chat=m?.chat||cb?.message?.chat,from=m?.from||cb?.from;if(chat?.type!=='private'||!from||chat.id!==from.id||from.is_bot)return;const id=chat.id;const text=typeof m?.text==='string'?m.text.trim():'';const action=cb?.data||'';if(cb)await tg('answerCallbackQuery',{callback_query_id:cb.id}).catch(()=>{});
 if(/^\/start\s+[a-f0-9]{64}$/.test(text)){const h=await hash(text.split(/\s+/)[1]);const found=(await db('planner_telegram_links?pairing_hash='+eq(h)+'&pairing_expires=gt.'+encodeURIComponent(new Date().toISOString())+'&chat_id=is.null'))[0];if(!found||await chatLink(id)){await send(id,'Код недействителен или аккаунт уже подключён.');return;}
 const result=await db('planner_telegram_links?user_id='+eq(found.user_id)+'&pairing_hash='+eq(h)+'&chat_id=is.null&pairing_expires=gt.'+encodeURIComponent(new Date().toISOString()),'PATCH',{chat_id:id,pairing_hash:null,pairing_expires:null,linked_at:new Date().toISOString()});await send(id,result.length?'Аккаунт It Girl Planner подключён! /today — задачи, /help — команды.':'Код уже использован.');return;}
 const l=await chatLink(id);if(!l){await send(id,'Открой It Girl Planner → Настройки → Telegram и нажми «Подключить».');return;}const c=settings(l.settings),day=clock(c.timezone).date;
 if(!await claim('u:'+u.update_id))return;
 try{const s=(await state(l.user_id)).data;
 if(action==='add'||text==='/add'){await patchLink(l.user_id,{pending:{kind:'add'}});await htmlSend(id,'<b>Новая задача</b>\n\nНапиши задачу, например:\nЗавтра в 15:00 обновить портфолио.');return;}
 if(action){const [op,tid,arg,habitDate]=action.split(':');const t=s.tasks.find(t=>t.id===tid);if(op==='habit'){const date=habitDate||day;if(!['done','undo','inc'].includes(arg)||!/^\d{4}-\d{2}-\d{2}$/.test(date)||localDate(asDate(date))!==date||date>day)return;const h=s.habits.find(h=>h.id===tid);if(h){await mutate(l.user_id,st=>{const current=st.habits.find(x=>x.id===tid);if(!current)return st;const old=current.logs[date]||0;const value=arg==='undo'?0:arg==='inc'&&habitCounted(current)?Math.max(old,Math.min(current.target,old+1)):current.target;if(value===old&&!current.skipped?.includes(date))return st;return reconcileActivity(st,{...st,habits:st.habits.map(x=>x.id===tid?{...x,logs:{...x.logs,[date]:value},skipped:(x.skipped||[]).filter(d=>d!==date)}:x)});});await sendHabits(id,(await state(l.user_id)).data,date,cb?.message?.message_id);}return;}if(op==='today'){await sendToday(id,s,day);return;}if(!t){await send(id,'Задача больше не существует.');return;}
 if(op==='done'||op==='undo'){await updateTask(l,tid,op);const n=(await state(l.user_id)).data;const item=n.tasks.find(t=>t.id===tid);if(item)await refreshTaskMessage(id,n,item,op,day,c,cb?.message);return;}
 if(op==='del'){await htmlSend(id,'<b>Переместить в корзину?</b>\n\n'+todayEscape(compact(t.title,500)),[[btn('🗑️ Да, удалить','delete:'+tid),btn('Отмена','edit:'+tid)]]);return;}
 if(op==='delete'){await updateTask(l,tid,'delete');await htmlSend(id,'<b>Задача перемещена в корзину</b>\n\n'+todayEscape(compact(t.title,500)));return;}
 if(op==='edit'){await htmlSend(id,taskCard(t,s,'Редактирование задачи'),[[btn('Название','field:'+tid+':title'),btn('Дата и время','field:'+tid+':date')],[btn('Приоритет','field:'+tid+':priority'),btn('Список / проект','field:'+tid+':list')],...taskButtons(t).filter((_,i)=>i===1)]);return;}
 if(op==='field'){await patchLink(l.user_id,{pending:{kind:arg,id:tid}});await send(id,arg==='title'?'Введи новое название':arg==='date'?'Введи дату YYYY-MM-DD и время HH:MM (или «без даты»)':arg==='priority'?'MIT, High, Buffer, Urgent или «нет»':'Введи точное название списка или «нет»: '+s.lists.map(l=>l.name).join(', '));return;}
 if(op==='snooze'){await send(id,'Напомнить через:',[[5,15,30,60].map(n=>btn(n+' мин','delay:'+tid+':'+n))]);return;}
 if(op==='delay'&&['5','15','30','60'].includes(arg)){await updateTask(l,tid,'edit',{telegramSnoozeAt:new Date(Date.now()+Number(arg)*60000).toISOString(),telegramSnoozeSchedule:t.date+'T'+t.start});await send(id,'Напомню через '+arg+' мин.');return;}
 return;}
 const cmd=text.split(/\s+/)[0].split('@')[0];
 if(cmd==='/today'){await sendToday(id,s,day);return;}
 if(cmd==='/tomorrow'){await sendToday(id,s,shift(day,1),'Завтра');return;}
 if(cmd==='/tasks'){await list(id,s.tasks.filter(t=>!t.completed),day);return;}
 if(cmd==='/week'||cmd==='/month'){await send(id,report(s,day,cmd==='/week'?'week':'month',c));return;}
 if(cmd==='/focus'){await send(id,daily({...s,tasks:[],habits:[],routines:[]},day,{...c,dailyHabits:false,dailyRoutines:false,dailyFocus:true}));return;}
 if(cmd==='/habits'){await sendHabits(id,s,day);return;}
 if(cmd==='/routine'){await send(id,'Рутины\n'+(s.routines||[]).filter(r=>r.days.includes(asDate(day).getDay())).map(r=>r.title+' · '+(r.logs[day]||[]).length+'/'+r.items.length).join('\n'));return;}
 if(cmd==='/settings'){await send(id,'Настройки уведомлений в приложении.',[[open]]);return;}
 if(cmd==='/start'||cmd==='/help'){await send(id,'/today — сегодня\n/tomorrow — завтра\n/tasks — активные\n/add — новая задача\n/habits — привычки\n/routine — рутины\n/week — неделя\n/month — месяц\n/focus — цели\n/settings — настройки\nИли просто напиши задачу.',[[btn('Сегодня','today'),btn('Добавить','add')],[open]]);return;}
 if(!text||text.startsWith('/'))return;
 const pending=l.pending;
 if(pending&&pending.kind!=='add'){const t=s.tasks.find(t=>t.id===pending.id);if(!t){await patchLink(l.user_id,{pending:null});return;}let p:any={};if(pending.kind==='title'){if(text.length>500)throw Error('Invalid title');p.title=text;}else if(pending.kind==='date'){if(text==='без даты')p={date:'',start:'',end:'',endDate:undefined,reminder:undefined};else{const m=text.match(/^(\d{4}-\d{2}-\d{2})(?:\s+(([01]\d|2[0-3]):[0-5]\d))?$/);if(!m||localDate(asDate(m[1]))!==m[1]){await send(id,'Неверный формат даты. Попробуй ещё раз.');return;}p={date:m[1],start:m[2]||'',end:'',endDate:undefined,reminder:undefined};}}else if(pending.kind==='priority'){if(!['MIT','High','Buffer','Urgent','нет'].includes(text)){await send(id,'Выбери MIT, High, Buffer, Urgent или нет.');return;}p.priority=text==='нет'?'':text;}else if(pending.kind==='list'){const list=s.lists.find(l=>l.name.toLowerCase()===text.toLowerCase());if(!list&&text!=='нет'){await send(id,'Список не найден.');return;}p={listId:list?.id||'',folderId:list?.folderId||''};}
 const n=await updateTask(l,t.id,'edit',p);await patchLink(l.user_id,{pending:null});const item=n.tasks.find(x=>x.id===t.id)!;await htmlSend(id,taskCard(item,n,'Задача изменена'),taskButtons(item));return;}
 const parsed=parse(text,day);const tid='tg-'+u.update_id;const task={id:tid,title:'',date:'',start:'',end:'',priority:'',listId:'',folderId:'',completed:false,notes:'',createdAt:Date.now(),...parsed} as Task;
 await mutate(l.user_id,s=>s.tasks.some(t=>t.id===tid)||s.trash?.some(t=>t.id===tid)?s:{...s,tasks:[...s.tasks.map(t=>task.priority==='MIT'&&t.date===task.date&&t.priority==='MIT'?{...t,priority:'' as Priority}:t),task]});await patchLink(l.user_id,{pending:null});await htmlSend(id,addedTaskCard(task,s,day,c),taskButtons(task));
 }catch(e){await send(id,'Не удалось выполнить действие. Проверь формат или синхронизацию планера.').catch(()=>{});console.error('telegram update failed');}}
async function deliver(l:Link,key:string,text:string,rows:any[][]=[],html=false){const k=l.user_id+':'+key;if(!await claim(k))return;try{await (html?htmlSend(l.chat_id,text,rows):send(l.chat_id,text,rows))}catch{await db('planner_telegram_events?key='+eq(k),'DELETE');throw Error('Delivery failed');}}
async function tick(){const links=await db('planner_telegram_links?chat_id=not.is.null') as Link[];let errors=0;for(const l of links){try{const c=settings(l.settings);if(!c.enabled)continue;const {date,time}=clock(c.timezone);const quiet=c.quietStart!==c.quietEnd&&(c.quietStart<c.quietEnd?time>=c.quietStart&&time<c.quietEnd:time>=c.quietStart||time<c.quietEnd);const s=(await state(l.user_id)).data;const near=(t:string)=>time>=t&&Date.parse(date+'T'+time+'Z')-Date.parse(date+'T'+t+'Z')<15*60000;const rows=[[btn('Сегодня','today'),btn('Добавить','add')],[open]];
 if(!quiet){
 if(c.daily&&near(c.dailyTime))await deliver(l,'daily:'+date,morningBrief(s,date,c),[[btn('Сегодня','today'),btn('+ Добавить','add')],[open]],true);
 if(c.weekly&&asDate(date).getDay()===c.weeklyDay&&near(c.weeklyTime))await deliver(l,'week:'+localDate(monday(asDate(date))),report(s,date,'week',c),rows);
 if(c.monthly&&shift(date,1).slice(0,7)!==date.slice(0,7)&&near(c.monthlyTime))await deliver(l,'month:'+date.slice(0,7),report(s,date,'month',c),rows);
 if(c.evening&&near(c.eveningTime))await deliver(l,'evening:'+date,daily(s,date,c),rows);
 if(c.habits&&near(c.habitTime)){const h=s.habits.filter(h=>(h.frequency!=='days'||h.days?.includes(asDate(date).getDay()))&&(h.logs[date]||0)<h.target&&!h.skipped?.includes(date));if(h.length)await deliver(l,'habits:'+date,'Привычки: '+h.map(h=>h.title).join(', '),[[open]]);}
 if(c.routines&&near(c.routineTime)){const rs=(s.routines||[]).filter(r=>r.days.includes(asDate(date).getDay())&&!r.items.every(i=>(r.logs[date]||[]).includes(i.id)));if(rs.length)await deliver(l,'routines:'+date,'Рутины: '+rs.map(r=>r.title).join(', '),[[open]]);}
 if(c.overdue&&near(c.dailyTime)){const ts=s.tasks.filter(t=>t.date&&t.date<date&&!t.completed&&!t.skipped);if(ts.length)await deliver(l,'overdue:'+date,'Просрочено:\n'+ts.map(t=>fmt(t,s)).join('\n'),[[open]]);}
 if(c.planning&&asDate(date).getDay()===c.weeklyDay&&near(c.weeklyTime))await deliver(l,'planning:'+date,'Время спланировать новую неделю.',[[open]]);
 if(c.achievements)for(const g of (s.goals||[]).filter(g=>g.completedAt&&Date.now()-g.completedAt<24*3600000&&g.status==='achieved'))await deliver(l,'goal:'+g.id+':'+g.completedAt,'Достижение: '+g.title,[[open]]);
 }
 if(c.reminders)for(const t of s.tasks.filter(t=>!t.completed&&!t.skipped&&t.date)){const a=t as Task&{telegramReminderOffsets?:number[];telegramSnoozeAt?:string;telegramSnoozeSchedule?:string};const due:number[]=[];if(t.reminder)due.push(localInstant(t.reminder,c.timezone));if(t.start){for(const offset of a.telegramReminderOffsets??(!quiet&&c.defaultOffset>=0&&!t.reminder?[c.defaultOffset]:[]))if(Number.isFinite(offset)&&offset>=0&&offset<=1440)due.push(localInstant(t.date+'T'+t.start,c.timezone)-offset*60000);}if(a.telegramSnoozeAt&&a.telegramSnoozeSchedule===t.date+'T'+t.start)due.push(Date.parse(a.telegramSnoozeAt));for(const at of new Set(due)){if(at>Date.now()||Date.now()-at>15*60000||!Number.isFinite(at))continue;await deliver(l,'reminder:'+t.id+':'+t.date+':'+t.start+':'+at,'<b>🔔 '+todayEscape(compact(t.title,500))+'</b>\n'+[t.start?'🕒 '+todayEscape(t.start):'',t.priority?todayEscape(t.priority):''].filter(Boolean).join(' | ')+'\n\nПора приступать!',[[btn('☑️ Выполнить','done:'+t.id),btn('Отложить','snooze:'+t.id)],[open]],true);}}
 }catch{errors++;}}return {ok:errors===0,errors};}
Deno.serve(async req=>{if(req.method==='OPTIONS')return new Response(null,{headers:CORS});if(req.method!=='POST')return reply({error:'Method'},405);try{
 const secret=await hash('planner-telegram-webhook:'+TOKEN);const webhook=req.headers.get('x-telegram-bot-api-secret-token');if(webhook){if(!TOKEN||webhook!==secret)return reply({error:'Unauthorized'},401);await handle(await req.json());return reply({ok:true});}
 const body=await req.json();const cron=req.headers.get('x-planner-cron');if(cron){const runtime=(await db('planner_telegram_runtime?id=eq.1'))[0];if(!runtime||cron!==runtime.secret)return reply({error:'Unauthorized'},401);if(!runtime.initialized||body.action==='bootstrap'){const me=await tg('getMe',{});if(me.username?.toLowerCase()!=='it_girl_planner_app')throw Error('Wrong bot');await tg('setWebhook',{url:URL+'/functions/v1/planner-telegram',secret_token:secret,allowed_updates:['message','callback_query']});const wh=await tg('getWebhookInfo',{});if(wh.url!==URL+'/functions/v1/planner-telegram')throw Error('Webhook mismatch');await tg('setMyCommands',{commands:['today','tomorrow','tasks','add','habits','routine','week','month','focus','settings','help'].map(command=>({command,description:command}))});await db('planner_telegram_runtime?id=eq.1','PATCH',{initialized:true});}return reply(await tick());}
 const auth=req.headers.get('authorization');if(!auth?.startsWith('Bearer '))return reply({error:'Войди в планер'},401);const ar=await fetch(URL+'/auth/v1/user',{headers:{apikey:KEY,Authorization:auth}});if(!ar.ok)return reply({error:'Войди в планер'},401);const user=await ar.json();if(!user.id)return reply({error:'Войди в планер'},401);const id=user.id;let l=await userLink(id);
 if(body.action==='pair'){if(l?.chat_id)return reply({error:'Уже подключено'},409);await state(id);const value=uid().replaceAll('-','')+uid().replaceAll('-','');await db('planner_telegram_links?on_conflict=user_id','POST',{user_id:id,pairing_hash:await hash(value),pairing_expires:new Date(Date.now()+10*60000).toISOString()},'resolution=merge-duplicates,return=representation');return reply({url:'https://t.me/It_Girl_Planner_App?start='+value});}
 if(body.action==='disconnect'){if(l)await patchLink(id,{chat_id:null,pairing_hash:null,pairing_expires:null,pending:null,linked_at:null});return reply({ok:true});}
 if(body.action==='save'){if(!l)return reply({error:'Сначала подключи Telegram'},409);await patchLink(id,{settings:settings(body.settings)});l=await userLink(id);}
 if(body.action==='test'){if(!l?.chat_id)return reply({error:'Сначала подключи Telegram'},409);await send(l.chat_id,'It Girl Planner · тестовое уведомление. Подключение работает!',[[open]]);}
 if(!['status','save','test'].includes(body.action))return reply({error:'Unknown action'},400);
 return reply({linked:!!l?.chat_id,settings:settings(l?.settings),linkedAt:l?.linked_at||null});
 }catch{console.error('planner telegram request failed');return reply({error:'Не удалось выполнить запрос'},500);}});
