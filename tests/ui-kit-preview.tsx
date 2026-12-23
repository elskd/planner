import {useState} from 'react';
import {createRoot} from 'react-dom/client';
import {ListTodo, Plus, Target} from 'lucide-react';
import {ActionButton, AddActionButton, DialogHeader, FormDateInput, FormInput, FormTextarea, FormFooter, InnerSegment, SubsectionTabs, ProjectCard} from '../src/ui';
import '../src/styles.css';
import '../src/editorial.css';
import '../src/digital-editorial.css';

// Isolated sample for development; not included in production entry point.
const params=new URLSearchParams(location.search);
const appearance=params.get('appearance');
document.documentElement.dataset.appearance=appearance==='editorial'||appearance==='digital'?appearance:'classic';
document.documentElement.dataset.theme=params.get('mode')==='dark'?'dark':'light';
function Preview(){
 const [tab,setTab]=useState('items'),[view,setView]=useState('all'),[date,setDate]=useState(''),[name,setName]=useState(''),[open,setOpen]=useState(true),[items,setItems]=useState<string[]>([]);
 return <main className="planner-content" style={{maxWidth:760,margin:'auto'}}>
  <div className="page-heading"><h1>Тестовая коллекция</h1></div>
  <SubsectionTabs className="planner-tabs"><button className={tab==='items'?'active':''} onClick={()=>setTab('items')}><ListTodo size={16}/><span>Элементы</span></button><button className={tab==='goals'?'active':''} onClick={()=>setTab('goals')}><Target size={16}/><span>Цели</span></button></SubsectionTabs>
  <InnerSegment><button className={view==='all'?'active':''} onClick={()=>setView('all')}>Все</button><button className={view==='active'?'active':''} onClick={()=>setView('active')}>Активные</button></InnerSegment>
  <ProjectCard><h2>План развития</h2>{items.map((item,i)=><p key={i}>{item}</p>)}</ProjectCard>
  <AddActionButton onClick={()=>setOpen(true)}><Plus size={16}/>Добавить элемент</AddActionButton>
  {open&&<form className="dialog goal-edit-form" onSubmit={e=>{e.preventDefault();setItems([...items,name]);setName('');setDate('');setOpen(false)}}>
    <DialogHeader onClose={()=>setOpen(false)}><h2>Новый элемент</h2></DialogHeader>
    <label>Название<FormInput required value={name} onChange={e=>setName(e.target.value)}/></label>
    <label>Описание<FormTextarea rows={2}/></label>
    <label>Дата<FormDateInput value={date} onChange={e=>setDate(e.target.value)}/></label>
    <FormFooter><ActionButton variant="secondary" type="button" onClick={()=>setOpen(false)}>Отмена</ActionButton><ActionButton variant="primary" type="submit">Сохранить</ActionButton></FormFooter>
  </form>}
 </main>
}
createRoot(document.getElementById('root')!).render(<Preview/>);
