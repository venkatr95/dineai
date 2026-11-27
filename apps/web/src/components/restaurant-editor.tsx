"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { ATMOSPHERES, CUISINES, MUNICH_CENTER, PLACE_CATEGORIES, placeCategory } from "@dineai/config";
import type { OpeningHours, Restaurant } from "@dineai/types";
import { reservationPolicyOf } from "@dineai/utils";
import { ApiError, api } from "@/lib/api";

const DAYS = ["mon", "tue", "wed", "thu", "fri", "sat", "sun"] as const;

type ContactDraft = {
  phone: string | null;
  whatsappNumber: string | null;
  email: string | null;
  website: string | null;
  contactSource: string;
  bookingAvailable: boolean;
  whatsappAvailable: boolean;
  emailAvailable: boolean;
  phoneAvailable: boolean;
  verifiedAt: string | null;
};

type ReviewDraft = {
  id: string;
  userId: string;
  rating: number;
  body: string;
  createdAt: string;
};

function daySpan(hours: OpeningHours | undefined, day: (typeof DAYS)[number]) {
  const span = hours?.[day]?.[0];
  return { open: span?.open ?? "", close: span?.close ?? "" };
}

function splitList(value: string) {
  return value
    .split(",")
    .map((item) => item.trim())
    .filter(Boolean);
}

export function RestaurantEditor({
  restaurant,
  contact,
  reviews,
}: {
  restaurant: Restaurant | null;
  contact: ContactDraft | null;
  reviews: ReviewDraft[];
}) {
  const router = useRouter();
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);
  const [photos, setPhotos] = useState<{ url: string; alt: string }[]>(
    restaurant?.photos.length ? restaurant.photos.map((photo) => ({ url: photo.url, alt: photo.alt })) : [{ url: "", alt: "" }],
  );
  const [hours, setHours] = useState(() => Object.fromEntries(DAYS.map((day) => [day, daySpan(restaurant?.openingHours, day)])));
  const [reviewRating, setReviewRating] = useState(5);
  const [reviewBody, setReviewBody] = useState("");
  const [reviewError, setReviewError] = useState<string | null>(null);

  function save(form: HTMLFormElement) {
    const data = new FormData(form);
    const holidayPolicy = String(data.get("holidayPolicy") || "unknown");
    const openingHours = {
      ...Object.fromEntries(
        DAYS.map((day) => {
          const open = hours[day]?.open ?? "";
          const close = hours[day]?.close ?? "";
          if (!open && !close) return [day, null];
          if (!open || !close) throw new Error(`Set both open and close for ${day}, or leave the day closed.`);
          return [day, [{ open, close }]];
        }),
      ),
      holidayPolicy: holidayPolicy === "closed" || holidayPolicy === "as_usual" ? holidayPolicy : "unknown",
      ...(restaurant?.openingHours.special ? { special: restaurant.openingHours.special } : {}),
    };
    const selectedCuisines = CUISINES.filter((cuisine) => data.get(`cuisine-${cuisine.id}`) === "on").map((cuisine) => cuisine.id);
    const website = String(data.get("website") ?? "").trim();
    const bookingUrl = String(data.get("bookingUrl") ?? "").trim();
    const phone = String(data.get("phone") ?? "").trim();
    return {
      name: String(data.get("name") ?? "").trim(),
      slug: String(data.get("slug") ?? "").trim(),
      description: String(data.get("description") ?? "").trim(),
      address: String(data.get("address") ?? "").trim(),
      city: String(data.get("city") ?? "").trim(),
      neighborhood: String(data.get("neighborhood") ?? "").trim(),
      latitude: Number(data.get("latitude")),
      longitude: Number(data.get("longitude")),
      priceLevel: Number(data.get("priceLevel")),
      typicalSpendMin: Math.round(Number(data.get("typicalSpendMin") || 0)),
      typicalSpendMax: Math.round(Number(data.get("typicalSpendMax") || 0)),
      category: String(data.get("category") ?? "restaurant"),
      cuisines: [...selectedCuisines, ...splitList(String(data.get("extraCuisines") ?? ""))],
      features: (() => {
        const tags = splitList(String(data.get("features") ?? "")).filter(
          (tag) => tag !== "reservation-not-required" && tag !== "reservation-optional",
        );
        const policy = String(data.get("reservationPolicy") || "required");
        if (policy === "not_required") tags.push("reservation-not-required");
        if (policy === "optional") tags.push("reservation-optional");
        return tags;
      })(),
      atmospheres: ATMOSPHERES.filter((item) => data.get(`atmosphere-${item.id}`) === "on").map((item) => item.id),
      dietary: splitList(String(data.get("dietary") ?? "")),
      openingHours,
      photos: photos.filter((photo) => photo.url.trim() && photo.alt.trim()).map((photo) => ({ url: photo.url.trim(), alt: photo.alt.trim() })),
      menuHighlights: String(data.get("menu") ?? "")
        .split(/\n/)
        .map((line) => line.trim())
        .filter(Boolean),
      bookingProvider: data.get("bookingProvider") === "external" ? "external" : "dineai",
      bookingUrl: bookingUrl || null,
      phone: phone || null,
      website: website || null,
      published: data.get("published") === "on",
      externalId: restaurant?.externalId ?? null,
      managerUserId: String(data.get("managerUserId") ?? "").trim() || null,
      contact: {
        phone: String(data.get("contactPhone") ?? "").trim() || null,
        whatsappNumber: String(data.get("whatsappNumber") ?? "").trim() || null,
        email: String(data.get("contactEmail") ?? "").trim() || null,
        website: String(data.get("contactWebsite") ?? "").trim() || null,
        contactSource: String(data.get("contactSource") ?? "").trim() || "admin",
        bookingAvailable: data.get("bookingAvailable") === "on",
        whatsappAvailable: data.get("whatsappAvailable") === "on",
        emailAvailable: data.get("emailAvailable") === "on",
        phoneAvailable: data.get("phoneAvailable") === "on",
        verified: data.get("verified") === "on",
      },
    };
  }

  return (
    <div className="space-y-10">
      <form
        className="space-y-8"
        onSubmit={(event) => {
          event.preventDefault();
          setError(null);
          setPending(true);
          try {
            const body = save(event.currentTarget);
            const endpoint = restaurant ? `/api/admin/restaurants/${restaurant.id}` : "/api/admin/restaurants";
            api<{ restaurant: Restaurant }>(endpoint, { method: restaurant ? "PUT" : "POST", body: JSON.stringify(body) })
              .then((result) => {
                if (!restaurant) router.push(`/admin/catalog/${result.restaurant.id}`);
                else router.refresh();
              })
              .catch((reason: unknown) => setError(reason instanceof ApiError ? reason.message : "Could not save the restaurant."))
              .finally(() => setPending(false));
          } catch (reason) {
            setPending(false);
            setError(reason instanceof Error ? reason.message : "Check the form and try again.");
          }
        }}
      >
        <section className="grid gap-4 rounded-[28px] bg-white p-5 sm:grid-cols-2">
          <h2 className="serif text-3xl text-plum sm:col-span-2">House</h2>
          <label className="text-sm">
            Name
            <input name="name" required defaultValue={restaurant?.name ?? ""} className="mt-1 w-full rounded-2xl border border-line px-3 py-2" />
          </label>
          <label className="text-sm">
            Slug
            <input name="slug" defaultValue={restaurant?.slug ?? ""} placeholder="Filled from the name if empty" className="mt-1 w-full rounded-2xl border border-line px-3 py-2" />
          </label>
          <label className="text-sm sm:col-span-2">
            Description
            <textarea name="description" rows={4} defaultValue={restaurant?.description ?? ""} className="mt-1 w-full rounded-2xl border border-line px-3 py-2" />
          </label>
          <label className="text-sm sm:col-span-2">
            Address
            <input name="address" defaultValue={restaurant?.address ?? ""} className="mt-1 w-full rounded-2xl border border-line px-3 py-2" />
          </label>
          <label className="text-sm">
            City
            <input name="city" required defaultValue={restaurant?.city ?? "Munich"} className="mt-1 w-full rounded-2xl border border-line px-3 py-2" />
          </label>
          <label className="text-sm">
            Neighborhood
            <input name="neighborhood" defaultValue={restaurant?.neighborhood ?? ""} className="mt-1 w-full rounded-2xl border border-line px-3 py-2" />
          </label>
          <label className="text-sm">
            Latitude
            <input name="latitude" required type="number" step="any" defaultValue={restaurant?.latitude ?? MUNICH_CENTER.latitude} className="mt-1 w-full rounded-2xl border border-line px-3 py-2" />
          </label>
          <label className="text-sm">
            Longitude
            <input name="longitude" required type="number" step="any" defaultValue={restaurant?.longitude ?? MUNICH_CENTER.longitude} className="mt-1 w-full rounded-2xl border border-line px-3 py-2" />
          </label>
          <label className="text-sm">
            Price level
            <select name="priceLevel" defaultValue={String(restaurant?.priceLevel ?? 2)} className="mt-1 w-full rounded-2xl border border-line px-3 py-2">
              <option value="1">€</option>
              <option value="2">€€</option>
              <option value="3">€€€</option>
              <option value="4">€€€€</option>
            </select>
          </label>
          <label className="text-sm">
            Typical spend, min–max €
            <span className="mt-1 flex gap-2">
              <input name="typicalSpendMin" type="number" min="0" defaultValue={restaurant?.typicalSpendMin ?? 25} className="w-full rounded-2xl border border-line px-3 py-2" />
              <input name="typicalSpendMax" type="number" min="0" defaultValue={restaurant?.typicalSpendMax ?? 60} className="w-full rounded-2xl border border-line px-3 py-2" />
            </span>
          </label>
          <label className="flex items-center gap-2 text-sm sm:col-span-2">
            <input name="published" type="checkbox" defaultChecked={restaurant?.published ?? false} />
            Published in search and on the city page
          </label>
          <label className="text-sm sm:col-span-2">
            Manager user id
            <input name="managerUserId" defaultValue={restaurant?.managerUserId ?? ""} className="mt-1 w-full rounded-2xl border border-line px-3 py-2" />
          </label>
        </section>

        <section className="rounded-[28px] bg-white p-5">
          <h2 className="serif text-3xl text-plum">Menu</h2>
          <p className="mt-2 text-sm text-muted">One dish or set per line. This is what guests see on the restaurant page.</p>
          <textarea
            name="menu"
            rows={8}
            defaultValue={(restaurant?.menuHighlights ?? []).join("\n")}
            className="mt-3 w-full rounded-2xl border border-line px-3 py-2"
            placeholder={"Duck breast, cherry, turnip\nComté soufflé"}
          />
        </section>

        <section className="rounded-[28px] bg-white p-5">
          <h2 className="serif text-3xl text-plum">Kitchen and room</h2>
          <fieldset className="mt-4">
            <legend className="text-sm">Cuisines</legend>
            <div className="mt-2 flex flex-wrap gap-3">
              {CUISINES.map((cuisine) => (
                <label key={cuisine.id} className="flex items-center gap-2 text-sm">
                  <input name={`cuisine-${cuisine.id}`} type="checkbox" defaultChecked={restaurant?.cuisines.includes(cuisine.id)} />
                  {cuisine.label}
                </label>
              ))}
            </div>
          </fieldset>
          <label className="mt-4 block text-sm">
            Other cuisines, comma separated
            <input name="extraCuisines" defaultValue={(restaurant?.cuisines ?? []).filter((id) => !CUISINES.some((cuisine) => cuisine.id === id)).join(", ")} className="mt-1 w-full rounded-2xl border border-line px-3 py-2" />
          </label>
          <fieldset className="mt-4">
            <legend className="text-sm">Atmosphere</legend>
            <div className="mt-2 flex flex-wrap gap-3">
              {ATMOSPHERES.map((item) => (
                <label key={item.id} className="flex items-center gap-2 text-sm">
                  <input name={`atmosphere-${item.id}`} type="checkbox" defaultChecked={restaurant?.atmospheres.includes(item.id)} />
                  {item.label}
                </label>
              ))}
            </div>
          </fieldset>
          <label className="mt-4 block text-sm">
            Place type
            <select name="category" defaultValue={placeCategory(restaurant ?? {})} className="mt-1 w-full rounded-2xl border border-line px-3 py-2">
              {PLACE_CATEGORIES.map((item) => (
                <option key={item.id} value={item.id}>
                  {item.label}
                </option>
              ))}
            </select>
          </label>
          <label className="mt-4 block text-sm">
            Features, comma separated
            <input name="features" defaultValue={(restaurant?.features ?? []).join(", ")} className="mt-1 w-full rounded-2xl border border-line px-3 py-2" />
          </label>
          <label className="mt-4 block text-sm">
            Dietary tags, comma separated
            <input name="dietary" defaultValue={(restaurant?.dietary ?? []).join(", ")} className="mt-1 w-full rounded-2xl border border-line px-3 py-2" />
          </label>
        </section>

        <section className="rounded-[28px] bg-white p-5">
          <h2 className="serif text-3xl text-plum">Hours</h2>
          <p className="mt-2 text-sm text-muted">Leave a day blank when the house is closed. Use 24-hour times, such as 18:00 and 22:30. Public holidays use the policy below unless a specific date is stored.</p>
          <div className="mt-4 grid gap-3 sm:grid-cols-2">
            <label className="text-sm">
              Reservations
              <select name="reservationPolicy" defaultValue={reservationPolicyOf(restaurant ?? { features: [], cuisines: [] })} className="mt-1 w-full rounded-2xl border border-line px-3 py-2">
                <option value="required">Takes reservations</option>
                <option value="optional">Reservation optional</option>
                <option value="not_required">Reservation not required</option>
              </select>
            </label>
            <label className="text-sm">
              Public holidays
              <select name="holidayPolicy" defaultValue={restaurant?.openingHours.holidayPolicy ?? "unknown"} className="mt-1 w-full rounded-2xl border border-line px-3 py-2">
                <option value="unknown">Hours not listed</option>
                <option value="closed">Closed</option>
                <option value="as_usual">Usual weekday hours</option>
              </select>
            </label>
          </div>
          <ul className="mt-4 space-y-2">
            {DAYS.map((day) => (
              <li key={day} className="flex flex-wrap items-center gap-2 text-sm">
                <span className="w-12 uppercase text-muted">{day}</span>
                <label>
                  <span className="sr-only">{day} opens</span>
                  <input
                    value={hours[day]?.open ?? ""}
                    onChange={(event) => setHours((current) => ({ ...current, [day]: { open: event.target.value, close: current[day]?.close ?? "" } }))}
                    placeholder="18:00"
                    pattern="^$|^\d{2}:\d{2}$"
                    className="w-28 rounded-2xl border border-line px-3 py-2"
                  />
                </label>
                <label>
                  <span className="sr-only">{day} closes</span>
                  <input
                    value={hours[day]?.close ?? ""}
                    onChange={(event) => setHours((current) => ({ ...current, [day]: { open: current[day]?.open ?? "", close: event.target.value } }))}
                    placeholder="22:30"
                    pattern="^$|^\d{2}:\d{2}$"
                    className="w-28 rounded-2xl border border-line px-3 py-2"
                  />
                </label>
              </li>
            ))}
          </ul>
        </section>

        <section className="rounded-[28px] bg-white p-5">
          <h2 className="serif text-3xl text-plum">Photos</h2>
          <ul className="mt-4 space-y-3">
            {photos.map((photo, index) => (
              <li key={index} className="grid gap-2 sm:grid-cols-2">
                <label className="text-sm">
                  Image URL
                  <input
                    value={photo.url}
                    onChange={(event) => setPhotos((current) => current.map((item, itemIndex) => (itemIndex === index ? { ...item, url: event.target.value } : item)))}
                    className="mt-1 w-full rounded-2xl border border-line px-3 py-2"
                  />
                </label>
                <label className="text-sm">
                  Alt text
                  <input
                    value={photo.alt}
                    onChange={(event) => setPhotos((current) => current.map((item, itemIndex) => (itemIndex === index ? { ...item, alt: event.target.value } : item)))}
                    className="mt-1 w-full rounded-2xl border border-line px-3 py-2"
                  />
                </label>
              </li>
            ))}
          </ul>
          <button className="mt-3 text-sm text-plum underline" type="button" onClick={() => setPhotos((current) => [...current, { url: "", alt: "" }])}>
            Add a photo
          </button>
        </section>

        <section className="grid gap-4 rounded-[28px] bg-white p-5 sm:grid-cols-2">
          <h2 className="serif text-3xl text-plum sm:col-span-2">Booking and contact</h2>
          <label className="text-sm">
            Booking desk
            <select name="bookingProvider" defaultValue={restaurant?.bookingProvider ?? "dineai"} className="mt-1 w-full rounded-2xl border border-line px-3 py-2">
              <option value="dineai">DineAI</option>
              <option value="external">External</option>
            </select>
          </label>
          <label className="text-sm">
            Booking URL
            <input name="bookingUrl" type="url" defaultValue={restaurant?.bookingUrl ?? ""} className="mt-1 w-full rounded-2xl border border-line px-3 py-2" />
          </label>
          <label className="text-sm">
            Public phone
            <input name="phone" defaultValue={restaurant?.phone ?? ""} className="mt-1 w-full rounded-2xl border border-line px-3 py-2" />
          </label>
          <label className="text-sm">
            Public website
            <input name="website" type="url" defaultValue={restaurant?.website ?? ""} className="mt-1 w-full rounded-2xl border border-line px-3 py-2" />
          </label>
          <label className="text-sm">
            Reservation phone
            <input name="contactPhone" defaultValue={contact?.phone ?? ""} className="mt-1 w-full rounded-2xl border border-line px-3 py-2" />
          </label>
          <label className="text-sm">
            WhatsApp number
            <input name="whatsappNumber" defaultValue={contact?.whatsappNumber ?? ""} className="mt-1 w-full rounded-2xl border border-line px-3 py-2" />
          </label>
          <label className="text-sm">
            Reservation email
            <input name="contactEmail" type="email" defaultValue={contact?.email ?? ""} className="mt-1 w-full rounded-2xl border border-line px-3 py-2" />
          </label>
          <label className="text-sm">
            Contact website
            <input name="contactWebsite" type="url" defaultValue={contact?.website ?? ""} className="mt-1 w-full rounded-2xl border border-line px-3 py-2" />
          </label>
          <label className="text-sm sm:col-span-2">
            Contact source
            <input name="contactSource" defaultValue={contact?.contactSource ?? "admin"} className="mt-1 w-full rounded-2xl border border-line px-3 py-2" />
          </label>
          <label className="flex items-center gap-2 text-sm"><input name="phoneAvailable" type="checkbox" defaultChecked={contact?.phoneAvailable ?? false} /> Phone can be offered</label>
          <label className="flex items-center gap-2 text-sm"><input name="whatsappAvailable" type="checkbox" defaultChecked={contact?.whatsappAvailable ?? false} /> WhatsApp can be offered</label>
          <label className="flex items-center gap-2 text-sm"><input name="emailAvailable" type="checkbox" defaultChecked={contact?.emailAvailable ?? false} /> Email can be offered</label>
          <label className="flex items-center gap-2 text-sm"><input name="bookingAvailable" type="checkbox" defaultChecked={contact?.bookingAvailable ?? false} /> Direct booking is available</label>
          <label className="flex items-center gap-2 text-sm sm:col-span-2">
            <input name="verified" type="checkbox" defaultChecked={Boolean(contact?.verifiedAt)} />
            Contact details are verified{contact?.verifiedAt ? ` (${contact.verifiedAt.slice(0, 10)})` : ""}
          </label>
        </section>

        {error ? <p className="text-sm text-coral">{error}</p> : null}
        <button className="rounded-full bg-coral px-5 py-3 text-white disabled:opacity-60" type="submit" disabled={pending}>
          {pending ? "Saving…" : restaurant ? "Save restaurant" : "Add restaurant"}
        </button>
      </form>

      {restaurant ? (
        <section className="rounded-[28px] bg-white p-5">
          <h2 className="serif text-3xl text-plum">Reviews</h2>
          <p className="mt-2 text-sm text-muted">Guest notes stay attached to the person who wrote them. A new note is posted as your admin account.</p>
          <ul className="mt-4 space-y-4">
            {reviews.length === 0 ? <li className="text-sm text-muted">No reviews yet.</li> : null}
            {reviews.map((review) => (
              <li key={review.id}>
                <ReviewRow review={review} restaurantId={restaurant.id} />
              </li>
            ))}
          </ul>
          <form
            className="mt-6 space-y-3 border-t border-line pt-4"
            onSubmit={(event) => {
              event.preventDefault();
              setReviewError(null);
              api(`/api/admin/restaurants/${restaurant.id}/reviews`, {
                method: "POST",
                body: JSON.stringify({ rating: reviewRating, body: reviewBody }),
              })
                .then(() => {
                  setReviewBody("");
                  router.refresh();
                })
                .catch((reason: unknown) => setReviewError(reason instanceof Error ? reason.message : "Could not save the review."));
            }}
          >
            <h3 className="text-sm text-plum">Add a review</h3>
            <label className="block text-sm">
              Rating
              <select value={reviewRating} onChange={(event) => setReviewRating(Number(event.target.value))} className="mt-1 rounded-2xl border border-line px-3 py-2">
                {[5, 4, 3, 2, 1].map((rating) => (
                  <option key={rating} value={rating}>{rating} / 5</option>
                ))}
              </select>
            </label>
            <label className="block text-sm">
              Note
              <textarea value={reviewBody} onChange={(event) => setReviewBody(event.target.value)} required minLength={2} rows={3} className="mt-1 w-full rounded-2xl border border-line px-3 py-2" />
            </label>
            {reviewError ? <p className="text-sm text-coral">{reviewError}</p> : null}
            <button className="rounded-full border border-line px-4 py-2 text-sm" type="submit">Post review</button>
          </form>
        </section>
      ) : null}
    </div>
  );
}

function ReviewRow({ review, restaurantId }: { review: ReviewDraft; restaurantId: string }) {
  const router = useRouter();
  const [rating, setRating] = useState(review.rating);
  const [body, setBody] = useState(review.body);
  const [error, setError] = useState<string | null>(null);
  return (
    <form
      className="rounded-2xl border border-line p-3"
      onSubmit={(event) => {
        event.preventDefault();
        setError(null);
        api(`/api/admin/reviews/${review.id}`, {
          method: "PATCH",
          body: JSON.stringify({ restaurantId, rating, body }),
        })
          .then(() => router.refresh())
          .catch((reason: unknown) => setError(reason instanceof Error ? reason.message : "Could not update the review."));
      }}
    >
      <p className="text-xs text-muted">{review.createdAt.slice(0, 10)} · {review.userId}</p>
      <label className="mt-2 block text-sm">
        Rating
        <select value={rating} onChange={(event) => setRating(Number(event.target.value))} className="mt-1 rounded-2xl border border-line px-3 py-2">
          {[5, 4, 3, 2, 1].map((value) => (
            <option key={value} value={value}>{value} / 5</option>
          ))}
        </select>
      </label>
      <label className="mt-2 block text-sm">
        Note
        <textarea value={body} onChange={(event) => setBody(event.target.value)} rows={3} className="mt-1 w-full rounded-2xl border border-line px-3 py-2" />
      </label>
      {error ? <p className="mt-2 text-sm text-coral">{error}</p> : null}
      <div className="mt-2 flex gap-3">
        <button className="rounded-full bg-plum px-3 py-1 text-sm text-white" type="submit">Save review</button>
        <button
          className="text-sm text-coral underline"
          type="button"
          onClick={() => {
            setError(null);
            api(`/api/admin/reviews/${review.id}`, { method: "DELETE" })
              .then(() => router.refresh())
              .catch((reason: unknown) => setError(reason instanceof Error ? reason.message : "Could not delete the review."));
          }}
        >
          Delete review
        </button>
      </div>
    </form>
  );
}
