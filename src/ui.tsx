import type {ButtonHTMLAttributes, ReactNode, InputHTMLAttributes, TextareaHTMLAttributes, HTMLAttributes} from 'react';
import {X} from 'lucide-react';

/** Approved UI Kit 03: full-width outlined action. Keep legacy class for theme/layout compatibility. */
export function AddActionButton({className='',type='button',...props}:ButtonHTMLAttributes<HTMLButtonElement>){
 return <button {...props} type={type} className={('add-link ui-button-03 '+className).trim()}/>;
}

/** Existing compact action; legacy classes preserve the classic and paper appearances. */
export function CompactActionButton({className='',type='button',...props}:ButtonHTMLAttributes<HTMLButtonElement>){
 return <button {...props} type={type} className={('add-link ui-button-02 '+className).trim()}/>;
}

/** Shared existing primary/secondary action; native submit semantics are preserved. */
export function ActionButton({variant,className='',...props}:ButtonHTMLAttributes<HTMLButtonElement>&{variant:'primary'|'secondary'}){
 return <button {...props} className={(variant+' '+className).trim()}/>;
}

/** Shared dialog heading with accessible close action. */
export function DialogHeader({children,onClose,iconSize=18}:{children:ReactNode;onClose:()=>void;iconSize?:number}){
 return <div className="dialog-top">{children}<button type="button" aria-label="Закрыть" onClick={onClose}><X size={iconSize}/></button></div>;
}


/** Native form controls retain browser semantics and the approved contextual CSS. */
export function FormInput(props:InputHTMLAttributes<HTMLInputElement>){return <input {...props}/>;}
/** Optional controlled date input: visible hint without relying on native date placeholders. */
export function FormDateInput({value,placeholder='Выбрать дату',...props}:Omit<InputHTMLAttributes<HTMLInputElement>,'type'|'value'|'defaultValue'>&{value:string}){
 return <span className={'ui-date-field'+(!value?' is-empty':'')}>
  <FormInput {...props} type="date" value={value}/>
  {!value&&<span className="ui-date-placeholder" aria-hidden="true">{placeholder}</span>}
 </span>;
}
export function FormTextarea(props:TextareaHTMLAttributes<HTMLTextAreaElement>){return <textarea {...props}/>;}

export function ProjectCard(props:HTMLAttributes<HTMLElement>){return <section {...props} className={('project-card '+(props.className||'')).trim()}/>;}
export function GoalCard(props:HTMLAttributes<HTMLDivElement>){return <div {...props} className={('goal-card-row '+(props.className||'')).trim()}/>;}
export function TaskMenu(props:HTMLAttributes<HTMLDivElement>){return <div {...props} className={('tw-pop '+(props.className||'')).trim()}/>;}

/** Keep subsection navigation distinct from compact view switches. */
export function SubsectionTabs(props:HTMLAttributes<HTMLDivElement>){return <div {...props} data-ui-subsections="true" className={('tabs '+(props.className||'')).trim()}/>;}
export function InnerSegment(props:HTMLAttributes<HTMLDivElement>){return <div {...props} data-ui-segment="true" className={('inner-segment '+(props.className||'')).trim()}/>;}
export function ToolGroup(props:HTMLAttributes<HTMLDivElement>){return <div {...props} className={('tw-tool-group '+(props.className||'')).trim()}/>;}
export function FormGrid(props:HTMLAttributes<HTMLDivElement>){return <div {...props} className={('form-grid '+(props.className||'')).trim()}/>;}
export function FormFooter(props:HTMLAttributes<HTMLDivElement>){return <div {...props} className={('form-footer '+(props.className||'')).trim()}/>;}
