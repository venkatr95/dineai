import { describe, expect, it } from "vitest";
import { citySlug, cityTableName, foodPlaceId, foodPlaceSlug } from "./food-city";
import { CATALOG_STAMP } from "./food-city";
import { mergeCatalog, mergeDirectoryContact } from "./food-catalog";
import { placesFromCsv } from "./munich-places";
import type { Restaurant } from "@dineai/types";

const CSV = [
  "name,category,cuisine_types,address,phone,email,website,delivery_platforms,google_rating,review_count,overview_review,google_maps_url,reviews_url",
  'Giorgia Trattoria,restaurant,Italian; Pizza,"Theresienstraße 1, 80333 München, Germany",+49 89 1,,https://giorgia.example,,,4.7,120,A trattoria.,https://maps.google.com/?cid=99,',
].join("\n");

describe("city tables", () => {
  it("uses one slug per city, including München districts", () => {
    expect(citySlug("München")).toBe("munich");
    expect(citySlug("München-Maxvorstadt")).toBe("munich");
    expect(citySlug("Munich")).toBe("munich");
    expect(citySlug("Köln")).toBe("koln");
    expect(citySlug("Düsseldorf")).toBe("dusseldorf");
    expect(cityTableName("Berlin")).toBe("food_places_berlin");
  });

  it("keeps the same place id the catalog already uses", () => {
    const place = placesFromCsv(CSV)[0];
    expect(place?.id).toBe(foodPlaceId("Munich", "Giorgia Trattoria", "Theresienstraße 1, 80333 München, Germany"));
    expect(place?.id).toBe("38eef828-f940-4cd1-ada1-b68240a7946a");
    expect(place?.slug).toBe(foodPlaceSlug("Giorgia Trattoria", place!.id));
  });
});

describe("catalog merge", () => {
  it("prefers admin edits and keeps database rows for untouched places", () => {
    const [place] = placesFromCsv(CSV);
    const remote = place!;
    const edited: Restaurant = { ...remote, name: "Edited Giorgia", updatedAt: "2026-10-12T00:00:00.000Z" };
    const created: Restaurant = {
      ...remote,
      id: "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa",
      name: "Admin House",
      dataSource: "admin",
      updatedAt: "2026-10-12T00:00:00.000Z",
    };
    const names = mergeCatalog([remote, edited, created], [remote]).map((row) => row.name).sort();
    expect(names).toEqual(["Admin House", "Edited Giorgia"]);
    expect(remote.updatedAt).toBe(CATALOG_STAMP);
    const berlin = mergeCatalog([created], [remote], { city: "Berlin" });
    expect(berlin).toEqual([]);
  });
});

describe("directory contact", () => {
  const food = { phone: "+498912345", email: "desk@example.com", website: "https://example.com/" };

  it("uses the directory phone for WhatsApp and email when no desk contact is saved", () => {
    const contact = mergeDirectoryContact("place-1", null, food);
    expect(contact?.whatsappNumber).toBe("+498912345");
    expect(contact?.whatsappAvailable).toBe(true);
    expect(contact?.email).toBe("desk@example.com");
    expect(contact?.emailAvailable).toBe(true);
    expect(contact?.website).toBe("https://example.com/");
    expect(contact?.phoneAvailable).toBe(true);
  });

  it("keeps a saved desk contact ahead of the directory", () => {
    const contact = mergeDirectoryContact(
      "place-1",
      {
        restaurantId: "place-1",
        phone: "+49111",
        whatsappNumber: "+49222",
        email: "saved@example.com",
        website: "https://saved.example/",
        contactSource: "manual",
        bookingAvailable: false,
        whatsappAvailable: false,
        emailAvailable: true,
        phoneAvailable: true,
        verifiedAt: null,
        createdAt: "2026-10-01T00:00:00.000Z",
        updatedAt: "2026-10-01T00:00:00.000Z",
      },
      food,
    );
    expect(contact?.whatsappNumber).toBe("+49222");
    expect(contact?.whatsappAvailable).toBe(false);
    expect(contact?.email).toBe("saved@example.com");
    expect(contact?.website).toBe("https://saved.example/");
  });
});
