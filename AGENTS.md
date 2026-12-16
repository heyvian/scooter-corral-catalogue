# Calgary scooter corral catalogue — Codex build brief

Build the website in https://github.com/heyvian/scooter-corral-catalogue. Start by reading this file and inspecting the repository. Implement and test a working mobile website. The main field task is to get to the closest unvisited corral, photograph the artwork, save the observation, then find the next one. The public catalogue should let artists and neighbours find an installation even when its artist is unknown.

## Get locations directly from scooter operators

The website must fetch live operator GBFS feeds itself. Do not rely on PDFs, Google Maps, manual imports, the earlier HTML map, a checked-in station list or hardcoded coordinates. Use a small same-origin server endpoint or scheduled function to retrieve, validate, normalize and cache the public feeds, avoiding browser CORS issues. No scraping private app endpoints. Discover feeds by name under data.en.feeds for these GBFS v2 responses. Follow the advertised URLs on refresh. Recheck GBFS version and available languages if the response changes.

- Registry used to discover both Calgary systems — https://raw.githubusercontent.com/MobilityData/gbfs/master/systems.csv
- Lime Calgary discovery — https://data.lime.bike/api/partners/v2/gbfs/calgary/gbfs.json
- Lime station_information — https://data.lime.bike/api/partners/v2/gbfs/calgary/station_information
- Lime system_information — https://data.lime.bike/api/partners/v2/gbfs/calgary/system_information
- Lime geofencing_zones — https://data.lime.bike/api/partners/v2/gbfs/calgary/geofencing_zones
- Bird Calgary discovery — https://mds.bird.co/gbfs/v2/public/calgary/gbfs.json
- Bird station_information — https://mds.bird.co/gbfs/v2/public/calgary/station_information.json
- Bird geofencing_zones — https://mds.bird.co/gbfs/v2/public/calgary/geofencing_zones.json

The key discovery was in Lime station_information. Read data.stations and select stations whose name contains the substring "corral" case-insensitively. Match [CORRAL], [Corral] and unbracketed CORRAL with a suffix. Ignore deployment mats, generic parking, vehicle GPS locations and geofence polygons as standalone evidence. Do not exclude virtual stations. Preserve station_id, provider, original name, lat, lon, corner notes, capacity if present, feed last_updated and retrieval time. GeoJSON coordinates are [lon, lat]. Validate ranges and flag suspicious records. Split the neighbourhood from the first " - " when present. Keep raw names intact alongside display titles.

Observed 2026-12-16 22:22:03 UTC, Lime GBFS 2.2 returned 395 stations, 67 name matches, 41 marked BELTLINE plus one 17 Ave at 6 St SW marked DOWNTOWN. The initial 42-stop central filter used BELTLINE or a location label starting with "17 Ave". Bird GBFS 2.3 returned an empty stations array. Treat those counts as historical checks only. Never force counts or treat a missing station as proof of removal. Show all Calgary by default with an optional central filter. Treat each provider pin as a candidate. It does not prove a physical corral, artwork, or attribution. Distinct corners at the same intersection matter.

Respect provider terms, TTL, rate limits and attribution. Lime identifies https://www.li.me/gbfs-terms in system_information. Review current terms for both providers before public display, persistence or redistribution. Keep public feed data separate from independently documented observations. Never commit snapshots, secrets, uploads or personal location data. Use timeouts, backoff, deduplicated fetches and last good cache where permitted. Display freshness, provider errors and offline state. Handle empty/malformed feeds without destroying catalogue records. Use provider + station_id for feed identity, stable internal site IDs for catalogue history and human review for merges, moved pins and ID changes. Allow manual observations for missing corrals.

## Field experience

1. Design for one-handed use outdoors on Android and iOS. Start with a prominent “Find nearest unvisited” action. Request geolocation on demand over HTTPS. Show accuracy, support manual origin placement, and avoid recording the user's movement history.
2. Render a native web map with Leaflet or MapLibre and an appropriately licensed basemap. The operator APIs supply destinations. They don't supply pedestrian routes. Use a walking router such as Valhalla with pedestrian costing or a provider with a walking matrix and directions. Keep navigation in the site. No Google Maps dependency or external directions handoff.
3. Rank eligible stops by shortest walkable route distance from the current position. Use a pedestrian matrix in batches or distance lower bounds to avoid missing closer reachable sites across barriers. Exclude unreachable results. Show route geometry, walking distance, ETA, next maneuver and full steps. Recalculate on meaningful deviation and after saving, skipping or changing filters. Avoid jumping targets during navigation. Offer a list of alternatives and manual pin selection. If routing fails, clearly label straight-line estimates and omit invented walking instructions.
4. Keep personal visited, skipped for this outing and revisit states separate from public documentation status. Include undo, resume and an option to prioritize undocumented sites. Saving a visit should offer the next nearest eligible destination. Show a useful completion state. Do not require GPS proximity to submit, especially when GPS drifts.
5. On arrival offer camera capture and gallery uploads, multiple photos for different sides/panels, preview, retake, short notes, date, optional artist name or credit photo and pin correction. Support “artwork present”, “no artwork”, “couldn't find corral” and “removed or relocated”. A missed sighting is not a deletion. Persist drafts and queued uploads in IndexedDB, retry with idempotency keys and show pending, failed or synced state. A failed upload must not lose a photo or mark it published.

## Shared catalogue

- Provide a photo grid and map, public permalink per site and artwork, search by artist, street, neighbourhood and visual description, filters for unidentified work and date, and a simple attribution/correction form. Let artists browse photographs without signing in. Include photographer credit preferences, image descriptions and a correction/removal contact.
- Model sites, operator references, installations with date ranges, observations, photos, artists, attribution evidence and personal progress separately. One installation may have multiple panels, artists and photographs. Preserve previous installations when art changes. Show date last seen. Use “Unknown artist” until evidence is reviewed. Never infer authorship from an artist roster or visual similarity alone.
- Start with an authenticated curator and public read-only approved entries. Add moderated community submissions. Use durable storage such as Postgres/PostGIS and private object storage with access policies. Validate file content, sizes and dimensions server-side, handle phone photo orientation, remove EXIF including GPS, generate thumbnails, and review for faces, licence plates, rights and consent before publication. Publish the site location only. Protect write endpoints, rate-limit uploads and keep privileged keys server-side. Explain any location sharing with the routing service.
- Keep a clear boundary between public catalogue data and private user progress. Use accessible controls, high contrast, text alternatives to map interactions and a mobile layout that keeps the next action visible.

## Background sources

- City pilot confirming designated zones on 17 Ave SW between 4 and 8 St — https://newsroom.calgary.ca/city-pilots-e-scooter-corrals-making-sidewalks-more-accessible/
- City operators and other parking types — https://www.calgary.ca/bike-walk-roll/electric-scooters.html
- BUMP 2025 project and artist roster — https://yycbump.ca/projects/e-scooter-corrals/
- BUMP second call for four-panel artwork — https://yycbump.ca/escooter2025/

These sources explain the search area. They do not provide a complete artist-to-location index.

## Delivery and verification

Build the live feed integration and mobile navigation first, then capture, sync, moderation and searchable public pages. Use the existing stack if present. For an empty repo a TypeScript full-stack app with a service worker and managed Postgres/object storage is a reasonable starting point. Document setup, migrations, environment variables, provider configuration and deployment in README. Include a sample environment file without secrets. Avoid paid commitments without approval.

Test case variants and corner pairs, empty Bird responses, stale feeds, changing station IDs, GPS denial, walking distance versus straight-line distance across a barrier, offline camera capture and retry, duplicate submits, privacy of drafts and moderation permissions. Run a live feed smoke test separately from deterministic tests using synthetic fixtures. Demonstrate on a phone-sized viewport that a curator can locate a stop, follow the route, save photos, reload without losing progress, advance to the next stop, approve a record and find it in the public gallery. Report tests run and any credentials or manual setup still needed.
