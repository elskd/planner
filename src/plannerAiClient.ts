import type {Store,Task} from './model';
import {localDate,dayOffset} from './model';
import {activeGoal,setSourceGoals} from './plannerActivity';

export type Proposal={id:string;title:string;date:string;goal_id:string};
export type Turn={id:string;created_at:string;user_text:string;assistant_text:string;model:string;attachments:string[];proposals:Proposal[]};
export type Budget={limit_microusd:number;used_microusd:number;settled_microusd:number;month_start:string};
export const CHAT_LIST=[
 {id:'choose',title:'Choose Yourself',description:'Когда трудно выбрать то, что полезно именно тебе.'},
 {id:'mentor',title:'Личный наставник',description:'Разобраться в ситуации и принять взвешенное решение.'},
 {id:'strategy',title:'Стратег',description:'Разложить цели на этапы и найти самые важные действия.'},
 {id:'planning',title:'Планирование',description:'Составить реалистичный план на сегодня и ближайшие дни.'},
 {id:'free',title:'Свободный чат',description:'Обсудить любую тему.'}
] as const;
export type ChatId=typeof CHAT_LIST[number]['id'];
export const SCENARIOS=[
 ['Не хочется ничего делать','Сейчас мне ничего не хочется делать. Помоги выбрать один выполнимый шаг без долгого анализа.'],
 ['Откладываю важное','Я откладываю важное для себя дело. Помоги мне начать прямо сейчас.'],
 ['Снова выбираю вредную привычку','Я замечаю, что выбираю действие, о котором потом пожалею. Помоги остановиться и выбрать альтернативу.'],
 ['Не могу лечь спать','Мне пора спать, но я продолжаю заниматься другими делами. Помоги завершить день и подготовиться ко сну.'],
 ['Нет времени','У меня очень мало времени. Помоги найти минимальное полезное действие.'],
 ['Мне очень тяжело','Мне очень тяжело прямо сейчас. Помоги без давления решить, что мне будет полезно в ближайшие минуты.']
] as const;
export const MODEL_NAMES:Record<string,string>={'gpt-6-luna':'GPT-6 Luna','gpt-6.1-terra':'GPT-6.1 Terra','gpt-6.2-sol':'GPT-6.2 Sol','gpt-6.3-astra':'GPT-6.3 Astra'};
export const DEFAULT_MODEL='gpt-6.1-terra';
const endpoint='https://eopfslthvgtlplmonqsh.supabase.co/functions/v1/planner-ai';
const publicKey='sb_publishable_n1S6kFhRGb77A9Gu3EG0vA_iEy75ysT';
const ERROR_MESSAGES:Record<string,string>={
 monthly_budget_exceeded:'Лимит расходов на этот месяц исчерпан или его остатка недостаточно для этого запроса.',
 unauthorized:'Сессия истекла. Войди снова или обнови страницу.',
 forbidden:'ИИ-помощник недоступен для этого аккаунта.',
 attachment_too_large:'Вложения слишком большие. Максимум 2 МБ на сообщение.',
 attachment_context_too_large:'В файле слишком много материала. Раздели его на небольшие части.',
 attachment_count_failed:'Не удалось обработать вложение. Попробуй файл меньшего размера или текст.',
 unsupported_attachment:'Формат файла не поддерживается.',
 invalid_audio:'Не удалось подготовить запись. Запиши голосовое сообщение до одной минуты.',
 transcription_failed:'Не удалось распознать голос. Можно ввести сообщение вручную.',
 incomplete_response:'Ответ не завершился. Попробуй более короткий запрос.',
 history_save_failed:'Ответ получен, но сохранение истории не подтверждено.',
 invalid_message:'Сообщение или контекст слишком длинные.',
 invalid_memory:'Память слишком длинная.',
 budget_unavailable:'Не удалось проверить бюджет. Запрос не отправлен.',
 month_rollover_retry:'Обновляется месячный бюджет. Попробуй через пару минут.',
 request_failed:'Сервис временно недоступен. Автоматический повтор отключён, чтобы не расходовать бюджет.',
 openai_response_failed:'Модель не ответила. Попробуй другую модель или более короткий запрос.'
};
export async function aiRequest<T>(token:string,body:Record<string,unknown>):Promise<T>{
 const response=await fetch(endpoint,{method:'POST',headers:{apikey:publicKey,Authorization:'Bearer '+token,'Content-Type':'application/json'},body:JSON.stringify(body.action==='conversation'?{...body,local_date:localDate()}:body),cache:'no-store',signal:AbortSignal.timeout(110000)});
 let data;try{data=await response.json()}catch{throw Error('Сервис не вернул ответ. Попробуй позже.')}
 if(!response.ok)throw Error(ERROR_MESSAGES[data?.error]||(response.status===401?ERROR_MESSAGES.unauthorized:'Не удалось выполнить запрос. Попробуй позже.'));
 return data as T;
}
export function plannerContext(store:Store){
 const date=localDate(),horizon=localDate(dayOffset(new Date(),7)),goals=(store.goals||[]).filter(activeGoal).slice(0,20);
 const visibleGoals=goals.map(g=>({id:g.id,title:g.title.slice(0,180),deadline:g.deadline,results:g.results.slice(0,5).map(r=>({title:r.title.slice(0,100),value:r.value,target:r.target}))}));
 const tasks=store.tasks.filter(t=>!t.completed&&!t.skipped&&(!t.date||t.date<=horizon)).sort((a,b)=>(a.date||'9999').localeCompare(b.date||'9999')).slice(0,30).map(t=>({title:t.title.slice(0,160),date:t.date,priority:t.priority}));
 // Do not share notes, profile, email, habits, or the complete planner store.
 const data={today:date,goals:visibleGoals,tasks};
 while(new TextEncoder().encode(JSON.stringify(data)).length>11500){
  if(data.tasks.length)data.tasks.pop();else if(data.goals.length)data.goals.pop();else break;
 }
 return {context:JSON.stringify(data),goal_ids:data.goals.map(g=>g.id)};
}
export function applyAiProposals(store:Store,proposals:Proposal[]):Store{
 let next=store;
 for(const p of proposals.slice(0,5)){
  if(!p||typeof p.id!=='string'||!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(p.id)||typeof p.title!=='string'||!p.title.trim()||p.title.length>700)continue;
  if(next.tasks.some(t=>t.id===p.id)||next.trash?.some(t=>t.id===p.id))continue;
  const date=typeof p.date==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(p.date)&&!isNaN(Date.parse(p.date))&&new Date(p.date+'T00:00:00Z').toISOString().slice(0,10)===p.date?p.date:'';
  const task:Task={id:p.id,title:p.title.trim(),date,start:'',end:'',priority:'',listId:'',folderId:'',completed:false,notes:'',createdAt:Date.now()};
  const goal=next.goals?.find(g=>g.id===p.goal_id&&activeGoal(g));
  next={...next,tasks:[...next.tasks,task],goalLinks:setSourceGoals(next,'task',task.id,goal?[goal.id]:[])};
 }
 return next;
}
export const FILE_MIMES:Record<string,string>={pdf:'application/pdf',docx:'application/vnd.openxmlformats-officedocument.wordprocessingml.document',pptx:'application/vnd.openxmlformats-officedocument.presentationml.presentation',txt:'text/plain',md:'text/markdown',csv:'text/csv',json:'application/json'};
export const MAX_FILES_BYTES=2_000_000;
export function isSupportedFile(file:File){return ['image/jpeg','image/png','image/webp'].includes(file.type)||!!FILE_MIMES[file.name.split('.').pop()?.toLowerCase()||''];}
function toBase64(blob:Blob):Promise<string>{return new Promise((resolve,reject)=>{const reader=new FileReader();reader.onload=()=>resolve(String(reader.result).split(',')[1]||'');reader.onerror=()=>reject(Error('Не удалось прочитать файл.'));reader.readAsDataURL(blob);});}
export async function prepareFiles(files:File[]){
 return Promise.all(files.map(async file=>{
  const image=['image/jpeg','image/png','image/webp'].includes(file.type);
  const mime=image?file.type:FILE_MIMES[file.name.split('.').pop()?.toLowerCase()||''];
  if(!mime)throw Error('Формат файла не поддерживается.');
  return {name:file.name,kind:image?'image':'file',mime,data:await toBase64(file)};
 }));
}
export async function prepareVoice(blob:Blob){
 const context=new AudioContext();
 try{
  const decoded=await context.decodeAudioData(await blob.arrayBuffer());
  if(!decoded.duration||decoded.duration>60)throw Error('Запись должна быть короче одной минуты.');
  const samples=Math.max(1,Math.floor(decoded.duration*16000));
  const offline=new OfflineAudioContext(1,samples,16000);
  const source=offline.createBufferSource();source.buffer=decoded;source.connect(offline.destination);source.start();
  const audio=(await offline.startRendering()).getChannelData(0);
  const buffer=new ArrayBuffer(44+audio.length*2),view=new DataView(buffer);
  const put=(offset:number,s:string)=>{for(let i=0;i<s.length;i++)view.setUint8(offset+i,s.charCodeAt(i));};
  put(0,'RIFF');view.setUint32(4,buffer.byteLength-8,true);put(8,'WAVE');put(12,'fmt ');view.setUint32(16,16,true);
  view.setUint16(20,1,true);view.setUint16(22,1,true);view.setUint32(24,16000,true);view.setUint32(28,32000,true);
  view.setUint16(32,2,true);view.setUint16(34,16,true);put(36,'data');view.setUint32(40,audio.length*2,true);
  for(let i=0;i<audio.length;i++){const x=Math.max(-1,Math.min(1,audio[i]));view.setInt16(44+i*2,x<0?x*32768:x*32767,true);}
  return toBase64(new Blob([buffer],{type:'audio/wav'}));
 }finally{await context.close();}
}
