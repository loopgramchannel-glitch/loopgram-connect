import { beforeEach, describe, expect, it, vi } from 'vitest';
import { Post } from './posts';
const mocks = vi.hoisted(() => ({ d1: vi.fn() }));
vi.mock('./backend.server', () => ({ d1: mocks.d1 }));
import { readCatalogPage, invalidateCatalog, decodeCatalogCursor } from './catalog.server';
const row = (id: string, at: number) => ({ id, created_at: at, pin: 0, status: 'PUBLISHED', body: JSON.stringify(Post.parse({ id, createdAt: at, published: true, text: 'video' })) });
describe('bounded catalog pages without KV', () => {
  beforeEach(() => { vi.resetAllMocks(); invalidateCatalog(); });
  it('reads only 21 rows to return a 20-post page, not the entire catalog', async () => {
    mocks.d1.mockResolvedValue({ results: Array.from({ length: 21 }, (_, i) => row(`post-${100-i}`, 100-i)) });
    const first = await readCatalogPage({});
    expect(first.posts).toHaveLength(20);
    expect(mocks.d1.mock.calls[0]?.[1]).toEqual([21]);
    expect(decodeCatalogCursor(first.next ?? undefined)).toMatchObject({ at: 81, id: 'post-81' });
  });
  it('uses the SQL boundary rather than the last shuffled post and never OFFSET', async () => {
    mocks.d1.mockResolvedValueOnce({ results: [row('post-ccc', 3), row('post-bbb', 3), row('post-aaa', 3)] });
    const first = await readCatalogPage({ limit: 2 });
    mocks.d1.mockResolvedValueOnce({ results: [row('post-aaa', 3)] });
    const second = await readCatalogPage({ cursor: first.next ?? undefined, limit: 2 });
    expect(new Set([...first.posts, ...second.posts].map(p => p.id)).size).toBe(3);
    expect(mocks.d1.mock.calls[1]?.[1]).toEqual([0, 3, 'post-bbb', 3]);
    expect(mocks.d1.mock.calls[1]?.[0]).not.toContain('OFFSET');
    expect(second.next).toBeNull();
  });
  it('coalesces identical page reads and invalidates after a save', async () => {
    mocks.d1.mockResolvedValue({ results: [row('post-aaa', 3)] });
    await Promise.all([readCatalogPage({}), readCatalogPage({})]);
    await readCatalogPage({});
    expect(mocks.d1).toHaveBeenCalledTimes(1);
    invalidateCatalog();
    await readCatalogPage({});
    expect(mocks.d1).toHaveBeenCalledTimes(2);
  });
  it('rejects invalid cursors instead of repeating the first page', async () => {
    await expect(readCatalogPage({ cursor: 'bad' })).rejects.toThrow('Invalid feed cursor');
    expect(mocks.d1).not.toHaveBeenCalled();
  });
  it('excludes drafts and corrupt bodies even in published result rows', async () => {
    mocks.d1.mockResolvedValue({ results: [{ ...row('post-aaa', 3), status: 'DRAFT' }, { ...row('post-bbb', 2), body: 'broken' }] });
    expect((await readCatalogPage({})).posts).toEqual([]);
  });
});
