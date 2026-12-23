import {localDate} from './model';
import type {Store,PrideEntry} from './model';
export type PrideVictory=PrideEntry & {source:'manual'|'goal'};
export function prideVictories(store:Store):PrideVictory[]{
 const personal=(store.prideEntries??[]).map(entry=>({...entry,source:'manual' as const}));
 const goals=(store.goals??[]).filter(g=>g.status==='achieved').map(g=>({id:'goal:'+g.id,title:g.title,date:g.completedAt?localDate(new Date(g.completedAt)):'',note:'',photo:'',createdAt:g.completedAt??0,source:'goal' as const}));
 return [...personal,...goals].sort((a,b)=>b.date.localeCompare(a.date)||b.createdAt-a.createdAt||a.id.localeCompare(b.id));
}
