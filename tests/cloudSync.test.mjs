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
