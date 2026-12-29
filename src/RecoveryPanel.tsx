import {useEffect,useRef,useState} from 'react';
import {RotateCcw,Check} from 'lucide-react';
import {ActionButton,FormInput} from './ui';
import type {Store} from './model';
import type {RecoverySnapshot,useCloud} from './cloud';

export function RecoveryPanel({cloud,store}:{cloud:ReturnType<typeof useCloud>;store:Store}){
 const [copies,setCopies]=useState<RecoverySnapshot[]>([]),[more,setMore]=useState(false),[offset,setOffset]=useState(0);
 const [snapshot,setSnapshot]=useState<Store|null>(null),[chosen,setChosen]=useState<RecoverySnapshot|null>(null),[selected,setSelected]=useState<string[]>([]),[query,setQuery]=useState('');
 const [busy,setBusy]=useState(true),[message,setMessage]=useState('');
 const active=useRef(true);
 async function loadPage(next:number){
  setBusy(true);setMessage('');
  try{const result=await cloud.listRecovery(next);if(!active.current)return;setCopies(old=>next===0?result.copies:[...old,...result.copies.filter(c=>!old.some(x=>x.id===c.id))]);setOffset(next+50);setMore(result.more);setMessage(result.warning)}
  catch(e){if(active.current)setMessage(e instanceof Error?e.message:'Не удалось загрузить копии')}
  finally{if(active.current)setBusy(false)}
 }
 useEffect(()=>{active.current=true;void loadPage(0);return()=>{active.current=false}},[]);
 async function open(copy:RecoverySnapshot){
  setBusy(true);setMessage('');setSelected([]);setQuery('');
  try{const data=await cloud.readRecovery(copy);if(active.current){setSnapshot(data);setChosen(copy)}}
  catch(e){if(active.current)setMessage(e instanceof Error?e.message:'Не удалось открыть копию')}
  finally{if(active.current)setBusy(false)}
 }
 const currentTaskIds=new Set(store.tasks.map(t=>t.id)),currentHabitIds=new Set(store.habits.map(h=>h.id));
 const candidates=snapshot?[...snapshot.tasks.filter(t=>typeof t.title==='string'&&!currentTaskIds.has(t.id)).map(t=>({key:'task:'+t.id,id:t.id,title:t.title,detail:t.date?'Задача · '+t.date:'Задача',kind:'task'})),...snapshot.habits.filter(h=>typeof h.title==='string'&&!currentHabitIds.has(h.id)).map(h=>({key:'habit:'+h.id,id:h.id,title:h.title,detail:'Привычка',kind:'habit'}))]:[];
 const visible=candidates.filter(c=>c.title.toLocaleLowerCase().includes(query.toLocaleLowerCase()));
 const picked=candidates.filter(c=>selected.includes(c.key));
 const date=(copy:RecoverySnapshot)=>copy.at!==null&&Number.isFinite(copy.at)?new Date(copy.at).toLocaleString('ru-RU',{dateStyle:'medium',timeStyle:'short'}):'Дата не сохранена';
 async function restore(){
  if(!snapshot||!picked.length)return;
  setBusy(true);setMessage('');
  try{const count=await cloud.restoreRecovery(snapshot,picked.filter(c=>c.kind==='task').map(c=>c.id),picked.filter(c=>c.kind==='habit').map(c=>c.id));if(active.current){setSelected([]);setMessage(count?'Восстановлено записей: '+count+'. Текущие записи сохранены.':'Выбранные записи уже есть в планере.')}}
  catch(e){if(active.current)setMessage(e instanceof Error?e.message:'Не удалось восстановить записи')}
  finally{if(active.current)setBusy(false)}
 }
 const rowStyle={display:'flex',alignItems:'center',gap:12,padding:12,border:'1px solid var(--border)',borderRadius:10,minWidth:0} as const;
 return <section style={{display:'grid',gap:12,minWidth:0}}>
  <p>Автоматические копии. Восстанавливай отдельные задачи и привычки, не заменяя текущие данные.</p>
  {message&&<p role="status" style={{overflowWrap:'anywhere'}}>{message}</p>}
  {busy&&<p role="status">Загрузка…</p>}
  {!chosen?<><ActionButton variant="secondary" type="button" disabled={busy} onClick={()=>void loadPage(0)}><RotateCcw size={16}/> Обновить историю</ActionButton>
  <div style={{display:'grid',gap:8,maxHeight:360,overflowY:'auto'}}>
  {[...copies].sort((a,b)=>(b.at??0)-(a.at??0)).map(copy=><button type="button" key={copy.id} disabled={busy} className="secondary" style={{...rowStyle,textAlign:'left',justifyContent:'space-between',width:'100%'}} onClick={()=>void open(copy)}><span style={{display:'grid',gap:4,minWidth:0}}><span>{copy.label}</span><small style={{color:'var(--muted)'}}>{date(copy)}{copy.revision!==undefined?' · версия '+copy.revision:''}</small></span><RotateCcw size={16}/></button>)}</div>
  {!busy&&!copies.length&&<p>Доступных копий пока нет.</p>}
  {more&&<ActionButton variant="secondary" type="button" disabled={busy} onClick={()=>void loadPage(offset)}>Показать более ранние версии</ActionButton>}</>:<>
  <ActionButton variant="secondary" type="button" disabled={busy} onClick={()=>{setChosen(null);setSnapshot(null);setSelected([]);setMessage('')}}>Назад к истории</ActionButton>
  <div><strong>{chosen.label}</strong><p style={{color:'var(--muted)'}}>{date(chosen)}</p></div>
  <p>Отсутствующих записей: {candidates.length}. Выбери только те, которые хочешь вернуть.</p>
  {candidates.length>0&&<><FormInput value={query} onChange={e=>setQuery(e.target.value)} placeholder="Найти запись" aria-label="Найти запись"/>
  <div style={{display:'grid',gap:8,maxHeight:300,overflowY:'auto'}}>
  {visible.map(c=><button key={c.key} type="button" role="checkbox" aria-checked={selected.includes(c.key)} disabled={busy} className="secondary" style={{...rowStyle,textAlign:'left',justifyContent:'flex-start',width:'100%'}} onClick={()=>setSelected(old=>old.includes(c.key)?old.filter(k=>k!==c.key):[...old,c.key])}><span aria-hidden="true" style={{width:22,height:22,borderRadius:'50%',border:'1px solid var(--border)',flexShrink:0,display:'grid',placeItems:'center',background:selected.includes(c.key)?'var(--accent-strong)':'transparent',color:'white'}}>{selected.includes(c.key)&&<Check size={14}/>}</span><span style={{display:'grid',gap:4,minWidth:0,overflowWrap:'anywhere'}}><span>{c.title}</span><small style={{color:'var(--muted)'}}>{c.detail}</small></span></button>)}</div>
  <ActionButton variant="primary" type="button" disabled={busy||picked.length===0} onClick={()=>void restore()}>Восстановить выбранные ({picked.length})</ActionButton></>}
  {!candidates.length&&<p>Все задачи и привычки из этой копии уже есть в планере.</p>}
  </>}
 </section>
}
