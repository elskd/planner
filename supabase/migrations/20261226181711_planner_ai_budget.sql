-- Isolated AI ledger; no changes to planner_state or auth.
create table public.planner_ai_owners (user_id uuid primary key references auth.users(id) on delete cascade);
alter table public.planner_ai_owners enable row level security;
revoke all on public.planner_ai_owners from public, anon, authenticated;
grant select on public.planner_ai_owners to service_role;
insert into public.planner_ai_owners(user_id) select distinct user_id from public.planner_state;

create table public.planner_ai_ledger (
  id uuid primary key, month_start date not null, created_at timestamptz not null default now(),
  reserved_microusd bigint not null check (reserved_microusd between 1 and 5000000),
  charged_microusd bigint check (charged_microusd >= 0),
  model text not null
);
alter table public.planner_ai_ledger enable row level security;
revoke all on public.planner_ai_ledger from public, anon, authenticated;
grant select,insert,update on public.planner_ai_ledger to service_role;
create index planner_ai_ledger_month_idx on public.planner_ai_ledger(month_start);

create function public.planner_ai_reserve(p_id uuid,p_model text,p_amount bigint)
returns boolean language plpgsql security invoker set search_path = '' as $$
declare m date := date_trunc('month', timezone('UTC', now()))::date; used bigint;
begin
  if p_amount is null or p_amount < 1 or p_amount > 5000000 then return false; end if;
  perform pg_advisory_xact_lock(917305826);
  select coalesce(sum(coalesce(charged_microusd,reserved_microusd)),0) into used
  from public.planner_ai_ledger where month_start=m;
  if used+p_amount > 5000000 then return false; end if;
  insert into public.planner_ai_ledger(id,month_start,reserved_microusd,model)
  values(p_id,m,p_amount,p_model) on conflict(id) do nothing;
  return found;
end $$;
create function public.planner_ai_settle(p_id uuid,p_amount bigint)
returns boolean language plpgsql security invoker set search_path = '' as $$
begin
  if p_amount is null or p_amount<0 then return false; end if;
  perform pg_advisory_xact_lock(917305826);
  update public.planner_ai_ledger set charged_microusd=p_amount
  where id=p_id and charged_microusd is null;
  return found;
end $$;
revoke all on function public.planner_ai_reserve(uuid,text,bigint) from public, anon, authenticated;
revoke all on function public.planner_ai_settle(uuid,bigint) from public, anon, authenticated;
grant execute on function public.planner_ai_reserve(uuid,text,bigint) to service_role;
grant execute on function public.planner_ai_settle(uuid,bigint) to service_role;
