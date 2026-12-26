import {useCallback,useEffect,useRef,useState} from 'react';
import type {ComponentType,ReactNode} from 'react';
import {ArrowUp,Brain,Check,ChevronDown,FileText,Heart,MessageCircle,Mic,Paperclip,RefreshCw,Sparkles,Square,Target,Trash2,X,CalendarDays} from 'lucide-react';
import {ActionButton,FormTextarea,SubsectionTabs,ToolGroup} from './ui';
import type {Store} from './model';
import {aiRequest,CHAT_LIST,SCENARIOS,MODEL_NAMES,DEFAULT_MODEL,plannerContext,prepareFiles,prepareVoice,MAX_FILES_BYTES,isSupportedFile} from './plannerAiClient';
import type {Budget,ChatId,Proposal,Turn} from './plannerAiClient';
import './ai-assistant.css';

type SelectProps={value?:string;onChange:(e:{target:{value:string}})=>void;children:ReactNode;'aria-label'?:string};
type Props={token:string;userId:string;store:Store;onAdd:(tasks:Proposal[])=>void;Select:ComponentType<SelectProps>};
const icons=[Heart,Sparkles,Target,CalendarDays,MessageCircle];
const asError=(e:unknown)=>e instanceof Error?e.message:'Не удалось выполнить запрос.';
const usd=(micro:number)=>'$'+(micro/1e6).toFixed(micro>0&&micro<10000?4:2);
export function AiAssistant({token,userId,store,onAdd,Select}:Props){
 const [chat,setChat]=useState<ChatId>('choose');
 const [model,setModel]=useState(()=>{try{return localStorage.getItem('ig-ai-model-'+userId)||DEFAULT_MODEL}catch{return DEFAULT_MODEL}});
 const [models,setModels]=useState<string[]>([]),[voice,setVoice]=useState(false);
 const [budget,setBudget]=useState<Budget|null>(null),[memory,setMemory]=useState(''),[memoryDraft,setMemoryDraft]=useState(''),[memoryOpen,setMemoryOpen]=useState(false);
 const [workspaceReady,setWorkspaceReady]=useState(false),[historyReady,setHistoryReady]=useState(false);
 const [turns,setTurns]=useState<Turn[]>([]),[more,setMore]=useState(false);
 const [message,setMessage]=useState(''),[attachments,setAttachments]=useState<File[]>([]),[context,setContext]=useState(false);
 const [busy,setBusy]=useState(''),[error,setError]=useState(''),[notice,setNotice]=useState(''),[clearConfirm,setClearConfirm]=useState(false);
 const [recording,setRecording]=useState(false);const lock=useRef(false),mounted=useRef(true);
 const recorder=useRef<MediaRecorder|null>(null),stream=useRef<MediaStream|null>(null),timer=useRef<number>(0);
 const fileInput=useRef<HTMLInputElement>(null),scroll=useRef<HTMLDivElement>(null),tokenRef=useRef(token);
 tokenRef.current=token;
 const request=useCallback(<T,>(body:Record<string,unknown>)=>aiRequest<T>(tokenRef.current,body),[]);
 const refreshBudget=useCallback(async()=>{try{const data=await request<{budget:Budget}>({action:'workspace'});if(mounted.current)setBudget(data.budget)}catch{/* show last confirmed budget */}},[request]);
 const refreshWorkspace=useCallback(async()=>{
  setError('');
  try{
   const [w,m]=await Promise.all([request<{memory:string;budget:Budget}>({action:'workspace'}),request<{models:string[];default_model:string|null;voice_available:boolean}>({action:'models'})]);
   if(!mounted.current)return;
   setMemory(w.memory);setMemoryDraft(w.memory);setBudget(w.budget);setModels(m.models);setVoice(!!m.voice_available);
   setModel(prev=>m.models.includes(prev)?prev:m.default_model||m.models[0]||DEFAULT_MODEL);
   setWorkspaceReady(true);
  }catch(e){if(mounted.current)setError(asError(e))}
 },[request]);
 useEffect(()=>{mounted.current=true;void refreshWorkspace();return()=>{mounted.current=false;window.clearTimeout(timer.current);const r=recorder.current;if(r&&r.state!=='inactive'){r.onstop=null;r.stop()}stream.current?.getTracks().forEach(t=>t.stop());}},[refreshWorkspace]);
 useEffect(()=>{let alive=true;setTurns([]);setHistoryReady(false);setMore(false);setClearConfirm(false);setMessage('');setAttachments([]);setNotice('');setError('');
  request<{turns:Turn[];more:boolean}>({action:'history',chat}).then(r=>{if(alive){setTurns(r.turns);setMore(r.more);setHistoryReady(true);requestAnimationFrame(()=>scroll.current?.scrollTo({top:scroll.current.scrollHeight}))}}).catch(e=>{if(alive)setError(asError(e))});
  return()=>{alive=false};
 },[chat,request]);
 useEffect(()=>{try{localStorage.setItem('ig-ai-model-'+userId,model)}catch{/* no private data stored */}},[model,userId]);
 const run=async(label:string,work:()=>Promise<void>)=>{
  if(lock.current)return;lock.current=true;setBusy(label);setError('');setNotice('');
  try{await work()}catch(e){if(mounted.current)setError(asError(e))}finally{lock.current=false;if(mounted.current)setBusy('')}
 };
 const send=(quick?:string)=>{const text=quick??message;if((!text.trim()&&!attachments.length)||!models.includes(model)||!historyReady||recording)return;
  void run('Отвечает…',async()=>{
   try{
    const files=await prepareFiles(attachments);
    const shared=context?plannerContext(store):{context:'',goal_ids:[]};
    const r=await request<{turn:Turn}>({action:'conversation',chat,model,message:text,attachments:files,...shared});
    if(mounted.current){setTurns(v=>[...v.filter(t=>t.id!==r.turn.id),r.turn]);setMessage('');setAttachments([]);requestAnimationFrame(()=>scroll.current?.scrollTo({top:scroll.current.scrollHeight,behavior:'smooth'}))}
   }finally{await refreshBudget()}
  });
 };
 const addFiles=(selected:FileList|null)=>{
  if(!selected)return;const next=[...attachments,...Array.from(selected)];
  if(next.length>3||next.reduce((n,f)=>n+f.size,0)>MAX_FILES_BYTES){setError('До 3 файлов, суммарно не более 2 МБ.');return}
  if(next.some(f=>!isSupportedFile(f))){setError('Поддерживаются JPG, PNG, WEBP, PDF, DOCX, PPTX, TXT, MD, CSV и JSON.');return}
  setError('');setAttachments(next);
 };
 const stopRecording=()=>{window.clearTimeout(timer.current);if(recorder.current?.state==='recording')recorder.current.stop();};
 const startRecording=()=>{
  if(recording||lock.current||!voice)return;
  void run('Подключение микрофона…',async()=>{
   if(!navigator.mediaDevices?.getUserMedia||typeof MediaRecorder==='undefined')throw Error('Запись недоступна в этом браузере.');
   const s=await navigator.mediaDevices.getUserMedia({audio:true});
   if(!mounted.current){s.getTracks().forEach(t=>t.stop());return}
   stream.current=s;
   try{
    const r=new MediaRecorder(s);recorder.current=r;const parts:Blob[]=[];
    r.ondataavailable=e=>{if(e.data.size)parts.push(e.data)};
    r.onerror=()=>{setError('Не удалось записать голос.');stopRecording();};
    r.onstop=()=>{s.getTracks().forEach(t=>t.stop());stream.current=null;recorder.current=null;setRecording(false);window.clearTimeout(timer.current);
     if(!mounted.current||!parts.length)return;
     // Transcribe only the completed recording, then let the user review the text before sending.
     void run('Распознаёт голос…',async()=>{try{
      const audio=await prepareVoice(new Blob(parts,{type:r.mimeType}));
      const result=await request<{text:string}>({action:'transcribe',audio});
      if(mounted.current){setMessage(old=>(old?old+'\n':'')+result.text);setNotice('Голос распознан. Проверь текст перед отправкой.')}
     }finally{await refreshBudget()}});
    };
    r.start();setRecording(true);timer.current=window.setTimeout(stopRecording,55000);
   }catch(e){s.getTracks().forEach(t=>t.stop());stream.current=null;throw e}
  });
 };
 const loadOlder=()=>void run('Загрузка…',async()=>{const r=await request<{turns:Turn[];more:boolean}>({action:'history',chat,offset:turns.length});setTurns(v=>[...r.turns.filter(t=>!v.some(x=>x.id===t.id)),...v]);setMore(r.more)});
 const reloadHistory=()=>void run('Загрузка…',async()=>{const r=await request<{turns:Turn[];more:boolean}>({action:'history',chat});setTurns(r.turns);setMore(r.more);setHistoryReady(true)});
 const saveMemory=()=>void run('Сохранение…',async()=>{const r=await request<{memory:string}>({action:'memory',content:memoryDraft});setMemory(r.memory);setMemoryDraft(r.memory);setNotice('Общая память сохранена.');});
 const deleteHistory=()=>void run('Удаление…',async()=>{await request({action:'clear',chat});setTurns([]);setMore(false);setClearConfirm(false);setNotice('История этого чата удалена.');});
 const used=budget?Math.max(0,Math.min(100,budget.used_microusd/budget.limit_microusd*100)):0;
 const remaining=budget?Math.max(0,budget.limit_microusd-budget.used_microusd):0;
 const disabled=!!busy||recording;
 const selectedChat=CHAT_LIST.find(c=>c.id===chat)!;
 const alreadyAdded=(id:string)=>store.tasks.some(t=>t.id===id)||!!store.trash?.some(t=>t.id===id);
 return <section className="ai-assistant">
  <div className="ai-top">
   <div className="ai-budget"><div className="ai-budget-head"><span>Бюджет на месяц</span><strong>{budget?usd(budget.used_microusd)+' / $5.00':'— / $5.00'}</strong></div><div className="ai-budget-track" role="progressbar" aria-label="Использованный бюджет" aria-valuenow={Math.round(used)} aria-valuemin={0} aria-valuemax={100}><i style={{width:used+'%'}}/></div><small>{budget?'Доступно '+usd(remaining)+' · учтены резервы':'Проверяем расходы…'}</small></div>
   <div className="ai-top-actions"><ToolGroup><Select aria-label="Модель OpenAI" value={model} onChange={e=>{if(!disabled)setModel(e.target.value)}}>{(models.length?models:[model]).map(m=><option key={m} value={m}>{MODEL_NAMES[m]||m}</option>)}</Select></ToolGroup><ActionButton variant="secondary" type="button" onClick={()=>setMemoryOpen(v=>!v)} aria-expanded={memoryOpen}><Brain size={16}/>Память</ActionButton><ActionButton variant="secondary" type="button" aria-label="Обновить данные" disabled={disabled} onClick={()=>void refreshWorkspace()}><RefreshCw size={16}/></ActionButton></div>
  </div>
  {memoryOpen&&<section className="ai-memory"><div className="ai-memory-head"><h2>Общая память</h2><button aria-label="Закрыть память" onClick={()=>setMemoryOpen(false)}><X size={18}/></button></div><p>Запиши то, что помощнику нужно учитывать во всех пяти чатах. Память отправляется модели при каждом сообщении. Её можно изменить или очистить.</p><FormTextarea aria-label="Общая память помощника" rows={5} maxLength={4000} value={memoryDraft} onChange={e=>setMemoryDraft(e.target.value)} placeholder="Мои цели, предпочтения, принципы…"/><div className="ai-actions"><ActionButton variant="secondary" disabled={disabled} onClick={()=>setMemoryDraft('')}>Очистить поле</ActionButton><ActionButton variant="primary" disabled={disabled||memoryDraft===memory||!workspaceReady} onClick={saveMemory}>Сохранить</ActionButton></div></section>}
  <SubsectionTabs className="ai-tabs">{CHAT_LIST.map((item,i)=>{const Icon=icons[i];return <button key={item.id} className={chat===item.id?'active':''} disabled={disabled} onClick={()=>setChat(item.id)}><Icon size={16}/><span>{item.title}</span></button>})}</SubsectionTabs>
  <div className="ai-chat-card">
   <header className="ai-chat-header"><div><h2>{selectedChat.title}</h2><p>{selectedChat.description}</p></div><button type="button" className="ai-icon" aria-label="Удалить историю чата" title="Удалить историю чата" disabled={disabled||!turns.length} onClick={()=>setClearConfirm(v=>!v)}><Trash2 size={17}/></button></header>
   {clearConfirm&&<div className="ai-confirm"><span>Удалить историю только этого чата? Действие необратимо.</span><div className="ai-actions"><ActionButton variant="secondary" onClick={()=>setClearConfirm(false)} disabled={disabled}>Отмена</ActionButton><ActionButton variant="primary" onClick={deleteHistory} disabled={disabled}>Удалить</ActionButton></div></div>}
   <div className="ai-messages" ref={scroll} aria-live="polite">
    {!historyReady&&<div className="ai-empty"><p>Загружаем историю…</p><ActionButton variant="secondary" disabled={disabled} onClick={reloadHistory}>Обновить</ActionButton></div>}
    {historyReady&&more&&<ActionButton variant="secondary" className="ai-older" onClick={loadOlder} disabled={disabled}><ChevronDown size={15}/>Показать предыдущие сообщения</ActionButton>}
    {historyReady&&!turns.length&&<div className="ai-empty"><div className="ai-empty-icon"><Sparkles size={24}/></div><h3>{chat==='choose'?'Что происходит прямо сейчас?':'С чего начнём?'}</h3><p>{chat==='choose'?'Выбери ситуацию или напиши своими словами.':'Напиши вопрос — помощник предложит конкретное решение.'}</p></div>}
    {turns.map(turn=><div className="ai-turn" key={turn.id}>
     <div className="ai-user-message"><span>{turn.user_text}</span>{turn.attachments?.map((name,i)=><div className="ai-file-tag" key={i}><FileText size={14}/>{name}</div>)}</div>
     <div className="ai-assistant-message"><div className="ai-message-label"><Sparkles size={15}/><strong>{selectedChat.title}</strong><small>{MODEL_NAMES[turn.model]||turn.model}</small></div><div className="ai-response">{turn.assistant_text}</div>
      {!!turn.proposals?.length&&<div className="ai-proposals"><strong>Предлагаемые задачи</strong>{turn.proposals.map(p=>{const added=alreadyAdded(p.id),goal=store.goals?.find(g=>g.id===p.goal_id);return <div className="ai-proposal" key={p.id}><div><b>{p.title}</b><small>{[p.date,goal?.title].filter(Boolean).join(' · ')||'Во входящие'}</small></div><ActionButton variant="secondary" disabled={added||disabled} onClick={()=>onAdd([p])}>{added?<><Check size={15}/>Добавлено</>:'Добавить'}</ActionButton></div>})}{turn.proposals.some(p=>!alreadyAdded(p.id))&&<ActionButton variant="primary" disabled={disabled} onClick={()=>onAdd(turn.proposals)}>Добавить все задачи</ActionButton>}</div>}
     </div>
    </div>)}
    {busy==='Отвечает…'&&<div className="ai-pending"><Sparkles size={16}/>Помощник думает…</div>}
   </div>
   {chat==='choose'&&<div className="ai-scenarios">{SCENARIOS.map(([title,prompt])=><ActionButton key={title} variant="secondary" disabled={disabled||!workspaceReady||!historyReady||!models.includes(model)||!!message.trim()||!!attachments.length} onClick={()=>send(prompt)}>{title}</ActionButton>)}</div>}
   <div className="ai-composer">
    {error&&<div role="alert" className="ai-error">{error}</div>}{notice&&<div role="status" className="ai-notice">{notice}</div>}
    {attachments.length>0&&<div className="ai-files">{attachments.map((f,i)=><span className="ai-file-tag" key={i}><Paperclip size={14}/>{f.name}<button aria-label={'Убрать '+f.name} disabled={disabled} onClick={()=>setAttachments(v=>v.filter((_,idx)=>idx!==i))}><X size={14}/></button></span>)}</div>}
    <FormTextarea rows={3} maxLength={4000} value={message} disabled={disabled} onChange={e=>setMessage(e.target.value)} placeholder="Напиши сообщение…" aria-label="Сообщение помощнику" onKeyDown={e=>{if(e.key==='Enter'&&(e.ctrlKey||e.metaKey)){e.preventDefault();send()}}}/>
    <div className="ai-composer-tools"><ToolGroup><input ref={fileInput} type="file" multiple accept="image/jpeg,image/png,image/webp,.pdf,.docx,.pptx,.txt,.md,.csv,.json" hidden onChange={e=>{addFiles(e.target.files);e.target.value=''}}/><button type="button" className="ai-icon" aria-label="Прикрепить фото или файл" title="Фото или файл" disabled={disabled} onClick={()=>fileInput.current?.click()}><Paperclip size={19}/></button><button type="button" className={'ai-icon'+(recording?' ai-recording':'')} aria-label={recording?'Остановить запись':'Записать голосовое сообщение'} title={recording?'Остановить запись':voice?'Голосовое сообщение':'Модель распознавания недоступна'} disabled={!voice||!!busy} onClick={recording?stopRecording:startRecording}>{recording?<Square size={17}/>:<Mic size={19}/>}</button></ToolGroup>
     <label className="ai-context"><input type="checkbox" checked={context} onChange={e=>setContext(e.target.checked)} disabled={disabled}/>Учесть мои задачи и цели</label>
     <ActionButton variant="primary" className="ai-send" type="button" aria-label="Отправить сообщение" disabled={disabled||!workspaceReady||!historyReady||!models.includes(model)||(!message.trim()&&!attachments.length)} onClick={()=>send()}><ArrowUp size={19}/></ActionButton>
    </div>
    <div className="ai-composer-note">{recording?'Идёт запись (до 55 секунд). Нажми квадрат, чтобы остановить.':busy||'Только выбранный чат, общая память и явно прикреплённые данные отправляются в OpenAI. Файлы до 2 МБ.'}</div>
   </div>
  </div>
 </section>;
}
