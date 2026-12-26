import assert from 'node:assert/strict';
// Public anon key only. No account data, no paid requests.
const anon="eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImVvcGZzbHRodmd0bHBsbW9ucXNoIiwicm9sZSI6ImFub24iLCJpYXQiOjE3OTcwMjgwMzYsImV4cCI6MjExMjYwNDAzNn0.E_KdfZqo1ywQB49XCEAveNobN_Wt0TRBoAbE-sSFTdk";
for(const body of [{action:'workspace'},{action:'history',chat:'choose'},{action:'memory',content:'synthetic'},{action:'conversation',chat:'choose',message:'2+2'},{action:'transcribe',audio:'AA=='},{action:'clear',chat:'choose'}]){
 const res=await fetch('https://eopfslthvgtlplmonqsh.supabase.co/functions/v1/planner-ai',{method:'POST',headers:{authorization:'Bearer '+anon,apikey:anon,'content-type':'application/json'},body:JSON.stringify(body),signal:AbortSignal.timeout(30000)});
 console.log(body.action+' anonymous HTTP '+res.status);assert.ok([401,403].includes(res.status));
}
