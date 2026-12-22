import React from 'react';
import { createRoot } from 'react-dom/client';
import { flushSync } from 'react-dom';
import App from './App';
import './styles.css';
import './editorial.css';

class AppBoundary extends React.Component<React.PropsWithChildren,{failed:boolean}> {
  state={failed:false};
  static getDerivedStateFromError(){return {failed:true}}
  render(){
    return this.state.failed
      ? <main role="alert"><h2>Не удалось открыть планер</h2>
          <p>Проверь доступ к хранилищу браузера. Не очищай данные сайта, чтобы сохранить локальную копию.</p>
          <button className="secondary" onClick={()=>location.reload()}>Повторить</button>
        </main>
      : this.props.children;
  }
}

const html=document.documentElement;
const key=()=> 'ig-scroll:'+location.pathname+location.hash;
const reload=performance.getEntriesByType('navigation').some(e=>(e as PerformanceNavigationTiming).type==='reload');
let saved=0;
try{if(reload)saved=Number(sessionStorage.getItem(key()))||0;}catch{}
html.classList.add('ig-booting');
flushSync(()=>createRoot(document.getElementById('root')!).render(<React.StrictMode><AppBoundary><App/></AppBoundary></React.StrictMode>));
window.scrollTo(0,saved);
html.classList.remove('ig-booting');
const save=()=>{try{sessionStorage.setItem(key(),String(window.scrollY));}catch{}};
window.addEventListener('scroll',save,{passive:true});
window.addEventListener('pagehide',save);

// iOS resizes only the visual viewport while the software keyboard is open.
const viewport=window.visualViewport;
if(viewport){
  const syncViewport=()=>{
    if(viewport.scale!==1)return;
    html.style.setProperty('--visible-height',viewport.height+'px');
    html.style.setProperty('--visible-top',viewport.offsetTop+'px');
  };
  syncViewport();
  viewport.addEventListener('resize',syncViewport);
  viewport.addEventListener('scroll',syncViewport);
}
