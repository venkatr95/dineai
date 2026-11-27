-- NeoTaste membership deals, redemption, loyalty, staff, collections, gifts, disputes.
-- Confirmed bookings keep the terms snapshot from the moment they were confirmed.
-- A single-use booking can have at most one successful redemption.

alter table public.bookings
  add column if not exists booking_type text not null default 'table',
  add column if not exists deal_id uuid,
  add column if not exists deal_version integer,
  add column if not exists terms_snapshot text,
  add column if not exists idempotency_key text;

create unique index if not exists bookings_idempotency_key_idx
  on public.bookings (idempotency_key)
  where idempotency_key is not null;

alter table public.bookings drop constraint if exists bookings_booking_type_check;
alter table public.bookings
  add constraint bookings_booking_type_check check (booking_type in ('table', 'deal'));

alter table public.reservation_requests drop constraint if exists reservation_requests_status_check;
alter table public.reservation_requests
  add constraint reservation_requests_status_check check (
    status in (
      'draft',
      'awaiting_user_approval',
      'ready_to_send',
      'opened_in_channel',
      'awaiting_confirmation',
      'awaiting_restaurant_response',
      'sent',
      'confirmed',
      'declined',
      'expired',
      'cancelled',
      'failed'
    )
  );

create table if not exists public.deals (
  id uuid primary key,
  restaurant_id uuid not null references public.restaurants (id) on delete cascade,
  title text not null,
  summary text not null,
  deal_type text not null check (deal_type in ('percent_off', 'fixed_off', 'set_menu', 'complimentary')),
  value_amount integer not null default 0,
  currency text not null default 'EUR',
  min_spend integer,
  party_size_min integer not null default 1,
  party_size_max integer not null default 20,
  member_required boolean not null default true,
  weekdays jsonb not null default '[]'::jsonb,
  time_start text,
  time_end text,
  booking_required boolean not null default true,
  redemption_cap integer,
  status text not null default 'draft' check (status in ('draft', 'scheduled', 'active', 'paused', 'expired', 'suspended')),
  version integer not null default 1,
  terms text not null,
  starts_at timestamptz,
  ends_at timestamptz,
  created_by uuid references public.profiles (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.deal_versions (
  id uuid primary key,
  deal_id uuid not null references public.deals (id) on delete cascade,
  version integer not null,
  terms text not null,
  snapshot jsonb not null,
  created_at timestamptz not null default now()
);

create table if not exists public.redemptions (
  id uuid primary key,
  booking_id uuid not null references public.bookings (id) on delete cascade,
  deal_id uuid not null references public.deals (id),
  deal_version integer not null,
  user_id uuid not null references public.profiles (id) on delete cascade,
  restaurant_id uuid not null references public.restaurants (id),
  actor_id uuid not null,
  status text not null check (status in ('succeeded', 'rejected')),
  reason text not null default '',
  idempotency_key text not null unique,
  created_at timestamptz not null default now()
);

create unique index if not exists redemptions_one_success_idx
  on public.redemptions (booking_id)
  where status = 'succeeded';

create table if not exists public.loyalty_transactions (
  id uuid primary key,
  user_id uuid not null references public.profiles (id) on delete cascade,
  source text not null check (source in ('redemption', 'reversal', 'adjustment')),
  rule text not null,
  points integer not null,
  booking_id uuid,
  redemption_id uuid,
  reversal_of uuid,
  note text not null default '',
  actor_id uuid,
  created_at timestamptz not null default now()
);

create table if not exists public.partner_staff (
  id uuid primary key,
  user_id uuid not null references public.profiles (id) on delete cascade,
  restaurant_id uuid not null references public.restaurants (id) on delete cascade,
  role text not null check (role in ('manager', 'staff')),
  active boolean not null default true,
  created_at timestamptz not null default now(),
  unique (user_id, restaurant_id)
);

create table if not exists public.collections (
  id uuid primary key,
  owner_id uuid not null references public.profiles (id) on delete cascade,
  title text not null,
  visibility text not null check (visibility in ('private', 'public')),
  restaurant_ids jsonb not null default '[]'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.gift_memberships (
  id uuid primary key,
  purchaser_id uuid not null references public.profiles (id) on delete cascade,
  code text not null unique,
  months integer not null check (months in (1, 3, 12)),
  status text not null check (status in ('pending_payment', 'available', 'redeemed', 'revoked')),
  redeemed_by uuid references public.profiles (id) on delete set null,
  created_at timestamptz not null default now(),
  redeemed_at timestamptz
);

create table if not exists public.disputes (
  id uuid primary key,
  user_id uuid references public.profiles (id) on delete set null,
  booking_id uuid,
  redemption_id uuid,
  kind text not null check (kind in ('booking', 'redemption', 'payment', 'membership')),
  reason text not null,
  status text not null check (status in ('open', 'resolved', 'rejected')),
  resolution text not null default '',
  actor_id uuid,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

alter table public.deals enable row level security;
alter table public.deal_versions enable row level security;
alter table public.redemptions enable row level security;
alter table public.loyalty_transactions enable row level security;
alter table public.partner_staff enable row level security;
alter table public.collections enable row level security;
alter table public.gift_memberships enable row level security;
alter table public.disputes enable row level security;

drop policy if exists deals_public_read on public.deals;
drop policy if exists loyalty_own on public.loyalty_transactions;
drop policy if exists redemptions_own on public.redemptions;
drop policy if exists collections_read on public.collections;
drop policy if exists collections_write on public.collections;
drop policy if exists gifts_own on public.gift_memberships;
drop policy if exists disputes_own on public.disputes;
drop policy if exists staff_own on public.partner_staff;

create policy deals_public_read on public.deals for select using (status = 'active');
create policy loyalty_own on public.loyalty_transactions for select using (auth.uid() = user_id);
create policy redemptions_own on public.redemptions for select using (auth.uid() = user_id);
create policy collections_read on public.collections for select using (visibility = 'public' or auth.uid() = owner_id);
create policy collections_write on public.collections for all using (auth.uid() = owner_id) with check (auth.uid() = owner_id);
create policy gifts_own on public.gift_memberships for select using (auth.uid() = purchaser_id or auth.uid() = redeemed_by);
create policy disputes_own on public.disputes for select using (auth.uid() = user_id);
create policy staff_own on public.partner_staff for select using (auth.uid() = user_id);

grant select on public.deals to anon, authenticated;
grant select on public.loyalty_transactions, public.redemptions, public.collections, public.gift_memberships, public.disputes, public.partner_staff to authenticated;
grant all on public.deals, public.deal_versions, public.redemptions, public.loyalty_transactions, public.partner_staff, public.collections, public.gift_memberships, public.disputes to service_role;
