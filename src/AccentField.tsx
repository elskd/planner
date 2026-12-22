import {useState} from 'react';

export function AccentField({value,onChange}:{value:string;onChange:(hex:string)=>void}){
  const [draft,setDraft]=useState(value);
  const valid=/^#[0-9a-f]{6}$/i.test(draft);
  return <label>Свой HEX
    <input value={draft} maxLength={7} autoComplete="off" spellCheck={false}
      aria-invalid={!valid} aria-describedby={valid?undefined:'hex-error'}
      onChange={event=>{
        const next=event.target.value;
        setDraft(next);
        if(/^#[0-9a-f]{6}$/i.test(next))onChange(next);
      }}/>
    {!valid&&<span id="hex-error" role="status">Введи # и шесть цифр или букв A–F. Сохранён цвет {value}.</span>}
  </label>;
}
