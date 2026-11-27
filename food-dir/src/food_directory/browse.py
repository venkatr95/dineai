"""Write a single HTML file that browses places with category tabs and pages of 10."""

from __future__ import annotations

import csv
import html as html_lib
import json
from pathlib import Path

from .categories import PLACE_CATEGORIES, normalize_category


def load_browse_rows(path: Path) -> list[dict]:
    if path.suffix.lower() == ".csv":
        rows = []
        with path.open(encoding="utf-8-sig", newline="") as handle:
            for row in csv.DictReader(handle):
                name = (row.get("name") or "").strip()
                if not name:
                    continue
                rows.append(
                    {
                        "name": name,
                        "category": normalize_category(row.get("category")),
                        "address": (row.get("address") or "").strip(),
                        "phone": (row.get("phone") or "").strip(),
                        "website": (row.get("website") or "").strip(),
                        "rating": (row.get("google_rating") or "").strip(),
                    }
                )
        return rows
    payload = json.loads(path.read_text(encoding="utf-8"))
    if not isinstance(payload, list):
        raise ValueError("JSON browse input must be a list of places")
    rows = []
    for place in payload:
        if not isinstance(place, dict):
            continue
        name = str(place.get("name") or "").strip()
        if not name:
            continue
        google = place.get("google") if isinstance(place.get("google"), dict) else {}
        rows.append(
            {
                "name": name,
                "category": normalize_category(place.get("category") if isinstance(place.get("category"), str) else None),
                "address": str(place.get("address") or ""),
                "phone": str(place.get("phone") or ""),
                "website": str(place.get("website") or ""),
                "rating": "" if google.get("rating") is None else str(google.get("rating")),
            }
        )
    return rows


def write_browse_html(rows: list[dict], output: Path, title: str) -> None:
    payload = json.dumps(rows, ensure_ascii=False).replace("<", "\\u003c")
    tabs = json.dumps([{"id": category_id, "label": label} for category_id, label in PLACE_CATEGORIES])
    safe_title = html_lib.escape(title)
    html = f"""<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <title>{safe_title}</title>
  <style>
    body {{ margin: 0; font-family: Georgia, serif; background: #fff9f4; color: #211f22; }}
    main {{ max-width: 880px; margin: 0 auto; padding: 32px 20px 64px; }}
    h1 {{ font-weight: 400; font-size: 42px; color: #321b35; margin: 0 0 8px; }}
    p.note {{ color: #6e6570; }}
    .tabs, .sizes {{ display: flex; gap: 8px; overflow-x: auto; padding-bottom: 8px; }}
    button {{ font: inherit; border-radius: 999px; border: 1px solid #e8dcd4; background: #fff; color: #321b35; padding: 8px 14px; cursor: pointer; }}
    button[aria-selected="true"], button.active {{ background: #321b35; color: #fff; border-color: #321b35; }}
    .bar {{ display: flex; justify-content: space-between; gap: 12px; align-items: center; flex-wrap: wrap; margin: 16px 0; color: #6e6570; font-family: Inter, sans-serif; font-size: 14px; }}
    article {{ background: #fff; border-radius: 24px; padding: 16px 18px; margin: 10px 0; }}
    article h2 {{ margin: 6px 0; font-size: 26px; color: #321b35; font-weight: 400; }}
    article p {{ margin: 4px 0; color: #6e6570; font-family: Inter, sans-serif; font-size: 14px; }}
    .kind {{ font-family: Inter, sans-serif; font-size: 12px; background: #ffe7dc; color: #321b35; border-radius: 999px; padding: 2px 8px; }}
  </style>
</head>
<body>
  <main>
    <h1>{safe_title}</h1>
    <p class="note">Place type is a tab. Long lists show 10 at a time.</p>
    <div id="tabs" class="tabs" role="tablist"></div>
    <div class="bar">
      <span id="summary"></span>
      <span id="sizes" class="sizes"></span>
    </div>
    <div id="list"></div>
    <div class="bar" id="pager">
      <button type="button" id="prev">Previous</button>
      <span id="page"></span>
      <button type="button" id="next">Next</button>
    </div>
  </main>
  <script>
    const PLACES = {payload};
    const TABS = {tabs};
    const SIZES = [10, 20, 30, 50, 100];
    let category = "all";
    let page = 1;
    let pageSize = 10;
    const tabs = document.getElementById("tabs");
    const list = document.getElementById("list");
    const summary = document.getElementById("summary");
    const pageLabel = document.getElementById("page");
    const sizes = document.getElementById("sizes");

    function counts() {{
      const map = {{}};
      for (const place of PLACES) map[place.category] = (map[place.category] || 0) + 1;
      return map;
    }}

    function filtered() {{
      return category === "all" ? PLACES : PLACES.filter((place) => place.category === category);
    }}

    function renderTabs() {{
      const tally = counts();
      const items = [{{ id: "all", label: "All", count: PLACES.length }}];
      for (const tab of TABS) {{
        if ((tally[tab.id] || 0) > 0 || category === tab.id) items.push({{ ...tab, count: tally[tab.id] || 0 }});
      }}
      for (const id of Object.keys(tally)) {{
        if (!TABS.some((tab) => tab.id === id)) items.push({{ id, label: id, count: tally[id] }});
      }}
      tabs.replaceChildren();
      for (const tab of items) {{
        const button = document.createElement("button");
        button.type = "button";
        button.setAttribute("role", "tab");
        button.setAttribute("aria-selected", tab.id === category ? "true" : "false");
        button.textContent = tab.label + " · " + tab.count;
        button.addEventListener("click", () => {{ category = tab.id; page = 1; render(); }});
        tabs.appendChild(button);
      }}
    }}

    function render() {{
      renderTabs();
      const rows = filtered();
      const pages = Math.max(1, Math.ceil(rows.length / pageSize));
      page = Math.min(page, pages);
      const start = (page - 1) * pageSize;
      const slice = rows.slice(start, start + pageSize);
      summary.textContent = rows.length ? "Showing " + (start + 1) + "–" + Math.min(rows.length, start + pageSize) + " of " + rows.length : "No places in this category.";
      const showControls = rows.length > 10;
      sizes.hidden = !showControls;
      document.getElementById("pager").hidden = !showControls;
      pageLabel.textContent = "Page " + page + " of " + pages;
      document.getElementById("prev").disabled = page <= 1;
      document.getElementById("next").disabled = page >= pages;
      sizes.replaceChildren();
      for (const size of SIZES) {{
        const button = document.createElement("button");
        button.type = "button";
        button.textContent = String(size);
        button.className = size === pageSize ? "active" : "";
        button.addEventListener("click", () => {{ pageSize = size; page = 1; render(); }});
        sizes.appendChild(button);
      }}
      list.replaceChildren();
      for (const place of slice) {{
        const card = document.createElement("article");
        const kind = document.createElement("span");
        kind.className = "kind";
        kind.textContent = place.category;
        const title = document.createElement("h2");
        title.textContent = place.name;
        card.append(kind, title);
        for (const line of [place.address, place.phone, place.website, place.rating ? place.rating + " on Google" : ""]) {{
          if (!line) continue;
          const paragraph = document.createElement("p");
          paragraph.textContent = line;
          card.appendChild(paragraph);
        }}
        list.appendChild(card);
      }}
    }}

    document.getElementById("prev").addEventListener("click", () => {{ page = Math.max(1, page - 1); render(); }});
    document.getElementById("next").addEventListener("click", () => {{ page += 1; render(); }});
    render();
  </script>
</body>
</html>
"""
    output.parent.mkdir(parents=True, exist_ok=True)
    output.write_text(html, encoding="utf-8")
