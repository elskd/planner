// Supabase Edge Function; only this server reads OPENAI_API_KEY.
const RATES: Record<string, readonly [number, number]> = {
  "gpt-6-luna": [0.1, 0.5],
  "gpt-6.1-terra": [1, 5],
  "gpt-6.2-sol": [2, 10],
  "gpt-6.3-astra": [8, 40],
};
const DEFAULT = "gpt-6.1-terra";
const MAX_OUTPUT = 1200;
const MAX_INPUT_BYTES = 24000;
const MONTHLY_LIMIT = 5000000;
const origin = "https://elskd.github.io";
const env = (name: string) => Deno.env.get(name) || "";
const json = (data: unknown, status = 200) => new Response(JSON.stringify(data), {
  status, headers: {"Content-Type":"application/json","Cache-Control":"no-store",
    "Access-Control-Allow-Origin":origin,"Access-Control-Allow-Headers":"authorization, apikey, content-type, x-client-info",
    "Access-Control-Allow-Methods":"POST, OPTIONS","Vary":"Origin"}
});
const bytes = (s: string) => new TextEncoder().encode(s).length;
const cost = (model: string, input: number, output: number) =>
  Math.ceil((input * RATES[model][0] + output * RATES[model][1]) * 1.25);
async function parseBody(req: Request) {
  const reader = req.body?.getReader();
  if (!reader) throw new Error("body");
  const chunks: Uint8Array[] = []; let size = 0;
  while (true) {
    const {done, value} = await reader.read();
    if (done) break;
    size += value.byteLength;
    if (size > 32000) { await reader.cancel(); throw new Error("size"); }
    chunks.push(value);
  }
  const combined = new Uint8Array(size); let off = 0;
  for (const chunk of chunks) {combined.set(chunk,off);off+=chunk.byteLength;}
  return JSON.parse(new TextDecoder("utf-8",{fatal:true}).decode(combined));
}
async function upstream(url: string, headers: Record<string,string>, body?: unknown, timeout = 12000) {
  const res = await fetch(url,{method:body===undefined?"GET":"POST",headers,
    body:body===undefined?undefined:JSON.stringify(body),signal:AbortSignal.timeout(timeout)});
  if (!res.ok) return {ok:false,status:res.status,data:null};
  return {ok:true,status:res.status,data:await res.json()};
}
Deno.serve(async (req: Request) => {
  if(req.method==="OPTIONS") return new Response(null,{status:204,headers:json({}).headers});
  if(req.method!=="POST") return json({error:"method_not_allowed"},405);
  if(req.headers.get("origin") && req.headers.get("origin")!==origin) return json({error:"origin_not_allowed"},403);
  const base=env("SUPABASE_URL"), anon=env("SUPABASE_ANON_KEY"), service=env("SUPABASE_SERVICE_ROLE_KEY"), key=env("OPENAI_API_KEY");
  if(!base||!anon||!service||!key) return json({error:"server_not_configured"},503);
  const bearer=req.headers.get("authorization")||"";
  if(!bearer.startsWith("Bearer ")) return json({error:"unauthorized"},401);
  const admin=bearer==="Bearer "+service;
  const dbHeaders={apikey:service,Authorization:"Bearer "+service,"Content-Type":"application/json"};
  const aiHeaders={Authorization:"Bearer "+key,"Content-Type":"application/json"};
  try {
    if(!admin){
      const auth=await upstream(base+"/auth/v1/user",{apikey:anon,Authorization:bearer});
      if(!auth.ok||!auth.data?.id||auth.data.is_anonymous) return json({error:"unauthorized"},401);
      const owner=await upstream(base+"/rest/v1/planner_ai_owners?select=user_id&user_id=eq."+encodeURIComponent(auth.data.id),dbHeaders);
      if(!owner.ok||!Array.isArray(owner.data)||owner.data.length!==1) return json({error:"forbidden"},403);
    }
    let body;
    try{body=await parseBody(req);}catch{return json({error:"invalid_body"},400);}
    if(!body||typeof body!=="object"||Array.isArray(body)) return json({error:"invalid_body"},400);
    const action=body.action;
    if(admin&&action!=="smoke") return json({error:"forbidden"},403);
    if(!admin&&action==="smoke") return json({error:"forbidden"},403);
    if(!["models","chat","smoke"].includes(action)) return json({error:"invalid_action"},400);
    if(action==="models"||action==="smoke"){
      const models=await upstream("https://api.openai.com/v1/models",aiHeaders);
      if(!models.ok) return json({error:"openai_models_failed",upstream_status:models.status},502);
      const ids=(Array.isArray(models.data?.data)?models.data.data:[]).map((m:{id:string})=>m.id);
      const available=Object.keys(RATES).filter(id=>ids.includes(id));
      if(action==="models") return json({models:available,default_model:available.includes(DEFAULT)?DEFAULT:null});
      if(!available.includes(DEFAULT)) return json({error:"terra_unavailable",models:available},409);
      body={action:"chat",model:DEFAULT,message:"What is 2 + 2? Reply with only the number.",max_output_tokens:128,smoke_models:available};
    }
    const model=body.model??DEFAULT;
    if(typeof model!=="string"||!Object.hasOwn(RATES,model)) return json({error:"unsupported_model"},400);
    if(typeof body.message!=="string"||!body.message.trim()||bytes(body.message)>MAX_INPUT_BYTES) return json({error:"invalid_message"},400);
    const maxOut=body.max_output_tokens??MAX_OUTPUT;
    if(!Number.isInteger(maxOut)||maxOut<128||maxOut>MAX_OUTPUT) return json({error:"invalid_output_limit"},400);
    const instructions="You are It Girl Planner's assistant. Answer clearly and accurately. Respect user autonomy and privacy.";
    const input=body.message;
    // Conservative text-only reservation: one token per UTF-8 byte plus generous envelope.
    // 25% price buffer; standard tier only; no tools, attachments or external context.
    const inputBound=bytes(input)+bytes(instructions)+4096;
    const reserve=cost(model,inputBound,maxOut);
    const now=new Date(), next=Date.UTC(now.getUTCFullYear(),now.getUTCMonth()+1,1);
    if(next-now.getTime()<120000) return json({error:"month_rollover_retry"},503);
    const id=crypto.randomUUID();
    const rpc=async(name:string,args:unknown)=>upstream(base+"/rest/v1/rpc/"+name,dbHeaders,args);
    const held=await rpc("planner_ai_reserve",{p_id:id,p_model:model,p_amount:reserve});
    if(!held.ok) return json({error:"budget_unavailable"},503);
    if(held.data!==true) return json({error:"monthly_budget_exceeded",monthly_limit_usd:MONTHLY_LIMIT/1e6},429);
    // Keep reservation for any ambiguous network/provider failure; no automatic retry.
    const result=await upstream("https://api.openai.com/v1/responses",aiHeaders,{
      model,instructions,input,max_output_tokens:maxOut,store:false,service_tier:"default",
      reasoning:{effort:"low"}
    },45000);
    if(!result.ok) return json({error:"openai_response_failed",upstream_status:result.status},502);
    const data=result.data, usage=data?.usage;
    if(!Number.isSafeInteger(usage?.input_tokens)||usage.input_tokens<0||
       !Number.isSafeInteger(usage?.output_tokens)||usage.output_tokens<0)
      return json({error:"usage_unavailable"},502);
    const charged=cost(model,usage.input_tokens,usage.output_tokens);
    const settled=await rpc("planner_ai_settle",{p_id:id,p_amount:charged});
    if(!settled.ok||settled.data!==true) return json({error:"budget_settlement_failed"},503);
    const text=(Array.isArray(data.output)?data.output:[]).flatMap((item:{content?:{type:string;text?:string}[]})=>
      Array.isArray(item.content)?item.content.filter(c=>c.type==="output_text").map(c=>c.text??""):[]).join("\n");
    return json({model:data.model??model,text,status:data.status,estimated_cost_usd:charged/1e6,
      ...(admin?{models:body.smoke_models}:{}),usage:{input_tokens:usage.input_tokens,output_tokens:usage.output_tokens}});
  }catch{return json({error:"request_failed"},502);}
});
