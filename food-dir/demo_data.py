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