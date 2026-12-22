import {useLayoutEffect,useState} from 'react';

// Never replace a record that could not be decoded with the empty fallback.
export function readEntries<T>(key:string):T[]{
  const raw=localStorage.getItem(key);
  if(raw===null)return [];
  const items=JSON.parse(raw);
  if(!Array.isArray(items))throw Error(key);
  return items;
}

export function useLocalSave(key:string,data:unknown){
  const [failed,setFailed]=useState(false);
  useLayoutEffect(()=>{
    try {
      localStorage.setItem(key,JSON.stringify(data));
      setFailed(false);
    } catch {setFailed(true)}
  },[key,data]);
  return failed;
}

export function SaveWarning(){
  return <div className="save-warning" role="alert">
    Не удалось сохранить изменения на устройстве. Освободи место в браузере и повтори изменение до перезагрузки.
  </div>;
}
