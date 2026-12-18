-- Connected send accounts, and a shareable group dinner.
-- Tokens stay on the server. The API never returns them to the client.

create table if not exists public.channel_connections (
  id uuid primary key,
  user_id uuid not null references public.profiles (id) on delete cascade,
  provider text not null check (provider in ('gmail', 'outlook', 'whatsapp')),
  account_label text not null,
  status text not null default 'connected' check (status in ('connected', 'revoked')),
  access_token text not null default '',
  refresh_token text not null default '',
  expires_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (user_id, provider)
);

drop trigger if exists channel_connections_updated_at on public.channel_connections;
create trigger channel_connections_updated_at
  before update on public.channel_connections
  for each row execute function public.set_updated_at();

alter table public.channel_connections enable row level security;

drop policy if exists channel_connections_own on public.channel_connections;
create policy channel_connections_own on public.channel_connections
  for all
  using (user_id = auth.uid() or public.is_admin())
  with check (user_id = auth.uid() or public.is_admin());

grant select, insert, update, delete on public.channel_connections to authenticated;
grant all on public.channel_connections to service_role;

create table if not exists public.dining_groups (
  id uuid primary key,
  host_user_id uuid not null references public.profiles (id) on delete cascade,
  title text not null,
  city text not null,
  visit_date date,
  visit_time text,
  party_size integer not null,
  occasion text not null default '',
  share_token text not null unique,
  status text not null default 'open' check (status in ('open', 'closed')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

drop trigger if exists dining_groups_updated_at on public.dining_groups;
create trigger dining_groups_updated_at
  before update on public.dining_groups
  for each row execute function public.set_updated_at();

alter table public.dining_groups enable row level security;

drop policy if exists dining_groups_host on public.dining_groups;
create policy dining_groups_host on public.dining_groups
  for all
  using (host_user_id = auth.uid() or public.is_admin())
  with check (host_user_id = auth.uid() or public.is_admin());

grant select, insert, update, delete on public.dining_groups to authenticated;
grant all on public.dining_groups to service_role;

create table if not exists public.dining_group_members (
  id uuid primary key,
  group_id uuid not null references public.dining_groups (id) on delete cascade,
  user_id uuid references public.profiles (id) on delete set null,
  display_name text not null,
  dietary text[] not null default '{}',
  budget_max integer,
  neighborhood text,
  cuisines text[] not null default '{}',
  atmospheres text[] not null default '{}',
  vote_restaurant_id uuid,
  created_at timestamptz not null default now()
);

alter table public.dining_group_members enable row level security;

drop policy if exists dining_group_members_party on public.dining_group_members;
create policy dining_group_members_party on public.dining_group_members
  for all
  using (
    user_id = auth.uid()
    or public.is_admin()
    or exists (
      select 1 from public.dining_groups g
      where g.id = group_id and g.host_user_id = auth.uid()
    )
  )
  with check (
    user_id = auth.uid()
    or public.is_admin()
    or exists (
      select 1 from public.dining_groups g
      where g.id = group_id and g.host_user_id = auth.uid()
    )
  );

grant select, insert, update, delete on public.dining_group_members to authenticated;
grant all on public.dining_group_members to service_role;
