# Supabase setup

Restaurant lists for the DineAI web app come from a food-directory Supabase project. That project is separate from the app database in `supabase/migrations`. Accounts, bookings, and demo sign-in stay on the app project and on `DATA_MODE`.

Each city is stored in its own table. `food_city_tables` records the city and the physical table. `food_places_all` is a view over every registered table, and the web app reads that view.

Two loaders name the tables differently:

| Command | Table | When the table already exists |
| --- | --- | --- |
| `py -3 upload_city_csv.py --city Munich --input places.csv` | `munich` | Leave it in place and update rows |
| `py -3 upload_cities.py --input ..\food_places_germany.csv` | `food_places_munich`, `food_places_berlin`, and one table per other city | Leave it in place, update rows, and remove rows that dropped out of that city's file |

`Munich`, `München`, `Munchen`, and `München-Maxvorstadt` share the slug `munich`. `Köln` is `koln`. `Berlin` is `berlin`. A district such as `Berlin-Bezirk Pankow` rolls into Berlin when `upload_cities.py` sees Berlin itself in the file.

The Germany file already loaded by `upload_cities.py` registers Munich on `food_places_munich`. `upload_city_csv.py --city Munich` still writes the table `munich`. It leaves the existing Munich registration on `food_places_munich`, so the app keeps reading that table.

## 1. Create the functions

From `food-dir`, apply `supabase_schema.sql` with `py -3 apply_sql.py`, or paste that file into the Supabase SQL editor. Run Python from `food-dir` so the importer uses this package. If the direct database host is unreachable, `apply_sql.py` tries the Supabase session pooler.

The script creates:

- `food_scan_runs`, the 60-day refresh ledger
- `food_city_tables`, the registry of city names and table names
- `create_city_table(city_slug)`, which creates `food_places_<slug>` when it is missing
- `ensure_place_table(target_table)`, which creates the city-named table (`munich`, `berlin`) when it is missing and leaves an existing table in place
- `refresh_food_city_view()`, which rebuilds `food_places_all` from the registry
- `drop_city_table(city_slug)`, which drops `food_places_<slug>`
- `reload_api_schema()`

Slugs are letters, numbers, and underscores. `ensure_place_table` refuses the names `food_city_tables`, `food_scan_runs`, and `food_places_all`.

Anonymous and signed-in API keys cannot create tables or read the catalog. The service role is the only key the upload and the web server use.

## 2. Configure credentials

Copy `.env.example` to `.env` and set:

```env
SUPABASE_URL=https://YOUR_PROJECT.supabase.co
SUPABASE_SERVICE_ROLE_KEY=YOUR_SERVICE_ROLE_KEY
```

The service-role key bypasses row level security. Keep it server-side and never commit `.env`.

The web app does not reuse its own Supabase URL for this catalog. In `apps/web/.env.local` set the same project:

```env
FOOD_DIRECTORY_SUPABASE_URL=https://YOUR_PROJECT.supabase.co
FOOD_DIRECTORY_SERVICE_ROLE_KEY=YOUR_SERVICE_ROLE_KEY
```

Restart the Next.js server after changing `apps/web/.env.local`. Demo sign-in stays on `DATA_MODE`. Those two variables only change where restaurant lists are read.

## 3. Install dependencies

```bash
pip install -e '.[test]'
```

On Windows, `py -3` is enough when the packages are already installed for that interpreter.

## 4. Push one CSV into the table named by the city

From `food-dir`:

```bash
py -3 upload_city_csv.py --city Munich --input places.csv
```

`--city` is required and is the table name. `--input` is required and is the CSV. Every data row in that file goes into the one table. A row needs a name and an address. The useful columns are `name`, `category`, `cuisine_types`, `address`, `phone`, `email`, `website`, `delivery_platforms`, `google_rating`, `review_count`, `overview_review`, and `google_maps_url`.

The first run creates the table through `ensure_place_table`. A later run leaves the table in place and upserts on `google_place_id`. A maps URL with `cid=` is stored as `cid:<n>`. A row without a Google id is stored as `csv:` plus a stable hash of the place. Rows that are absent from a later file stay in the table.

When the display city has no row in `food_city_tables`, the script registers the new table and refreshes `food_places_all`. When that city is already registered on a different table, the script still writes the city-named table and leaves the registration unchanged.

## 5. Split a mixed file into `food_places_<slug>`

```bash
py -3 upload_cities.py --input ..\food_places_germany.csv
```

After the package is installed, the same split is:

```bash
food-directory upload-csv --input ..\food_places_germany.csv
```

The loader reads the address locality after the postal code. It rolls a `City-District` locality into `City` when that city is also present, writes `food_places_<slug>`, and records the city in `food_city_tables`. Rows that share a name and address inside one city are stored once. Running the command again upserts on `google_place_id` and removes rows that dropped out of that city's file. Extra `food_places_*` registry entries that are no longer in the file are dropped. A city-named table such as `munich` is left in place.

JSON from the extractor, and the 60-day refresh, also write `food_places_<slug>`:

```bash
food-directory upload-supabase --input outputs/munich.json --city Munich
```

That upserts into `food_places_munich`. Call `refresh_food_city_view` after a JSON upload when the city is new to the registry. Both CSV commands refresh the view themselves.

## What the web app shows

With both `FOOD_DIRECTORY_` variables set, guest and admin restaurant lists, restaurant pages, and catalog search read `food_places_all`. The guest discover list defaults to Munich. `Munich`, `München`, `Munchen`, and an empty city all request Munich. Any other city name is passed through, so a request for Berlin reads the Berlin rows.

The CSV has no coordinates and no opening hours. The app places Munich pins from the postal code and other cities from a city center, and it shows 11:30–23:00 until real hours are stored.

An admin-created restaurant, and a catalog row saved again from the admin desk, stays ahead of the database copy. A partner's own houses stay on the local store. Deleting a house also tries to remove that `app_id` from `food_places_<slug>`.

If the view is missing, errors, or comes back empty, the app uses the demo file catalog. `npm test` uses the fictional seed and does not call this database.

The read cache lasts about 60 seconds. Row level security stays on. The browser never receives the service-role key.

## Data model

Every city table has the same columns: `app_id`, `slug`, `google_place_id`, name, category, `cuisine_types`, address, phone, email, website, delivery fields, offers, Google rating and review count, analyzed review sample, highest/lowest/recent reviews, `overview_review`, `raw_google_data`, and `city`.

`app_id` is a stable id from the city, name, and address. The web app uses it as the restaurant id.

`food_places_all` is only a view. The rows live in the city tables.

## Security

Do not put `SUPABASE_SERVICE_ROLE_KEY` or `FOOD_DIRECTORY_SERVICE_ROLE_KEY` in frontend code, a public repository, a client Docker image, or a `NEXT_PUBLIC_` / `EXPO_PUBLIC_` variable.
