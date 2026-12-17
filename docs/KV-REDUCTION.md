# KV quota reduction

## Applied
- Public Home feed queries D1 with a composite keyset cursor and LIMIT 21 for a 20-post page. It never loads the entire catalog. Each bounded page retains the hourly seeded mix; the cursor follows the SQL boundary rather than shuffled display order.
- Catalog page cache: at most 200 entries per isolate, 60-second TTL, single-flight per key. Existing public edge shield remains in place.
- Post saves and deletes invalidate local caches rather than rewriting `site:posts`. No catalog cache refills write KV. Old KV data is untouched and expires naturally.
- New audit events INSERT one independent D1 row; Studio Overview/Audit read D1. A persistence failure is logged without undoing a completed import. Legacy KV audit history remains untouched, not automatically migrated into the new history.
- Additive migration: `db/migrations/20261211_kv_reduction.sql`. Applied with explicit approval to the existing database; count before and after: 160 posts.
- Original media delivery from R2 and Pixabay's required 24-hour API caching are unchanged.

## Verification
314 tests passed. Two real feed pages returned 20 posts each with zero overlap. An operational audit event was written and read back through the same D1 helpers. Mobile Home rendered real content without JavaScript page errors. No authenticated owner import/UI test was possible with the available Firebase session.

## Remaining limits
This is not a YouTube-scale architecture or a guarantee against all KV quota exhaustion. Presence, search retry sets, job markers, settings, and Pixabay API responses still use KV. Legacy Explore/Shorts/search preview candidates are capped at 200; Studio, sitemap, channel-import duplicate checks, and search reconciliation still have catalog-size constraints. The Home feed is independently paginated. Category chips are derived from loaded pages, not a complete category inventory. Page-local mixing does not guarantee cross-page account alternation.

Next work requires separate scope: paginated Studio and global search/Shorts, indexed source lookup, streaming sitemap/search reconciliation, off-KV dynamic state, bounded audit retention, partitioned data storage, budgeted load tests, native binding verification and production cache/quota monitoring. One D1 database and free quotas cannot be certified for billions of posts/users. Raising TTL does not create that capacity.
