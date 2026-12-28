import {asDate,dayOffset,localDate,monday} from './model.ts';
import type {Routine,Store} from './model.ts';

type Counts={done:number;total:number};
type Period='day'|'week'|'month';

export function routineTrackingStart(routine:Routine,today:string):string {
  return [routine.trackingStart,...Object.keys(routine.logs)].filter((d):d is string=>!!d&&d<=today).sort()[0]||today;
}

function bounds(date:string,period:Period):[string,string] {
  const d=asDate(date);
  if(period==='week')return [localDate(monday(d)),localDate(dayOffset(monday(d),6))];
  if(period==='month')return [date.slice(0,7)+'-01',localDate(new Date(d.getFullYear(),d.getMonth()+1,0))];
  return [date,date];
}

const after=(a:string,b:string)=>a>b?a:b;
const before=(a:string,b:string)=>a<b?a:b;
const next=(d:string)=>localDate(dayOffset(asDate(d),1));
const creation=(at:number,today:string)=>Number.isFinite(at)&&at>0?localDate(new Date(at)):today;

export function dashboardPeriodCounts(store:Store,start:string,end:string,today=localDate()) {
  const days:Record<string,Counts>={};
  for(let d=start;d<=end;d=next(d))days[d]={done:0,total:0};
  const through=before(end,today);
  const add=(date:string,done:number,total:number)=>{
    if(date<=through&&days[date]){days[date].done+=done;days[date].total+=total;}
  };
  if(start>through)return days;

  for(const t of store.tasks)if(t.date>=start&&t.date<=through)add(t.date,t.completed?1:0,1);

  for(const h of store.habits){
    const from=creation(h.createdAt,today);
    if(h.frequency==='week'||h.frequency==='month'){
      const period=h.frequency;
      quota(period,from,(first,last)=>{
        let available=0;
        for(let d=after(first,from);d<=last;d=next(d))if(!h.skipped?.includes(d))available++;
        return Math.min(available,Math.max(1,h.frequencyTarget||3));
      },d=>!h.skipped?.includes(d)&&(h.logs[d]||0)>=h.target?1:0);
    }else{
      for(let d=after(start,from);d<=through;d=next(d)){
        if(h.skipped?.includes(d)||(h.frequency==='days'&&!h.days?.includes(asDate(d).getDay())))continue;
        add(d,(h.logs[d]||0)>=h.target?1:0,1);
      }
    }
  }

  for(const r of store.routines||[]){
    if(!r.items.length)continue;
    for(let d=after(start,routineTrackingStart(r,today));d<=through;d=next(d)){
      if(!r.days.includes(asDate(d).getDay()))continue;
      add(d,r.items.every(item=>(r.logs[d]||[]).includes(item.id))?1:0,1);
    }
  }

  for(const r of store.regularActions||[]){
    quota(r.period,creation(r.createdAt,today),()=>Math.max(0,r.target||0),d=>Math.max(0,r.logs[d]||0));
  }
  return days;

  // Credit each real completion on its date. The unfilled part of a quota
  // belongs to the period's end (or today for an in-progress period).
  // Looking back to the full quota period prevents counting it twice when
  // a week straddles the displayed month boundary.
  function quota(period:Period,from:string,targetFor:(first:string,last:string)=>number,fact:(d:string)=>number){
    if(from>through)return;
    for(let first=bounds(after(start,from),period)[0];first<=through;){
      const last=bounds(first,period)[1],due=before(last,today);
      const target=targetFor(first,last);
      let remaining=target;
      for(let d=after(first,from);d<=before(due,through);d=next(d)){
        const value=fact(d);
        const credited=target>0?Math.min(value,remaining):value;
        if(target>0)remaining-=credited;
        if(credited)add(d,credited,credited);
      }
      if(remaining>0)add(due,0,remaining);
      first=next(last);
    }
  }
}
