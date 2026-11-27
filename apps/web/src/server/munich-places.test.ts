import { describe, expect, it } from "vitest";
import { isMunichLocality, placesFromCsv } from "./munich-places";

const CSV = [
  "name,category,cuisine_types,address,phone,email,website,delivery_platforms,google_rating,review_count,overview_review,google_maps_url,reviews_url",
  'Giorgia Trattoria,restaurant,Italian; Pizza,"Theresienstraße 1, 80333 München, Germany",+49 89 1,,https://giorgia.example,,,4.7,120,A trattoria.,https://maps.google.com/?cid=99,',
  'Hofbräu Berlin,restaurant,,"Karl-Liebknecht-Str. 30, 10178 Berlin, Germany",,,,, ,4.3,10,Berlin.,,',
  'Steinheil 16,restaurant,,"Steinheilstraße 16, 80333 München-Maxvorstadt, Germany",,,,, ,4.6,30,Maxvorstadt.,,',
].join("\n");

describe("Munich place filter", () => {
  it("keeps addresses whose city is München and drops other cities", () => {
    const places = placesFromCsv(CSV);
    expect(places.map((place) => place.name).sort()).toEqual(["Giorgia Trattoria", "Steinheil 16"]);
    expect(places.every((place) => place.city === "Munich")).toBe(true);
    expect(places.find((place) => place.name === "Steinheil 16")?.neighborhood).toBe("Maxvorstadt");
    expect(places.find((place) => place.name === "Giorgia Trattoria")?.cuisines).toContain("italian");
  });

  it("recognises München districts as the same city", () => {
    expect(isMunichLocality("München")).toBe(true);
    expect(isMunichLocality("München-Maxvorstadt")).toBe(true);
    expect(isMunichLocality("Munich")).toBe(true);
    expect(isMunichLocality("Berlin")).toBe(false);
  });
});
