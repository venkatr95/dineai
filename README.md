# DineAI

DineAI is a dining concierge. A guest describes the night they want. The product turns that into a short, personal list — labeled **AI Match**, never a public quality score — and books a table that is actually open.

Munich is the launch city. Berlin, Vienna, Zurich, and Amsterdam are waitlist-only.

## What runs locally with no secrets

`DATA_MODE=auto` uses Supabase only when the URL, anon key, and service role are all set. Otherwise the web app uses a file store at `apps/web/.data/db.json` (gitignored).

```bash
npm install
npm run dev
```

Open http://localhost:3000. Sign up in the browser. The demo admin on the login screen exists only when the store is in demo mode and the server is not in production:

- `admin@dineai.app`
- `DineAI-Admin-2026`

That account can open `/admin` and `/partner`. It does not work once Supabase is connected. Create an admin there by promoting a real profile (see Supabase below). Ranking does not call a model unless `OPENAI_API_KEY` is set. Emails are logged on the server unless Resend is configured, and the verification link is returned to the signup screen in that case.

Production refuses the demo store unless `ALLOW_DEMO_MODE=true`, and then it also requires `SESSION_SECRET` of at least 32 characters.

## Layout

- `apps/web` — Next.js web app and the HTTP API
- `apps/mobile` — Expo SDK 57 app (iOS and Android) talking to the same API
- `packages/ai` — heuristic intent, deterministic ranking, optional SpaceXAI polish
- `packages/catalog` — fictional Munich houses used by tests and by the demo store when the food-directory database is unset
- `food-dir` — city tables in a separate Supabase project, plus the `food_places_all` view the web app reads
- `packages/config`, `packages/types`, `packages/utils`, `packages/ui` — shared tokens and logic
- `supabase/migrations` — Postgres schema, RLS, and the profile trigger

## Web

```bash
npm run dev          # Next.js
npm run build        # production build
npm run typecheck
npm test
```

Copy `.env.example` to `apps/web/.env.local`. Next.js reads env from `apps/web`, not the repo root.

Vercel project root: `apps/web`. Set the same variables there. Crons in `apps/web/vercel.json` call `/api/cron/reminders` hourly and `/api/cron/sync-availability` nightly. Set `CRON_SECRET`. Vercel sends it as `Authorization: Bearer <CRON_SECRET>`.

Do not put `SUPABASE_SERVICE_ROLE_KEY`, `FOOD_DIRECTORY_SERVICE_ROLE_KEY`, `OPENAI_API_KEY`, `STRIPE_SECRET_KEY`, or `BOOKING_PROVIDER_SECRET` in `NEXT_PUBLIC_` or `EXPO_PUBLIC_` variables.

## Supabase

1. Create a project and apply every file in `supabase/migrations` with `supabase db push`. That includes the initial schema, reservation requests, an app-database `food_places` table, and dining offers (`20261011120000_neotaste_commerce.sql`). Booking idempotency lives in that commerce migration. Guest restaurant lists do not read that app-database table. They read the food-directory project described below.
2. In Authentication, set the site URL to your `APP_URL` and add `https://<your-domain>/auth/callback` as a redirect. Enable email confirmations. Enable Google only if you want that provider.
3. Put the project URL, anon key, and service role in `apps/web/.env.local`. Set `DATA_MODE=supabase`.
4. Create your own admin user by signing up, then in SQL:

```sql
update public.profiles
set role = 'admin', email_verified = true, onboarding_completed = true
where email = 'you@your-domain';
```

5. Seed the app database if you want the fallback houses there: `npm run seed`.

Restaurant lists read the food-directory database when `FOOD_DIRECTORY_SUPABASE_URL` and `FOOD_DIRECTORY_SERVICE_ROLE_KEY` are set in `apps/web/.env.local`. Apply `food-dir/supabase_schema.sql` on that project. From `food-dir`, push one city with `py -3 upload_city_csv.py --city Munich --input places.csv`. The city argument is the table name (`munich`). An existing table is left in place and matching rows are updated. To load every locality in `food_places_germany.csv` into `food_places_<slug>` tables, run `py -3 upload_cities.py --input ..\food_places_germany.csv`. The guest list still defaults to Munich. Another city is shown when the request names it. A city already registered on `food_places_<slug>` stays on that table when the one-city script runs. Demo sign-in is unchanged. Restart the web server after setting the variables. See `food-dir/docs/SUPABASE.md`.

The service role is used only on the server. Row Level Security still applies to the anon and authenticated keys. `is_admin()` is `security definer`. Guests cannot change their own role, plan, or referral credit.

Password reset and magic links in Supabase mode go through Supabase Auth and return to `/auth/callback`. The demo store uses its own emailed tokens.

Backups: enable point-in-time recovery on the Supabase plan you pay for. For a manual copy, `pg_dump` the database from the Supabase connection string and store it outside the repo. Do not commit dumps.

## Email

Resend: create an API key, verify the sending domain, and set `RESEND_API_KEY` and `EMAIL_FROM`. Without a key, messages are printed in the server log and, outside production, the link is shown in the product so you can finish signup.

## Language model

Set `OPENAI_API_KEY` on the server. Intent parsing and explanation polish call `gpt-4o-mini`. The ranker stays deterministic. Scores never come from the model, and the product labels them **AI Match**. Explanations that invent awards, availability, or numbers not present in the facts are discarded. The `llm_intent` and `llm_explanations` flags in Admin → Features turn each call on or off. Set `DINEAI_LLM_INTENT=0` or `DINEAI_LLM_EXPLANATIONS=0` to force the heuristic even when the flag is on.

## Stripe

Create a recurring price of €2.99 and set `STRIPE_SECRET_KEY`, `STRIPE_PRICE_ID`, and `STRIPE_WEBHOOK_SECRET`. Point the webhook at `/api/billing/webhook`. Optional: `STRIPE_REFERRAL_COUPON` for referral credit. The free-search cap (15 a month) stays off until the `premium_limits` flag is enabled in Admin → Features. In demo mode, Settings → Billing can activate Plus locally. That button does nothing against Stripe.

## Restaurants and bookings

The seed catalog is fictional houses in real Munich neighbourhoods. Tests use that seed. Guests see it when the food-directory database is unset, empty, or unreachable. When `FOOD_DIRECTORY_SUPABASE_URL` and `FOOD_DIRECTORY_SERVICE_ROLE_KEY` are set, guest and admin lists read `food_places_all` from that project. Discover defaults to Munich. `München` and `Munchen` map to Munich. A named city such as Berlin returns that city's rows. An admin-created house, and a catalog row saved again from Admin → Catalog, stays ahead of the database copy. `RESTAURANT_FEED_URL` is a JSON array of restaurant objects. Admin → Features → Sync licensed feed, and the nightly cron, write that feed into the app store. Add and edit individual houses in Admin → Catalog. The list is paged, 25 at a time.

Internal bookings (`bookingProvider: dineai`) build 30-minute slots from opening hours, a seeded occupancy, and holds. Capacity is four covers. Guests can cancel until the visit starts. A cancellation inside three hours adds a 1 EUR note. Admins can cancel after the start from Admin → Bookings. External houses post to `BOOKING_API_URL` with `BOOKING_PROVIDER_SECRET`, or return a handoff when only `bookingUrl` is set.

The reservation inbox at `/app/reservations` is one timeline for direct bookings, WhatsApp, email, phone, and slot watches. Statuses stay honest: a DineAI booking is `confirmed` only when the booking API holds the table; a composer handoff stays `opened_in_channel` until a provider reports delivery; the restaurant desk can mark `confirmed` or `declined` with a reason; a missed time is `failed`; a request whose night passed without confirmation becomes `expired`.

Mailto and WhatsApp still open the guest's own composer. DineAI records `opened_in_channel` only after the guest confirms. A request becomes `sent` only after Gmail, Outlook, or the WhatsApp Business API accepts it. Connect those accounts in Settings. Each send needs an explicit confirmation, and the From address is the guest's own account. Nothing is sent from `admin@dineai.com` or `@dineai.app`. If the provider credentials are missing, the composer stays and the screen says the account is not configured.

Set `GOOGLE_GMAIL_CLIENT_ID`, `GOOGLE_GMAIL_CLIENT_SECRET`, `MICROSOFT_CLIENT_ID`, `MICROSOFT_CLIENT_SECRET`, `WHATSAPP_BUSINESS_TOKEN`, and `WHATSAPP_PHONE_NUMBER_ID`. The OAuth redirect is `{APP_URL}/api/auth/channel/callback`. WhatsApp uses the server token only after that guest has a connected row and confirms the message. Apply `supabase/migrations/20261218140000_taste_platform.sql` with `supabase db push` before channel connections or group dinners are stored in Supabase.

If a house declines or the booking API has no table, the inbox and the booking error return the next AI Match from that search, with the same date, party, and note. One tap books it when the house takes an online table, or opens the same draft when the path is WhatsApp, email, or phone. A guest can watch one time. The hourly reminder cron, and opening the inbox, notify them if that exact slot is free. The notification is not a hold.

The `restaurant_availability` table is a seven-day cache for a party of two, refreshed by the sync cron. The booking path still calculates the slot live.

Group dining lives at `/app/groups`. The host shares `/g/{token}`. A friend can join and vote without an account. The public board does not include email addresses. If no house covers every dietary need, the list says it is the closest overlap.

The travel planner at `/app/travel` builds breakfast, lunch, and dinner for up to five cities. A city with no houses is left blank. The home screen shows the next confirmed table as an in-app countdown. That is not an operating-system widget or an iOS Live Activity. After a visit, the home screen can ask whether to remember the house. A yes adds five loyalty points once.

`/app/passport` is computed from bookings and loyalty. `/app/wallet` shows the booking reference as text (`dineai:{code}`). Staff read the code. Scanning it does not redeem an offer. The menu advisor reads pasted lines, or the house highlights when the box is empty. A photo scan reads the words on the phone when that build includes on-device text recognition, or in the browser when the browser can read text. Otherwise the same photo is sent once to `/api/menu/scan`, read on the server, and not stored. It does not invent dishes. Scanning is part of Plus when the `premium_limits` flag is on. Apply `supabase/migrations/20261218180000_menu_scanner.sql` before the scanner flag is stored in Supabase.

Context offers appear on a match only when the published deal's membership, party, weekday, and time rules pass and the house is within 2.5 km. Concierge chips (cheaper, outdoor, Marienplatz, walking distance) re-run the same search.

## Mobile

```bash
npm run dev:mobile
```

Set `EXPO_PUBLIC_API_URL` in `apps/mobile/.env` to the machine running the web API. A device cannot use `localhost` for your computer; use the LAN address. On Android emulator, `http://10.0.2.2:3000` reaches the host.

Voice search on the web uses the browser speech recognizer. The mobile app uses the phone's speech recognizer when the development build includes it, and prefers an on-device model when that language is installed. Expo Go opens an in-app listening page that uses the same browser recognizer. If that page cannot hear, Speak asks the guest to type the request. Push registration needs an EAS project id in `apps/mobile/app.json` (`extra.eas.projectId`). Until that is set, the app skips push and everything else still works. Home-screen widgets and Live Activities are not in the native target. The next-table card is in the app. A nearby visit prompt uses a foreground location check, not a background geofence. Profile holds group dining, the food passport, the wallet, and send accounts. A friend joins from Group → Open invite, or by opening `dineai://g/{token}`. That screen works without an account. OAuth for Gmail and Outlook opens in the browser, and the account list reloads when you come back.

An account with role `admin` sees **Admin** on Profile. That screen uses the same admin APIs as the web desk: catalog search, restaurant edit, reviews, contacts, flags, bookings, offers, loyalty, people, and disputes.

Store builds:

```bash
npx eas build --platform all --profile production
npx eas submit --platform all --profile production
```

Run those from `apps/mobile` after `eas login` and `eas init`. Bundle id `app.dineai.mobile`.

## Offers, redemption, and loyalty

Active dining offers are public. Booking with an offer is a dining-deal visit and stores the terms the guest accepted. A table booking is a different record. Staff enter the booking reference at `/partner/redeem`. One confirmed booking can have one successful redemption. Plus members earn 25 points on that redemption. Pausing an offer leaves confirmed bookings redeemable on the booking day. Suspending an offer stops redemption. Gift codes in demo mode are ready immediately. Against Stripe they stay locked until a payment webhook marks them available.

Run `supabase/migrations/20261011120000_neotaste_commerce.sql` after the earlier migrations. `supabase db push` does that with the rest of the history.

## Admin

`/admin` requires a signed-in profile with `role = admin`. A visitor with no session is sent to `/login?next=/admin`. A signed-in guest or partner who opens `/admin` is sent to `/app` and keeps their session. After login, an admin lands on `/admin`, or on a safe `/admin/...` path when the login link asked for one. Other roles land on `/app`. The admin desk shows **Log out**. Logout clears the `dineai_session` cookie and returns to the home page. The demo password above works only in demo mode.

| Page | What it controls |
| --- | --- |
| Overview | Weekly counts: people, searches, bookings, Plus, offers, redemptions, disputes |
| People | Role: guest, partner, or admin. An admin cannot remove their own admin role from this screen |
| Catalog | Search, add, edit, publish, hide, and delete restaurants. Menu, hours, photos, cuisines, and the reservation contact are on the house form |
| Reviews | Latest notes, with edit and delete on the house |
| Contacts | Phone, WhatsApp, and email the reservation assistant may offer. Verified still means a handoff, not a sent request |
| Bookings | Every reservation. Cancel is allowed for an admin after the start time |
| Offers | Deal title, restaurant, terms, and suspend. Confirmed bookings keep the terms the guest accepted |
| Loyalty | Point adjustments and redemption reversals. Both require a reason |
| Disputes | Resolve or reject an open dispute with a written resolution |
| Features | Flags (`premium_limits`, `voice_search`, `menu_scanner`, `travel_planner`, `referrals`, `membership_deals`, `llm_intent`, `llm_explanations`), ranking weights, and catalog sync |
| Feedback | “Was this useful?” answers |
| Audit | Admin actions such as restaurant edits, role changes, and loyalty adjustments |

Catalog search is `GET /api/admin/restaurants` with `q`, `city`, `published`, `limit`, and `offset`. Creating a house is `POST /api/admin/restaurants`. Editing is `PUT /api/admin/restaurants/:id`. A partial body, such as `{ "published": false }`, keeps the other fields. Delete is `DELETE /api/admin/restaurants/:id`. It removes the house and the rows that do not cascade on their own: redemptions, reservation requests, and bookings. Deals, reviews, and staff follow the restaurant delete.

A new review is `POST /api/admin/restaurants/:id/reviews` and is attributed to the signed-in admin. `PATCH /api/admin/reviews/:id` needs `restaurantId`, `rating`, and `body`. The original author stays. Deleting a review recomputes `rating` and `reviewCount`. Zero reviews sets both to 0.

Do not invent discounts, phone numbers, or ratings for houses that do not have them. The seed deals live in the demo store. A Supabase catalog starts with an empty offers list until a partner publishes one.

## Privacy

Signed-in guests can export JSON and delete the account from Settings → Privacy. Deletion requires the body `{"confirm":"DELETE"}`. Cookie choice is stored on the device and recorded as a consent row.

## Tests

`npm test` runs the workspace suites on an in-memory store: intent, ranking, and taste; date and opening-hour helpers; a guest journey (verify, onboard, the Munich brief, book a real slot, reject an oversized party, save, learn taste, export without a password hash); dining-deal eligibility, idempotent booking, and one successful redemption; and the admin catalog (search, save, publish without wiping the menu, review rating, and delete of the house and its booking). Those tests use the fictional seed. They do not load `food_places_germany.csv` and they do not call the food-directory database.
