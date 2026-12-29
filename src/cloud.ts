import {useEffect,useRef,useState} from 'react';
import type {Dispatch,SetStateAction} from 'react';
import type {Store} from './model';
const URL='https://eopfslthvgtlplmonqsh.supabase.co', KEY="sb_publishable_n1S6kFhRGb77A9Gu3EG0vA_iEy75ysT", SESSION='itgirl-cloud-session';
type Session={access_token:string;refresh_token:string;expires_at:number;expires_in:number;user:{id:string;email:string}};
type Row={data:Store;revision:number};
function readSession():Session|null{try{const s=JSON.parse(localStorage.getItem(SESSION)||'null');return s?.user?.id&&s.access_token&&s.refresh_token?s:null}catch{return null}}
async function request(path:string,method='GET',body?:unknown,token?:string,prefer?:string){
 return new Promise<any>((resolve,reject)=>{
 const xhr=new XMLHttpRequest();
 xhr.open(method,URL+path,true);xhr.timeout=30000;
 if(method==='GET'){xhr.setRequestHeader('Cache-Control','no-cache, no-store, max-age=0');xhr.setRequestHeader('Pragma','no-cache');}
 xhr.setRequestHeader('apikey',KEY);
 if(body!==undefined)xhr.setRequestHeader('Content-Type','application/json');
 if(token)xhr.setRequestHeader('Authorization','Bearer '+token);
 if(prefer)xhr.setRequestHeader('Prefer',prefer);
 xhr.onload=()=>{try{const data=xhr.responseText?JSON.parse(xhr.responseText):null;if(xhr.status<200||xhr.status>=300)throw Error(data?.msg||data?.message||data?.error_description||'Ошибка соединения '+xhr.status);if(data===null&&method!=='POST'&&method!=='DELETE')throw Error('Пустой ответ сервера');resolve(data)}catch(e){reject(e)}};
 xhr.onerror=()=>reject(Error('Ошибка сетевого соединения: '+method));
 xhr.ontimeout=()=>reject(Error('Сервер не ответил за 30 секунд: '+method));
 xhr.onabort=()=>reject(Error('Запрос прерван: '+method));
 xhr.send(body===undefined?null:JSON.stringify(body));
 });
}
export type RecoverySnapshot={id:string;label:string;at:number|null;revision?:number;data?:Store};
const canonical=(v:unknown):unknown=>Array.isArray(v)?v.map(canonical):v!==null&&typeof v==='object'?Object.fromEntries(Object.entries(v).sort(([a],[b])=>a.localeCompare(b)).map(([k,x])=>[k,canonical(x)])):v;
const same=(a:unknown,b:unknown)=>a===b||JSON.stringify(canonical(a))===JSON.stringify(canonical(b));
function saveLegacyRecovery(key:string,id:string,value:Store){
 const serialized=JSON.stringify(value);
 const previous=localStorage.getItem(key);
 if(previous===serialized)return;
 if(previous!==null){
 const historyKey=key+'-history-'+id;
 const history=JSON.parse(localStorage.getItem(historyKey)||'[]');
 if(!Array.isArray(history))throw Error('Некорректная история резервных копий');
 if(!history.some((entry:{data:string})=>entry.data===previous)){
 try{localStorage.setItem(historyKey,JSON.stringify([...history,{at:Date.now(),data:previous}]))}
 catch{throw Error('Недостаточно места для резервной копии — синхронизация остановлена')}
 }
 }
 try{localStorage.setItem(key,serialized)}catch{throw Error('Не удалось сохранить резервную копию — синхронизация остановлена')}
}
type RecoveryEntry={sequence?:number;userId:string;source:string;at:number;data:Store};
function recoveryDb():Promise<IDBDatabase>{
 return new Promise((resolve,reject)=>{
  if(typeof indexedDB==='undefined'){reject(Error('IndexedDB unavailable'));return}
  const req=indexedDB.open('itgirl-recovery-v1',1);
  req.onupgradeneeded=()=>{const records=req.result.createObjectStore('snapshots',{keyPath:'sequence',autoIncrement:true});records.createIndex('byOwner','userId');records.createIndex('bySource',['userId','source'])};
  req.onsuccess=()=>resolve(req.result);req.onerror=()=>reject(req.error);req.onblocked=()=>reject(Error('Recovery storage blocked'));
 });
}
async function archiveRecovery(source:string,userId:string,data:Store){
 const db=await recoveryDb();
 try{await new Promise<void>((resolve,reject)=>{
  const tx=db.transaction('snapshots','readwrite');const records=tx.objectStore('snapshots');
  tx.oncomplete=()=>resolve();tx.onabort=()=>reject(tx.error||Error('Recovery transaction aborted'));tx.onerror=()=>reject(tx.error);
  const cursor=records.index('bySource').openCursor(IDBKeyRange.only([userId,source]),'prev');
  cursor.onsuccess=()=>{const previous=cursor.result?.value as RecoveryEntry|undefined;if(!previous||!same(previous.data,data))records.add({userId,source,at:Date.now(),data})};
 })}finally{db.close()}
}
async function saveRecovery(key:string,id:string,value:Store){
 if(!validStore(value))throw Error('Некорректные данные резервной копии');
 try{await archiveRecovery(key,id,value)}catch{saveLegacyRecovery(key,id,value)}
}
const recoveryLabel=(key:string)=>key.includes('auth-backup')?'До сбоя входа':key.includes('remote')?'Облачная копия':key.includes('outgoing')?'Перед отправкой':key.includes('restore')?'Перед восстановлением':'Локальная копия';
async function localRecovery(userId:string):Promise<RecoverySnapshot[]>{
 const copies:RecoverySnapshot[]=[];
 const add=(id:string,label:string,at:number|null,data:unknown)=>{if(validStore(data))copies.push({id,label,at,data})};
 // A partially damaged cache can still contain recoverable individual records.
 try{
  const damaged=JSON.parse(localStorage.getItem('itgirl-foundation-corrupt-cache')||'null');
  if(damaged&&typeof damaged==='object'&&!Array.isArray(damaged)){
   const clean=(rows:unknown)=>Array.isArray(rows)?[...new Map(rows.filter(r=>r&&typeof r.id==='string'&&r.id).map(r=>[r.id,r])).values()]:[];
   add('corrupt-cache','Доступные записи из повреждённой копии',null,{...damaged,tasks:clean(damaged.tasks),habits:clean(damaged.habits),folders:clean(damaged.folders),lists:clean(damaged.lists)});
  }
 }catch{}
 // Preserve all legacy snapshots; no migration deletes or overwrites their contents.
 for(const key of ['itgirl-cloud-backup','itgirl-cloud-remote-backup','itgirl-cloud-outgoing-backup','itgirl-cloud-auth-backup-'+userId,'itgirl-cloud-restore-backup']){
  try{add(key,recoveryLabel(key),null,JSON.parse(localStorage.getItem(key)||'null'))}catch{}
  try{const rows=JSON.parse(localStorage.getItem(key+'-history-'+userId)||'[]');if(Array.isArray(rows))rows.forEach((row,i)=>{try{add(key+'-'+i,recoveryLabel(key),Number.isFinite(row.at)?row.at:null,JSON.parse(row.data))}catch{}})}catch{}
 }
 try{
  const db=await recoveryDb();
  try{await new Promise<void>((resolve,reject)=>{
   const tx=db.transaction('snapshots','readonly');const req=tx.objectStore('snapshots').index('byOwner').openCursor(IDBKeyRange.only(userId),'prev');
   tx.oncomplete=()=>resolve();tx.onabort=()=>reject(tx.error);tx.onerror=()=>reject(tx.error);
   req.onsuccess=()=>{const cursor=req.result;if(!cursor)return;const row=cursor.value as RecoveryEntry;if(validStore(row.data))copies.push({id:'local-'+row.sequence,label:recoveryLabel(row.source),at:row.at});cursor.continue()};
  })}finally{db.close()}
 }catch{/* Legacy copies remain available when IndexedDB is unavailable. */}
 return copies;
}
function restoreMissingRecords(current:Store,source:Store,taskIds:string[],habitIds:string[]):Store{
 const taskSet=new Set(taskIds),habitSet=new Set(habitIds),existingTasks=new Set(current.tasks.map(t=>t.id)),existingHabits=new Set(current.habits.map(h=>h.id));
 const tasks=source.tasks.filter(t=>taskSet.has(t.id)&&!existingTasks.has(t.id)&&typeof t.title==='string'&&typeof t.date==='string'&&typeof t.completed==='boolean'&&typeof t.createdAt==='number');
 const habits=source.habits.filter(h=>habitSet.has(h.id)&&!existingHabits.has(h.id)&&typeof h.title==='string'&&typeof h.target==='number'&&h.logs&&typeof h.logs==='object'&&typeof h.createdAt==='number');
 if(!tasks.length&&!habits.length)return current;
 const folders=[...current.folders],lists=[...current.lists];
 for(const task of tasks){
  const list=source.lists.find(l=>l.id===task.listId);
  if(list&&!lists.some(l=>l.id===list.id))lists.push(list);
  for(const id of [task.folderId, list?.folderId]){
   const folder=source.folders.find(f=>f.id===id);
   if(folder&&!folders.some(f=>f.id===id))folders.push(folder);
  }
 }
 const restoredIds=new Set(tasks.map(t=>t.id));
 return {...current,tasks:[...current.tasks,...tasks],habits:[...current.habits,...habits],folders,lists,trash:(current.trash||[]).filter(t=>!restoredIds.has(t.id))};
}
function validStore(value:unknown):value is Store{
 if(!value||typeof value!=='object'||Array.isArray(value))return false;
 const obj=value as Record<string,unknown>;
 return ['tasks','habits','folders','lists'].every(key=>{
 const rows=obj[key];if(!Array.isArray(rows))return false;
 const ids=new Set<string>();
 return rows.every(row=>{if(!row||typeof row.id!=='string'||!row.id||ids.has(row.id))return false;ids.add(row.id);return true});
 });
}
function merge(b:unknown,l:unknown,r:unknown):unknown{
 if(same(l,b))return r;if(same(r,b)||same(l,r))return l;
 // A deletion of an existing record wins over a concurrent edit on either device.
 if(b!==undefined&&(l===undefined||r===undefined))return undefined;
 if((b===undefined||Array.isArray(b))&&Array.isArray(l)&&Array.isArray(r)&&[...(Array.isArray(b)?b:[]),...l,...r].every(x=>x&&typeof x==='object'&&typeof x.id==='string')){
 const ids=new Set([...l,...r].map(x=>x.id));return [...ids].map(id=>merge((Array.isArray(b)?b:[]).find(x=>x.id===id),l.find(x=>x.id===id),r.find(x=>x.id===id))).filter(x=>x!==undefined);
 }
 if((b===undefined||Array.isArray(b))&&Array.isArray(l)&&Array.isArray(r)&&[...(Array.isArray(b)?b:[]),...l,...r].every(x=>typeof x==='string')){const before=new Set(Array.isArray(b)?b:[]),left=new Set(l),right=new Set(r);return [...new Set([...l,...r])].filter(x=>!before.has(x)||left.has(x)&&right.has(x));}
 if((b===undefined||b===null||typeof b==='object'&&!Array.isArray(b))&&[l,r].every(x=>x!==null&&typeof x==='object'&&!Array.isArray(x))){
 const bb=(b??{}) as Record<string,unknown>,ll=l as Record<string,unknown>,rr=r as Record<string,unknown>;
 return Object.fromEntries([...new Set([...Object.keys(bb),...Object.keys(ll),...Object.keys(rr)])].map(k=>[k,merge(bb[k],ll[k],rr[k])]).filter(([,v])=>v!==undefined));
 }
 return l;
}
// Compare snapshot contents independently of their revision counters.
function syncDirection(base:Store,local:Store,remote:Store):'clean'|'push'|'pull'|'merge'{
 if(same(local,remote))return 'clean';
 if(same(remote,base))return 'push';
 if(same(local,base))return 'pull';
 return 'merge';
}
export function useCloud(store:Store,setStore:Dispatch<SetStateAction<Store>>){
 const [session,setSession]=useState(readSession),[status,setStatus]=useState(''),[busy,setBusy]=useState(false),[conflict,setConflict]=useState<Row|null>(null);
 const current=useRef(store);current.current=store;
 const auth=useRef(session);const running=useRef(false);const pending=useRef(false);const failures=useRef(0);const base=useRef<Row|null>(null);const blocked=useRef(false);const firstLogin=useRef(false);const retryTimer=useRef<number|undefined>(undefined);
 function saveSession(s:Session){if(!s||typeof s.access_token!=='string'||typeof s.refresh_token!=='string'||!s.user?.id)throw Error('Сервер не подтвердил авторизацию');const next={...s,expires_at:s.expires_at||Math.floor(Date.now()/1000)+s.expires_in};localStorage.setItem(SESSION,JSON.stringify(next));auth.current=next;setSession(next);return next}
 async function login(email:string,password:string,signup:boolean){setBusy(true);try{const s=await request('/auth/v1/'+(signup?'signup':'token?grant_type=password'),'POST',{email,password});if(s?.access_token){base.current=null;blocked.current=false;firstLogin.current=!localStorage.getItem('itgirl-cloud-connected-'+s.user.id)&&!localStorage.getItem('itgirl-cloud-base-'+s.user.id);saveSession(s);setStatus('Подключение…')}else setStatus('Подтверди почту и затем войди.')}catch(e){setStatus(String(e instanceof Error?e.message:e))}finally{setBusy(false)}}
 async function sync(){if(blocked.current||!auth.current)return;window.clearTimeout(retryTimer.current);if(!navigator.onLine){setStatus('Нет интернета — изменения сохранены на устройстве');return}if(running.current){pending.current=true;return;}running.current=true;setStatus('Синхронизация…');const id=auth.current.user.id;try{
 const refresh=async()=>{
 const stored=readSession();
 if(!stored||stored.user.id!==id||auth.current?.user.id!==id)throw Error('Сессия изменена — войди снова');
 auth.current=stored;setSession(stored);
 if(Number.isFinite(stored.expires_at)&&stored.expires_at>=Date.now()/1000+120)return stored;
 setStatus('Синхронизация: авторизация…');
 try{
 const next=await request('/auth/v1/token?grant_type=refresh_token','POST',{refresh_token:stored.refresh_token});
 if(auth.current?.user.id!==id||readSession()?.refresh_token!==stored.refresh_token)throw Error('Сессия изменена — повтори синхронизацию');
 return saveSession(next);
 }catch(e){
 const latest=readSession();
 if(latest?.user.id===id&&latest.refresh_token!==stored.refresh_token){auth.current=latest;setSession(latest);return latest}
 throw e;
 }
 };
 const s=navigator.locks?await navigator.locks.request(SESSION+'-refresh',refresh):await refresh();
 const path='/rest/v1/planner_state?user_id=eq.'+encodeURIComponent(id);
 setStatus('Синхронизация: получение данных…');const markerKey='itgirl-cloud-base-'+id;
 if(!base.current){try{const saved=JSON.parse(localStorage.getItem(markerKey)||'null');if(validStore(saved?.data)&&Number.isSafeInteger(saved.revision)&&saved.revision>0)base.current=saved}catch{}}
 const rows:Row[]=await request(path+'&select=data,revision','GET',undefined,s.access_token);if(auth.current?.user.id!==id)return;
 if(!Array.isArray(rows))throw Error('Некорректный ответ сервера синхронизации');const remote=rows[0];if(remote&&(!validStore(remote.data)||!Number.isSafeInteger(remote.revision)||remote.revision<1))throw Error('Некорректные данные на сервере — локальные данные сохранены');setStatus('Синхронизация: объединение данных…');const local=current.current;if(!validStore(local))throw Error('Локальные данные повреждены — отправка остановлена');
 const marker='itgirl-cloud-base-'+id;
 if(!base.current){try{const saved=JSON.parse(localStorage.getItem(marker)||'null');base.current=validStore(saved?.data)&&Number.isSafeInteger(saved.revision)&&saved.revision>0?saved:null}catch{}}
 const remember=(row:Row)=>{try{localStorage.setItem(marker,JSON.stringify(row));localStorage.setItem('itgirl-cloud-connected-'+id,'1')}catch{throw Error('Не удалось сохранить контрольную версию синхронизации')}base.current=row;};
 const backup=(key:string,value:Store)=>saveRecovery(key,id,value);
 const changedWhileBackingUp=()=>{if(auth.current?.user.id!==id)return true;if(!same(current.current,local)){pending.current=true;return true}return false};
 const applyRemote=(next:Store)=>{if(!validStore(next))throw Error('Объединённые данные не прошли проверку');try{localStorage.setItem('itgirl-foundation-v1',JSON.stringify(next))}catch{throw Error('Не удалось сохранить объединённые данные на устройстве')}current.current=next;setStore(previous=>{const combined=merge(local,previous,next) as Store;current.current=combined;return combined})};
 if(base.current&&(!remote||remote.revision<base.current.revision||(remote.revision===base.current.revision&&!same(remote.data,base.current.data)))){
 blocked.current=true;setStatus('Облачная версия устарела или отсутствует — синхронизация остановлена, локальные данные не изменены');return;
 }
 if(!remote&&localStorage.getItem('itgirl-cloud-connected-'+id)){blocked.current=true;setStatus('Облачная копия отсутствует — данные сохранены на устройстве');return;}
 if(!remote){const result:Row[]=await request('/rest/v1/planner_state','POST',{user_id:id,data:local,revision:1},s.access_token,'return=representation');if(!result?.[0]?.data||result[0].revision!==1||!same(result[0].data,local))throw Error('Сервер не подтвердил сохранение');remember(result[0])}
 else if(!base.current){if(!same(local,remote.data)){await backup('itgirl-cloud-backup',local);await backup('itgirl-cloud-remote-backup',remote.data);if(changedWhileBackingUp())return;firstLogin.current=false;blocked.current=true;setConflict(remote);setStatus('Выбери данные для первого подключения');return}remember(remote)}
 else {
 const direction=syncDirection(base.current.data,local,remote.data);
 if(direction==='merge'){
 const merged=merge(base.current.data,local,remote.data) as Store;
 await backup('itgirl-cloud-backup',local);
 await backup('itgirl-cloud-remote-backup',remote.data);
 if(changedWhileBackingUp())return;
 applyRemote(merged);
 remember(remote);
 pending.current=true;setStatus('Синхронизация…');return;
 }else if(direction==='pull'){
 await backup('itgirl-cloud-backup',local);
 if(changedWhileBackingUp())return;
 applyRemote(remote.data);
 remember(remote);
 }else if(direction==='push'){
 await backup('itgirl-cloud-outgoing-backup',local);
 await backup('itgirl-cloud-remote-backup',remote.data);
 if(changedWhileBackingUp())return;
 setStatus('Синхронизация: отправка данных…');
 const result:Row[]=await request(path+'&revision=eq.'+remote.revision,'PATCH',{data:local,revision:remote.revision+1},s.access_token,'return=representation');
 if(Array.isArray(result)&&result.length===0){pending.current=true;setStatus('Повторная синхронизация…');return}
 if(!result?.[0]?.data||result[0].revision!==remote.revision+1||!same(result[0].data,local))throw Error('Сервер не подтвердил сохранение');
 remember(result[0]);
 }else remember(remote);
 }
 if(base.current)firstLogin.current=false;failures.current=0;if(base.current&&!same(current.current,base.current.data)){pending.current=true;setStatus('Есть изменения для отправки')}else if(base.current)setStatus('Синхронизировано');else setStatus('Сервер не подтвердил синхронизацию');
 }catch(e){failures.current++;const message=e instanceof Error?e.message:String(e);const storageFailure=/резервной копии|история резервных копий/.test(message);if(storageFailure)blocked.current=true;const expired=/invalid refresh token|refresh token.*(?:already used|not found|expired)/i.test(message);pending.current=!expired&&!storageFailure;if(expired){blocked.current=true;try{await saveRecovery('itgirl-cloud-auth-backup-'+id,id,current.current)}catch{setStatus('Сессия истекла — не удалось сохранить резервную копию. Синхронизация остановлена.');return}setStatus('Сессия истекла — войди снова. Локальные изменения сохранены.')}else setStatus('Не синхронизировано: '+message)}finally{running.current=false;if(pending.current){pending.current=false;retryTimer.current=window.setTimeout(()=>void sync(),failures.current?Math.min(15000,2000*failures.current):800)}}}
 useEffect(()=>{if(!session)return;const tick=()=>{if(document.visibilityState!=='hidden')void sync()};const timer=window.setInterval(()=>{if(!running.current&&document.visibilityState!=='hidden'&&navigator.onLine)void sync()},4000);window.addEventListener('focus',tick);window.addEventListener('online',tick);window.addEventListener('pageshow',tick);document.addEventListener('visibilitychange',tick);tick();return()=>{window.clearTimeout(retryTimer.current);window.clearInterval(timer);window.removeEventListener('focus',tick);window.removeEventListener('online',tick);window.removeEventListener('pageshow',tick);document.removeEventListener('visibilitychange',tick)}},[session?.user.id]);
 useEffect(()=>{if(!session)return;const timer=window.setTimeout(()=>void sync(),800);return()=>window.clearTimeout(timer)},[store,session?.user.id]);
 useEffect(()=>{
 if(!session)return;
 const id=session.user.id;let ws:WebSocket|null=null;let retry=0;let heartbeat=0;let disposed=false;let seq=0;let joined=false;let lastReply=0;
 const topic='realtime:planner-'+id;
 const send=(event:string,payload:unknown,t=topic)=>{if(ws?.readyState===WebSocket.OPEN)ws.send(JSON.stringify({topic:t,event,payload,ref:String(++seq)}))};
 const connect=()=>{if(disposed||!auth.current||ws?.readyState===WebSocket.OPEN||ws?.readyState===WebSocket.CONNECTING)return;
 ws=new WebSocket(URL.replace('https:','wss:')+'/realtime/v1/websocket?apikey='+encodeURIComponent(KEY)+'&vsn=1.0.0');
 ws.onopen=()=>{joined=false;lastReply=Date.now();send('phx_join',{config:{broadcast:{ack:false,self:false},presence:{key:''},postgres_changes:[{event:'*',schema:'public',table:'planner_state',filter:'user_id=eq.'+id}]},access_token:auth.current?.access_token});void sync();heartbeat=window.setInterval(()=>{if(Date.now()-lastReply>20000||!joined){ws?.close();return}send('heartbeat',{},'phoenix');send('access_token',{access_token:auth.current?.access_token})},10000)};
 ws.onmessage=e=>{try{const m=JSON.parse(e.data);lastReply=Date.now();if(m.event==='phx_reply'&&m.topic===topic&&!joined){if(m.payload?.status==='ok')joined=true;else{ws?.close();return}}if(m.event==='postgres_changes'){void sync();}else if(m.event==='phx_reply'&&m.topic===topic&&m.payload?.response?.postgres_changes&&!running.current)void sync();if(m.event==='phx_error'||m.event==='phx_close')ws?.close()}catch{}};
 ws.onerror=()=>ws?.close();ws.onclose=()=>{window.clearInterval(heartbeat);if(!disposed)retry=window.setTimeout(connect,1500)};
 };
 const resume=()=>{if(document.visibilityState==='visible'){if(ws&&Date.now()-lastReply>20000)ws.close();else connect();void sync()}};
 connect();document.addEventListener('visibilitychange',resume);window.addEventListener('online',resume);
 return()=>{disposed=true;window.clearTimeout(retry);window.clearInterval(heartbeat);ws?.close();document.removeEventListener('visibilitychange',resume);window.removeEventListener('online',resume)};
 },[session?.user.id]);
 async function resolve(useRemote:boolean){
 if(!conflict||!auth.current||running.current)return;
 const id=auth.current.user.id,local=current.current;
 running.current=true;
 try{
  await saveRecovery('itgirl-cloud-backup',id,local);await saveRecovery('itgirl-cloud-remote-backup',id,conflict.data);
  if(auth.current?.user.id!==id||!same(current.current,local)){setStatus('Данные изменились — повтори выбор');return}
  if(useRemote)localStorage.setItem('itgirl-foundation-v1',JSON.stringify(conflict.data));
  localStorage.setItem('itgirl-cloud-connected-'+id,'1');localStorage.setItem('itgirl-cloud-base-'+id,JSON.stringify(conflict));base.current=conflict;firstLogin.current=false;
  if(useRemote){current.current=conflict.data;setStore(conflict.data)}
  setConflict(null);blocked.current=false;setStatus('Подключение…');
 }catch{setStatus('Не удалось сохранить резервную копию')}finally{running.current=false;if(!blocked.current)void sync()}
 }
 async function listRecovery(offset=0){
  const active=readSession();if(!active||active.user.id!==auth.current?.user.id)throw Error('Войди в аккаунт');
  const local=offset===0?await localRecovery(active.user.id):[];
  try{
   const rows=await request('/rest/v1/planner_state_history?select=id,revision,captured_at&order=captured_at.desc,id.desc&limit=50&offset='+offset,'GET',undefined,active.access_token);
   if(!Array.isArray(rows))throw Error('Некорректный ответ истории');
   const remote:RecoverySnapshot[]=rows.map(row=>({id:'remote-'+row.id,label:'История на сервере',at:Date.parse(row.captured_at),revision:row.revision}));
   return {copies:[...local,...remote],more:rows.length===50,warning:''};
  }catch{return {copies:local,more:false,warning:'Облачная история временно недоступна. Локальные копии показаны.'}}
 }
 async function readRecovery(copy:RecoverySnapshot):Promise<Store>{
  if(copy.data&&validStore(copy.data))return copy.data;
  const active=readSession();if(!active||active.user.id!==auth.current?.user.id)throw Error('Копия недоступна');
  if(copy.id.startsWith('local-')){
   const sequence=Number(copy.id.slice(6));if(!Number.isSafeInteger(sequence)||sequence<1)throw Error('Копия недоступна');
   const db=await recoveryDb();
   try{
    const row=await new Promise<RecoveryEntry|undefined>((resolve,reject)=>{const req=db.transaction('snapshots','readonly').objectStore('snapshots').get(sequence);req.onsuccess=()=>resolve(req.result);req.onerror=()=>reject(req.error)});
    if(row?.userId!==active.user.id||!validStore(row.data))throw Error('Копия не найдена или повреждена');
    return row.data;
   }finally{db.close()}
  }
  if(!copy.id.startsWith('remote-'))throw Error('Копия недоступна');
  const rows=await request('/rest/v1/planner_state_history?select=data&id=eq.'+encodeURIComponent(copy.id.slice(7)),'GET',undefined,active.access_token);
  if(!Array.isArray(rows)||!validStore(rows[0]?.data))throw Error('Копия не найдена или повреждена');
  return rows[0].data;
 }
 async function restoreRecovery(source:Store,taskIds:string[],habitIds:string[]){
  if(!auth.current||running.current)throw Error('Дождись завершения синхронизации и повтори');
  if(!validStore(source))throw Error('Копия повреждена');
  const id=auth.current.user.id,local=current.current;
  const next=restoreMissingRecords(local,source,taskIds,habitIds);
  if(next===local)return 0;
  running.current=true;
  try{
   await saveRecovery('itgirl-cloud-restore-backup',id,local);
   if(auth.current?.user.id!==id||!same(local,current.current))throw Error('Данные изменились. Повтори восстановление.');
   localStorage.setItem('itgirl-foundation-v1',JSON.stringify(next));current.current=next;setStore(next);
   return next.tasks.length-local.tasks.length+next.habits.length-local.habits.length;
  }finally{running.current=false;if(!blocked.current)void sync()}
 }
 async function logout(){if(running.current){setStatus('Дождись завершения синхронизации');return}const s=auth.current;auth.current=null;localStorage.removeItem(SESSION);base.current=null;blocked.current=false;setConflict(null);setSession(null);setStatus('');if(s)try{await request('/auth/v1/logout?scope=local','POST',undefined,s.access_token)}catch{}}
 return {session,status,busy,conflict,login,logout,resolve,sync,listRecovery,readRecovery,restoreRecovery};
}

