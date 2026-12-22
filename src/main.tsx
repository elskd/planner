import React from 'react';
import { createRoot } from 'react-dom/client';
import { flushSync } from 'react-dom';
import App from './App';
import './styles.css';
import './editorial.css';
import './digital-editorial.css';

const html=document.documentElement;
const key=()=> 'ig-scroll:'+location.pathname+location.hash;
const reload=performance.getEntriesByType('navigation').some(e=>(e as PerformanceNavigationTiming).type==='reload');
let saved=0;
try{if(reload)saved=Number(sessionStorage.getItem(key()))||0;}catch{}
html.classList.add('ig-booting');
flushSync(()=>createRoot(document.getElementById('root')!).render(<React.StrictMode><App/></React.StrictMode>));
window.scrollTo(0,saved);
html.classList.remove('ig-booting');
const save=()=>{try{sessionStorage.setItem(key(),String(window.scrollY));}catch{}};
window.addEventListener('scroll',save,{passive:true});
window.addEventListener('pagehide',save);
