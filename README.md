# Corral Scout

A mobile Calgary scooter corral field map and community art catalogue. The operator layer is for private field use. The public catalogue contains only curator-approved observations. No seed stations, artists or photographs are bundled.

## Run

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

[Open Corral Scout](https://heyvian.github.io/scooter-corral-catalogue/). This edition works without a server. It looks up intersections along the [City's 17 Avenue pilot area](https://newsroom.calgary.ca/city-pilots-e-scooter-corrals-making-sidewalks-more-accessible/) using [City of Calgary Traffic Signals](https://data.calgary.ca/d/qr97-4jvx). The pins mark places to investigate. They do not establish the presence of a corral. Tap any other Calgary location on the map to investigate it.

**Nearby photos** sends the selected site's coordinates to KartaView and Wikimedia Commons. The app checks photos within 40 metres with a capture month of July 2024 or later. It only displays previews when a local image scan finds two adjacent colourful rectangles with pale framing. Photos without usable dates or readable pixels are skipped. The overlay points out the strongest candidate. It can mistake signage for a corral and miss small, angled, plain or partially obscured panels. This is an experimental geometric heuristic. No machine learning service receives photos. “Check a photo on this device” runs the same visual check on a chosen file without uploading, storing or checking its date and location. Manual field documentation remains separate. Open Street View, Google Maps, Mapillary or Flickr for more views. Google Images, Reddit and social search links use text queries and open only when selected. Verify imagery and rights separately. External results are never automatically added to the catalogue.

Pages stores visits, photos and the personal catalogue in the current browser only. It does not upload, sync, offer curator access or distribute operator data. Clearing site data removes visits. Other projects hosted on the same GitHub Pages origin share browser storage access. Use the server edition above for private field feeds, moderation and a shared catalogue.

Run `npm ci && npm run build` to produce the static files in `dist/`. Publish only that directory to the root of the gh-pages branch. Run `node verify-pages.js` for a live mobile browser check with Chromium. Pass a deployed URL as its first argument to test a live deployment. Its temporary browser session stores a test observation locally only.
