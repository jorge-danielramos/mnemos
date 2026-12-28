create table public.maps (
  owner uuid primary key references auth.users(id) on delete cascade,
  nodes jsonb not null check (jsonb_typeof(nodes) = 'array')
);
alter table public.maps enable row level security;
revoke all on public.maps from anon, authenticated;
grant select, insert, update on public.maps to authenticated;
create policy own_map on public.maps for all to authenticated
using ((select auth.uid()) = owner) with check ((select auth.uid()) = owner);
