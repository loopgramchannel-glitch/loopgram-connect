// Bounded public catalog reads; cache pages in isolate memory, never rewrite a KV catalog blob.
import { d1 } from './backend.server';
import { fastPost, type PostT } from './posts';
import { hourSeed, mixFeed } from './feed-mix';
import type { FeedPage } from './feed-page';

type Row = { id: string; created_at: number; pin: number; body: string; status: string };
type Cursor = { seed: number; at: number; id: string; pin: number };
const pages = new Map<string, { value: FeedPage; expires: number }>();
const pending = new Map<string, Promise<FeedPage>>();
let generation = 0;
export function invalidateCatalog() { generation++; pages.clear(); }
export function decodeCatalogCursor(raw?: string): Cursor | null {
  if (!raw) return null;
  try {
    const x: unknown = JSON.parse(decodeURIComponent(raw));
    if (!x || typeof x !== 'object') return null;
    const v = x as Record<string, unknown>;
    if (typeof v['seed'] !== 'number' || !Number.isSafeInteger(v['seed']) ||
        typeof v['at'] !== 'number' || !Number.isSafeInteger(v['at']) ||
        typeof v['id'] !== 'string' || !/^[a-z0-9-]{3,64}$/.test(v['id']) ||
        (v['pin'] !== 0 && v['pin'] !== 1)) return null;
    return { seed: v['seed'], at: v['at'], id: v['id'], pin: v['pin'] };
  } catch { return null; }
}
export function rowPost(row: { body: string; status: string }): PostT | null {
  try {
    const p = fastPost(JSON.parse(row.body));
    return p ? { ...p, published: row.status === 'PUBLISHED' && p.published } : null;
  } catch { return null; }
}
export async function readCatalogPage(opts: { cursor?: string | undefined; limit?: number | undefined; c?: string | undefined }): Promise<FeedPage> {
  const cursor = decodeCatalogCursor(opts.cursor);
  if (opts.cursor && !cursor) throw new Error('400: Invalid feed cursor; refresh the feed.');
  const limit = Math.max(1, Math.min(50, opts.limit ?? 20));
  const category = opts.c && !['Shorts', 'Videos'].includes(opts.c) ? opts.c : '';
  const seed = cursor?.seed ?? hourSeed();
  const key = JSON.stringify([generation, cursor, limit, category, seed]);
  const hit = pages.get(key);
  if (hit && hit.expires > Date.now()) return hit.value;
  const running = pending.get(key);
  if (running) return running;
  const version = generation;
  const task = (async () => {
    const params: (string | number | null)[] = [];
    const bind = (v: string | number) => { params.push(v); return `?${params.length}`; };
    const pin = "COALESCE(json_extract(body, '$.pinned'), 0)";
    let where = "status = 'PUBLISHED'";
    if (category) where += ` AND json_extract(body, '$.category') = ${bind(category)}`;
    if (cursor) {
      const p = bind(cursor.pin), at = bind(cursor.at), id = bind(cursor.id);
      where += ` AND (${pin} < ${p} OR (${pin} = ${p} AND (created_at < ${at} OR (created_at = ${at} AND id < ${id}))))`;
    }
    const r = await d1<Row>(`SELECT id, created_at, ${pin} AS pin, body, status FROM posts WHERE ${where} ORDER BY ${pin} DESC, created_at DESC, id DESC LIMIT ${bind(limit + 1)}`, params);
    const selected = r.results.slice(0, limit);
    const posts = selected.map(rowPost).filter((p): p is PostT => !!p?.published);
    const last = selected.at(-1);
    const value: FeedPage = {
      posts: mixFeed(posts, seed),
      next: r.results.length > limit && last ? encodeURIComponent(JSON.stringify({ seed, at: last.created_at, id: last.id, pin: last.pin })) : null,
      cats: [...new Set(posts.map(p => p.category).filter(Boolean))],
    };
    if (version === generation) {
      if (pages.size >= 200) pages.clear();
      pages.set(key, { value, expires: Date.now() + 60_000 });
    }
    return value;
  })().finally(() => pending.delete(key));
  pending.set(key, task);
  return task;
}
export async function readPostIds(ids: string[]): Promise<PostT[]> {
  const out: PostT[] = [];
  for (let i = 0; i < ids.length; i += 90) {
    const chunk = ids.slice(i, i + 90);
    const r = await d1<{ body: string; status: string }>(`SELECT body, status FROM posts WHERE id IN (${chunk.map((_, n) => `?${n + 1}`).join(',')})`, chunk);
    out.push(...r.results.map(rowPost).filter((p): p is PostT => !!p));
  }
  return out;
}
