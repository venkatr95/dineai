# Operations

## Large cities

The project runs several category queries. Each query can return up to three pages of 20 results. This is intentionally bounded. Run neighborhood-level jobs if you need broad geographic coverage.

## Caching

For production, put a cache in front of Text Search and Place Details keyed by `(city, query)` and `place_id`. Respect Google's current retention and attribution terms before persisting Google data.

## Retries

Network timeouts and transient network errors retry with exponential backoff. HTTP 4xx errors are surfaced because they generally require configuration or request changes.

## Monitoring

Track:

- requests per method
- error rates
- number of unique place IDs
- places enriched
- missing email rate
- delivery evidence rate
- review sample size
- API cost/quota

## Security

Never commit `.env`. Restrict API keys and rotate them if exposed.
