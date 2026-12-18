import { useEffect, useRef, useState } from "react";
import { Link, useRouterState } from "@tanstack/react-router";
import { needsAnswer, onConsentChange, readChoice, saveChoices, type Purpose } from "@/lib/consent";

const USED_PURPOSES: Purpose[] = ["analytics", "advertising"];
const OPEN_EVENT = "open-cookie-settings";

export function openCookieSettings() {
  if (typeof window !== "undefined") window.dispatchEvent(new Event(OPEN_EVENT));
}

export function CookieBanner() {
  const pathname = useRouterState({ select: (r) => r.location.pathname });
  const onPolicy = pathname.replace(/\/+$/, "") === "/privacy";
  const [open, setOpen] = useState(false);
  const [view, setView] = useState<"banner" | "settings">("banner");
  const [analytics, setAnalytics] = useState(false);
  const [advertising, setAdvertising] = useState(false);
  const [gpc, setGpc] = useState(false);
  const panelRef = useRef<HTMLDivElement>(null);

  const syncFromStore = () => {
    const isGpc =
      typeof navigator !== "undefined" &&
      (navigator as unknown as { globalPrivacyControl?: boolean }).globalPrivacyControl === true;
    setGpc(isGpc);
    setAnalytics(!isGpc && readChoice("analytics") === "granted");
    setAdvertising(!isGpc && readChoice("advertising") === "granted");
  };

  useEffect(() => {
    let alive = true;
    syncFromStore();
    void needsAnswer(USED_PURPOSES).then((need) => {
      if (alive && need) {
        syncFromStore();
        setView("banner");
        setOpen(true);
      }
    });
    const onOpen = () => {
      syncFromStore();
      setView("settings");
      setOpen(true);
    };
    const offChange = onConsentChange(syncFromStore);
    window.addEventListener(OPEN_EVENT, onOpen);
    return () => {
      alive = false;
      offChange();
      window.removeEventListener(OPEN_EVENT, onOpen);
    };
  }, []);

  const blocking = open && !onPolicy;

  useEffect(() => {
    const root = document.getElementById("app-root");
    if (!blocking) {
      if (root) root.inert = false;
      document.body.style.overflow = "";
      return;
    }
    if (root) root.inert = true;
    document.body.style.overflow = "hidden";
    const box = panelRef.current;
    const focusables = () =>
      Array.from(
        box?.querySelectorAll<HTMLElement>(
          'a[href],button:not([disabled]),input:not([disabled]),[tabindex]:not([tabindex="-1"])',
        ) ?? [],
      );
    focusables()[0]?.focus();
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== "Tab") return;
      const list = focusables();
      if (list.length === 0) return;
      const first = list[0];
      const last = list[list.length - 1];
      if (e.shiftKey && document.activeElement === first) {
        e.preventDefault();
        last?.focus();
      } else if (!e.shiftKey && document.activeElement === last) {
        e.preventDefault();
        first?.focus();
      }
    };
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("keydown", onKey);
      if (root) root.inert = false;
      document.body.style.overflow = "";
    };
  }, [blocking, view]);

  useEffect(() => {
    if (!open || !onPolicy || !panelRef.current) {
      document.body.style.paddingBottom = "";
      return;
    }
    const el = panelRef.current;
    const update = () => {
      document.body.style.paddingBottom = `${el.offsetHeight}px`;
    };
    update();
    const ro = new ResizeObserver(update);
    ro.observe(el);
    return () => {
      ro.disconnect();
      document.body.style.paddingBottom = "";
    };
  }, [open, onPolicy, view]);

  if (!open) return null;

  const chooseAll = (choice: "granted" | "denied") => {
    saveChoices({ analytics: choice, advertising: choice });
    setOpen(false);
  };

  const saveCustom = () => {
    saveChoices({
      analytics: analytics ? "granted" : "denied",
      advertising: advertising ? "granted" : "denied",
    });
    setOpen(false);
  };

  const content =
    view === "banner" ? (
      <>
        <h2 id="cookie-dialog-title" className="text-base font-bold text-card-foreground">
          Cookie preferences
        </h2>
        <p className="mt-2 text-sm leading-relaxed text-muted-foreground">
          We count visits without identifying you. If you accept, we also measure clicks. We also
          use cookies to show and measure ads. See our{" "}
          <Link to="/privacy" className="font-medium text-primary underline hover:no-underline">
            Privacy Policy
          </Link>
          . This helps us improve the site and measure our advertising.
        </p>
        <div className="mt-4 flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => chooseAll("denied")}
            className="flex-1 rounded-lg bg-primary px-4 py-2.5 text-sm font-semibold text-primary-foreground hover:bg-primary/90"
          >
            Reject all
          </button>
          <button
            type="button"
            onClick={() => chooseAll("granted")}
            className="flex-1 rounded-lg bg-primary px-4 py-2.5 text-sm font-semibold text-primary-foreground hover:bg-primary/90"
          >
            Accept all
          </button>
        </div>
        <button
          type="button"
          onClick={() => setView("settings")}
          className="mt-2 w-full rounded-lg px-3 py-1.5 text-xs font-medium text-muted-foreground hover:bg-secondary hover:text-foreground"
        >
          Cookie settings
        </button>
      </>
    ) : (
      <>
        <h2 id="cookie-dialog-title" className="text-base font-bold text-card-foreground">
          Cookie settings
        </h2>
        {gpc && (
          <p className="mt-2 rounded-lg bg-secondary px-3 py-2 text-xs text-muted-foreground">
            Your browser's Global Privacy Control signal is active, so optional tracking stays off.
          </p>
        )}
        <div className="mt-3 space-y-3 text-sm">
          <div className="flex items-start justify-between gap-3 rounded-lg border p-3">
            <div>
              <p className="font-semibold text-card-foreground">Necessary</p>
              <p className="mt-0.5 text-xs text-muted-foreground">
                Always on. We count visits without identifying you.
              </p>
            </div>
            <span className="shrink-0 text-xs font-medium text-muted-foreground">Always on</span>
          </div>
          <label className="flex items-start justify-between gap-3 rounded-lg border p-3">
            <div>
              <p className="font-semibold text-card-foreground">
                Analytics, provided by LoopgramChannel
              </p>
              <p className="mt-0.5 text-xs text-muted-foreground">
                Measures clicks to help us improve the site.
              </p>
            </div>
            <input
              type="checkbox"
              role="switch"
              checked={!gpc && analytics}
              disabled={gpc}
              onChange={(e) => setAnalytics(e.target.checked)}
              className="mt-0.5 h-4 w-4 shrink-0 accent-primary"
            />
          </label>
          <label className="flex items-start justify-between gap-3 rounded-lg border p-3">
            <div>
              <p className="font-semibold text-card-foreground">
                Advertising, provided by LoopgramChannel
              </p>
              <p className="mt-0.5 text-xs text-muted-foreground">
                Uses cookies to show and measure ads.
              </p>
            </div>
            <input
              type="checkbox"
              role="switch"
              checked={!gpc && advertising}
              disabled={gpc}
              onChange={(e) => setAdvertising(e.target.checked)}
              className="mt-0.5 h-4 w-4 shrink-0 accent-primary"
            />
          </label>
        </div>
        <div className="mt-4 flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={saveCustom}
            className="flex-1 rounded-lg bg-primary px-4 py-2.5 text-sm font-semibold text-primary-foreground hover:bg-primary/90"
          >
            Save settings
          </button>
          <button
            type="button"
            onClick={() => setView("banner")}
            className="rounded-lg border px-4 py-2.5 text-sm font-medium text-foreground hover:bg-secondary"
          >
            Back
          </button>
        </div>
      </>
    );

  if (onPolicy) {
    return (
      <div
        ref={panelRef}
        role="region"
        aria-labelledby="cookie-dialog-title"
        className="fixed inset-x-0 bottom-0 z-[100] border-t bg-card p-4 shadow-2xl"
      >
        <div className="mx-auto max-w-lg">{content}</div>
      </div>
    );
  }

  return (
    <div className="fixed inset-0 z-[100] flex items-center justify-center bg-black/60 p-4">
      <div
        ref={panelRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby="cookie-dialog-title"
        className="w-full max-w-md rounded-2xl border bg-card p-5 shadow-2xl"
      >
        {content}
      </div>
    </div>
  );
}
