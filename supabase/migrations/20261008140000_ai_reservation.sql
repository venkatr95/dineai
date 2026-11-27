-- AI Reservation Assistant schema additions
-- Adds restaurant contact info, user contact preferences, and reservation request tracking.

-- ─── 1. Restaurant contact details ────────────────────────────────────────────

create table public.restaurant_contacts (
  restaurant_id       uuid primary key references public.restaurants (id) on delete cascade,
  phone               text,
  whatsapp_number     text,
  email               text,
  website             text,
  contact_source      text not null default 'manual',
  -- per-channel availability flags
  booking_available   boolean not null default false,
  whatsapp_available  boolean not null default false,
  email_available     boolean not null default false,
  phone_available     boolean not null default false,
  verified_at         timestamptz,
  created_at          timestamptz not null default now(),
  updated_at          timestamptz not null default now()
);

create trigger restaurant_contacts_updated_at
  before update on public.restaurant_contacts
  for each row execute function public.set_updated_at();

alter table public.restaurant_contacts enable row level security;

-- Anyone can read; only admins and restaurant managers may write.
create policy restaurant_contacts_read on public.restaurant_contacts
  for select using (true);

create policy restaurant_contacts_write on public.restaurant_contacts
  for all
  using (
    public.is_admin()
    or exists (
      select 1 from public.restaurants r
      where r.id = restaurant_id and r.manager_user_id = auth.uid()
    )
  )
  with check (
    public.is_admin()
    or exists (
      select 1 from public.restaurants r
      where r.id = restaurant_id and r.manager_user_id = auth.uid()
    )
  );

grant select on public.restaurant_contacts to anon, authenticated;
grant all    on public.restaurant_contacts to service_role;

-- ─── 2. User contact preferences ──────────────────────────────────────────────
-- Stores the user's personal reservation identity.
-- reservation_email MUST be the user's own email — never admin@dineai.com.

create table public.user_contact_preferences (
  user_id                  uuid primary key references public.profiles (id) on delete cascade,
  reservation_name         text not null default '',
  reservation_email        text not null default '',
  reservation_phone        text not null default '',
  default_party_size       integer not null default 2,
  default_special_requests text not null default '',
  updated_at               timestamptz not null default now()
);

create trigger user_contact_prefs_updated_at
  before update on public.user_contact_preferences
  for each row execute function public.set_updated_at();

alter table public.user_contact_preferences enable row level security;

create policy contact_prefs_own on public.user_contact_preferences
  for all
  using  (user_id = auth.uid() or public.is_admin())
  with check (user_id = auth.uid() or public.is_admin());

grant select, insert, update, delete on public.user_contact_preferences to authenticated;
grant all on public.user_contact_preferences to service_role;

-- ─── 3. Reservation requests (the inbox) ──────────────────────────────────────

create table public.reservation_requests (
  id               uuid primary key,
  user_id          uuid not null references public.profiles   (id) on delete cascade,
  restaurant_id    uuid not null references public.restaurants (id),
  restaurant_name  text not null,

  channel text not null
    check (channel in ('direct_booking', 'whatsapp', 'email', 'phone')),

  recipient        text not null default '',
  message          text not null default '',
  subject          text not null default '',

  requested_date   date,
  requested_time   text,
  party_size       integer,
  special_requests text not null default '',

  status text not null default 'draft'
    check (status in ('draft', 'awaiting_confirmation', 'sent', 'confirmed', 'declined', 'expired', 'cancelled')),

  external_reference text,

  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create trigger reservation_requests_updated_at
  before update on public.reservation_requests
  for each row execute function public.set_updated_at();

create index reservation_requests_user_idx       on public.reservation_requests (user_id, created_at desc);
create index reservation_requests_restaurant_idx on public.reservation_requests (restaurant_id);

alter table public.reservation_requests enable row level security;

create policy reservation_requests_own on public.reservation_requests
  for all
  using (
    user_id = auth.uid()
    or public.is_admin()
    or exists (
      select 1 from public.restaurants r
      where r.id = restaurant_id and r.manager_user_id = auth.uid()
    )
  )
  with check (user_id = auth.uid() or public.is_admin());

grant select, insert, update on public.reservation_requests to authenticated;
grant all on public.reservation_requests to service_role;

-- ─── 4. Feature flags for new features ────────────────────────────────────────

insert into public.feature_flags (key, enabled, description) values
  ('ai_reservation_assistant', true,  'AI-drafted WhatsApp / email reservation messages.'),
  ('whatsapp_reservation',     false, 'WhatsApp Business API reservation channel (requires provider setup).'),
  ('email_reservation',        true,  'mailto: / connected-email reservation channel.')
on conflict (key) do nothing;
