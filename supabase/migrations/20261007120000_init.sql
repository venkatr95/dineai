-- DineAI application schema. Auth lives in auth.users. The API uses the service role
-- and still checks the signed-in actor. These policies cover direct anon/authenticated access.

create extension if not exists pgcrypto;

create or replace function public.set_updated_at()
returns trigger
language plpgsql
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

create table public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  email text not null unique,
  full_name text not null default '',
  avatar_url text,
  city text not null default 'Munich',
  role text not null default 'user' check (role in ('user', 'partner', 'admin')),
  email_verified boolean not null default false,
  onboarding_completed boolean not null default false,
  referral_code text not null unique,
  referred_by uuid references public.profiles (id) on delete set null,
  plus_credit_months integer not null default 0,
  notification_email boolean not null default true,
  notification_push boolean not null default true,
  marketing_consent boolean not null default false,
  plan text not null default 'free' check (plan in ('free', 'plus')),
  plan_renews_at timestamptz,
  failed_login_count integer not null default 0,
  locked_until timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.user_preferences (
  user_id uuid primary key references public.profiles (id) on delete cascade,
  budget_min numeric,
  budget_max numeric,
  preferred_cuisines text[] not null default '{}',
  disliked_cuisines text[] not null default '{}',
  preferred_atmospheres text[] not null default '{}',
  dietary_requirements text[] not null default '{}',
  noise_preference text,
  distance_preference_km numeric,
  learned jsonb not null default '{}'::jsonb,
  updated_at timestamptz not null default now()
);

create table public.restaurants (
  id uuid primary key,
  slug text not null,
  external_id text,
  name text not null,
  description text not null default '',
  latitude double precision not null,
  longitude double precision not null,
  address text not null default '',
  city text not null,
  neighborhood text not null default '',
  price_level integer not null check (price_level between 1 and 4),
  typical_spend_min integer not null default 0,
  typical_spend_max integer not null default 0,
  cuisines text[] not null default '{}',
  features text[] not null default '{}',
  atmospheres text[] not null default '{}',
  dietary text[] not null default '{}',
  rating numeric not null default 0,
  review_count integer not null default 0,
  opening_hours jsonb not null,
  photos jsonb not null default '[]'::jsonb,
  menu_highlights text[] not null default '{}',
  booking_provider text not null default 'dineai' check (booking_provider in ('dineai', 'external')),
  booking_url text,
  phone text,
  website text,
  published boolean not null default true,
  data_source text not null default 'seed',
  manager_user_id uuid references public.profiles (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (city, slug)
);

create index restaurants_city_idx on public.restaurants (city);
create index restaurants_manager_idx on public.restaurants (manager_user_id);

create table public.restaurant_availability (
  restaurant_id uuid not null references public.restaurants (id) on delete cascade,
  date date not null,
  time text not null,
  party_size integer not null,
  available boolean not null,
  updated_at timestamptz not null default now(),
  primary key (restaurant_id, date, time, party_size)
);

create table public.bookings (
  id uuid primary key,
  user_id uuid not null references public.profiles (id) on delete cascade,
  restaurant_id uuid not null references public.restaurants (id),
  restaurant_name text not null,
  booking_provider text not null,
  external_booking_id text,
  party_size integer not null,
  date date not null,
  time text not null,
  reservation_at timestamptz not null,
  status text not null check (status in ('confirmed', 'cancelled', 'completed', 'handoff')),
  notes text not null default '',
  phone text not null default '',
  reminder_sent boolean not null default false,
  reference_code text not null unique,
  search_id uuid,
  created_at timestamptz not null default now()
);

create index bookings_user_idx on public.bookings (user_id, reservation_at desc);
create index bookings_restaurant_idx on public.bookings (restaurant_id, date);

create table public.user_restaurant_events (
  id uuid primary key,
  user_id uuid not null references public.profiles (id) on delete cascade,
  restaurant_id uuid not null,
  event_type text not null,
  metadata jsonb not null default '{}'::jsonb,
  search_id uuid,
  created_at timestamptz not null default now()
);

create index events_user_idx on public.user_restaurant_events (user_id, created_at desc);

create table public.searches (
  id uuid primary key,
  user_id uuid references public.profiles (id) on delete cascade,
  query text not null,
  parsed_intent jsonb not null default '{}'::jsonb,
  latitude double precision,
  longitude double precision,
  created_at timestamptz not null default now()
);

create index searches_user_idx on public.searches (user_id, created_at desc);

create table public.recommendations (
  id uuid primary key,
  search_id uuid not null references public.searches (id) on delete cascade,
  user_id uuid references public.profiles (id) on delete cascade,
  restaurant_id uuid not null,
  match_score numeric not null,
  score_breakdown jsonb not null,
  explanation text not null default '',
  reasons text[] not null default '{}',
  tradeoffs text[] not null default '{}',
  position integer not null,
  created_at timestamptz not null default now()
);

create table public.reviews (
  id uuid primary key,
  user_id uuid not null references public.profiles (id) on delete cascade,
  restaurant_id uuid not null references public.restaurants (id) on delete cascade,
  booking_id uuid references public.bookings (id) on delete set null,
  rating integer not null check (rating between 1 and 5),
  body text not null default '',
  created_at timestamptz not null default now()
);

create table public.feedback (
  id uuid primary key,
  user_id uuid references public.profiles (id) on delete set null,
  restaurant_id uuid not null,
  search_id uuid,
  useful boolean not null,
  reason text not null default '',
  created_at timestamptz not null default now()
);

create table public.subscriptions (
  user_id uuid primary key references public.profiles (id) on delete cascade,
  plan text not null,
  status text not null,
  stripe_customer_id text,
  stripe_subscription_id text,
  renews_at timestamptz,
  updated_at timestamptz not null default now()
);

create table public.referrals (
  id uuid primary key,
  referrer_id uuid not null references public.profiles (id) on delete cascade,
  referred_user_id uuid not null references public.profiles (id) on delete cascade,
  code text not null,
  created_at timestamptz not null default now()
);

create table public.notifications (
  id uuid primary key,
  user_id uuid not null references public.profiles (id) on delete cascade,
  title text not null,
  body text not null,
  href text,
  read boolean not null default false,
  created_at timestamptz not null default now()
);

create table public.push_tokens (
  id uuid primary key,
  user_id uuid not null references public.profiles (id) on delete cascade,
  token text not null unique,
  platform text not null,
  created_at timestamptz not null default now()
);

create table public.analytics_events (
  id uuid primary key,
  user_id uuid references public.profiles (id) on delete set null,
  name text not null,
  properties jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);

create table public.feature_flags (
  key text primary key,
  enabled boolean not null,
  description text not null default '',
  updated_at timestamptz not null default now()
);

create table public.audit_log (
  id uuid primary key,
  actor_id uuid,
  action text not null,
  target text not null,
  metadata jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);

create table public.ingestion_jobs (
  id uuid primary key,
  source text not null,
  status text not null,
  inserted integer not null default 0,
  updated integer not null default 0,
  message text not null default '',
  created_at timestamptz not null default now(),
  finished_at timestamptz
);

create table public.city_waitlist (
  id uuid primary key,
  email text not null,
  city text not null,
  created_at timestamptz not null default now(),
  unique (email, city)
);

create table public.consents (
  id uuid primary key,
  user_id uuid references public.profiles (id) on delete set null,
  kind text not null,
  granted boolean not null,
  created_at timestamptz not null default now()
);

create table public.app_tokens (
  id uuid primary key,
  user_id uuid not null references public.profiles (id) on delete cascade,
  kind text not null,
  token text not null unique,
  expires_at timestamptz not null,
  created_at timestamptz not null default now()
);

create table public.app_settings (
  id text primary key,
  weights jsonb not null
);

insert into public.feature_flags (key, enabled, description) values
  ('premium_limits', false, 'Limit free accounts to 15 concierge searches a month. Plus is unlimited.'),
  ('voice_search', true, 'Microphone on the concierge composer.'),
  ('travel_planner', true, 'Multi-night dining planner.'),
  ('referrals', true, 'Referral codes and Plus credit.'),
  ('llm_intent', true, 'Parse natural language with SpaceXAI when XAI_API_KEY is set. Heuristics always run.'),
  ('llm_explanations', true, 'Polish explanations with SpaceXAI. Facts stay grounded in the ranking breakdown.')
on conflict (key) do nothing;

insert into public.app_settings (id, weights) values (
  'ranking',
  '{"intent":0.25,"personal":0.2,"cuisine":0.15,"price":0.1,"atmosphere":0.1,"distance":0.1,"availability":0.1}'::jsonb
) on conflict (id) do nothing;

create or replace function public.is_admin()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1 from public.profiles where id = auth.uid() and role = 'admin'
  );
$$;

create or replace function public.protect_profile()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if auth.role() = 'service_role' or public.is_admin() then
    return new;
  end if;
  if new.role is distinct from old.role
     or new.plan is distinct from old.plan
     or new.plus_credit_months is distinct from old.plus_credit_months
     or new.email is distinct from old.email then
    raise exception 'profile privilege change denied';
  end if;
  return new;
end;
$$;

create trigger profiles_protect
  before update on public.profiles
  for each row execute function public.protect_profile();

create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  insert into public.profiles (id, email, full_name, referral_code, email_verified)
  values (
    new.id,
    coalesce(new.email, ''),
    coalesce(new.raw_user_meta_data->>'full_name', split_part(coalesce(new.email, 'guest'), '@', 1)),
    upper(substr(replace(gen_random_uuid()::text, '-', ''), 1, 8)),
    new.email_confirmed_at is not null
  )
  on conflict (id) do nothing;
  return new;
end;
$$;

create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

alter table public.profiles enable row level security;
alter table public.user_preferences enable row level security;
alter table public.restaurants enable row level security;
alter table public.restaurant_availability enable row level security;
alter table public.bookings enable row level security;
alter table public.user_restaurant_events enable row level security;
alter table public.searches enable row level security;
alter table public.recommendations enable row level security;
alter table public.reviews enable row level security;
alter table public.feedback enable row level security;
alter table public.subscriptions enable row level security;
alter table public.referrals enable row level security;
alter table public.notifications enable row level security;
alter table public.push_tokens enable row level security;
alter table public.analytics_events enable row level security;
alter table public.feature_flags enable row level security;
alter table public.audit_log enable row level security;
alter table public.ingestion_jobs enable row level security;
alter table public.city_waitlist enable row level security;
alter table public.consents enable row level security;
alter table public.app_tokens enable row level security;
alter table public.app_settings enable row level security;

create policy profiles_select on public.profiles for select using (id = auth.uid() or public.is_admin());
create policy profiles_update on public.profiles for update using (id = auth.uid() or public.is_admin());

create policy preferences_all on public.user_preferences for all
  using (user_id = auth.uid() or public.is_admin())
  with check (user_id = auth.uid() or public.is_admin());

create policy restaurants_read on public.restaurants for select
  using (published or manager_user_id = auth.uid() or public.is_admin());
create policy restaurants_write on public.restaurants for update
  using (manager_user_id = auth.uid() or public.is_admin())
  with check (manager_user_id = auth.uid() or public.is_admin());
create policy restaurants_insert on public.restaurants for insert with check (public.is_admin());

create policy availability_read on public.restaurant_availability for select using (true);

create policy bookings_read on public.bookings for select
  using (
    user_id = auth.uid()
    or public.is_admin()
    or exists (select 1 from public.restaurants r where r.id = restaurant_id and r.manager_user_id = auth.uid())
  );
create policy bookings_insert on public.bookings for insert with check (user_id = auth.uid());
create policy bookings_update on public.bookings for update using (user_id = auth.uid() or public.is_admin());

create policy events_own on public.user_restaurant_events for all
  using (user_id = auth.uid() or public.is_admin())
  with check (user_id = auth.uid() or public.is_admin());

create policy searches_own on public.searches for all
  using (user_id = auth.uid() or public.is_admin())
  with check (user_id = auth.uid() or user_id is null or public.is_admin());

create policy recommendations_own on public.recommendations for select
  using (user_id = auth.uid() or user_id is null or public.is_admin());

create policy reviews_read on public.reviews for select using (true);
create policy reviews_insert on public.reviews for insert with check (user_id = auth.uid());

create policy feedback_insert on public.feedback for insert with check (user_id = auth.uid() or user_id is null);
create policy feedback_admin on public.feedback for select using (public.is_admin());

create policy subscriptions_read on public.subscriptions for select using (user_id = auth.uid() or public.is_admin());

create policy referrals_read on public.referrals for select using (referrer_id = auth.uid() or public.is_admin());

create policy notifications_own on public.notifications for select using (user_id = auth.uid() or public.is_admin());
create policy notifications_update on public.notifications for update using (user_id = auth.uid());

create policy push_own on public.push_tokens for all
  using (user_id = auth.uid() or public.is_admin())
  with check (user_id = auth.uid());

create policy analytics_insert on public.analytics_events for insert with check (user_id = auth.uid() or user_id is null);
create policy analytics_admin on public.analytics_events for select using (public.is_admin());

create policy flags_read on public.feature_flags for select using (true);
create policy flags_admin on public.feature_flags for update using (public.is_admin());

create policy audit_admin on public.audit_log for select using (public.is_admin());
create policy jobs_admin on public.ingestion_jobs for select using (public.is_admin());
create policy settings_admin on public.app_settings for select using (public.is_admin());

create policy waitlist_insert on public.city_waitlist for insert with check (true);
create policy waitlist_admin on public.city_waitlist for select using (public.is_admin());

create policy consents_insert on public.consents for insert with check (user_id = auth.uid() or user_id is null);
create policy consents_admin on public.consents for select using (public.is_admin() or user_id = auth.uid());

grant usage on schema public to anon, authenticated, service_role;
grant all on all tables in schema public to service_role;
grant select on public.restaurants, public.restaurant_availability, public.reviews, public.feature_flags to anon, authenticated;
grant select, update on public.profiles to authenticated;
grant select, insert, update, delete on public.user_preferences to authenticated;
grant select, insert, update on public.bookings to authenticated;
grant select, insert, update, delete on public.user_restaurant_events to authenticated;
grant select, insert on public.searches to authenticated;
grant select on public.recommendations to authenticated;
grant insert on public.reviews to authenticated;
grant insert on public.feedback to anon, authenticated;
grant select on public.subscriptions, public.referrals to authenticated;
grant select, update on public.notifications to authenticated;
grant select, insert, update, delete on public.push_tokens to authenticated;
grant insert on public.analytics_events to anon, authenticated;
grant insert on public.city_waitlist to anon, authenticated;
grant insert, select on public.consents to anon, authenticated;
