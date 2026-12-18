# Corral Scout

A mobile Calgary scooter corral field map and community art catalogue. The operator layer is for private field use. The shared catalogue accepts direct publication from the owner and trusted contributors. Other contributors need owner review. No seed stations, artists or photographs are bundled.

## Run the standalone moderated edition

Use Node.js 24.10 or later with npm. The app runs directly from source.

```sh
npm ci
cp .env.example .env
node -e "console.log(require('node:crypto').randomBytes(32).toString('hex'))"
# Set CURATOR_KEY in .env to the random value
chmod 600 .env
npm start
```

Open http://localhost:3000. Use HTTPS for phone access, service workers and geolocation. Keep the key on the server and in the curator's password manager. Sign in through **Field log → Curator review**. A blank key disables review. The browser keeps the key only in the active review UI. Reload to end access.

- `FIELD_MODE` defaults to empty, with the operator layer disabled. To use live pins, set `FIELD_MODE=private` **only on an access-controlled internal instance** after confirming permission. This flag turns feeds on for everyone with server access. It does not authenticate visitors.
- `DATA_DIR` defaults to `data`. The server creates SQLite tables and enables WAL at startup. Photos are private WebP blobs in that database. Keep the directory outside the static root, on a persistent local disk. Back up using SQLite's online backup API before upgrades. The first migration uses idempotent CREATE statements in server.js. There are no external migrations.
- `PORT` defaults to 3000. The server binds all interfaces. Use a firewall or reverse proxy. Set the JSON body limit to 34 MiB or greater. Disable logging for request bodies, Authorization and routing coordinates. Configure rate limits at the proxy too. The in-process limiter uses the direct peer address.
- `ROUTER` is a Valhalla base URL without a trailing slash. The default public demo is for light testing. Use a permitted dedicated router for deployment. Ensure pedestrian matrices support 35 destinations and the city's full extent. The app sends start and destination coordinates via the server. Route shapes and GPS updates live in page memory. End navigation clears the origin.

## Field guide

Choose **Find nearest unvisited** and grant GPS access or set a manual start. Use the crosshair to change it. The app compares pedestrian distances across batches. Failed matrices fall back to clearly labelled straight-line estimates. A null matrix distance excludes a destination. Selecting a stop locks the current destination. GPS updates advance the maneuver and request a fresh route after deviation. **Alternatives** returns to the ranked list.

Tap **Record visit** for photographs and notes. Use **Add corral** and tap the map for an unlisted site. Confirm the actual position, correct coordinates and enter an independently observed street and neighbourhood. GPS proximity is never required. A draft stays in IndexedDB. Up to six photos can be saved per visit, including signatures or panels. Each photo must decode as an image, measure at least 32 pixels on both axes and fit the 50 megapixel and 5 MB server limits after browser conversion. The server auto-rotates, re-encodes without EXIF and makes thumbnails.

The service worker caches the app shell on first online use. Keep the current map open when going offline. Tiles, live pins and walking routes require a connection. Resume drafts in **Field log**. Pending uploads retry on reconnect and periodically while the app is open. Failed submissions retain their photos. A synced visit is awaiting review. Clearing browser storage deletes local drafts, progress and unsent photos. Use a private device. **Undo progress** reverses the last visit or skip on this device without withdrawing a submission. **New outing** clears skips and GPS state while keeping visited stops.

## Curation

Check rights, consent, faces, plates, credit, descriptions and site positions before approving. Hide unsuitable submissions. Choose a new site, a new installation at an existing site, or a repeat observation of the same installation. The optional position update changes an existing site's location. Dates show the first and last approved sightings, not inferred installation or removal dates. A missed sighting leaves earlier art intact. Artist suggestions and private notes stay out of public responses. Enter verified artists separated by commas with supporting evidence. Without a verified credit, the display reads **Unknown artist**. Contact requests appear in review. Apply a correction or unpublish before resolving a request.

Approved images and descriptions are public. Copy the address of an open work or its site history for a permalink. Unpublishing blocks future photo requests. Hidden submissions remain in private storage. Define retention and removal procedures before collecting community uploads.

## Providers and deployment limits

GBFS v2 discovery is in feeds.js. It selects the English station feed by name, checks the advertised origin and accepts virtual stations. Names containing “corral” qualify. Invalid coordinates and duplicate IDs are flagged. The central filter includes Beltline or labels beginning with 17 Ave. No inference is made from vehicles or polygons.

The private view refreshes while active, observes feed TTLs, deduplicates requests and backs off on errors. The last good response is memory-only, expires within ten minutes of its feed timestamp, and is excluded from service worker caching. Operator IDs are distinct by provider. Device progress uses opaque keys on secure contexts. A changed operator ID creates a new candidate. A shifted active pin prompts verification. Operator references are transient. Check for existing sites manually at review. No automatic merging across operators or with independently documented sites occurs, so nearby or duplicate destinations can appear.

- Review [Lime terms](https://www.li.me/gbfs-terms) before use. The published terms restrict display, retention, aggregation and creation of databases. Obtain appropriate rights before broader use.
- Bird's [advertised licence](https://www.bird.co/wp-content/uploads/2019/03/GBFS-Data-License-Agreement-2018-09-25.pdf) returned HTML during verification. Confirm current terms with Bird before relying on the feed.
- Follow [OpenStreetMap tile usage policy](https://operations.osmfoundation.org/policies/tiles/) and keep visible attribution. Switch tiles and update the server CSP before high-volume use.

For a public installation leave FIELD_MODE blank. Use a single server with durable storage and HTTPS. Do not expose the private map host. Independent instances do not replicate databases. This implementation uses a shared curator secret and a single SQLite database. Multi-curator accounts, managed storage, distributed rate limits, durable background workers and legal clearance are outside this build.

## Verification

```sh
npm test
npm run phone
npm run smoke
```

The phone test uses Chromium at /usr/bin/chromium or the CHROMIUM environment path. It runs on port 3197 using disposable local storage, synthetic operators, mocked pedestrian responses, simulated GPS denial and a generated image. It checks the 390 × 844 workflow including draft recovery offline, sync, idempotency, private photos, approval and search. The smoke test separately reads both live feeds and reports counts without saving responses. Counts are never asserted.

## Public GitHub Pages edition

[Open Corral Scout](https://heyvian.github.io/scooter-corral-catalogue/). GitHub Pages serves the client. A public Sites Worker serves the shared catalogue. Explore loads live operator listings without credentials. If no live pins are available, it looks up intersections along the [City's 17 Avenue pilot area](https://newsroom.calgary.ca/city-pilots-e-scooter-corrals-making-sidewalks-more-accessible/) using [City of Calgary Traffic Signals](https://data.calgary.ca/d/qr97-4jvx). The pins mark places to investigate. They do not establish the presence of a corral. Tap any other Calgary location on the map to investigate it.

**Nearby photos** sends the selected site's coordinates to KartaView and Wikimedia Commons. The app checks photos within 40 metres with a capture month of July 2024 or later. It only displays previews when a local image scan finds two adjacent colourful rectangles with pale framing. Photos without usable dates or readable pixels are skipped. The overlay points out the strongest candidate. It can mistake signage for a corral and miss small, angled, plain or partially obscured panels. This is an experimental geometric heuristic. No machine learning service receives photos. “Check a photo on this device” runs the same visual check on a chosen file without uploading, storing or checking its date and location. Manual field documentation remains separate. Open Street View, Google Maps, Mapillary or Flickr for more views. Google Images, Reddit and social search links use text queries and open only when selected. Verify imagery and rights separately. External results are never automatically added to the catalogue.

Open the [pin editor](https://heyvian.github.io/scooter-corral-catalogue/move.html) or choose **Move pin** at the top left of Explore. A link to `move.html?site=<site ID>` opens a specific record. The same action appears under the selected corral name and in Catalogue and Field log. Use **Satellite** to line up landmarks against Esri World Imagery, or **Street** for road names. Imagery dates and resolution vary. Selecting a layer requests tiles from its provider. Drag the marker or tap the map, then enter the owner key and save. A location override applies to the entire site, including future visits. The original records are preserved. Reset restores the initial position before saving.

Browse without a login. Photo uploads require a submission key. Reports without photos enter owner review without a key. In **Catalogue**, open a record and choose **Add photos or visit**. Each submission accepts up to six photos. Only the selected site coordinates are shared. GPS and QR checks run in the browser. QR suggestions remain unverified. Gallery uploads are compressed to metadata-free JPEGs. Failed submissions keep a private draft for manual retry. Old device-only records can be shared from **Field log** in the original browser.

Open **Field log → Keys & review** with the owner key to create or revoke trusted and review-only keys. Copy newly issued keys immediately. Owner and trusted keys publish instantly. The owner can hide published visits. After a confirmed photo upload, the app remembers the submission key in browser local storage by default. Owner uploads return a submission-only key. Owner controls keep their separate credential in memory. Uncheck Remember on this device on a borrowed phone. Field log → Keys & review → Forget key clears the saved credential. Never put keys in URLs, Git history or static assets.

Run `npm ci && npm run build` and publish the contents of `dist/` to gh-pages. The Sites source lives in the separate Corral Scout Calgary project. Its Worker uses D1 binding DB, R2 binding BUCKET, schema migrations in drizzle/ and a secret OWNER_HASH containing the lowercase SHA-256 hex digest of the owner key. Run `bash build.sh` there before publishing. Keep the existing project and bindings on update. The API origin in public/community.js must also be allowed by the field server CSP.

## Personal citywide scouting

On the authenticated server running with FIELD_MODE=private, open `/?field`. The field map fits all current operator candidates on first load. Numbered clusters zoom into individual stops. Listed means an operator supplied a matching station. Tap the map and choose **Save suspected corral** for a lead you want to investigate. Neither label verifies a physical installation.

The Cloud preview, field map and Pages use the shared catalogue. Reporting a missed sighting leaves the stop in place. Only personal progress, drafts and legacy local records are specific to the browser and origin. The standalone localhost edition retains its own SQLite moderation queue.

On GitHub Pages, Explore automatically requests current listings from the Sites Worker. No private preview connection is needed. The feed is transient and subject to the operator terms above. The shared catalogue remains available when an operator is unavailable.

### Street View search

Select a stop or catalogue entry and choose **Search Street View**. The app lists only dated panorama IDs from July 2024 onward. Newer captures take priority over nearby older ones. If dates are unavailable, the manual option opens a map pin. The screenshot check runs locally and requires human review. It cannot confirm a visit.

The Sites worker also supports an optional server secret named `GOOGLE_STREET_VIEW_KEY` restricted to Google's Street View Static API. With this configured, the app requests metadata for the nearest outdoor panoramas around the pin, groups identical panorama IDs and links to each result by date and distance. No panorama image is fetched by the backend. Without this secret, automatic date lookup is unavailable. Google’s metadata search does not enumerate all historical imagery. See [Google metadata documentation](https://developers.google.com/maps/documentation/streetview/metadata).

### Background photo search

A weekly Sites task runs Monday at 05:00 Calgary time. The worker processes current operator stops and independent community sites in batches of three, checks KartaView, Wikimedia Commons and Panoramax within 85 m and evaluates up to nine recent, eligible JPEGs per stop. It stores a timestamp, scan counts and optional source reference under an opaque stop identifier. It does not copy the images. No Google panorama pixels are used. The image checks are approximate. Results are suggestions and never create visits, set artist credits or replace contributor photos. A source error is recorded separately from a successful search without matches.

The worker accepts an empty JSON POST to /photo-scout for the next due batch. The caller cannot choose the targets or write results. The worker leases stops and skips recent checks. GET /photo-scout returns the shared results. The Pages client reads them when it opens and periodically while visible. The scheduled task runs independently of Pages.

### Field workflows and recovery

The Pages walk defaults to locations needing field photos. It includes remote-only evidence, missing photos and photos at least 365 days old for the current artwork. Use Filters to switch to nearest unvisited or personal progress. A partial routing outage keeps known walking costs ahead of direct estimates. Revisit overrides a prior skip.

Field log → Import walk photos reads camera dates and coordinates locally, skips identical compressed images within a batch and suggests a pin only within 30 m with a 12 m lead over the next pin. Check the suggestions, pick any missing locations and dates, then submit with one key. The importer groups artwork photos by site and day, six at a time. Use Record visit for changed artwork, credits, reports or remote evidence. Corrections are open to anyone. Owners review them from Keys & review, verify credits with public evidence, change the source of a visit and dismiss false detections.

Each outgoing revision stays in IndexedDB until the server confirms its ID, SHA-256 digest, photo count and state. Resume an unconfirmed visit in Field log without editing. Enter a key if the browser has no saved submission key. If another revision is already saved, inspect the public history before creating a separate draft. Only add the missing photos. Clearing site storage erases unsent work. The offline shell keeps a last successful copy of public catalogue metadata. Live listings, tiles and full-size photos require connectivity.

### Release checks

Use npm ci, npm run build, npm test, npm run phone and node verify-import.mjs. The import test simulates a response loss and offline reload without sending real submissions. Deploy dist to gh-pages. The separate Sites service uses D1 and R2. Apply additive migrations through 0004_field.sql, retain OWNER_HASH on the server and deploy the compatible service before the Pages client. Keep the prior Pages commit for rollback. For data recovery, preserve the database and bucket together, restore into an isolated instance, verify IDs, site revisions, visibility and photo hashes, and reconcile any later submissions before switching traffic. A public catalogue export alone cannot recover private entries or credentials.
