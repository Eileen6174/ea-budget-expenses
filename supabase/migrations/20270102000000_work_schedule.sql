create table public.work_tasks (
 owner_id uuid primary key default auth.uid() references auth.users(id) on delete cascade,
 revision bigint not null check (revision > 0),
 payload text not null
);
alter table public.work_tasks enable row level security;
revoke all on public.work_tasks from public, anon, authenticated;
grant select,insert,update on public.work_tasks to authenticated;
create policy own_records on public.work_tasks for all to authenticated
 using ((select auth.uid()) = owner_id) with check ((select auth.uid()) = owner_id);

create table public.work_rules (
 owner_id uuid primary key default auth.uid() references auth.users(id) on delete cascade,
 revision bigint not null check (revision > 0),
 payload text not null
);
alter table public.work_rules enable row level security;
revoke all on public.work_rules from public, anon, authenticated;
grant select,insert,update on public.work_rules to authenticated;
create policy own_records on public.work_rules for all to authenticated
 using ((select auth.uid()) = owner_id) with check ((select auth.uid()) = owner_id);

create table public.work_pics (
 owner_id uuid primary key default auth.uid() references auth.users(id) on delete cascade,
 revision bigint not null check (revision > 0),
 payload text not null
);
alter table public.work_pics enable row level security;
revoke all on public.work_pics from public, anon, authenticated;
grant select,insert,update on public.work_pics to authenticated;
create policy own_records on public.work_pics for all to authenticated
 using ((select auth.uid()) = owner_id) with check ((select auth.uid()) = owner_id);

create table public.work_holidays (
 owner_id uuid primary key default auth.uid() references auth.users(id) on delete cascade,
 revision bigint not null check (revision > 0),
 payload text not null
);
alter table public.work_holidays enable row level security;
revoke all on public.work_holidays from public, anon, authenticated;
grant select,insert,update on public.work_holidays to authenticated;
create policy own_records on public.work_holidays for all to authenticated
 using ((select auth.uid()) = owner_id) with check ((select auth.uid()) = owner_id);

create table public.work_preferences (
 owner_id uuid primary key default auth.uid() references auth.users(id) on delete cascade,
 revision bigint not null check (revision > 0),
 payload text not null
);
alter table public.work_preferences enable row level security;
revoke all on public.work_preferences from public, anon, authenticated;
grant select,insert,update on public.work_preferences to authenticated;
create policy own_records on public.work_preferences for all to authenticated
 using ((select auth.uid()) = owner_id) with check ((select auth.uid()) = owner_id);

create table public.work_occurrences (
 owner_id uuid primary key default auth.uid() references auth.users(id) on delete cascade,
 revision bigint not null check (revision > 0),
 payload text not null
);
alter table public.work_occurrences enable row level security;
revoke all on public.work_occurrences from public, anon, authenticated;
grant select,insert,update on public.work_occurrences to authenticated;
create policy own_records on public.work_occurrences for all to authenticated
 using ((select auth.uid()) = owner_id) with check ((select auth.uid()) = owner_id);

-- Atomic snapshot across encrypted collections. Reject concurrent edits.
create function public.work_schedule(expected bigint, records jsonb)
returns jsonb language plpgsql security invoker set search_path = '' as $$
declare current_rev bigint;
begin
 if records is null then
  return jsonb_build_object(
   'revision', (select revision from public.work_tasks where owner_id=auth.uid()),
   'tasks', (select payload from public.work_tasks where owner_id=auth.uid()),
   'rules', (select payload from public.work_rules where owner_id=auth.uid()),
   'pics', (select payload from public.work_pics where owner_id=auth.uid()),
   'holidays', (select payload from public.work_holidays where owner_id=auth.uid()),
   'preferences', (select payload from public.work_preferences where owner_id=auth.uid()),
   'occurrences', (select payload from public.work_occurrences where owner_id=auth.uid()));
 end if;
 select revision into current_rev from public.work_tasks where owner_id=auth.uid() for update;
 if coalesce(current_rev,0) is distinct from expected then
  raise exception 'Schedule changed on another device. Refresh with PA.';
 end if;
 insert into public.work_tasks(revision,payload) values(expected+1,records->>'tasks')
 on conflict(owner_id) do update set revision=excluded.revision,payload=excluded.payload
 where work_tasks.revision=expected;
 if not found then raise exception 'Schedule conflict. Refresh with PA.'; end if;
 insert into public.work_rules(revision,payload) values(expected+1,records->>'rules')
 on conflict(owner_id) do update set revision=excluded.revision,payload=excluded.payload
 where work_rules.revision=expected;
 if not found then raise exception 'Schedule conflict. Refresh with PA.'; end if;
 insert into public.work_pics(revision,payload) values(expected+1,records->>'pics')
 on conflict(owner_id) do update set revision=excluded.revision,payload=excluded.payload
 where work_pics.revision=expected;
 if not found then raise exception 'Schedule conflict. Refresh with PA.'; end if;
 insert into public.work_holidays(revision,payload) values(expected+1,records->>'holidays')
 on conflict(owner_id) do update set revision=excluded.revision,payload=excluded.payload
 where work_holidays.revision=expected;
 if not found then raise exception 'Schedule conflict. Refresh with PA.'; end if;
 insert into public.work_preferences(revision,payload) values(expected+1,records->>'preferences')
 on conflict(owner_id) do update set revision=excluded.revision,payload=excluded.payload
 where work_preferences.revision=expected;
 if not found then raise exception 'Schedule conflict. Refresh with PA.'; end if;
 insert into public.work_occurrences(revision,payload) values(expected+1,records->>'occurrences')
 on conflict(owner_id) do update set revision=excluded.revision,payload=excluded.payload
 where work_occurrences.revision=expected;
 if not found then raise exception 'Schedule conflict. Refresh with PA.'; end if;
 return jsonb_build_object('revision',expected+1);
end $$;
revoke all on function public.work_schedule(bigint,jsonb) from public,anon;
grant execute on function public.work_schedule(bigint,jsonb) to authenticated;
