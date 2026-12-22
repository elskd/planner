import {useLayoutEffect} from 'react';
import {INITIAL, type Store} from './model';

export function luminance(hex:string) {
  const [r,g,b] = [1,3,5].map(i=>{
    const v=parseInt(hex.slice(i,i+2),16)/255;
    return v<=0.04045 ? v/12.92 : ((v+0.055)/1.055)**2.4;
  });
  return .2126*r+.7152*g+.0722*b;
}

export function accentTokens(value:string,dark:boolean) {
  const accent=/^#[0-9a-f]{6}$/i.test(value)?value:INITIAL.accent;
  const foreground=luminance(accent)>.179?'#000000':'#ffffff';
  const base=accent.toUpperCase()===INITIAL.accent?'#C77CA0':accent;
  // Increase contrast against the secondary surface as well as the page.
  const surface=luminance(dark?'#1e1e1e':'#f6f6f6');
  function tone(min:number) {
    for(let i=0;i<=100;i++){
      const hex='#'+[1,3,5].map(j=>{
        const c=parseInt(base.slice(j,j+2),16);
        // Keep saturated reds vivid by lifting the dominant channel first.
        const lift=dark?Math.max(0,i-(c<64?25:0))/(c<64?75:100):0;
        return Math.round(dark?c+(255-c)*lift:c*(1-i/100)).toString(16).padStart(2,'0');
      }).join('');
      const l=luminance(hex);
      if((dark?(l+.05)/(surface+.05):(surface+.05)/(l+.05))>=min)return hex;
    }
    return dark?'#ffffff':'#000000';
  }
  return {'--accent':accent,'--on-accent':foreground,'--accent-strong':tone(4.5),
    '--accent-icon':tone(3.3),'--accent-progress':tone(3)};
}

export function useTheme({theme,accent,size,density}:Store,appearance:string){
  useLayoutEffect(()=>{
    const root=document.documentElement;
    const media=matchMedia('(prefers-color-scheme: dark)');
    const apply=()=>{
      const dark=theme==='dark'||(theme==='system'&&media.matches);
      root.dataset.theme=dark?'dark':'light';
      root.dataset.density=density;
      root.dataset.textsize=size;
      for(const [key,value] of Object.entries(accentTokens(accent,dark)))root.style.setProperty(key,value);
      document.querySelector('meta[name=theme-color]')?.setAttribute('content',getComputedStyle(root).getPropertyValue('--bg').trim());
    };
    apply();
    media.addEventListener('change',apply);
    return ()=>media.removeEventListener('change',apply);
  },[theme,accent,size,density,appearance]);
}
