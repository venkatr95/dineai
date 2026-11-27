"""Push one CSV of food places into the table named by the city.

The city argument is the table name. Munich is stored in `munich`.
If that table already exists it is kept and the rows are updated.

Run from food-dir:

    py -3 upload_city_csv.py --city Munich --input places.csv
"""

from __future__ import annotations

import argparse
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent / "src"))

from food_directory.upload_csv import upload_one_city


def main() -> None:
    parser = argparse.ArgumentParser(description="Upsert a food-places CSV into the table for one city")
    parser.add_argument("--city", "-c", required=True, help="City name. This is also the table name.")
    parser.add_argument("--input", "-i", required=True, help="CSV file of food places")
    args = parser.parse_args()
    upload_one_city(args.city, args.input)


if __name__ == "__main__":
    main()
