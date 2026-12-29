import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import ts from 'typescript';
import vm from 'node:vm';
const source=readFileSync(new URL('../src/cloud.ts',import.meta.url),'utf8');
const start=source.indexOf('const canonical=');
const end=source.indexOf('export function useCloud');
assert.ok(start>=0&&end>start);
const code=ts.transpileModule(source.slice(start,end),{compilerOptions:{target:ts.ScriptTarget.ES2022}}).outputText;
vm.runInNewContext(code+"const a={id:'a',title:'old',done:false}, b={id:'b'}, c={id:'c'}; const tests=[['independent additions',[],[b],[c],[b,c]],['remote deletion',[a],[{...a,title:'new'}],[],[]],['local deletion',[a],[],[{...a,title:'new'}],[]],['independent edits',[a],[{...a,title:'new'}],[{...a,done:true}],[{...a,title:'new',done:true}]],['unchanged local',[a],[a],[b],[b]],['same addition',[],[b],[b],[b]],['new routine day',{}, {day:['a']},{day:['b']},{day:['a','b']}],['concurrent new log objects',{}, {day:{a:true}},{day:{b:true}},{day:{a:true,b:true}}],['independent routine checks',{day:['a']},{day:['a','b']},{day:['a','c']},{day:['a','b','c']}],['routine uncheck',{day:['a']},{day:[]},{day:['a','b']},{day:['b']}]]; for(const [name,base,local,remote,expected] of tests){if(!same(merge(base,local,remote),expected))throw Error(name); }",{});
console.log('Ten sync merge regression tests passed');

vm.runInNewContext(code+`
const snapshot={tasks:[{id:'a',title:'old'}],habits:[{id:'h'}],folders:[],lists:[]};
const added={...snapshot,tasks:[...snapshot.tasks,{id:'b'}],habits:[...snapshot.habits,{id:'new'}]};
const removed={...snapshot,tasks:[],habits:[]};
const external={...snapshot,tasks:[{id:'a',title:'remote'}]};
const cases=[
 ['local task and habit additions survive revision-only update',snapshot,added,JSON.parse(JSON.stringify(snapshot)),'push'],
 ['local task and habit deletions survive revision-only update',snapshot,removed,JSON.parse(JSON.stringify(snapshot)),'push'],
 ['remote change with unchanged local snapshot',snapshot,snapshot,external,'pull'],
 ['simultaneous local and remote changes',snapshot,added,external,'merge'],
 ['identical snapshots with new revision',snapshot,snapshot,JSON.parse(JSON.stringify(snapshot)),'clean'],
 ['identical concurrent changes',snapshot,added,JSON.parse(JSON.stringify(added)),'clean']
];
for(const [name,base,local,remote,expected] of cases){
 if(syncDirection(base,local,remote)!==expected)throw Error(name);
}
`,{});
console.log('Six snapshot reconciliation regression tests passed');

// Exercise the actual hook with deterministic fake browser storage and HTTP responses.
const hookCode=ts.transpileModule(source,{compilerOptions:{target:ts.ScriptTarget.ES2022,module:ts.ModuleKind.CommonJS}}).outputText;
const original={tasks:[{id:'old'}],habits:[{id:'old-habit'}],folders:[],lists:[]};
async function run(local,remote,response,verify){
 const id='test-user', session={user:{id,email:'test@example.invalid'},access_token:'test',refresh_token:'test',expires_at:Math.floor(Date.now()/1000)+3600};
 const marker='itgirl-cloud-base-'+id;
 const storage=new Map([['itgirl-cloud-session',JSON.stringify(session)],[marker,JSON.stringify({data:original,revision:1})],['itgirl-foundation-v1',JSON.stringify(local)]]);
 const writes=[],requests=[],statuses=[];
 let state=local;
 const exports={};
 const react={useState(value){return [typeof value==='function'?value():value,v=>statuses.push(v)]},useRef(current){return {current}},useEffect(){}};
 class XHR{open(method,url){this.method=method;this.url=url}setRequestHeader(){}send(body){const data=body?JSON.parse(body):null;requests.push({method:this.method,url:this.url,data});this.status=200;this.responseText=JSON.stringify(this.method==='GET'?[remote]:response);queueMicrotask(()=>this.onload())}}
 vm.runInNewContext(hookCode,{exports,require:()=>react,XMLHttpRequest:XHR,localStorage:{getItem:k=>storage.get(k)??null,setItem:(k,v)=>{writes.push(k);storage.set(k,v)}},navigator:{onLine:true},window:{clearTimeout(){},setTimeout(){return 1}},Date});
 const cloud=exports.useCloud(local,fn=>{state=typeof fn==='function'?fn(state):fn});
 await cloud.sync();
 verify({requests,storage,writes,statuses,state,marker});
}
await (async()=>{
 const added={...original,tasks:[...original.tasks,{id:'new'}],habits:[{id:'new-habit'}]};
 const remote={data:original,revision:2};
 await run(added,remote,[{data:added,revision:3}],({requests,storage,marker,statuses})=>{
  assert.equal(requests.length,2);assert.equal(requests[1].method,'PATCH');assert.match(requests[1].url,/revision=eq.2/);assert.deepEqual(requests[1].data,{data:added,revision:3});assert.equal(JSON.parse(storage.get(marker)).revision,3);assert.equal(statuses.at(-1),'Синхронизировано');
 });
 await run(added,remote,[],({requests,storage,marker,statuses})=>{
  assert.equal(requests.length,2);assert.equal(JSON.parse(storage.get(marker)).revision,1);assert.equal(statuses.at(-1),'Повторная синхронизация…');
 });
 const changed={...original,tasks:[]};
 await run(original,{data:changed,revision:2},null,({requests,storage,writes,marker,state})=>{
  assert.equal(requests.length,1);assert.equal(JSON.stringify(state),JSON.stringify(changed));assert.ok(writes.indexOf('itgirl-foundation-v1')<writes.indexOf(marker));assert.ok(storage.has('itgirl-cloud-backup'));
 });
 console.log('Three mocked sync hook integration scenarios passed');
})().catch(error=>{console.error(error);process.exitCode=1});

vm.runInNewContext(code+`
const base={tasks:[{id:'current',title:'Current'}],habits:[{id:'h',title:'Keep'}],folders:[],lists:[],trash:[{id:'missing'}]};
const source={tasks:[{id:'current',title:'Old'}, {id:'missing',title:'Recover',date:'2026-12-29',completed:false,createdAt:1,folderId:'f',listId:'l'},{id:'unselected',title:'Do not recover',date:'',completed:false,createdAt:2}],habits:[{id:'h',title:'Old'},{id:'newh',title:'Recover habit',target:1,logs:{day:1},createdAt:2}],folders:[{id:'f',name:'Folder'}],lists:[{id:'l',folderId:'f',name:'List'}]};
const result=restoreMissingRecords(base,source,['current','missing'],['h','newh']);
if(result.tasks.length!==2||result.tasks[0].title!=='Current'||result.tasks[1].id!=='missing'||result.habits.length!==2||result.habits[0].title!=='Keep'||result.habits[1].logs.day!==1||result.trash.length!==0||result.folders.length!==1||result.lists.length!==1)throw Error('selective restore failed');
if(restoreMissingRecords(base,source,['current'],['h'])!==base)throw Error('existing records must not change');
`,{});
console.log('Selective recovery scenarios passed');

// A corrupt cache or an absent cache with a known base must not synthesize deletions.
const modelCode=ts.transpileModule(readFileSync(new URL('../src/model.ts',import.meta.url),'utf8'),{compilerOptions:{target:ts.ScriptTarget.ES2022,module:ts.ModuleKind.CommonJS}}).outputText;
for(const raw of [null,'{invalid',JSON.stringify({tasks:null,habits:[],folders:[],lists:[]})]){
 const storage=new Map([['itgirl-cloud-session',JSON.stringify({user:{id:'fixture'}})],['itgirl-cloud-base-fixture',JSON.stringify({revision:7,data:original})]]);
 if(raw!==null)storage.set('itgirl-foundation-v1',raw);
 const exports={};
 vm.runInNewContext(modelCode,{exports,localStorage:{getItem:k=>storage.get(k)??null,setItem:(k,v)=>storage.set(k,v)}});
 const restored=exports.load();
 assert.equal(restored.tasks[0].id,'old');
 assert.equal(restored.habits.length,1);
 if(raw!==null)assert.equal(storage.get('itgirl-foundation-corrupt-cache'),raw);
}
console.log('Three cache corruption recovery scenarios passed');
