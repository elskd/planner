-- AI conversations remain separate from planner_state and its revision protocol.
create table public.planner_ai_turns (
 id uuid primary key default gen_random_uuid(),
 user_id uuid not null references auth.users(id) on delete cascade,
 chat text not null check (chat in ('choose','mentor','strategy','planning','free')),
 created_at timestamptz not null default now(),
 user_text text not null check (octet_length(user_text)<=24000),
 assistant_text text not null check (octet_length(assistant_text)<=48000),
 model text not null,
 attachments jsonb not null default '[]'::jsonb,
 proposals jsonb not null default '[]'::jsonb
);
create index planner_ai_turns_owner_chat_idx on public.planner_ai_turns(user_id,chat,created_at desc,id desc);
alter table public.planner_ai_turns enable row level security;
revoke all on public.planner_ai_turns from public,anon,authenticated;
grant select,insert,delete on public.planner_ai_turns to service_role;
create table public.planner_ai_memory (
 user_id uuid primary key references auth.users(id) on delete cascade,
 content text not null check (octet_length(content)<=12000),
 updated_at timestamptz not null default now()
);
alter table public.planner_ai_memory enable row level security;
revoke all on public.planner_ai_memory from public,anon,authenticated;
grant select,insert,update on public.planner_ai_memory to service_role;
create function public.planner_ai_budget_status()
returns jsonb language sql stable security invoker set search_path='' as $$
 select jsonb_build_object('limit_microusd',5000000,
 'used_microusd',coalesce(sum(coalesce(charged_microusd,reserved_microusd)),0),
 'settled_microusd',coalesce(sum(charged_microusd),0),
 'month_start',date_trunc('month',timezone('UTC',now()))::date)
 from public.planner_ai_ledger
 where month_start=date_trunc('month',timezone('UTC',now()))::date
$$;
revoke all on function public.planner_ai_budget_status() from public,anon,authenticated;
grant execute on function public.planner_ai_budget_status() to service_role;
