from datetime import datetime, timezone
from food_directory.models import Review
from food_directory.reviews import select_reviews, overview_review


def r(n, rating, day):
    return Review(rating=rating, text=f"review {n}", author=f"a{n}", published_at=datetime(2026, 1, day, tzinfo=timezone.utc))


def test_review_buckets():
    reviews = [r(1, 5, 1), r(2, 4, 2), r(3, 3, 3), r(4, 2, 4), r(5, 1, 5)]
    selected = select_reviews(reviews)
    assert selected["highest"][0].rating == 5
    assert selected["lowest"][0].rating == 1
    assert selected["recent"][0].rating == 1


def test_overview_average():
    reviews = [r(1, 5, 1), r(2, 3, 2)]
    summary, avg = overview_review(reviews, None)
    assert avg == 4.0
    assert "4.0/5" in summary
