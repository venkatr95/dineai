-- Remember which concierge search a reservation attempt came from, and let a guest
-- watch one full time without holding it.

alter table public.reservation_requests
  add column if not exists search_id uuid;

create index if not exists reservation_requests_search_idx
  on public.reservation_requests (search_id);

create table if not exists public.slot_watches (
  id uuid primary key,
  user_id uuid not null references public.profiles (id) on delete cascade,
  restaurant_id uuid not null references public.restaurants (id) on delete cascade,
  restaurant_name text not null,
  visit_date date not null,
  visit_time text not null,
  party_size integer not null,
  occasion text not null default '',
  search_id uuid,
  status text not null default 'watching'
    check (status in ('watching', 'opened', 'cancelled', 'expired')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists slot_watches_user_idx
  on public.slot_watches (user_id, created_at desc);

drop trigger if exists slot_watches_updated_at on public.slot_watches;
create trigger slot_watches_updated_at
  before update on public.slot_watches
  for each row execute function public.set_updated_at();

alter table public.slot_watches enable row level security;

drop policy if exists slot_watches_own on public.slot_watches;
create policy slot_watches_own on public.slot_watches
  for all
  using (user_id = auth.uid() or public.is_admin())
  with check (user_id = auth.uid() or public.is_admin());

grant select, insert, update, delete on public.slot_watches to authenticated;
grant all on public.slot_watches to service_role;
