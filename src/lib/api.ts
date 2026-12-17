// Visitor data layer: static JSON files on the media CDN only. No server function, no database.
// Rules: retry once, refetch latest.json when a versioned file is gone, fall back to the last
// good copy (memory, then this device), dedupe by id, never throw to a page.
import { MEDIA_BASE } from "./env";
import type { PostT } from "./posts";

export type Manifest = {
  v: number;
  updatedAt: string;
  archivePages: number;
  archiveRevs?: Record<string, number>;
};

const POST_ID = /^[a-z0-9-]{3,64}$/;
const SHARD_SIZE = 100;
const MAX_SHARDS = 5;
const MANIFEST_FRESH_MS = 30_000;
const STORE = "lg:static:";

const mem = new Map<string, unknown>();
function remember(key: string, value: unknown) {
  mem.set(key, value);
  try {
    localStorage.setItem(STORE + key, JSON.stringify(value));
  } catch {
    /* storage full, blocked, or not in a browser: memory copy is enough */
  }
}
function recall<T>(key: string): T | null {
  if (mem.has(key)) return mem.get(key) as T;
  try {
    const s = localStorage.getItem(STORE + key);
    return s ? (JSON.parse(s) as T) : null;
  } catch {
    return null;
  }
}

type Got = { ok: boolean; status: number; data: unknown };
async function getJson(path: string): Promise<Got> {
  try {
    const r = await fetch(`${MEDIA_BASE}/${path}`);
    if (!r.ok) return { ok: false, status: r.status, data: null };
    return { ok: true, status: r.status, data: (await r.json()) as unknown };
  } catch {
    return { ok: false, status: 0, data: null };
  }
}

const str = (v: unknown) => (typeof v === "string" ? v : "");
const https = (u: string) => (/^https:\/\//.test(u) ? u : "");
/** A media path from a feed file ("t/<hash>.webp") or an already complete https link. */
export function mediaUrl(path: string): string {
  if (!path) return "";
  if (/^[a-z][a-z0-9+.-]*:/i.test(path)) return https(path);
  return `${MEDIA_BASE}/${path.replace(/^\/+/, "")}`;
}

/** One feed-file item as the post shape every page already uses; null for unusable items. */
export function toPost(raw: unknown): PostT | null {
  if (!raw || typeof raw !== "object") return null;
  const r = raw as Record<string, unknown>;
  const id = str(r["id"]);
  if (!POST_ID.test(id)) return null;
  const hash = str(r["hash"]);
  const tags = Array.isArray(r["tags"]) ? r["tags"].filter((t) => typeof t === "string") : [];
  const created = Date.parse(str(r["createdAt"]));
  return {
    id,
    title: str(r["title"]),
    text: str(r["description"]),
    videoUrl: https(str(r["src"])) || (hash ? `${MEDIA_BASE}/v/${hash}_720.mp4` : ""),
    imageUrl: mediaUrl(str(r["thumb"])),
    category: tags[0] ?? "",
    // The publisher already knows the shape, so the browser never has to measure the video.
    ratio: r["kind"] === "video" ? 16 / 9 : 9 / 16,
    source: "",
    mix: "",
    pinned: r["featured"] === true,
    published: true,
    createdAt: Number.isFinite(created) ? created : 0,
  };
}

/** Keeps the first copy of every id (lists from different files overlap). */
export function dedupeById<T extends { id: string }>(list: T[]): T[] {
  const seen = new Set<string>();
  return list.filter((p) => (seen.has(p.id) ? false : (seen.add(p.id), true)));
}

function toPosts(data: unknown): PostT[] {
  if (!Array.isArray(data)) return [];
  const out: PostT[] = [];
  for (const it of data) {
    const p = toPost(it);
    if (p) out.push(p);
  }
  return out;
}

function asManifest(data: unknown): Manifest | null {
  if (!data || typeof data !== "object") return null;
  const r = data as Record<string, unknown>;
  const v = r["v"];
  if (typeof v !== "number" || !Number.isSafeInteger(v) || v < 0) return null;
  const pages = r["archivePages"];
  const revs = r["archiveRevs"];
  return {
    v,
    updatedAt: str(r["updatedAt"]),
    archivePages: typeof pages === "number" && pages > 0 ? Math.floor(pages) : 0,
    ...(revs && typeof revs === "object" ? { archiveRevs: revs as Record<string, number> } : {}),
  };
}

let manifestAt = 0;
/** feed/latest.json: which version of the feed files is current. `bust` skips every cache. */
export async function fetchManifest(bust = false): Promise<Manifest | null> {
  const last = recall<Manifest>("latest");
  if (!bust && last && Date.now() - manifestAt < MANIFEST_FRESH_MS) return last;
  const path = bust ? `feed/latest.json?t=${Date.now()}` : "feed/latest.json";
  let r = await getJson(path);
  if (!r.ok) r = await getJson(path);
  const m = r.ok ? asManifest(r.data) : null;
  if (!m) return last;
  manifestAt = Date.now();
  remember("latest", m);
  return m;
}

/** A file whose address depends on the manifest. 404 = our manifest is old: refetch it and retry once. */
async function versioned(path: (m: Manifest) => string): Promise<Got> {
  const m = await fetchManifest();
  if (!m) return { ok: false, status: 0, data: null };
  const first = await getJson(path(m));
  if (first.ok) return first;
  if (first.status === 404) {
    const fresh = await fetchManifest(true);
    return fresh ? getJson(path(fresh)) : first;
  }
  return getJson(path(m));
}

export async function fetchPoolShard(k: number): Promise<PostT[] | null> {
  const r = await versioned((m) => `feed/v${m.v}/pool/s${k}.json`);
  return r.ok ? toPosts(r.data) : null;
}

export async function fetchNew(): Promise<PostT[] | null> {
  const r = await versioned((m) => `feed/v${m.v}/new.json`);
  return r.ok ? toPosts(r.data) : null;
}

/** One fixed page of 100 older posts (empty when it cannot be loaded). */
export async function fetchArchivePage(k: number): Promise<PostT[]> {
  const r = await versioned((m) => {
    const rev = m.archiveRevs?.[String(k)];
    return rev ? `archive/p${k}.r${rev}.json` : `archive/p${k}.json`;
  });
  return r.ok ? toPosts(r.data) : [];
}

let feedMemo: { v: number; list: PostT[] } | null = null;
/** Every post in the current pools plus the newest list, pool order first, each id once. */
export async function fetchFeed(): Promise<PostT[]> {
  const m = await fetchManifest();
  if (m && feedMemo?.v === m.v) return feedMemo.list;
  const fresh = fetchNew();
  const pool: PostT[] = [];
  let loaded = false;
  for (let k = 0; k < MAX_SHARDS; k++) {
    const shard = await fetchPoolShard(k);
    if (!shard) break;
    loaded = true;
    pool.push(...shard);
    if (shard.length < SHARD_SIZE) break;
  }
  const newest = await fresh;
  const list = dedupeById([...pool, ...(newest ?? [])]);
  if (!list.length && !loaded && !newest) return recall<PostT[]>("feed") ?? [];
  if (list.length) remember("feed", list);
  if (m) feedMemo = { v: m.v, list };
  return list;
}

/** One post from its own file. A removed post answers 404 and is reported as gone (null). */
export async function fetchPost(id: string): Promise<PostT | null> {
  if (!POST_ID.test(id)) return null;
  let r = await getJson(`post/${id}.json`);
  if (!r.ok && r.status !== 404) r = await getJson(`post/${id}.json`);
  if (r.ok) {
    const p = toPost(r.data);
    if (p) mem.set(`post:${id}`, p);
    return p;
  }
  if (r.status === 404) return null;
  // Files unreachable (offline, CDN trouble): show the last copy we have rather than "not available".
  return (
    (mem.get(`post:${id}`) as PostT | undefined) ??
    (recall<PostT[]>("feed") ?? []).find((p) => p.id === id) ??
    null
  );
}

/** Test helper: forget everything kept in memory. */
export function resetStaticCache() {
  mem.clear();
  manifestAt = 0;
  feedMemo = null;
}
