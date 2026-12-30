import assert from 'node:assert/strict';
import {INITIAL,localDate} from '../src/model';
import type {Store} from '../src/model';
import {applyAiProposals,plannerContext,aiRequest} from '../src/plannerAiClient';
const store:Store={...INITIAL,goals:[{id:'g',title:'Synthetic goal',description:'DO NOT SHARE',deadline:'',results:[],taskIds:[]}],notes:[{id:'n',title:'PRIVATE',body:'PRIVATE',folderId:'',pinned:false,updatedAt:0}]};
const p={id:'11111111-1111-4111-8111-111111111111',title:'Synthetic task',date:localDate(),goal_id:'g'};
const next=applyAiProposals(store,[p]);
assert.equal(store.tasks.length,0);assert.equal(next.tasks.length,1);assert.equal(next.goalLinks?.[0].goalId,'g');
assert.equal(applyAiProposals(next,[p]).tasks.length,1);
assert.equal(applyAiProposals({...next,tasks:[],trash:[{...next.tasks[0],deletedAt:1}]},[p]).tasks.length,0);
const bad=applyAiProposals(store,[{...p,goal_id:'unknown',date:'2026-02-31'}]);
assert.equal(bad.tasks[0].date,'');assert.equal(bad.goalLinks?.length,0);
const context=plannerContext(next);assert.ok(context.context.includes('Synthetic goal'));assert.ok(context.context.includes('Synthetic task'));assert.ok(!context.context.includes('PRIVATE'));assert.ok(!context.context.includes('DO NOT SHARE'));
console.log('AI assistant planner proposal and privacy tests passed');

// Conversation requests always include the device's calendar date, without enabling planner context.
const oldFetch=globalThis.fetch;
globalThis.fetch=async (_url,options)=>{const body=JSON.parse(String(options?.body));assert.equal(body.local_date,localDate());assert.equal(body.context,'');return new Response('{}',{status:200});};
aiRequest('synthetic-token',{action:'conversation',chat:'free',message:'Tomorrow',context:''}).then(()=>{globalThis.fetch=oldFetch;console.log('AI request date fixture passed')}).catch(e=>{globalThis.fetch=oldFetch;console.error(e);process.exitCode=1;});
