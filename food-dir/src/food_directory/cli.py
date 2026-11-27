from __future__ import annotations
import typer
from rich.console import Console
from .config import Settings
from .google_places import GooglePlacesClient
from .enrichment import CompositeEnricher, WebsiteEnricher
from .categories import DEFAULT_CATEGORIES
from .extractor import FoodDirectoryExtractor
from .exporters import write_json, write_csv, write_sqlite

app = typer.Typer(help="Google Places-first food directory extractor")
console = Console()


@app.command()
def extract(
    city: str,
    output: str = typer.Option("outputs/results.json", "--output", "-o"),
    format: str = typer.Option("json", "--format", "-f", help="json, csv or sqlite"),
    categories: str = typer.Option(DEFAULT_CATEGORIES, "--categories"),
    max_results: int = typer.Option(60, "--max-results"),
    no_website_enrichment: bool = typer.Option(False, "--no-website-enrichment"),
):
    settings = Settings.from_env()
    settings = type(settings)(**{**settings.__dict__, "max_results_per_query": max_results})
    enricher = CompositeEnricher([] if no_website_enrichment else [WebsiteEnricher()])
    with GooglePlacesClient(settings) as google:
        extractor = FoodDirectoryExtractor(google, enricher, settings)
        places = extractor.extract(city, [x.strip() for x in categories.split(",") if x.strip()])
    if format == "json":
        write_json(places, output)
    elif format == "csv":
        write_csv(places, output)
    elif format == "sqlite":
        write_sqlite(places, output)
    else:
        raise typer.BadParameter("format must be json, csv or sqlite")
    console.print(f"[green]Wrote {len(places)} places to {output}[/green]")


if __name__ == "__main__":
    app()

@app.command()
def browse(
    input_file: str = typer.Option(..., "--input", "-i", help="JSON from extract, or a places CSV"),
    output: str = typer.Option("outputs/browse.html", "--output", "-o"),
    title: str = typer.Option("Food places", "--title"),
):
    """Write an HTML browser with category tabs and 10 places per page."""
    from pathlib import Path
    from .browse import load_browse_rows, write_browse_html

    source = Path(input_file)
    if not source.exists():
        raise typer.BadParameter(f"File not found: {input_file}")
    rows = load_browse_rows(source)
    destination = Path(output)
    write_browse_html(rows, destination, title)
    console.print(f"[green]Wrote {len(rows)} places to {destination}[/green]")


@app.command("upload-supabase")
def upload_supabase(
    input_file: str = typer.Option(..., "--input", "-i", help="JSON file produced by extract"),
    city: str = typer.Option(..., "--city", "-c"),
):
    """Upsert extracted JSON into public.food_places_<slug>. Munich is food_places_munich."""
    import json
    from pathlib import Path
    from .supabase_uploader import SupabaseUploader

    path = Path(input_file)
    if not path.exists():
        raise typer.BadParameter(f"File not found: {input_file}")

    try:
        places = json.loads(path.read_text(encoding="utf-8"))
    except json.JSONDecodeError as exc:
        raise typer.BadParameter(f"Invalid JSON: {exc}") from exc

    if not isinstance(places, list):
        raise typer.BadParameter("Input JSON must contain a list of places")

    result = SupabaseUploader().upload(places, city)
    console.print(f"[green]Processed {result['processed']}; uploaded/updated {result['uploaded']}; skipped {result['failed']}[/green]")


@app.command("upload-csv")
def upload_csv(
    input_file: str = typer.Option(..., "--input", "-i", help="Flat CSV with one row per place"),
):
    """Split a CSV into public.food_places_<slug> tables. One city-named table is upload_city_csv.py."""
    from .upload_csv import upload_csv_file

    summary = upload_csv_file(input_file)
    console.print(
        f"[green]Uploaded {summary['uploaded']} places into {summary['cities']} city tables "
        f"({summary['skipped']} skipped).[/green]"
    )


@app.command("refresh-supabase")
def refresh_supabase(
    city: list[str] = typer.Option([], "--city", "-c", help="City to refresh; repeat for multiple cities"),
    categories: str = typer.Option(DEFAULT_CATEGORIES, "--categories"),
    force: bool = typer.Option(False, "--force", help="Ignore the 60-day freshness guard"),
):
    """Discover Google Places and upsert public.food_places_<slug> for each city."""
    from .refresh import build_job

    import os
    cities = list(city)
    if not cities:
        cities = [x.strip() for x in os.getenv("FOOD_DIRECTORY_CITIES", "").split(",") if x.strip()]
    if not cities:
        raise typer.BadParameter("Provide --city or FOOD_DIRECTORY_CITIES")

    category_list = [x.strip() for x in categories.split(",") if x.strip()]
    job, extractor = build_job()
    try:
        from rich.progress import Progress
        with Progress(console=console) as progress:
            task = progress.add_task("[green]Refreshing cities...", total=len(cities))
            for i, item in enumerate(cities):
                progress.update(task, description=f"[cyan]Refreshing {item} ({i+1}/{len(cities)})...")
                result = job.run_city(item, extractor, category_list, force=force)
                progress.console.print(f"[green]✓[/green] {item}: {result}")
                progress.advance(task)
    finally:
        extractor.google.close()
