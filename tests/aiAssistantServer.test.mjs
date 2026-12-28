import assert from 'node:assert/strict';
let handler;let owner=true,held=true;let paid=0,counts=0,settled=0;let saved=null;let statusCalls=0;
globalThis.Deno={env:{get:n=>({SUPABASE_URL:'https://test.invalid',SUPABASE_ANON_KEY:'test-public',SUPABASE_SERVICE_ROLE_KEY:'test-admin',OPENAI_API_KEY:'test-ai'})[n]},serve:h=>{handler=h}};
const response=(body,status=200)=>new Response(JSON.stringify(body),{status,headers:{'Content-Type':'application/json'}});
globalThis.fetch=async (url,options)=>{
 const method=options?.method;
 if(url.endsWith('/auth/v1/user'))return response({id:'owner'});
 if(url.includes('/planner_ai_owners?'))return response(owner?[{user_id:'owner'}]:[]);
 if(url.endsWith('/planner_ai_budget_status')){statusCalls++;return response({used_microusd:100,limit_microusd:5000000});}
 if(url.includes('/planner_ai_memory?')){
  if(method==='POST'){assert.equal(JSON.parse(options.body).user_id,'owner');return response({});}
  assert.ok(url.includes('user_id=eq.owner'));return response([{content:'Synthetic memory'}]);
 }
 if(url.includes('/planner_ai_turns?')){
  if(method==='POST'){saved=JSON.parse(options.body);assert.equal(saved.user_id,'owner');return response([{...saved,created_at:'2026-12-26T00:00:00Z'}]);}
  assert.ok(url.includes('user_id=eq.owner'));assert.ok(url.includes('chat=eq.choose'));return response([]);
 }
 if(url.endsWith('/planner_ai_reserve'))return response(held);
 if(url.endsWith('/planner_ai_settle')){settled++;return response(true);}
 if(url.endsWith('/v1/models'))return response({data:[{id:'gpt-6.1-terra'},{id:'gpt-transcribe'}]});
 if(url.endsWith('/v1/responses/input_tokens')){counts++;return response({input_tokens:100});}
 if(url.endsWith('/v1/responses')){
  paid++;const p=JSON.parse(options.body);assert.equal(p.store,false);assert.equal(p.service_tier,'default');assert.ok(p.instructions.includes('autonomy'));assert.ok(p.instructions.includes('2026-12-28'));assert.ok(p.instructions.includes('relative dates'));assert.ok(JSON.stringify(p.input).includes('Synthetic memory'));
  return response({model:p.model,status:'completed',output:[{content:[{type:'output_text',text:JSON.stringify({reply:'Synthetic answer',tasks:[{title:'Synthetic task',date:'2026-12-29',goal_id:'unshared'},{title:'Invalid date',date:'2026-02-31',goal_id:'unshared'}]})}]}],usage:{input_tokens:100,output_tokens:30}});
 }
 if(url.endsWith('/v1/audio/transcriptions')){paid++;assert.equal(options.body.get('model'),'gpt-transcribe');return response({text:'Synthetic transcript'});}
 throw Error('unexpected network '+url);
};
await import('../supabase/functions/planner-ai/index.ts');
const invoke=(body,token='test-user')=>handler(new Request('https://test.invalid/functions/v1/planner-ai',{method:'POST',headers:{...(token?{authorization:'Bearer '+token}:{}),'content-type':'application/json'},body:JSON.stringify(body)}));
assert.equal((await invoke({action:'workspace'},'')).status,401);
owner=false;assert.equal((await invoke({action:'workspace'})).status,403);owner=true;
assert.equal((await invoke({action:'workspace'},'test-admin')).status,403);
const w=await (await invoke({action:'workspace'})).json();assert.equal(w.memory,'Synthetic memory');assert.equal(statusCalls,1);
assert.equal((await invoke({action:'memory',content:'Synthetic'})).status,200);
assert.equal((await invoke({action:'history',chat:'choose'})).status,200);
assert.equal((await invoke({action:'history',chat:'other'})).status,400);
assert.equal((await invoke({action:'conversation',chat:'choose',message:'test',model:'bad'})).status,400);
held=false;assert.equal((await invoke({action:'conversation',chat:'choose',message:'test'})).status,429);assert.equal(paid,0);
const image={name:'test.png',kind:'image',mime:'image/png',data:'AA=='};
assert.equal((await invoke({action:'conversation',chat:'choose',message:'test',attachments:[image]})).status,429);assert.equal(counts,0);
held=true;
const r=await (await invoke({action:'conversation',chat:'choose',message:'test',local_date:'2026-12-28',attachments:[image]})).json();
assert.equal(r.turn.assistant_text,'Synthetic answer');assert.equal(r.turn.proposals[0].goal_id,'');assert.equal(r.turn.proposals[0].date,'2026-12-29');assert.equal(r.turn.proposals[1].date,'');assert.equal(paid,1);assert.equal(counts,1);assert.equal(settled,1);assert.deepEqual(saved.attachments,['test.png']);assert.ok(!JSON.stringify(saved).includes('AA=='));
assert.equal((await invoke({action:'transcribe',audio:'AA=='})).status,400);
// Minimal 16 kHz PCM WAV, no personal audio.
const buf=Buffer.alloc(32044);buf.write('RIFF',0);buf.writeUInt32LE(buf.length-8,4);buf.write('WAVEfmt ',8);buf.writeUInt32LE(16,16);buf.writeUInt16LE(1,20);buf.writeUInt16LE(1,22);buf.writeUInt32LE(16000,24);buf.writeUInt32LE(32000,28);buf.writeUInt16LE(2,32);buf.writeUInt16LE(16,34);buf.write('data',36);buf.writeUInt32LE(buf.length-44,40);
held=false;assert.equal((await invoke({action:'transcribe',audio:buf.toString('base64')})).status,429);assert.equal(paid,1);
held=true;const voice=await (await invoke({action:'transcribe',audio:buf.toString('base64')})).json();assert.equal(voice.text,'Synthetic transcript');assert.equal(paid,2);assert.equal(settled,2);
assert.equal((await invoke({action:'clear',chat:'choose'})).status,200);
console.log('AI assistant mocked ownership, history, budget, attachments, transcript and proposals tests passed');
