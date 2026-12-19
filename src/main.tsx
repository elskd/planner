import React from 'react';
import { createRoot } from 'react-dom/client';
import { flushSync } from 'react-dom';
import App from './App';
import './styles.css';
import './editorial.css';

async function boot(){
 const html=document.documentElement;
 html.classList.add('ig-booting');
 const root=createRoot(document.getElementById('root')!);
 try {
  if(document.fonts){
   const fonts=['400 14px Manrope','500 14px Manrope','600 14px Manrope','700 14px Manrope','500 18px "Inter Tight"','600 18px "Inter Tight"','700 18px "Inter Tight"'];
   await Promise.race([Promise.allSettled(fonts.map(f=>document.fonts.load(f,'Планирование Today'))),new Promise(resolve=>setTimeout(resolve,900))]);
  }
 } finally {
  flushSync(()=>root.render(<React.StrictMode><App/></React.StrictMode>));
  requestAnimationFrame(()=>requestAnimationFrame(()=>html.classList.remove('ig-booting')));
 }
}
void boot();
