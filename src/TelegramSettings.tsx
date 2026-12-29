import {useEffect,useState} from 'react';
import {ActionButton,FormInput,FormGrid,FormFooter} from './ui';
const endpoint='https://eopfslthvgtlplmonqsh.supabase.co/functions/v1/planner-telegram';
const defaults={enabled:true,daily:true,weekly:true,monthly:false,evening:false,reminders:true,habits:false,routines:false,overdue:false,planning:false,achievements:false,dailyTime:'10:00',weeklyTime:'21:00',weeklyDay:0,monthlyTime:'21:00',eveningTime:'21:00',habitTime:'18:00',routineTime:'20:00',timezone:'Europe/Moscow',quietStart:'23:00',quietEnd:'08:00',defaultOffset:-1,dailyHabits:true,dailyRoutines:true,dailyFocus:true,weeklyGoals:true};
type Config=typeof defaults;
const switches:[keyof Config,string][]=[['enabled','Все уведомления'],['daily','Утренняя сводка'],['weekly','Итоги недели'],['monthly','Итоги месяца'],['evening','Вечерние итоги'],['reminders','Напоминания о задачах'],['habits','Напоминания о привычках'],['routines','Напоминания о рутинах'],['overdue','Просроченные задачи'],['planning','Планирование недели'],['achievements','Достижения целей'],['dailyHabits','Привычки в сводке'],['dailyRoutines','Рутины в сводке'],['dailyFocus','Фокус и главная цель в сводке'],['weeklyGoals','Цели в отчёте']];
const times:[keyof Config,string][]=[['dailyTime','Утренняя сводка'],['weeklyTime','Еженедельная сводка'],['monthlyTime','Ежемесячная сводка'],['eveningTime','Вечерние итоги'],['habitTime','Привычки'],['routineTime','Рутины'],['quietStart','Тихие часы — начало'],['quietEnd','Тихие часы — конец']];
export function TelegramSettings({token}:{token?:string}){
 const [cfg,setCfg]=useState<Config>(defaults),[linked,setLinked]=useState(false),[busy,setBusy]=useState(false),[msg,setMsg]=useState(''),[pair,setPair]=useState(''),[ready,setReady]=useState(false),[confirm,setConfirm]=useState(false);
 const request=async(action:string,extra:object={})=>{if(!token)throw Error('Войди в аккаунт планера');const r=await fetch(endpoint,{method:'POST',headers:{Authorization:'Bearer '+token,'Content-Type':'application/json'},body:JSON.stringify({action,...extra})});const j=await r.json();if(!r.ok)throw Error(j.error||'Ошибка подключения');return j;};
 const refresh=async()=>{setBusy(true);setMsg('');try{const data=await request('status');setCfg(data.settings);setLinked(data.linked);setReady(true);if(data.linked)setPair('');}catch(e){setMsg(e instanceof Error?e.message:'Ошибка подключения')}finally{setBusy(false)}};
 useEffect(()=>{if(token)void refresh()},[token]);
 async function act(action:string,extra:object={}){setBusy(true);setMsg('');try{const data=await request(action,extra);if(action==='pair'){setPair(data.url);setMsg('Ссылка действует 10 минут. Открой её и нажми Start.');}else if(action==='disconnect'){setConfirm(false);setLinked(false);setPair('');setMsg('Telegram отключён.');}else{if(data.settings)setCfg(data.settings);setLinked(data.linked);setMsg(action==='test'?'Тестовое сообщение отправлено.':'Настройки сохранены.');}}catch(e){setMsg(e instanceof Error?e.message:'Ошибка подключения')}finally{setBusy(false)}}
 if(!token)return <p>Войди в аккаунт в разделе «Синхронизация», чтобы подключить Telegram.</p>;
 return <div style={{display:'grid',gap:16}}>
 <div style={{display:'grid',gap:8,padding:12,border:'1px solid var(--border)',borderRadius:10}}>
 <strong>{ready?(linked?'Telegram подключён':'Telegram не подключён'):'Проверяем подключение…'}</strong>
 <span style={{color:'var(--muted)'}}>@It_Girl_Planner_App</span>
 {!linked&&<ActionButton variant="primary" disabled={busy||!ready} onClick={()=>void act('pair')}>Подключить Telegram</ActionButton>}
 {pair&&<><a href={pair} target="_blank" rel="noopener noreferrer" className="primary" style={{textAlign:'center',padding:10,borderRadius:8}}>Открыть бота</a><p>Нажми Start в Telegram, затем вернись сюда.</p></>}
 <ActionButton variant="secondary" disabled={busy} onClick={()=>void refresh()}>Проверить подключение</ActionButton>
 {linked&&<><ActionButton variant="secondary" disabled={busy} onClick={()=>void act('test')}>Отправить тестовое уведомление</ActionButton>{confirm?<div style={{display:'grid',gap:8}}><p>Отключить Telegram? Задачи останутся в планере.</p><ActionButton variant="primary" disabled={busy} onClick={()=>void act('disconnect')}>Да, отключить</ActionButton><ActionButton variant="secondary" onClick={()=>setConfirm(false)}>Отмена</ActionButton></div>:<ActionButton variant="secondary" onClick={()=>setConfirm(true)}>Отключить</ActionButton>}</>}
 </div>
 {msg&&<p role="status">{msg}</p>}
 {linked&&<><h3>Уведомления</h3><div style={{display:'grid',gap:10}}>{switches.map(([key,label])=><label key={key} style={{display:'flex',justifyContent:'space-between',alignItems:'center',gap:12}}><span>{label}</span><button type="button" className={'dp-switch '+(cfg[key]?'active':'')} role="switch" aria-label={label} aria-checked={!!cfg[key]} onClick={()=>setCfg(c=>({...c,[key]:!c[key]}))}><span/></button></label>)}</div>
 <h3>Расписание</h3><FormGrid>{times.map(([key,label])=><label key={key}>{label}<FormInput type="time" value={String(cfg[key])} onChange={e=>setCfg(c=>({...c,[key]:e.target.value}))}/></label>)}</FormGrid>
 <small style={{color:'var(--muted)'}}>В тихие часы бот не присылает автоматические уведомления. Напоминания, выбранные вручную в задаче, приходят в указанное время всегда. Чтобы отключить тихие часы, укажи одинаковое время начала и конца.</small>
 <label>День недели (итоги)<div className="choice-list">{['Вс','Пн','Вт','Ср','Чт','Пт','Сб'].map((day,i)=><button type="button" key={day} className={cfg.weeklyDay===i?'selected':''} onClick={()=>setCfg(c=>({...c,weeklyDay:i}))}>{day}</button>)}</div></label>
 <label>Часовой пояс<FormInput value={cfg.timezone} onChange={e=>setCfg(c=>({...c,timezone:e.target.value}))}/></label>
 <label>Напоминание по умолчанию<div className="choice-list">{[-1,0,5,10,15,30,60,120,1440].map(n=><button type="button" key={n} className={cfg.defaultOffset===n?'selected':''} onClick={()=>setCfg(c=>({...c,defaultOffset:n}))}>{n===-1?'Только выбранные вручную':n===0?'В момент начала':n===1440?'За день':'За '+n+' мин'}</button>)}</div></label>
 <FormFooter><span/><ActionButton variant="primary" disabled={busy} onClick={()=>{try{new Intl.DateTimeFormat('ru',{timeZone:cfg.timezone});void act('save',{settings:cfg})}catch{setMsg('Укажи корректный часовой пояс, например Europe/Moscow.')}}}>Сохранить</ActionButton></FormFooter></>}
 </div>
}
