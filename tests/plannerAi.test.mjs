import assert from 'node:assert/strict';
let handler; let allowed=true; let reserved=true; let upstreamCalls=0; let settles=0;
globalThis.Deno={env:{get:n=>({SUPABASE_URL:'https://test.invalid',SUPABASE_ANON_KEY:'test-public',SUPABASE_SERVICE_ROLE_KEY:'test-admin',OPENAI_API_KEY:'test-ai'})[n]},serve:h=>{handler=h}};
const response=(body,status=200)=>new Response(JSON.stringify(body),{status,headers:{'Content-Type':'application/json'}});
globalThis.fetch=async (url,options)=>{
 if(url.endsWith('/auth/v1/user')) return response({id:'owner'});
 if(url.includes('/planner_ai_owners?')) return response(allowed?[{user_id:'owner'}]:[]);
 if(url.endsWith('/planner_ai_reserve')) return response(reserved);
 if(url.endsWith('/planner_ai_settle')) {settles++;return response(true);}
 if(url.endsWith('/v1/models')) return response({data:[{id:'gpt-6.1-terra'},{id:'unsupported'}]});
 if(url.endsWith('/v1/responses')) {
  upstreamCalls++; const p=JSON.parse(options.body);
  assert.equal(p.store,false);assert.equal(p.service_tier,'default');assert.equal(p.model,'gpt-6.1-terra');
  return response({model:p.model,status:'completed',output:[{content:[{type:'output_text',text:'4'}]}],usage:{input_tokens:25,output_tokens:1}});
 }
 throw Error('unexpected network');
};
await import('../supabase/functions/planner-ai/index.ts');
const invoke=(body,token='test-user')=>handler(new Request('https://test.invalid/functions/v1/planner-ai',{method:'POST',headers:{...(token?{authorization:'Bearer '+token}:{}),'content-type':'application/json'},body:JSON.stringify(body)}));
assert.equal((await invoke({action:'chat',message:'test'},'')).status,401);
allowed=false;assert.equal((await invoke({action:'chat',message:'test'})).status,403);allowed=true;
assert.equal((await invoke({action:'chat',model:'unknown',message:'test'})).status,400);
assert.equal((await invoke({action:'smoke'})).status,403);
assert.equal((await invoke({action:'chat',message:'test'},'test-admin')).status,403);
reserved=false;assert.equal((await invoke({action:'chat',message:'test'})).status,429);assert.equal(upstreamCalls,0);reserved=true;
const models=await (await invoke({action:'models'})).json();assert.deepEqual(models.models,['gpt-6.1-terra']);
const smoke=await (await invoke({action:'smoke'},'test-admin')).json();assert.equal(smoke.text,'4');assert.deepEqual(smoke.models,['gpt-6.1-terra']);assert.equal(settles,1);
console.log('planner-ai mocked auth, budget and response tests passed');
