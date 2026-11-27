import os
import csv
from dotenv import load_dotenv

from food_directory.config import Settings
from food_directory.google_places import GooglePlacesClient
from food_directory.extractor import FoodDirectoryExtractor
from food_directory.enrichment import CompositeEnricher, WebsiteEnricher

def main():
    load_dotenv()
    settings = Settings.from_env()
    
    # Get cities from the env file
    cities_str = os.getenv("FOOD_DIRECTORY_CITIES", "")
    cities = [x.strip() for x in cities_str.split(",") if x.strip()]
    if not cities:
        print("No cities found in FOOD_DIRECTORY_CITIES")
        return
        
    categories = ["restaurant", "cafe", "bar", "bakery", "eats", "buffet", "breakfast"]
    enricher = CompositeEnricher([WebsiteEnricher()])
    
    country_code = os.getenv("FOOD_DIRECTORY_COUNTRY", "unknown").lower()
    output_path = f"outputs/{country_code}_places.csv"
    os.makedirs("outputs", exist_ok=True)
    
    fields = [
        "name", "category", "cuisine_types", "address", "phone", "email", "website",
        "delivery_platforms", "google_rating", "review_count", "overview_review",
        "google_maps_url", "reviews_url"
    ]
    
    # Write header if file doesn't exist (append mode)
    if not os.path.exists(output_path):
        with open(output_path, "w", newline="", encoding="utf-8") as f:
            writer = csv.DictWriter(f, fieldnames=fields)
            writer.writeheader()
    
    from rich.progress import Progress
    from rich.console import Console
    
    console = Console()
    total_places = 0
    
    with GooglePlacesClient(settings) as google:
        extractor = FoodDirectoryExtractor(google, enricher, settings)
        
        with Progress(console=console) as progress:
            task = progress.add_task("[green]Extracting cities...", total=len(cities))
            
            try:
                for i, city in enumerate(cities):
                    progress.update(task, description=f"[cyan]Extracting {city} ({i+1}/{len(cities)})...")
                    try:
                        places = extractor.extract(city, categories)
                        total_places += len(places)
                        
                        # Save to CSV immediately after each city is processed
                        with open(output_path, "a", newline="", encoding="utf-8") as f:
                            writer = csv.DictWriter(f, fieldnames=fields)
                            for p in places:
                                writer.writerow({
                                    "name": p.name, 
                                    "category": p.category, 
                                    "cuisine_types": "; ".join(p.cuisine_types),
                                    "address": p.address or "", 
                                    "phone": p.phone or "", 
                                    "email": p.email or "", 
                                    "website": p.website or "",
                                    "delivery_platforms": "; ".join(p.delivery.platforms), 
                                    "google_rating": p.google.rating or "",
                                    "review_count": p.google.review_count or "", 
                                    "overview_review": p.overview_review or "",
                                    "google_maps_url": p.google.maps_url or "", 
                                    "reviews_url": p.google.reviews_url or "",
                                })
                        progress.console.print(f"[green]✓[/green] {city}: Saved {len(places)} places")
                    except Exception as e:
                        progress.console.print(f"[red]✗[/red] {city}: Error extracting: {e}")
                    progress.advance(task)
            except KeyboardInterrupt:
                progress.console.print("\n[yellow]Process interrupted by user! All completed cities have been saved safely to the CSV.[/yellow]")
                
    print(f"\nFinished. Total places processed during this run: {total_places}")

if __name__ == '__main__':
    main()
