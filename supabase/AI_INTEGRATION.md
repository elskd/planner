# Planner OpenAI server integration
Scope: backend only, no UI, auth flow, sync, revision or existing CI changes.
- Supabase function planner-ai, JWT verification enabled; it verifies the user with Auth and checks a server-owned allowlist seeded from existing planner_state owners.
- OPENAI_API_KEY stays in Supabase secrets. Text only in this stage. No planner data or personal memory is read or forwarded.
- POST {"action":"models"} returns intersection of the actual OpenAI model list and the four priced model IDs; POST {"action":"chat","model":"gpt-6.1-terra","message":"..."} sends text. Use existing session JWT in Authorization and publishable key in apikey. Origin: https://elskd.github.io.
- The admin-only dashboard test uses service_role authorization and body {"action":"smoke"}. It lists available models and asks Terra "What is 2 + 2? Reply with only the number." No personal data. A normal user can instead call chat with that same neutral prompt.
- Shared $5/month UTC budget via atomic PostgreSQL reservation and settlement in microdollars. Conservative estimates include 25% price margin, uncached standard rates, input byte bound plus overhead (text only), capped output 1200 tokens, no tools. Uncertain failures retain reservation; no automatic retries. Provider rate changes, surcharges outside configured margin, usage outside this function and actual billing are not tracked here. Keep OpenAI key's provider-side $5 limit too. No direct database access to ledger/owners for browser users. RLS without client policies is intentional.
- Pricing reference: https://developers.openai.com/api/docs/pricing (checked 2026-12-26). Update prices and verify model access before enabling future models; attachments, voice, task mutation and history are out of scope.
- Migration applied on live project: 20261226181711_planner_ai_budget. Deploy supabase/functions/planner-ai/index.ts with verify_jwt=true.
- Budget SQL assertions executed in rolled-back transaction: over-budget rejected, settlement idempotent, subsequent reservation permitted, anon cannot read ledger, authenticated cannot reserve, one authorized account.
- Security advisor: intentional RLS/no policies for the server-only tables; existing auth leaked-password-protection warning not modified.
- Live smoke test requires an authenticated dashboard invocation or signed-in user; no public test bypass.
