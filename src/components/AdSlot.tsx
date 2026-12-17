import { useEffect, useRef, useState } from "react";
import { useAuth } from "@/hooks/useAuth";
import { adDocument, placementKey, resolveSlotNetwork, type AdKind } from "@/lib/ads";
import { canTrack, onConsentChange } from "@/lib/consent";
import { ExoVideoAd } from "@/components/ExoVideoAd";
export type { AdKind };
function useAdConsent() {
  const [consented, setConsented] = useState(false);
  useEffect(() => {
    let alive = true;
    const check = () => { void canTrack("advertising").then((ok) => { if (alive) setConsented(ok); }); };
    check();
    const off = onConsentChange(check);
    return () => { alive = false; off(); };
  }, []);
  return consented;
}
export function useAdsAllowed(kind: AdKind) {
  const { ready, role, settings } = useAuth();
  const consented = useAdConsent();
  return ready && role !== "owner" && consented && resolveSlotNetwork(kind, settings) === "exoclick";
}
function DisplayAd({ kind, placement, className, label, onUnavailable }: {
  kind: AdKind; placement: string; className: string; label: boolean; onUnavailable?: (() => void) | undefined;
}) {
  const frame = useRef<HTMLIFrameElement>(null);
  const unavailable = useRef(onUnavailable);
  unavailable.current = onUnavailable;
  const [height, setHeight] = useState(0);
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    let filled = false;
    const receive = (event: MessageEvent) => {
      if (event.source !== frame.current?.contentWindow || event.data?.type !== "exoclick-filled" || event.data?.key !== placement) return;
      const next = event.data.height;
      if (typeof next !== "number" || !Number.isFinite(next) || next <= 0 || next > 1200) return;
      filled = true;
      setHeight(next);
    };
    window.addEventListener("message", receive);
    const timeout = window.setTimeout(() => {
      if (!filled) { setFailed(true); unavailable.current?.(); }
    }, 8000);
    return () => { clearTimeout(timeout); window.removeEventListener("message", receive); };
  }, [placement]);
  if (failed) return null;
  return <div className={height ? `min-w-0 overflow-hidden ${className}` : "absolute h-0 w-[300px] max-w-full overflow-hidden"}
    aria-label="Advertisement" data-ad-kind={kind} data-ad-filled={height > 0}>
    {height > 0 && label && <p className="mb-1 text-center text-[10px] uppercase text-muted-foreground">Advertisement</p>}
    <iframe ref={frame} title={`ExoClick ${kind} advertisement`} srcDoc={adDocument(kind, placement)}
      sandbox="allow-scripts allow-popups" referrerPolicy="strict-origin-when-cross-origin"
      style={{ height: height || 250 }} className="mx-auto block w-[300px] max-w-full border-0 bg-background" />
  </div>;
}
export function AdSlot({ kind, className = "", label = true, onUnavailable }: {
  kind: AdKind; className?: string; label?: boolean; onUnavailable?: () => void;
}) {
  const { settings } = useAuth();
  const allowed = useAdsAllowed(kind);
  if (!allowed || !settings) return null;
  const placement = placementKey(kind, settings);
  return kind === "shorts"
    ? <ExoVideoAd key={placement} placement={placement} onUnavailable={onUnavailable} />
    : <DisplayAd key={placement} kind={kind} placement={placement} className={className} label={label} onUnavailable={onUnavailable} />;
}
