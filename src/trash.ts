import type { Store,Task } from './model';
export function moveTasksToTrash(s:Store,ids:Iterable<string>,now=Date.now()):Store {
 const wanted=new Set(ids), deleted=s.tasks.filter(t=>wanted.has(t.id));
 if(!deleted.length)return s;
 return {...s,tasks:s.tasks.filter(t=>!wanted.has(t.id)),trash:[...(s.trash??[]).filter(t=>!wanted.has(t.id)),...deleted.map(t=>({...t,deletedAt:now}))]};
}
export function restoreTrashTasks(s:Store,ids:Iterable<string>):Store {
 const wanted=new Set(ids), restored:Task[]=(s.trash??[]).filter(t=>wanted.has(t.id)&&!s.tasks.some(x=>x.id===t.id)).map(({deletedAt,...t})=>{
  const list=s.lists.find(l=>l.id===t.listId);
  return {...t,listId:list?.id??'',folderId:list?.folderId??(s.folders.some(f=>f.id===t.folderId)?t.folderId:'')};
 });
 return {...s,tasks:[...s.tasks,...restored],trash:(s.trash??[]).filter(t=>!wanted.has(t.id))};
}
