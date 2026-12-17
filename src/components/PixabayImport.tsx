import { useEffect, useRef, useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { Loader2, Pause, Play, Search, Square, ExternalLink } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { useAuth } from "@/hooks/useAuth";
import { studioImportPixabay, studioPixabaySearch } from "@/lib/pixabay-import.functions";
import { studioPostSave } from "@/lib/posts.functions";
import { PIXABAY_COUNTS, type PixabayItem, type PixabayKindT } from "@/lib/pixabay";

export function PixabayImport({ onChange }: { onChange: () => void }) {
  const { getToken } = useAuth();
  const searchFn = useServerFn(studioPixabaySearch),
    importFn = useServerFn(studioImportPixabay),
    saveFn = useServerFn(studioPostSave);
  const [kind, setKind] = useState<PixabayKindT>("photo"),
    [query, setQuery] = useState(""),
    [count, setCount] = useState(15);
  const [items, setItems] = useState<PixabayItem[]>([]),
    [selected, setSelected] = useState<Set<number>>(new Set());
  const [page, setPage] = useState(0),
    [more, setMore] = useState(false),
    [searching, setSearching] = useState(false),
    [running, setRunning] = useState(false),
    [paused, setPaused] = useState(false);
  const [error, setError] = useState(""),
    [stats, setStats] = useState({ saved: 0, skipped: 0, failed: 0, pending: 0 });
  const control = useRef({ stop: false, paused: false });
  const criteria = useRef({ kind, query, count });
  useEffect(
    () => () => {
      control.current.stop = true;
    },
    [],
  );
  const token = async () => {
    const t = await getToken();
    if (!t) throw new Error("Sign in to import media.");
    return t;
  };
  const search = async (next = 1) => {
    setSearching(true);
    setError("");
    if (next === 1) {
      criteria.current = { kind, query, count };
      setItems([]);
      setSelected(new Set());
    }
    try {
      const r = await searchFn({ data: { token: await token(), ...criteria.current, page: next } });
      setItems((old) =>
        next === 1 ? r.items : [...old, ...r.items.filter((p) => !old.some((o) => o.id === p.id))],
      );
      setPage(next);
      setMore(r.hasMore);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Search failed.");
    } finally {
      setSearching(false);
    }
  };
  const run = async () => {
    control.current = { stop: false, paused: false };
    setPaused(false);
    setRunning(true);
    setError("");
    const totals = { saved: 0, skipped: 0, failed: 0, pending: 0 };
    setStats({ ...totals });
    // Deliberately sequential: avoids lost KV list updates and limits file memory usage.
    for (const item of items.filter((i) => selected.has(i.id))) {
      while (control.current.paused && !control.current.stop)
        await new Promise((r) => setTimeout(r, 200));
      if (control.current.stop) break;
      try {
        const r = await importFn({ data: { token: await token(), kind: item.kind, id: item.id } });
        await saveFn({ data: { token: await token(), post: r.post } });
        totals.saved++;
        setSelected((old) => {
          const n = new Set(old);
          n.delete(item.id);
          return n;
        });
        if (item.kind === "video") totals.pending++;
        onChange();
      } catch (e) {
        const msg = e instanceof Error ? e.message : String(e);
        if (/^(409|400|404):/.test(msg)) totals.skipped++;
        else {
          totals.failed++;
          setError(msg);
          if (/401|403/.test(msg)) control.current.stop = true;
        }
      }
      setStats({ ...totals });
    }
    setRunning(false);
    setPaused(false);
    onChange();
    toast.info(`${totals.saved} saved · ${totals.pending} video drafts`);
  };
  const busy = running || searching;
  return (
    <section aria-label="Pixabay import" className="space-y-4 border-y py-5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="text-lg font-bold">Pixabay</h2>
        <a
          href="https://pixabay.com"
          target="_blank"
          rel="noopener noreferrer"
          className="flex items-center gap-1 text-xs text-primary"
        >
          Media from Pixabay
          <ExternalLink className="size-3" />
        </a>
      </div>
      <div className="flex flex-wrap gap-3 text-sm">
        <label className="space-y-1">
          <span className="block text-xs text-muted-foreground">Media</span>
          <select
            aria-label="Pixabay media type"
            value={kind}
            disabled={busy}
            onChange={(e) => {
              setKind(e.target.value as PixabayKindT);
              setItems([]);
              setSelected(new Set());
              setMore(false);
            }}
            className="h-9 rounded-md border bg-background px-2"
          >
            <option value="photo">Photos</option>
            <option value="video">Video drafts</option>
          </select>
        </label>
        <label className="space-y-1">
          <span className="block text-xs text-muted-foreground">Result limit</span>
          <input
            aria-label="Pixabay result limit"
            type="number"
            list="pixabay-counts"
            min={15}
            max={500}
            value={count}
            disabled={busy}
            onChange={(e) => setCount(Number(e.target.value))}
            className="h-9 w-24 rounded-md border bg-background px-2"
          />
          <datalist id="pixabay-counts">
            {PIXABAY_COUNTS.map((n) => (
              <option key={n} value={n} />
            ))}
          </datalist>
        </label>
      </div>
      <form
        onSubmit={(e) => {
          e.preventDefault();
          void search();
        }}
        className="flex gap-2"
      >
        <input
          aria-label="Search Pixabay"
          value={query}
          maxLength={100}
          disabled={busy}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Nature, music, animals…"
          className="h-9 min-w-0 flex-1 rounded-md border bg-background px-3 text-sm"
        />
        <Button
          type="submit"
          variant="outline"
          disabled={busy || !query.trim() || count < 15 || count > 500 || !Number.isInteger(count)}
          aria-label="Search Pixabay media"
        >
          {searching ? <Loader2 className="animate-spin" /> : <Search />}
        </Button>
      </form>
      {error && (
        <p role="alert" className="break-words text-sm text-destructive">
          {error.replace(/^\d{3}:\s*/, "")}
        </p>
      )}
      <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
        {items.map((item) => {
          const wide = item.kind === "video" && item.width / item.height >= 0.9;
          return (
            <article key={item.id} className="min-w-0 overflow-hidden rounded-lg border bg-card">
              <div className="aspect-[4/3] bg-secondary">
                {item.kind === "video" ? (
                  <video
                    src={item.media}
                    poster={item.preview || undefined}
                    controls
                    playsInline
                    preload="none"
                    className="h-full w-full object-contain"
                  />
                ) : (
                  <img
                    src={item.preview}
                    alt={item.title}
                    loading="lazy"
                    className="h-full w-full object-cover"
                  />
                )}
              </div>
              <div className="space-y-2 p-2">
                <label className="flex items-start gap-2 text-xs">
                  <input
                    type="checkbox"
                    aria-label={`Select ${item.title}`}
                    checked={selected.has(item.id)}
                    disabled={running || wide}
                    onChange={(e) =>
                      setSelected((old) => {
                        const n = new Set(old);
                        if (e.target.checked) n.add(item.id);
                        else n.delete(item.id);
                        return n;
                      })
                    }
                    className="mt-0.5 shrink-0"
                  />
                  <span className="line-clamp-2">{item.title}</span>
                </label>
                <p className="text-[11px] text-muted-foreground">
                  {wide ? "Not vertical" : `${item.width} × ${item.height}`}
                </p>
                <a
                  href={item.pageUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="block truncate text-[11px] text-primary"
                >
                  {item.user || "Contributor"} · Pixabay
                </a>
              </div>
            </article>
          );
        })}
      </div>
      {page > 0 && !items.length && !searching && (
        <p className="text-sm text-muted-foreground">No matching media.</p>
      )}
      <div className="flex flex-wrap items-center gap-2">
        {more && (
          <Button variant="outline" disabled={busy} onClick={() => void search(page + 1)}>
            More results
          </Button>
        )}
        {!running ? (
          <Button disabled={!selected.size || searching} onClick={() => void run()}>
            <Play />
            Import {selected.size || "selected"}
          </Button>
        ) : (
          <>
            <Button
              variant="outline"
              onClick={() => {
                control.current.paused = !control.current.paused;
                setPaused(control.current.paused);
              }}
            >
              {paused ? <Play /> : <Pause />}
              {paused ? "Resume" : "Pause"}
            </Button>
            <Button
              variant="outline"
              onClick={() => {
                control.current.stop = true;
              }}
            >
              <Square />
              Stop
            </Button>
            <Loader2 className="size-4 animate-spin" />
          </>
        )}
      </div>
      <p aria-live="polite" className="text-xs text-muted-foreground">
        Found {items.length} · Selected {selected.size} · Saved {stats.saved} · Skipped{" "}
        {stats.skipped} · Failed {stats.failed} · Video drafts {stats.pending}
      </p>
      {kind === "video" && (
        <p className="text-xs text-muted-foreground">
          Automatic sound verification is unavailable. Imported videos stay as drafts and do not
          appear in Shorts.
        </p>
      )}
    </section>
  );
}
