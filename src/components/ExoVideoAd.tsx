import { useEffect, useRef, useState } from "react";
import type { VASTTracker } from "@dailymotion/vast-client";
import { Volume2, VolumeX, Play } from "lucide-react";
import { Button } from "@/components/ui/button";
import { vastUrl } from "@/lib/ads";
import { selectVastMedia } from "@/lib/vast-media";

export function ExoVideoAd({ placement, onUnavailable }: { placement: string; onUnavailable?: (() => void) | undefined }) {
  const video = useRef<HTMLVideoElement>(null);
  const tracker = useRef<VASTTracker | null>(null);
  const callback = useRef(onUnavailable);
  callback.current = onUnavailable;
  const [creative, setCreative] = useState<ReturnType<typeof selectVastMedia>>(null);
  const [time, setTime] = useState(0);
  const [muted, setMuted] = useState(true);
  const [playing, setPlaying] = useState(false);
  const [blocked, setBlocked] = useState(false);
  const [ended, setEnded] = useState(false);
  const finish = useRef<() => void>(() => {});
  useEffect(() => {
    let alive = true;
    let done = false;
    let started = false;
    setCreative(null);
    setEnded(false);
    setTime(0);
    setPlaying(false);
    setBlocked(false);
    finish.current = () => {
      if (!alive || done) return;
      done = true;
      setEnded(true);
      callback.current?.();
    };
    const timeout = window.setTimeout(() => { if (!started) finish.current(); }, 8000);
    const el = video.current;
    const onStart = () => { started = true; clearTimeout(timeout); };
    el?.addEventListener("playing", onStart);
    void import("@dailymotion/vast-client").then(async ({ VASTClient, VASTTracker }) => {
      if (!alive) return;
      const client = new VASTClient();
      const response: unknown = await client.get(vastUrl(placement), { timeout: 5000, wrapperLimit: 5, withCredentials: false });
      if (!alive || done) return;
      const selected = selectVastMedia(response);
      if (!selected) { finish.current(); return; }
      tracker.current = new VASTTracker(client,
        selected.ad as ConstructorParameters<typeof VASTTracker>[1],
        selected.creative as ConstructorParameters<typeof VASTTracker>[2], null, true);
      setCreative(selected);
    }).catch(() => finish.current());
    return () => {
      alive = false;
      clearTimeout(timeout);
      el?.removeEventListener("playing", onStart);
      el?.pause();
      if (started && !done) tracker.current?.close();
      tracker.current = null;
    };
  }, [placement]);
  useEffect(() => {
    const el = video.current;
    if (creative && el) void el.play().catch(() => setBlocked(true));
  }, [creative]);
  if (ended) return null;
  const remaining = creative?.skipDelay === null || !creative ? null : Math.max(0, Math.ceil(creative.skipDelay - time));
  return (
    <div className="relative aspect-[9/16] max-h-[80dvh] w-full overflow-hidden bg-scrim text-scrim-foreground" data-ad-kind="shorts">
      <video ref={video} src={creative?.url} autoPlay muted={muted} playsInline preload="auto"
        aria-label="ExoClick Shorts advertisement" className="h-full w-full object-contain"
        onLoadedData={() => tracker.current?.load()}
        onPlaying={() => { if (!playing) tracker.current?.trackImpression(); setPlaying(true); setBlocked(false); }}
        onTimeUpdate={(e) => { setTime(e.currentTarget.currentTime); tracker.current?.setProgress(e.currentTarget.currentTime); }}
        onVolumeChange={(e) => tracker.current?.setMuted(e.currentTarget.muted)}
        onError={() => { tracker.current?.error({ ERRORCODE: 405 }); finish.current(); }}
        onEnded={() => { tracker.current?.complete(); finish.current(); }}
      />
      {playing && <span className="absolute left-3 top-3 text-xs font-semibold">Sponsored</span>}
      {blocked && <Button variant="secondary" size="icon" title="Play advertisement" aria-label="Play advertisement"
        className="absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2"
        onClick={() => { void video.current?.play().catch(() => {}); }}><Play /></Button>}
      {creative && <div className="absolute bottom-3 left-3 right-3 flex items-center justify-between gap-2">
        <Button variant="secondary" size="icon" title={muted ? "Unmute ad" : "Mute ad"} aria-label={muted ? "Unmute ad" : "Mute ad"}
          onClick={() => setMuted((v) => !v)}>{muted ? <VolumeX /> : <Volume2 />}</Button>
        {creative.clickUrl && <Button asChild variant="secondary"><a href={creative.clickUrl} target="_blank" rel="noopener noreferrer" onClick={() => tracker.current?.click()}>Visit advertiser</a></Button>}
        {remaining !== null && <Button variant="secondary" disabled={remaining > 0}
          onClick={() => { tracker.current?.skip(); finish.current(); }}>{remaining > 0 ? `Skip in ${remaining}` : "Skip ad"}</Button>}
      </div>}
    </div>
  );
}