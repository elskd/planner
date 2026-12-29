create schema if not exists planner_internal;
revoke all on schema planner_internal from public, anon, authenticated;
create table public.planner_state_history (
 id uuid primary key default gen_random_uuid(),
 user_id uuid not null references auth.users(id) on delete cascade,
 revision bigint not null,
 captured_at timestamptz not null default clock_timestamp(),
 data jsonb not null
);
create index planner_state_history_owner_date_idx on public.planner_state_history(user_id,captured_at desc,id);
alter table public.planner_state_history enable row level security;
revoke all on public.planner_state_history from public,anon,authenticated;
grant select on public.planner_state_history to authenticated;
create policy planner_history_owner_read on public.planner_state_history for select to authenticated using ((select auth.uid())=user_id);
create function planner_internal.capture_planner_state() returns trigger
 language plpgsql security definer set search_path = '' as $$
begin
 if tg_op = 'INSERT' then
  insert into public.planner_state_history(user_id,revision,data) values(new.user_id,new.revision,new.data);
 elsif tg_op = 'UPDATE' then
  if old.data is distinct from new.data then
   insert into public.planner_state_history(user_id,revision,data) values(new.user_id,new.revision,new.data);
  end if;
 elsif tg_op = 'DELETE' then
  insert into public.planner_state_history(user_id,revision,data) values(old.user_id,old.revision,old.data);
 end if;
 return null;
end
$$;
revoke all on function planner_internal.capture_planner_state() from public,anon,authenticated;
lock table public.planner_state in share row exclusive mode;
insert into public.planner_state_history(user_id,revision,data) select user_id,revision,data from public.planner_state;
create trigger planner_state_history_capture after insert or update or delete on public.planner_state for each row execute function planner_internal.capture_planner_state();
