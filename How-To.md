# DineAI Production Deployment Guide

This guide deploys the DineAI web app, API, and database. The Expo app talks to the same API.

- **Web app and API**: Next.js in `apps/web` (Vercel or any Node host)
- **Database**: Supabase (Postgres, Auth, Row Level Security)
- **Mobile**: Expo, pointed at the public API with `EXPO_PUBLIC_API_URL`
- **Payments**: Stripe, for DineAI Plus at €2.99
- **Optional model**: OpenAI, for intent parsing and explanation polish. Ranking stays deterministic without a key

---

## 1. Prerequisites

- A Supabase project
- A host for `apps/web`. Vercel is the path this repo is set up for
- Stripe, if Plus checkout should charge a card
- Node.js 22.13 or newer, and npm
- The Supabase CLI, if you apply migrations with `supabase db push`

OpenAI and Resend are optional. Without `OPENAI_API_KEY`, search uses the heuristic parser and the deterministic ranker. Without `RESEND_API_KEY`, mail is written to the server log.

---

## 2. Database

1. Create a Supabase project and keep the project URL, anon key, and service role key on the server.
2. From this repo, link and push every migration in `supabase/migrations`:

```bash
npx supabase link --project-ref your-project-ref
npx supabase db push
```

That history covers accounts and restaurants, reservation requests, an app-database `food_places` table, and dining offers, redemptions, loyalty, partner staff, collections, gifts, and disputes (`20261011120000_neotaste_commerce.sql`). Guest restaurant lists read the food-directory project in the next section, not that app-database table.

3. In Authentication, set the site URL to `APP_URL` and add `https://<your-domain>/auth/callback` as a redirect. Enable email confirmation. Enable Google only if you want that provider.
4. Sign up once, then promote that profile. Do this in the SQL editor. Do not put the service role in the browser.

```sql
update public.profiles
set role = 'admin', email_verified = true, onboarding_completed = true
where email = 'you@your-domain';
```

The service role is used only on the server. Guests cannot change their own role, plan, or referral credit.

A demo login (`admin@dineai.app`) exists only while `DATA_MODE` resolves to `demo` and the process is not production. It does not sign in against Supabase.

### Restaurant catalog

Guest and admin restaurant lists read the food-directory project when both `FOOD_DIRECTORY_SUPABASE_URL` and `FOOD_DIRECTORY_SERVICE_ROLE_KEY` are set. Accounts, bookings, and demo sign-in stay on `DATA_MODE`. Tests keep the fictional seed and do not call this database.

1. On the food-directory Supabase project, apply `food-dir/supabase_schema.sql` (`py -3 apply_sql.py` from `food-dir`, or the Supabase SQL editor).
2. From `food-dir`, push a CSV into the table for one city. `--city` is required and is the table name. `--input` is the CSV. The first run creates the table. A later run leaves it in place and updates rows that share a Google place id. Rows missing from a later file stay.

```bash
py -3 upload_city_csv.py --city Munich --input places.csv
```

`Munich`, `München`, and `München-Maxvorstadt` write `munich`. `Berlin` writes `berlin`. `Köln` writes `koln`. If that city is already registered on `food_places_<slug>`, the script still writes the city-named table and leaves the registration where it is.

To load every locality in one Germany file into `food_places_<slug>` tables, run `py -3 upload_cities.py --input ..\food_places_germany.csv`. That command rolls a district into its city, updates matching rows, removes rows that dropped out of the file, and refreshes the `food_places_all` view. The same split is `food-directory upload-csv` after the package is installed.

3. Put the same project URL and service role in `apps/web/.env.local` under the `FOOD_DIRECTORY_` names. Restart the web server so it picks them up.

The Germany load registers Munich on `food_places_munich`, including addresses whose locality is München or a München district. Berlin, Hamburg, and every other city in that file get `food_places_<slug>`. The web app reads `food_places_all`. Guest lists default to Munich. `München` and `Munchen` map to Munich. A request that names another city reads that city. An admin-created house, and a catalog row saved again from the admin desk, stays ahead of the database copy. If the view is missing or empty, lists fall back to the demo file catalog. Details and the security rules are in `food-dir/docs/SUPABASE.md`.

---

## 3. Environment variables

Next.js reads `apps/web/.env.local`, not a file at the repo root. On Vercel, set the same names in the project whose root is `apps/web`.

Names match `.env.example`. Leave secrets empty in git.

```env
APP_URL=https://your-domain.com
DATA_MODE=supabase
SESSION_SECRET=replace-with-32-or-more-random-characters
CRON_SECRET=replace-with-a-long-random-string

NEXT_PUBLIC_SUPABASE_URL=https://<project-ref>.supabase.co
NEXT_PUBLIC_SUPABASE_ANON_KEY=
SUPABASE_SERVICE_ROLE_KEY=

# Food-directory catalog, a separate Supabase project. Leave empty to keep the demo file catalog.
# upload_city_csv.py uses the city name as the table. upload_cities.py uses food_places_<slug>.
FOOD_DIRECTORY_SUPABASE_URL=
FOOD_DIRECTORY_SERVICE_ROLE_KEY=

RESEND_API_KEY=
EMAIL_FROM=DineAI <bookings@your-domain.com>

OPENAI_API_KEY=

STRIPE_SECRET_KEY=
STRIPE_PRICE_ID=
STRIPE_WEBHOOK_SECRET=
STRIPE_PORTAL_RETURN_URL=https://your-domain.com/app/settings/billing
STRIPE_REFERRAL_COUPON=

BOOKING_API_URL=
BOOKING_PROVIDER_SECRET=
RESTAURANT_FEED_URL=
```

`DATA_MODE=auto` uses Supabase when the URL, anon key, and service role are all set. Production refuses the demo store unless `ALLOW_DEMO_MODE=true`, and demo mode then also requires `SESSION_SECRET` of at least 32 characters.

Do not prefix `SUPABASE_SERVICE_ROLE_KEY`, `FOOD_DIRECTORY_SERVICE_ROLE_KEY`, `OPENAI_API_KEY`, `STRIPE_SECRET_KEY`, `SESSION_SECRET`, or `BOOKING_PROVIDER_SECRET` with `NEXT_PUBLIC_` or `EXPO_PUBLIC_`.

For the phone app, set `EXPO_PUBLIC_API_URL` to the public origin. A device cannot call `localhost` on your computer.

---

## 4. Deploy the web app

1. Import the repository in Vercel.
2. Set the root directory to `apps/web`.
3. Framework preset: Next.js. Install with `npm install` from the repo so the workspaces resolve.
4. Add the variables from step 3.
5. Deploy.

`apps/web/vercel.json` schedules two crons. Vercel sends `Authorization: Bearer <CRON_SECRET>`.

| Path | Schedule | Work |
| --- | --- | --- |
| `/api/cron/reminders` | minute 15 of every hour | Booking reminders |
| `/api/cron/sync-availability` | 04:30 UTC | Licensed feed when `RESTAURANT_FEED_URL` is set, otherwise the seed catalog, then a seven-day availability cache for a party of two |

The booking path still calculates the slot live. The cache is not the source of a confirmation.

---

## 5. Stripe

1. Create a recurring price of €2.99 and set `STRIPE_PRICE_ID`.
2. Add a webhook endpoint: `https://your-domain.com/api/billing/webhook`.
3. Store the signing secret in `STRIPE_WEBHOOK_SECRET`.
4. Optional: `STRIPE_REFERRAL_COUPON` for referral credit.

The free-search cap (15 a month) stays off until an admin turns on `premium_limits` under `/admin/features`. Settings → Billing can activate Plus locally only in demo mode. That button does not call Stripe.

Gift codes are ready immediately in demo mode. Against Stripe they stay `pending_payment` until a payment webhook marks them available.

---

## 6. Admin desk

Sign in as the profile you promoted. An admin lands on `/admin`. A visitor with no session who opens `/admin` is sent to `/login?next=/admin`. A signed-in guest or partner is sent to `/app` and keeps their session. The admin desk shows **Log out**. Logout clears the session cookie and returns to the home page. The same controls are on mobile under Profile → Admin when `role` is `admin`.

- **Catalog** searches 25 houses at a time. Add, edit, publish, hide, and delete restaurants there, including menu, hours, photos, and the reservation contact. Delete also removes bookings and reservation requests for that house.
- **Reviews** are edited on the house. A new note is attributed to the signed-in admin. An edited guest note keeps its author. The rating is recomputed.
- **Contacts** are the phone, WhatsApp, and email the assistant may offer. A verified contact is still a handoff.
- **Features** holds flags, ranking weights, and catalog sync. Sync writes a licensed feed into the app store. Guest lists still read the food-directory view when that database is configured.
- **Bookings** can be cancelled by an admin after the start time. Guests cannot cancel after the start. A guest cancellation inside three hours records a 1 EUR note.
- **Offers** can be suspended. Pausing still allows redemption of an already confirmed deal booking on that booking day in Europe/Berlin. Suspending blocks redemption.
- **Loyalty** adjustments and redemption reversals require a reason.
- **People** changes guest, partner, and admin. An admin cannot drop their own admin role from this screen.
- **Disputes** need a written resolution.

The reservations inbox lists direct bookings, WhatsApp, email, phone, and slot watches together. Mailto and WhatsApp still open the guest's own composer. The status `opened_in_channel` is stored only after the guest confirms. A missed online slot is `failed`, not sent. The restaurant desk can mark `confirmed` or `declined` with a reason. A past request that was never confirmed becomes `expired`. A request is `sent` only after Gmail, Outlook, or WhatsApp Business accepts that exact message. Settings connects those accounts. Every send needs a confirmation, and the message leaves from the guest's account, never from `admin@dineai.com`. If the server has no provider credentials, the composer stays and the screen says so.

Apply `supabase/migrations/20261218140000_taste_platform.sql` with `supabase db push` before using connected accounts or group dinners against Supabase. Group dinners are under Group. The share page is `/g/{token}`. Passport, wallet, and the travel planner are in the app nav. The wallet shows a reference code, not a camera QR. The menu advisor reads typed lines, listed highlights, or a photo. A photo is read on the phone or in the browser when that runtime can. Otherwise it is sent once to `/api/menu/scan`, read, and not stored. Nothing is invented. Scanning is part of Plus when the free-search cap is on. Apply `supabase/migrations/20261218180000_menu_scanner.sql` with the rest of the history. The next-table countdown is inside the app. Speak uses the phone recognizer in a development build. Other installs open an in-app listening page, and ask the guest to type if that page cannot hear.

When a request is declined or a slot is gone, the next AI Match from that search is offered with the same date, party, and note. A slot watch notifies the guest if that time opens. It does not hold the table. Apply `supabase/migrations/20261218120000_reservation_loop.sql` with the rest of the history before using watches against Supabase.

Do not invent phone numbers, discounts, or ratings. The demo seed deals are not inserted into a Supabase catalog. Offers stay empty until a partner publishes one from `/partner`.

---

## 7. After deploy

- Sign up, confirm email, and sign in.
- Confirm the promoted account can open `/admin` and that a normal account cannot.
- Run a concierge search. Recommendations should return with the key unset, and explanations may be polished when `OPENAI_API_KEY` and `llm_explanations` are on.
- Open a published restaurant and request a time. A slot is a hold only after the booking API returns it.
- Draft a reservation handoff and confirm the screen says "Composer opened". A connected send says "Sent from your account" only after the provider accepts it.
- Open Group, create a dinner, and confirm the share link opens without asking the friend to sign in. On the phone, paste that link under Group → Open invite, or open `dineai://g/{token}`.
- Plan a trip with two cities and confirm a city with no houses stays blank.
- Decline a request from the partner desk, or book a time that is already full, and confirm the next AI Match keeps the same date, party, and note.
- Save a restaurant and reload. The save should still be there.
- If Stripe is configured, start Plus checkout with a test card and confirm the webhook updates the plan.

---

## 8. Operating notes

- Back up with Supabase point-in-time recovery, or `pg_dump` to storage outside the repo. Do not commit dumps.
- Password reset and magic links in Supabase mode return to `/auth/callback`.
- Signed-in guests export JSON and delete the account from Settings → Privacy. Deletion requires the body `{"confirm":"DELETE"}`.
- `npm test` covers ranking, the guest journey, deal redemption, and the admin catalog on an in-memory store. It uses the fictional seed. It does not load the Germany CSV and it does not call the food-directory database.
