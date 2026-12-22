import {useLayoutEffect,useState} from 'react';

export function usePreference<T extends string|boolean|number>(name:string, fallback:T, choices?:readonly T[]){
  const key='ig-view-'+name;
  const [value,setValue]=useState<T>(()=>{
    try {
      const raw=localStorage.getItem(key);
      if(raw===null)return fallback;
      const parsed=JSON.parse(raw);
      return typeof parsed===typeof fallback && (!choices||choices.includes(parsed)) ? parsed : fallback;
    } catch {return fallback}
  });
  useLayoutEffect(()=>{
    try {localStorage.setItem(key,JSON.stringify(value))} catch { /* Still usable in memory */ }
  },[key,value]);
  return [value,setValue] as const;
}
