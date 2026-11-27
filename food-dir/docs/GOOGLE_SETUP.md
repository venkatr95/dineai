# Google setup

1. Create a Google Cloud project.
2. Enable Places API (New).
3. Enable billing.
4. Create an API key.
5. Restrict the key according to your deployment architecture.
6. Put the key in `.env` as `GOOGLE_MAPS_API_KEY`.

The client uses:

- `POST /v1/places:searchText`
- `GET /v1/places/{place_id}`

The client always sends `X-Goog-FieldMask`.

For production, monitor quota and billing, and keep field masks minimal.
