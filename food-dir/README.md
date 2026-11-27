# Food Directory

A production-oriented Python wrapper for extracting restaurants, cafes, bars, bakeries, eats, buffet places and breakfast/brunch places for a city.

## Sources

Google Places API (New) is the canonical source for listings, Google rating/review count, contact data, place types, reviews and review summaries. External enrichment is deliberately separated so you can add permitted sources for email addresses, delivery platforms and offers without coupling them to Google.

## What it returns

Each place is normalized to:

- name/category/cuisine types
- address/phone/website/email
- delivery availability and platforms
- buffet/offers information
- Google Maps URL/place ID
- Google rating and review count
- highest 3, lowest 3 and newest 3 available reviews
- `overview_review`
- review sample statistics
- source metadata

### Review semantics

`google_rating` and `review_count` are Google's aggregate values. `analyzed_average` is the arithmetic mean of the reviews actually returned to the application. It must not be interpreted as the average of every Google review when the API has returned only a subset.

`overview_review` is a qualitative synthesis of the available review sample and Google's `reviewSummary` when present.

## Setup

1. Create/enable a Google Maps Platform project and Places API (New).
2. Enable billing and create an API key.
3. Restrict the key to the APIs/IPs appropriate for your deployment.
4. Copy `.env.example` to `.env` and set `GOOGLE_MAPS_API_KEY`.
5. Install:

```bash
python -m venv .venv
source .venv/bin/activate
pip install -e '.[test]'
```

Windows PowerShell:

```powershell
.venv\Scripts\Activate.ps1
pip install -e '.[test]'
```

## CLI

```bash
food-directory extract Munich --format json --output outputs/munich.json
food-directory extract Munich --format csv --output outputs/munich.csv
food-directory extract Munich --format sqlite --output outputs/munich.db
```

Place types are `restaurant`, `cafe`, `bar`, `bakery`, `eats`, `buffet`, and `breakfast`. Those ids are the tabs in DineAI and in the HTML browser. CSV values such as `bars`, `cafés`, or `brunch` are normalized onto those ids when a file is uploaded.

Useful options:

```bash
food-directory extract Munich \
  --categories restaurant,cafe,bar,bakery,eats,buffet,breakfast \
  --max-results 60 \
  --format json \
  --output outputs/munich.json

food-directory browse --input outputs/munich.json --output outputs/munich.html
```

`browse` writes one HTML file. The tabs filter by place type. Lists longer than 10 places page at 10, 20, 30, 50, or 100.

## Python

```python
from food_directory.config import Settings
from food_directory.google_places import GooglePlacesClient
from food_directory.extractor import FoodDirectoryExtractor
from food_directory.enrichment import CompositeEnricher

settings = Settings.from_env()
google = GooglePlacesClient(settings)
enricher = CompositeEnricher([])
extractor = FoodDirectoryExtractor(google, enricher, settings)

places = extractor.extract("Munich")

for place in places:
    print(place.name, place.google.rating, place.overview_review)
```

## Architecture

```text
city
  |
  v
category queries
  |
  v
Google Text Search (New)
  |
  +--> place IDs / basic listing
  |
  v
Google Place Details (New)
  |
  +--> contact / types / rating / reviews / reviewSummary / delivery
  |
  v
normalization + deduplication
  |
  +--> enrichment adapters (email / delivery platform / offers)
  |
  v
review analyzer
  |
  +--> highest 3
  +--> lowest 3
  +--> newest 3
  +--> overview_review
  |
  v
JSON / CSV / SQLite
  |
  v
Supabase city table (`munich` or `food_places_munich`)
  |
  v
food_places_all view, read by the DineAI web app
```

## Enrichment

The package does not scrape delivery services or Google Maps pages. Implement `Enricher` adapters against sources whose terms permit the intended use. The default implementation can use the business website for publicly published contact/offer information, but it does not guess email addresses.

## Cost control

Google Places uses field masks and charges according to the highest SKU represented by requested fields. This project keeps search and details masks explicit. Reviews, review summaries and delivery are higher-tier fields, so they are requested only in the detail phase for unique places.

For very large cities, reduce `--max-results`, reduce category queries, cache results, and process cities in batches.

## Compliance

Review text and place data are third-party data. Check current Google Maps Platform terms, attribution requirements, storage/display restrictions, privacy requirements, and the terms of every enrichment provider before production deployment. The project stores source URLs and attribution-related URLs so the consuming application can display them appropriately.

## Tests

```bash
pytest -q
```

## License

Choose a license appropriate to your deployment. No license is asserted for Google data returned by the API.

## Supabase upload

See [`docs/SUPABASE.md`](docs/SUPABASE.md). Apply `supabase_schema.sql` in the Supabase SQL editor, or from this folder run `py -3 apply_sql.py`. That creates the scan ledger, `food_city_tables`, `create_city_table` (`food_places_munich`, `food_places_berlin`, and so on), and `ensure_place_table` (the city slug itself: `munich`, `berlin`).

Configure `SUPABASE_URL` and `SUPABASE_SERVICE_ROLE_KEY`, then:

```bash
py -3 upload_city_csv.py --city Munich --input places.csv
py -3 upload_cities.py --input ..\food_places_germany.csv
food-directory upload-supabase --input outputs/munich.json --city Munich
```

`upload_city_csv.py` takes `--city` and `--input`. The city argument is the table name (`Munich`, `München`, and `München-Maxvorstadt` all write `munich`; `Köln` writes `koln`). Every row in the CSV goes into that one table. The first run creates it. A later run leaves the table in place and updates rows that share a `google_place_id` or a stable `csv:` id. Rows missing from a later file stay. If that display city is already registered on another table, such as `food_places_munich`, the registration stays there and the app keeps reading the registered table.

`upload_cities.py` and `food-directory upload-csv` split a mixed file by the address locality. Districts roll into a city when that city is also in the file. Those tables are `food_places_<slug>`. A repeat run updates matching rows and removes rows that dropped out of that city's file. JSON upload and the refresh job use the same `food_places_<slug>` tables, one city at a time.

The web app reads the `food_places_all` view when `FOOD_DIRECTORY_SUPABASE_URL` and `FOOD_DIRECTORY_SERVICE_ROLE_KEY` are set in `apps/web/.env.local`. Demo sign-in stays on `DATA_MODE`.

## Automated Refresh

To automatically discover and update places for multiple cities, set the `FOOD_DIRECTORY_CITIES` and `FOOD_DIRECTORY_COUNTRY` environment variables in your `.env` file (comma-separated for cities):

```env
FOOD_DIRECTORY_COUNTRY=DE
FOOD_DIRECTORY_CITIES=Munich,Berlin,Hamburg
```

Then run the refresh job:

```bash
food-directory refresh-supabase
```

This runs an incremental refresh of the specified cities, fetching from Google Places and upserting into `food_places_<slug>`. Munich is `food_places_munich`. The script calls `create_city_table` so that table exists before the upload. Details are in [`docs/REFRESH.md`](docs/REFRESH.md).

## Bulk CSV Export

To generate a CSV locally for all configured cities, run the provided local script:

```bash
py .\export_all_csv.py
```

This script reads your `.env` file and extracts all cities for the specified country, bundling the results into an `outputs/[country]_places.csv` file. Load one city with `py -3 upload_city_csv.py --city Munich --input outputs/de_places.csv`, or split every locality with `py -3 upload_cities.py --input outputs/de_places.csv`.
