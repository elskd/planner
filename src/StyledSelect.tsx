import {Children,isValidElement,useEffect,useLayoutEffect,useRef,useState} from 'react';
import {createPortal} from 'react-dom';
import {Check,ChevronDown} from 'lucide-react';

type Props={value?:string;onChange:(e:{target:{value:string}})=>void;children:React.ReactNode;'aria-label'?:string};

export function StyledSelect({value,onChange,children,...props}:Props){
  const trigger=useRef<HTMLButtonElement>(null);
  const menu=useRef<HTMLDivElement>(null);
  const [pos,setPos]=useState<React.CSSProperties|null>(null);
  const options=Children.toArray(children).filter(isValidElement).map(c=>{
    const p=c.props as {value?:string;children?:React.ReactNode};
    return {value:p.value??String(p.children),label:p.children};
  });
  const selected=options.find(o=>o.value===value)??options[0];
  const close=()=>{setPos(null);trigger.current?.focus({preventScroll:true})};
  function open(){
    const button=trigger.current!;
    const r=(button.closest('.clean-field')||button).getBoundingClientRect();
    const viewport=window.visualViewport;
    const top=(viewport?.offsetTop??0)+8;
    const bottom=top+(viewport?.height??innerHeight)-16;
    const width=Math.min(innerWidth-16,Math.max(180,r.width));
    const below=bottom-r.bottom-6,above=r.top-top-6;
    const up=below<Math.min(options.length*42+10,280)&&above>below;
    setPos({left:Math.max(8,Math.min(r.left,innerWidth-width-8)),width,
      maxHeight:Math.max(40,Math.min(280,up?above:below)),
      ...(up?{bottom:innerHeight-r.top+6}:{top:r.bottom+6})});
  }
  useLayoutEffect(()=>{
    if(!pos)return;
    const active=menu.current?.querySelector<HTMLButtonElement>('[aria-pressed=true]')??menu.current?.querySelector('button');
    active?.focus({preventScroll:true});
    active?.scrollIntoView({block:'nearest'});
  },[pos]);
  useEffect(()=>{
    if(!pos)return;
    const dismiss=()=>setPos(null);
    const scroll=(e:Event)=>{if(!menu.current?.contains(e.target as Node))dismiss()};
    window.addEventListener('resize',dismiss);
    window.visualViewport?.addEventListener('resize',dismiss);
    window.addEventListener('scroll',scroll,true);
    return ()=>{
      window.removeEventListener('resize',dismiss);
      window.visualViewport?.removeEventListener('resize',dismiss);
      window.removeEventListener('scroll',scroll,true);
    };
  },[pos]);
  return <>
    <button type="button" className="select-trigger" ref={trigger} aria-label={props['aria-label']}
      aria-expanded={!!pos} onClick={open} onKeyDown={e=>{
        if(e.key==='ArrowDown'||e.key==='ArrowUp'){e.preventDefault();open()}
      }}>
      <span>{selected?.label}</span><ChevronDown size={14}/>
    </button>
    {pos&&createPortal(<>
      <div className="select-dismiss" onClick={e=>{e.preventDefault();close()}}/>
      <div ref={menu} className="select-menu" style={pos} onKeyDown={e=>{
        if(e.key==='Escape'||e.key==='Tab'){e.preventDefault();close();return}
        const buttons=Array.from(menu.current!.querySelectorAll('button'));
        const i=buttons.indexOf(document.activeElement as HTMLButtonElement);
        const next=({ArrowDown:i+1,ArrowUp:i-1,Home:0,End:buttons.length-1} as Record<string,number>)[e.key];
        if(next!==undefined){e.preventDefault();buttons[(next+buttons.length)%buttons.length]?.focus()}
      }}>
        {options.map(o=><button type="button" key={o.value} aria-pressed={selected===o}
          onClick={e=>{e.preventDefault();onChange({target:{value:o.value}});close()}}>
          {o.label}{selected===o&&<Check size={14}/>}
        </button>)}
      </div>
    </>,document.body)}
  </>;
}
