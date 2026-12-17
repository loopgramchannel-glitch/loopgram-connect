import { edgeDirectives, edgeKey, edgeState, type EdgeDirectives } from "./edge-cache";

export type EdgeContext = { waitUntil?: (p: Promise<unknown>) => void } | undefined;
type EdgeCache = Pick<Cache, "match" | "put">;
const STORED_AT = "x-edge-stored-at";
const POLICY = "x-edge-policy";
const refreshes = new Map<string, Promise<void>>();

export function shareableRequest(req: Request): boolean {
  if (req.method !== "GET" || req.headers.has("authorization") || req.headers.has("cookie"))
    return false;
  const p = new URL(req.url).pathname;
  return (
    !p.startsWith("/studio") &&
    !p.startsWith("/login") &&
    !p.startsWith("/api/") &&
    !p.startsWith("/__/")
  );
}

export function mayServeOnError(at: number, policy: EdgeDirectives, now = Date.now()): boolean {
  return now - at < (policy.sMaxAge + policy.sie) * 1000;
}

function storable(res: Response): boolean {
  const varies = (res.headers.get("vary") ?? "")
    .toLowerCase()
    .split(",")
    .map((v) => v.trim())
    .filter(Boolean);
  return (
    !!edgeDirectives(res.headers.get("cache-control")) &&
    res.status === 200 &&
    !res.headers.has("set-cookie") &&
    !varies.some((v) => v !== "accept-encoding")
  );
}

async function store(cache: EdgeCache, key: Request, res: Response) {
  try {
    const policy = res.headers.get("cache-control");
    const d = edgeDirectives(policy);
    if (!d || !storable(res)) {
      // A cloned stream's cancel waits for its sibling; never await it before returning that sibling.
      void res.body?.cancel().catch(() => {});
      return;
    }
    // Cache API consumes the stream; never materialize HTML or assets in Worker memory.
    const copy = new Response(res.body, res);
    copy.headers.set(STORED_AT, String(Date.now()));
    copy.headers.set(POLICY, policy ?? "");
    copy.headers.set("cache-control", `public, max-age=${d.sMaxAge + Math.max(d.swr, d.sie)}`);
    await cache.put(key, copy);
  } catch {
    // A cache outage must not break an otherwise successful page request.
  }
}

function restore(hit: Response, status: string): Response {
  const out = new Response(hit.body, hit);
  const policy = out.headers.get(POLICY);
  if (policy) out.headers.set("cache-control", policy);
  out.headers.delete(STORED_AT);
  out.headers.delete(POLICY);
  out.headers.set("x-edge-cache", status);
  return out;
}

export async function shielded(
  req: Request,
  ctx: EdgeContext,
  origin: () => Promise<Response>,
  build: string,
  cache: EdgeCache | null,
): Promise<Response> {
  if (!cache || !shareableRequest(req)) return origin();
  const key = new Request(edgeKey(req.url, build), { method: "GET" });
  const save = async (res: Response) => {
    if (!storable(res)) return; // Do not tee private/error responses at all.
    const work = store(cache, key, res.clone());
    if (ctx?.waitUntil) ctx.waitUntil(work);
    else await work;
  };
  const hit = await cache.match(key).catch(() => undefined);
  if (hit) {
    const at = Number(hit.headers.get(STORED_AT) ?? 0);
    const d = edgeDirectives(hit.headers.get(POLICY));
    if (d && Number.isFinite(at) && at > 0) {
      const state = edgeState(at, d);
      if (state === "fresh") return restore(hit, "HIT");
      if (state === "stale") {
        // One refresh per key per isolate, not one background render per visitor.
        if (ctx?.waitUntil && !refreshes.has(key.url) && refreshes.size < 128) {
          const work = Promise.resolve()
            .then(origin)
            .then((r) => store(cache, key, r))
            .catch(() => {})
            .finally(() => {
              refreshes.delete(key.url);
            });
          refreshes.set(key.url, work);
          ctx.waitUntil(work);
        }
        return restore(hit, "HIT");
      }
      try {
        const fresh = await origin();
        if (fresh.status >= 500 && mayServeOnError(at, d)) {
          await fresh.body?.cancel().catch(() => {});
          return restore(hit, "STALE-ON-ERROR");
        }
        await hit.body?.cancel().catch(() => {});
        await save(fresh);
        return fresh;
      } catch (error) {
        if (mayServeOnError(at, d)) return restore(hit, "STALE-ON-ERROR");
        await hit.body?.cancel().catch(() => {});
        throw error;
      }
    }
    await hit.body?.cancel().catch(() => {});
  }
  const res = await origin();
  await save(res);
  return res;
}
