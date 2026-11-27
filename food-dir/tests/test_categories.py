from food_directory.categories import normalize_category, paginate


def test_aliases_land_on_tab_ids():
    assert normalize_category("Cafés") == "cafe"
    assert normalize_category("bars") == "bar"
    assert normalize_category("brunch") == "breakfast"
    assert normalize_category("") == "restaurant"
    assert normalize_category("food truck") == "food-truck"


def test_pages_are_ten_by_default():
    rows = list(range(25))
    first = paginate(rows, 1, 10)
    assert first["items"] == list(range(10))
    assert first["pages"] == 3
    last = paginate(rows, 9, 10)
    assert last["page"] == 3
    assert last["items"] == [20, 21, 22, 23, 24]
    assert paginate(rows, 1, 7)["page_size"] == 10
