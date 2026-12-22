import {FormInput, ActionButton, FormFooter} from './ui';
import {useEffect,useRef,useState} from 'react';
import {createPortal} from 'react-dom';
import {Check,ChevronDown,GripVertical,List,Moon,Plus,Sunrise,Trash2,X} from 'lucide-react';
import type {Routine,TaskList} from './model';
import {uid} from './model';
import './routine-editor.css';

const WEEK=[1,2,3,4,5,6,0];
const DAY_NAMES=['Пн','Вт','Ср','Чт','Пт','Сб','Вс'];

export function RoutineEditor({routine,lists,isExisting,onSave,onClose,onDelete}:{routine:Routine;lists:TaskList[];isExisting:boolean;onSave:(routine:Routine)=>void;onClose:()=>void;onDelete:()=>void}){
 const [draft,setDraft]=useState<Routine>(()=>({...routine,items:routine.items.map(item=>({...item}))}));
 const [menu,setMenu]=useState<'icon'|'list'|null>(null);
 const [dragging,setDragging]=useState<string|null>(null);
 const container=useRef<HTMLFormElement>(null),dragId=useRef<string|null>(null),newItem=useRef<string|null>(null);
 const nameId='routine-title-'+routine.id;
 const selectedList=lists.find(l=>l.id===draft.listId);
 const set=(p:Partial<Routine>)=>setDraft(d=>({...d,...p}));
 const Icon=draft.icon==='night'?Moon:Sunrise;
 const schedule=draft.days.length===7?'Каждый день':draft.days.length===0?'Не выбрано':WEEK.filter(d=>draft.days.includes(d)).map(d=>DAY_NAMES[WEEK.indexOf(d)]).join(', ');
 const move=(from:string,to:string)=>setDraft(d=>{
   const a=d.items.findIndex(i=>i.id===from),b=d.items.findIndex(i=>i.id===to);
   if(a<0||b<0||a===b)return d;
   const items=[...d.items];const [item]=items.splice(a,1);items.splice(b,0,item);return {...d,items};
 });
 const add=()=>{const id=uid();newItem.current=id;setDraft(d=>({...d,items:[...d.items,{id,title:''}]}));};
 useEffect(()=>{if(newItem.current){container.current?.querySelector<HTMLInputElement>('[data-action-input="'+newItem.current+'"]')?.focus();newItem.current=null}},[draft.items.length]);
 useEffect(()=>{
   const pointer=(e:PointerEvent)=>{if(!(e.target as Element).closest('.routine-menu-wrap'))setMenu(null)};
   const key=(e:KeyboardEvent)=>{if(e.key==='Escape'){e.preventDefault();if(menu)setMenu(null);else onClose()}};
   document.addEventListener('pointerdown',pointer);document.addEventListener('keydown',key);
   return()=>{document.removeEventListener('pointerdown',pointer);document.removeEventListener('keydown',key)};
 },[menu,onClose]);
 const closeOnLeave=(e:React.PointerEvent)=>{if(e.pointerType==='mouse')setMenu(null)};
 const endDrag=()=>{dragId.current=null;setDragging(null)};
 return createPortal(<div className="modal-backdrop routine-backdrop" onMouseDown={e=>{if(e.target===e.currentTarget)onClose()}}>
   <form ref={container} className="dialog routine-dialog" role="dialog" aria-modal="true" aria-labelledby="routine-heading" onPointerMove={e=>{const from=dragId.current;if(!from)return;const next=document.elementFromPoint(e.clientX,e.clientY)?.closest<HTMLElement>('[data-routine-action]')?.dataset.routineAction;if(next&&next!==from)move(from,next)}} onPointerUp={endDrag} onPointerCancel={endDrag} onLostPointerCapture={endDrag} onSubmit={e=>{e.preventDefault();if(!draft.title.trim())return;onSave({...draft,title:draft.title.trim(),listId:selectedList?.id,items:draft.items.filter(i=>i.title.trim()).map(i=>({...i,title:i.title.trim()}))})}}>
     <div className="dialog-top routine-heading"><h2 id="routine-heading">{isExisting?'Редактировать рутину':'Новая рутина'}</h2><button type="button" className="routine-close" aria-label="Закрыть" onClick={onClose}><X size={19}/></button></div>
     <div className="routine-name-row">
       <div className="routine-menu-wrap routine-icon-wrap" onPointerLeave={closeOnLeave}>
         <button type="button" className="routine-icon" aria-label="Выбрать иконку" aria-expanded={menu==='icon'} onClick={()=>setMenu(m=>m==='icon'?null:'icon')}><Icon size={24} strokeWidth={1.8}/></button>
         {menu==='icon'&&<div className="routine-menu" role="group" aria-label="Иконки рутины">{([{id:'morning',label:'Утро',Icon:Sunrise},{id:'night',label:'Вечер',Icon:Moon}] as const).map(option=><button type="button" key={option.id} className={draft.icon===option.id?'selected':''} onClick={()=>{set({icon:option.id});setMenu(null)}}><option.Icon size={16}/><span>{option.label}</span>{draft.icon===option.id&&<Check size={16}/>}</button>)}</div>}
       </div>
       <label className="routine-label" htmlFor={nameId}>Название<FormInput id={nameId} required value={draft.title} placeholder="Название рутины" onChange={e=>set({title:e.target.value})}/></label>
     </div>
     <div className="routine-list-field">
       <span className="routine-label">Список</span>
       <div className="routine-menu-wrap" onPointerLeave={closeOnLeave}>
         <button type="button" className="routine-list-trigger" aria-label="Список" aria-expanded={menu==='list'} onClick={()=>setMenu(m=>m==='list'?null:'list')}><List size={15}/><span>{selectedList?.name||'Без списка'}</span><ChevronDown size={14}/></button>
         {menu==='list'&&<div className="routine-menu routine-list-menu" role="group" aria-label="Выбор списка"><button type="button" className={!selectedList?'selected':''} onClick={()=>{set({listId:undefined});setMenu(null)}}><List size={16}/><span>Без списка</span>{!selectedList&&<Check size={16}/>}</button>{lists.map(l=><button type="button" key={l.id} className={draft.listId===l.id?'selected':''} onClick={()=>{set({listId:l.id});setMenu(null)}}><List size={16}/><span>{l.name}</span>{draft.listId===l.id&&<Check size={16}/>}</button>)}</div>}
       </div>
     </div>
     <section className="routine-repeat">
       <div className="routine-section-title"><strong>Повторение</strong><span>{schedule}</span></div>
       <div className="routine-week">{WEEK.map((day,i)=><button type="button" key={day} aria-pressed={draft.days.includes(day)} onClick={()=>setDraft(d=>({...d,days:d.days.includes(day)?d.days.filter(v=>v!==day):[...d.days,day]}))}>{DAY_NAMES[i]}</button>)}</div>
     </section>
     <section className="routine-actions">
       <div className="routine-section-title"><strong>Действия</strong><span>{draft.items.length}</span></div>
       <div className="routine-action-box">
         {draft.items.map((item,index)=><div className={'routine-action-row'+(dragging===item.id?' dragging':'')} data-routine-action={item.id} key={item.id}>
           <button className="routine-grip" type="button" aria-label={'Переместить действие '+(index+1)} title="Перетащи или используй стрелки" onPointerDown={e=>{if(e.button!==0)return;e.preventDefault();e.currentTarget.focus();container.current?.setPointerCapture(e.pointerId);dragId.current=item.id;setDragging(item.id)}} onKeyDown={e=>{if(e.key==='ArrowUp'||e.key==='ArrowDown'){e.preventDefault();const next=draft.items[index+(e.key==='ArrowUp'?-1:1)];if(next)move(item.id,next.id)}}}><GripVertical size={16}/></button>
           <FormInput data-action-input={item.id} aria-label={'Действие '+(index+1)} placeholder="Действие" value={item.title} onChange={e=>setDraft(d=>({...d,items:d.items.map(i=>i.id===item.id?{...i,title:e.target.value}:i)}))}/>
           <button type="button" className="routine-remove" aria-label={'Удалить действие '+(index+1)} onClick={()=>setDraft(d=>({...d,items:d.items.filter(i=>i.id!==item.id)}))}><X size={15}/></button>
         </div>)}
         <button className="routine-add" type="button" onClick={add}><Plus size={15}/>Добавить действие</button>
       </div>
     </section>
     <FormFooter className="routine-footer">{isExisting&&<button type="button" className="routine-delete" aria-label="Удалить рутину" onClick={()=>{if(confirm('Удалить рутину?'))onDelete()}}><Trash2 size={17}/></button>}<ActionButton type="button" variant="secondary" className="routine-cancel" onClick={onClose}>Отмена</ActionButton><ActionButton type="submit" variant="primary" className="routine-save">Сохранить</ActionButton></FormFooter>
   </form>
 </div>,document.body)
}
