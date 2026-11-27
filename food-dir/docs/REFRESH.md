# 60-Day Incremental Refresh

The refresh job discovers current Google Places listings for configured cities and upserts them into the existing Supabase database.

## What it does

For each city:

1. Checks `food_scan_runs` for the most recent successful scan.
2. Skips the city if it was successfully scanned less than 60 days ago.
3. Searches Google Places using the same restaurant/cafe/bar/bakery/eats/buffet/breakfast categories as the initial extractor.
4. Compares returned Google `place_id` values with the existing rows in that city's `food_places_<slug>` table. Munich is `food_places_munich`. Berlin is `food_places_berlin`.
5. Inserts newly discovered places.
6. Updates existing places with current details/reviews/enrichment.
7. Records counts in `food_scan_runs`.

A place is identified by `google_place_id`, not by name, so name changes do not create duplicates.

## Environment

Add these to `.env`:

```env
GOOGLE_MAPS_API_KEY=...
SUPABASE_URL=https://YOUR_PROJECT.supabase.co
SUPABASE_SERVICE_ROLE_KEY=...
FOOD_DIRECTORY_CITIES=Munich,Berlin,Hamburg
```

The service-role key must remain server-side and must never be exposed to a browser or committed to git.

## Apply the database migration

Run `supabase_schema.sql` in the Supabase SQL editor, or from `food-dir` run `py -3 apply_sql.py`. That adds `food_scan_runs` and `create_city_table`. A refresh writes `food_places_<slug>` (`food_places_munich` for Munich). The one-city CSV script `upload_city_csv.py` is a separate loader: its table name is the city slug (`munich`), and a refresh does not write that table.

## Run manually

```bash
python -m food_directory.refresh
```

Or a single city:

```bash
python -m food_directory.refresh --city Munich
```

Multiple cities:

```bash
python -m food_directory.refresh --city Munich --city Berlin
```

Force a refresh before 60 days:

```bash
python -m food_directory.refresh --city Munich --force
```

## Cron

Do **not** use `*/60` in the day-of-month field. Cron's calendar semantics make that unsuitable for an exact 60-day interval.

Instead, run the command daily and let the database-backed 60-day guard decide whether a city is due. The job is cheap when nothing is due.

Example crontab (3:00 AM daily):

```cron
0 3 * * * cd /opt/food-directory && /opt/food-directory/.venv/bin/python -m food_directory.refresh >> /var/log/food-directory-refresh.log 2>&1
```

This produces an effective 60-day cadence per city while remaining robust across month boundaries and server restarts.

## Recommended production alternative

If you control the server and want an actual elapsed-time scheduler, a systemd timer with `OnUnitActiveSec=60d` is preferable. The included Python 60-day guard should still remain enabled as a second safety layer.

## Example result

```text
{'city': 'Munich', 'status': 'completed', 'discovered': 247, 'new': 12, 'updated': 235, 'failed': 0}
{'city': 'Berlin', 'status': 'skipped', 'reason': 'last successful scan is less than 60 days old'}
```
