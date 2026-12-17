# LOOPGRAM reliability audit

## Changes in this request

- TikTok and YouTube no longer buffer an entire video before uploading it. Both use sequential R2 multipart uploads with 16 MiB parts, retain the existing 300 MiB limit, validate actual received bytes, and abort partial uploads on failure. Images are capped at 5 MiB. Storage requests have deadlines and multipart mutations disable automatic retry.
- Public cache storage consumes response streams instead of materializing page/asset bodies. Requests with cookies or Authorization bypass this cache, as do Studio, login, API and Firebase proxy requests. Cookie-setting, private, error and header-varying responses are not stored.
- Stale cache refreshes are single-flight per key per isolate, with at most 128 refresh keys. Error fallback respects stale-if-error expiry; successful 404s are not replaced by old content.
- YouTube channel search updates use six concurrent operations, matching the Worker outbound connection budget. This does not remove total subrequest limits or long-running batch risks.

## Remaining production and catalog constraints

The repository does **not** establish a billion-video catalog or billion active users. It currently reads at most 10,000 durable post rows, uses a whole-list KV cache, and has a 10,000-item schema/channel-import limit. Client pagination returns 20 items, but server pagination still mixes an in-memory catalog. Search reconciliation also reads the whole catalog. These are not billion-scale designs.

A safe catalog migration must cover reads **and** owner saves, deletes, duplicate checks, category lists, search reconciliation, showcase selection, recommendations and sitemap generation. Merely changing the public feed to a chronological D1 query would lose the existing account-mixing contract and leave the other whole-list paths unchanged. Existing feed behavior was preserved rather than presenting that partial change as a completed scale migration.

Before large-scale operation, migrate to partitioned, indexed/keyset-paginated storage with bounded feed windows/materialized mixing, per-post caches, batch indexing and sitemap indexes. D1 capacity must be planned across databases; a single database is not an unlimited catalog. No records or deployment resources were changed during this audit.

Native DB/KV bindings are already supported by this code. Their presence in the published Worker, its CPU plan, service quotas, cache hit rate and current error analytics were not verified here. Management API fallbacks, KV write rate limits and long channel-import requests remain possible operational failure sources. Changing account plans or deployment bindings requires access and explicit provider configuration; a code patch does not establish those settings.

The Cache API lookup itself runs inside a Worker invocation. It reduces origin work, not necessarily Worker invocation count. There is no measured 99.9% hit rate or cross-isolate stampede guarantee. Stale refreshes still consume CPU, so paid headroom and real measurements matter. No fixed sub-millisecond bot-filter performance or universal CPU/memory error-code mapping is claimed.

## Verification

Regression tests cover multipart boundaries, exactly/above 300 MiB, unknown lengths, incomplete files, failed parts, storage error bodies, cleanup, bounded covers, cookie/auth cache isolation, stale refresh concurrency, error expiry, deleted pages and cache outages. Existing feed, bot-probe and circuit-breaker tests are also run.

Preview checks use real existing posts on mobile (360 × 579) and desktop (1280 × 1800), including home → watch navigation and actual media readiness. These checks do not certify a production billion-user workload. Actual authenticated imports to R2 need an owner session and a permitted real storage write; transfer tests use a simulated storage provider, not a production import.

## Release and acceptance

Publish these changes before expecting them on the live website. Then compare live request/error counts, CPU percentiles, memory failures, origin service errors and cache hit rates over representative traffic. Establish an error-rate/availability target and progressive load tests using approved infrastructure and a budget. No system can promise zero errors, and a billion-user test was not performed.