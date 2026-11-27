from food_directory.city_table import (
    app_id_for,
    city_slug,
    city_table_name,
    grouped_city,
    registry_update,
    table_name_from_city,
)


def test_city_argument_is_the_table_name():
    assert table_name_from_city("Munich") == "munich"
    assert table_name_from_city("München") == "munich"
    assert table_name_from_city("München-Maxvorstadt") == "munich"
    assert table_name_from_city("Berlin") == "berlin"
    assert table_name_from_city("Köln") == "koln"


def test_existing_registration_is_left_in_place():
    assert registry_update(None, "munich") is True
    assert registry_update("munich", "munich") is True
    assert registry_update("food_places_munich", "munich") is False


def test_city_slug_matches_the_web_app():
    assert city_slug("München") == "munich"
    assert city_slug("München-Maxvorstadt") == "munich"
    assert city_slug("Köln") == "koln"
    assert city_slug("Düsseldorf") == "dusseldorf"
    assert city_table_name("Berlin") == "food_places_berlin"


def test_districts_roll_into_the_parent_city():
    bases = {"Berlin", "München", "Hamburg", "Düsseldorf", "Stuttgart", "Bochum"}
    assert grouped_city("Berlin-Bezirk Pankow", bases) == "Berlin"
    assert grouped_city("München-Maxvorstadt", bases) == "Munich"
    assert grouped_city("Düsseldorf-Stadtbezirk 1", bases) == "Düsseldorf"
    assert grouped_city("Stuttgart Ost", bases) == "Stuttgart"
    assert grouped_city("Bochum Süd", bases) == "Bochum"
    assert grouped_city("Innenstadt-Ost", bases) == "Innenstadt-Ost"


def test_place_id_matches_the_web_catalog():
    place_id = app_id_for("Munich", "Giorgia Trattoria", "Theresienstraße 1, 80333 München, Germany")
    assert place_id == "38eef828-f940-4cd1-ada1-b68240a7946a"
