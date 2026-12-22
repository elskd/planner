import {INITIAL,localDate} from '../src/model';
import type {Store,Goal,Task,RegularAction,Habit} from '../src/model';
import {calculateGoalProgress,displayProgress,metricProgress} from '../src/goalProgress';
import {linkedGoals,taskGoalIds,setSourceGoals,reconcileActivity,regularTotal,regularPeriods,periodBounds,totalAttendance} from '../src/plannerActivity';
function eq(a:unknown,b:unknown,n:string){if(JSON.stringify(a)!==JSON.stringify(b))throw Error(n+': '+JSON.stringify(a)+' !== '+JSON.stringify(b));}
const at=new Date(2026,11,16,12).getTime(),today=localDate(new Date(at));
const goal:Goal={id:'g',title:'G',description:'',deadline:'',results:[],taskIds:[],status:'active'};const g2={...goal,id:'g2'};
const task:Task={id:'t',title:'T',date:today,start:'',end:'',priority:'',listId:'l',folderId:'',completed:false,notes:'',createdAt:at};
const action:RegularAction={id:'r',title:'R',period:'week',target:5,logs:{},createdAt:at,showedUpMode:'each'};
const habit:Habit={id:'h',title:'H',target:2,unit:'раз',logs:{},createdAt:at};
let s:Store={...INITIAL,goals:[goal,g2],tasks:[task],habits:[habit],regularActions:[action]};
const patch=(p:Partial<Store>)=>{s=reconcileActivity(s,{...s,...p},at)};
function link(type:Parameters<typeof setSourceGoals>[1],id:string,ids:string[]){patch({goalLinks:setSourceGoals(s,type,id,ids,at)})}
const count=(g=goal)=>totalAttendance(s,g);
link('list','l',['g']);link('task','t',['g','g2']);eq(taskGoalIds(s,task),['g','g2'],'inherited + direct dedup');eq(linkedGoals(s,'list','l'),['g'],'linked list');eq(count(),0,'no retroactive count');
patch({tasks:[{...task,completed:true,completedAt:at}]});eq(count(),1,'task credit');eq(count(g2),1,'multi-goal');link('list','l',[]);link('task','t',[]);eq(count(),1,'unlink preserves');patch({tasks:[task]});eq(count(),0,'undo after unlink');eq(count(g2),0,'undo all linked goals');
link('list','l',['g']);patch({tasks:[{...task,excludedGoalIds:['g'],completed:true,completedAt:at}]});eq(count(),0,'excluded task');
link('habit','h',['g']);patch({habits:[{...habit,logs:{[today]:1}}]});eq(count(),0,'habit partial');patch({habits:[{...habit,logs:{[today]:2}}]});eq(count(),1,'habit completion');patch({habits:[{...habit,logs:{[today]:3}}]});eq(count(),1,'habit overperformance one point');patch({habits:[habit]});eq(count(),0,'habit undo');
link('regular','r',['g']);patch({regularActions:[{...action,logs:{[today]:7}}]});eq(count(),7,'regular each');eq(regularTotal(s.regularActions![0],today),7,'overperformance retained');eq(regularTotal(s.regularActions![0],'2026-12-21'),0,'new week resets');patch({regularActions:[{...action,logs:{[today]:6}}]});eq(count(),6,'regular decrement');patch({regularActions:[{...action,logs:{}}]});eq(count(),0,'regular zero');
const daily={...action,showedUpMode:'day' as const};patch({regularActions:[daily]});patch({regularActions:[{...daily,logs:{[today]:3}}]});eq(count(),1,'daily mode');patch({regularActions:[{...daily,logs:{[today]:6}}]});eq(count(),1,'daily mode no duplicate');patch({regularActions:[daily]});eq(count(),0,'daily zero');
patch({goals:[{...goal,status:'achieved',completionSnapshot:{progress:20,kr:20,ap:0,showedUp:0}},g2]});patch({regularActions:[{...daily,logs:{[today]:2}}]});eq(count(),0,'inactive no credit');patch({goals:[goal,g2]});eq(count(),0,'resume no retroactive');patch({regularActions:[{...daily,logs:{[today]:3}}]});eq(count(),0,'daily already nonzero before resume');
eq(periodBounds('week',today),{start:'2026-12-14',end:'2026-12-21'},'Monday week');eq(periodBounds('month',today),{start:'2026-12-01',end:'2027-01-01'},'month boundary');eq(regularPeriods({...action,createdAt:new Date(2026,11,1).getTime(),logs:{'2026-12-01':2,'2026-12-15':3}},today).map(p=>[p.count,p.complete]),[[3,false],[0,true],[2,true]],'completed periods and zero weeks');
eq(metricProgress({kind:'number',start:100,target:50,value:75}),50,'decreasing metric');eq(displayProgress(99.9),99,'not rounded to complete');const result=calculateGoalProgress([{kind:'check',completed:true}],[{kind:'check',completed:false},{kind:'habit'},{kind:'regular'}],'weighted');eq(result.overall,100,'full KR overrides AP');eq(result.measurableActions,1,'habit and regular excluded');
console.log('PASS: goal progress, calendar periods, inherited/direct links, deduplication, corrections, daily/each, inactive goals.');

import {load} from '../src/model';
import {accentTokens,luminance} from '../src/theme';
const stored={...INITIAL,tasks:[task],habits:[habit],goals:[goal],accent:'#651515'};
let raw:string|null=JSON.stringify(stored);
Object.defineProperty(globalThis,'localStorage',{configurable:true,value:{getItem:()=>raw}});
eq(load(),stored,'reload populated planner');
raw=null;
eq(load(),INITIAL,'first launch');
for(raw of ['{','null','{"tasks":{}}']){
 let failed=false;
 try{load()}catch{failed=true}
 eq(failed,true,'invalid planner is not silently reset');
}
const contrast=(a:string,b:string)=>{
 const x=luminance(a),y=luminance(b);
 return (Math.max(x,y)+.05)/(Math.min(x,y)+.05);
};
for(const dark of [true,false]){
 for(const accent of ['#F4CEDD','#F7D8EC','#F2BBD2','#E2D6F5','#C8DDD4','#C9DDF5','#F2D8C2','#E6B8DF','#651515','#000000','#FFFFFF','#777777']){
  const t=accentTokens(accent,dark),surface=dark?'#1e1e1e':'#f6f6f6';
  eq(t['--accent'],accent,'raw accent');
  eq(contrast(accent,t['--on-accent'])>=4.5,true,'contrast on accent');
  eq(contrast(surface,t['--accent-strong'])>=4.5,true,'accent text contrast');
  eq(contrast(surface,t['--accent-icon'])>=3,true,'active icon contrast');
  eq(contrast(surface,t['--accent-progress'])>=3,true,'progress contrast');
 }
}
console.log('PASS: local data loading and accent contrast.');
