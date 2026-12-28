create table if not exists public.planner_telegram_links (
 user_id uuid primary key references auth.users(id) on delete cascade,
 chat_id bigint unique, pairing_hash text unique, pairing_expires timestamptz,
 settings jsonb not null default '{}'::jsonb, pending jsonb, linked_at timestamptz
);
create table if not exists public.planner_telegram_events (
 key text primary key, created_at timestamptz not null default now()
);
create table if not exists public.planner_telegram_runtime (
 id int primary key check(id=1), secret text not null, initialized boolean not null default false
);
insert into public.planner_telegram_runtime(id,secret) values(1,replace(gen_random_uuid()::text||gen_random_uuid()::text,'-','')) on conflict do nothing;
alter table public.planner_telegram_links enable row level security;
alter table public.planner_telegram_events enable row level security;
alter table public.planner_telegram_runtime enable row level security;
revoke all on public.planner_telegram_links,public.planner_telegram_events,public.planner_telegram_runtime from public,anon,authenticated;
grant select,insert,update,delete on public.planner_telegram_links,public.planner_telegram_events,public.planner_telegram_runtime to service_role;
create extension if not exists pg_cron;
create extension if not exists pg_net;
select cron.schedule('planner-telegram-minute','* * * * *',$job$select net.http_post(url:='https://eopfslthvgtlplmonqsh.supabase.co/functions/v1/planner-telegram',headers:=jsonb_build_object('Content-Type','application/json','x-planner-cron',(select secret from public.planner_telegram_runtime where id=1)),body:='{"action":"tick"}'::jsonb,timeout_milliseconds:=45000);$job$); select cron.schedule('planner-telegram-cleanup','30 3 * * *',$job$delete from public.planner_telegram_events where created_at<now()-interval '45 days';$job$);