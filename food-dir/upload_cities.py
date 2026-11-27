"""Split a food-places CSV into one public.food_places_<slug> table per city.

Munich is food_places_munich. For a single table named by the city, use upload_city_csv.py.

Run from food-dir:

    py -3 upload_cities.py --input ..\\food_places_germany.csv
"""

from __future__ import annotations

import argparse
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent / "src"))

from food_directory.upload_csv import upload_csv_file


def main() -> None:
    parser = argparse.ArgumentParser(description="Upsert a food-places CSV into one food_places_<slug> table per city")
    parser.add_argument("--input", "-i", required=True, help="Path to the CSV file")
    args = parser.parse_args()
    upload_csv_file(args.input)


if __name__ == "__main__":
    main()
