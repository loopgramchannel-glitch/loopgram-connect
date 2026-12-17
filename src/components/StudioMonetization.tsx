import { useEffect, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { Loader2, Save, ExternalLink } from "lucide-react";
import { useAuth } from "@/hooks/useAuth";
import { safeSettings } from "@/lib/studio-safe";
import { studioOverview, studioSaveSettings, type SiteSettingsT } from "@/lib/studio.functions";
import { AD_KINDS, AD_UNIT_NAMES, validPlacement } from "@/lib/ads";
import { Button } from "@/components/ui/button";
const ON_FIELDS = { feed: "adFeedOn", shorts: "adShortsOn", watch: "adWatchOn" } as const;
const KEY_FIELDS = { feed: "adFeedKey", shorts: "adShortsKey", watch: "adWatchKey" } as const;
export function MonetizationPanel() {
  const { getToken } = useAuth();
  const qc = useQueryClient();
  const tok = async () => {
    const token = await getToken();
    if (!token) throw new Error("Signed out");
    return token;
  };
  const q = useQuery({
    queryKey: ["studio", "overview"],
    queryFn: async () => studioOverview({ data: { token: await tok() } }),
  });
  const [f, setF] = useState<SiteSettingsT | null>(null);
  useEffect(() => {
    if (q.data) setF((current) => current ?? safeSettings(q.data.settings));
  }, [q.data]);
  const m = useMutation({
    mutationFn: async () => {
      if (!f) throw new Error("Settings unavailable");
      return studioSaveSettings({ data: { token: await tok(), settings: f } });
    },
    onSuccess: () => {
      toast.success("Saved. Visitors see it on their next page load.");
      void qc.invalidateQueries({ queryKey: ["studio"] });
    },
    onError: (e) => toast.error(e instanceof Error ? e.message : "Could not save"),
  });
  if (!f)
    return (
      <p className="text-sm text-muted-foreground">
        {q.isError ? "Could not load settings." : "Loading…"}
      </p>
    );
  const valid = AD_KINDS.every((k) => validPlacement(k, f[KEY_FIELDS[k]]));
  return (
    <div className="max-w-2xl space-y-6">
      <header>
        <h2 className="text-xl font-bold">ExoClick</h2>
        <a
          href="https://admin.exoclick.com/"
          target="_blank"
          rel="noreferrer"
          className="mt-2 inline-flex items-center gap-2 text-sm text-primary underline"
        >
          Publisher dashboard <ExternalLink className="h-4 w-4" />
        </a>
      </header>
      <label className="flex items-center gap-3 font-semibold">
        <input
          type="checkbox"
          checked={f.adsOn}
          onChange={(e) => setF({ ...f, adsOn: e.target.checked })}
        />
        Enable all ads
      </label>
      {AD_KINDS.map((kind) => (
        <section key={kind} className="space-y-3 border-t pt-4">
          <label className="flex items-center gap-3 font-medium">
            <input
              type="checkbox"
              disabled={!f.adsOn}
              checked={f[ON_FIELDS[kind]]}
              onChange={(e) => setF({ ...f, [ON_FIELDS[kind]]: e.target.checked })}
            />
            {AD_UNIT_NAMES[kind]}
          </label>
          <label className="block text-sm">
            {kind === "shorts" ? "VAST URL or zone ID" : "Zone ID"}
            <input
              aria-label={`${AD_UNIT_NAMES[kind]} key`}
              value={f[KEY_FIELDS[kind]]}
              maxLength={kind === "shorts" ? 2048 : 12}
              onChange={(e) =>
                setF({ ...f, [KEY_FIELDS[kind]]: e.target.value.trim() })
              }
              className="mt-1 block w-full rounded-md border bg-background px-3 py-2 font-mono text-sm"
            />
          </label>
          {kind !== "watch" && (
            <label className="flex flex-wrap items-center gap-2 text-sm">
              Ad after every
              <input
                aria-label={`${kind} ad frequency`}
                type="number"
                min={kind === "feed" ? 3 : 1}
                max={30}
                value={kind === "feed" ? f.adFeedEvery : f.adShortsEvery}
                onChange={(e) =>
                  setF({
                    ...f,
                    [kind === "feed" ? "adFeedEvery" : "adShortsEvery"]: Math.min(
                      30,
                      Math.max(
                        kind === "feed" ? 3 : 1,
                        Number(e.target.value) || (kind === "feed" ? 8 : 5),
                      ),
                    ),
                  })
                }
                className="w-20 rounded-md border bg-background px-2 py-1"
              />
              {kind === "feed" ? "video cards" : "Shorts"}
            </label>
          )}
        </section>
      ))}
      {!valid && (
        <p role="alert" className="text-sm text-destructive">
          Enter numeric ExoClick zone IDs and a valid Shorts VAST URL.
        </p>
      )}
      <Button disabled={m.isPending || !valid} onClick={() => m.mutate()}>
        {m.isPending ? <Loader2 className="h-4 w-4 animate-spin" /> : <Save className="h-4 w-4" />}
        Save changes
      </Button>
    </div>
  );
}
