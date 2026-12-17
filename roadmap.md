# Roadmap

## Rebuild (one change at a time, in the owner's order)
- [x] Change 1, visitor path: visitor pages read static feed files from the media address; no visitor database or server-function calls.
- [ ] Publishing: Studio saves do not yet rewrite the static feed files, so new or removed posts do not reach visitors — waits on the owner naming the publishing step.
- [ ] Site settings for visitors (ads, banner, maintenance, Top 10 picks, edited legal text, contact email) need a static settings file — waits on the owner's decision.
- [x] Home, Shorts, Explore, Search and the five info pages are prebuilt as static files; every visitor page checked with zero server, sign-in or own-address data requests.
- [ ] Watch pages (/post/<id>) still get a data-free page frame from the server, one address per video cannot be prebuilt — waits on the hosting move in the owner's plan.

## ExoClick ownership verification
- [x] Serve both verification URLs directly with the exact token and no application redirect; root metadata verified in preview, 45 tests passed and build OK.
- [ ] Check the custom-domain response after deployment; requires publishing to the host serving loopgramchannel.com.

## Final account and advertising review
- [x] Upgrade the shared three-dot menu with account status, existing settings, owner Studio, privacy preferences and grouped legal links.
- [x] Replace the saved Google advertising privacy section with ExoClick without changing unrelated settings; durable write and readback verified.
- [x] Verify mobile/desktop browsing, saved zones and ad-control regression tests; public Home, Explore, Search, Shorts, watch and privacy checked with no JavaScript errors.
- [ ] Verify Studio master-off/save/reload through a real owner session — blocked: this app uses Firebase and the sandbox cannot mint its owner session; automated controls/save tests pass.

## Google advertising removal
- [x] Remove unused Google consent initialization and tag calls without affecting sign-in, YouTube, or cookie choices.
- [x] Verify independent advertising consent tests and public-page behavior (18 tests passed; Home has no gtag or dataLayer).

- [x] Verify selected-post-only SSR, deferred recommendations and direct MP4 playback without guessed HLS probes.


- [x] Add Pixabay search and individual selection (15–500 results), using the existing R2 → post save → D1/KV/search flow.
- [x] Require sound verification before Pixabay videos appear in Shorts; photos appear on Home.
- [x] Add Pixabay to Studio Health and a health summary on Overview.
- [x] Link visitors to Pixabay downloads rather than redistributing standalone stock media.
- [ ] Verify live imports and Health in the owner's Studio session — blocked: Firebase owner sign-in is unavailable in this sandbox; Pixabay query and automated save/health tests are verified.


- [x] Dedicated Shorts vertical ad slide in swipe player (kind "shorts", gated by feed-ad switch)
- [x] Growth: share previews per video, install banner, up-next autoplay, continue watching, share at current time

- [x] New phone-alert (VAPID) key pair: save private key, list saved keys, test
- SEO: Google sitemap, VideoObject, canonicals (done)

## Reliability hardening
- [x] Replace unbounded TikTok/YouTube video and cover buffering with bounded transfers and regression tests.
- [x] Prevent shared caching of authenticated requests and duplicate stale refreshes; test cache failures and expiry.
- [x] Validate existing feed pagination, scanner guards, and public browsing in preview.
- [x] Reduce channel-import search update concurrency to the Worker connection budget.
- [x] Document catalog migration requirements and remaining production limits in docs/RELIABILITY-AUDIT.md without claiming zero errors.
- [ ] Verify live owner imports, native bindings and error analytics after publishing — blocked by unavailable verified owner/provider access.
- [ ] Certify billion-user/billion-video operation — blocked by unverified production inventory, required partitioned storage migration, and approved load-test infrastructure/budget; current whole-list catalog is not certified.

## Unused-code cleanup
- [x] Verify and remove unused featured-box controls, exports, and orphaned files without changing active ads or security.
- [x] Remove unreferenced template UI files and the two confirmed unused dependencies.
- [x] Run all 317 regression tests, verify Top 10 reorder/save with mocked owner services, and check real Home, Explore, Shorts, Search, and watch playback.
- [ ] Verify Showcase saving in a real owner Studio session — blocked: this project uses Firebase and no owner session is available in the sandbox.

## Converter removal
- [x] Remove offline converters, conversion triggers, queue support and obsolete tests while preserving playback and Pixabay publication safeguards; zero obsolete conversion jobs remain in D1.
- [x] Verify all 313 tests, public Home/Explore/Search/Shorts and real original-video playback with zero JavaScript errors.
- [ ] Verify a new upload in the owner's Studio session — blocked: Firebase owner sign-in is unavailable in this sandbox.

## Previous advertising setup (superseded)
- [x] Remove legacy ad providers, verification scripts, controls and extra placements.
- [x] Add Feed native and Shorts/Watch banners with Studio master, placement, frequency and key controls.
- [x] Verify 307 tests, real owner Studio save/reload, real Shorts interval, mobile/desktop simulated creative rendering and playback; empty ads collapse and unfilled Shorts skip.
- [x] Superseded by ExoClick replacement below.

## KV quota reduction
- [x] Replace catalog-wide KV cache writes with bounded D1 feed pages and local cache invalidation.
- [x] Move audit entries and Studio audit readers to D1; apply approved additive migration (160 posts preserved).
- [x] Run 314 regression tests, verify two real 20-post pages without overlap, mobile browsing, and live audit write/read.
- [ ] Verify a new import and audit history through the owner Studio UI — blocked: Firebase owner session unavailable.
- [ ] Replace remaining legacy Studio/search/sitemap/reconcile list flows and dynamic presence/queue/retry KV writes — outside this approved first step; no billion-scale certification.

## ExoClick zones
- [x] Replace legacy provider with Shorts VAST 6130172, Watch 6130184, Feed 6130188; all three saved zone values verified.
- [x] Preserve Studio master/placement switches and frequencies, with no disabled or unfilled gaps; automated control and collapse tests verified.
- [x] Verify ad playback (previous live check), consent, owner exclusion, saved-setting compatibility and regressions; real owner save/reload remains explicitly blocked above.
