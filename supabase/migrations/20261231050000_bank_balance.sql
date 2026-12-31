create table public.bank_settings (
 owner_id uuid primary key default auth.uid() references auth.users(id) on delete cascade,
 revision bigint not null check (revision > 0),
 payload text not null
);
alter table public.bank_settings enable row level security;
revoke all on public.bank_settings from public, anon, authenticated;
grant select,insert,update on public.bank_settings to authenticated;
create policy own_records on public.bank_settings for all to authenticated
 using ((select auth.uid()) = owner_id) with check ((select auth.uid()) = owner_id);

create table public.bank_reports (
 owner_id uuid primary key default auth.uid() references auth.users(id) on delete cascade,
 revision bigint not null check (revision > 0),
 payload text not null
);
alter table public.bank_reports enable row level security;
revoke all on public.bank_reports from public, anon, authenticated;
grant select,insert,update on public.bank_reports to authenticated;
create policy own_records on public.bank_reports for all to authenticated
 using ((select auth.uid()) = owner_id) with check ((select auth.uid()) = owner_id);
