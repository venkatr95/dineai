# Enrichment strategy

## Website

`WebsiteEnricher` fetches the business's public website and looks for:

- `mailto:` email addresses
- explicit delivery-platform references/links
- explicit offer/deal/special/buffet links

It does not infer an email address from a domain and does not claim a delivery platform without evidence.

## Adding a delivery provider

Implement `Enricher` and append a normalized platform name plus a source URL to `place.delivery.platforms` and `place.delivery.evidence`.

## Adding an offers provider

Implement `Enricher` and append `Offer` records. Keep offer title, description, URL and source so downstream users can distinguish verified offers from generic category labels.
