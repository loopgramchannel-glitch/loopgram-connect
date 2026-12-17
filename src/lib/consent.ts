const REFUSAL_DAYS = 183;

export type Purpose = "analytics" | "advertising";
export type Choice = "granted" | "denied";

const PURPOSES = {
  analytics: ["analytics_storage"],
  advertising: ["ad_storage", "ad_user_data", "ad_personalization"],
} satisfies Record<Purpose, string[]>;
const LEGACY_KEY = "cookie_consent";
const MAX_AGE_DAYS: Record<Choice, number> = { denied: REFUSAL_DAYS, granted: 365 };
const DAY_MS = 86_400_000;
const CHANGE_EVENT = "consent-change";
const unsaved: Partial<Record<Purpose, Choice>> = {};

function isPurpose(purpose: string): purpose is Purpose {
  return Object.prototype.hasOwnProperty.call(PURPOSES, purpose);
}

function keyOf(purpose: Purpose): string {
  return `cookie_consent_${purpose}`;
}

// Every visitor is asked: finding their country would need a request to our own address,
// and visitor pages only ever request files from the media CDN.
function isConsentRequiredRegion(): Promise<boolean> {
  return Promise.resolve(true);
}

function storedAnswer(purpose: Purpose): { choice: Choice; stale: boolean } | null {
  const pending = unsaved[purpose];
  if (pending) return { choice: pending, stale: false };
  try {
    const saved = JSON.parse(localStorage.getItem(keyOf(purpose)) ?? "null");
    const choice = saved?.choice;
    if ((choice !== "granted" && choice !== "denied") || typeof saved.at !== "number") return null;
    return { choice, stale: Date.now() - saved.at >= MAX_AGE_DAYS[choice as Choice] * DAY_MS };
  } catch {
    return null;
  }
}

function storedChoice(purpose: Purpose): Choice | null {
  const answer = storedAnswer(purpose);
  // An old refusal lets the banner ask again but never turns tracking back on.
  return answer && !(answer.stale && answer.choice === "granted") ? answer.choice : null;
}

function globalPrivacyControl(): boolean {
  return (
    typeof navigator !== "undefined" &&
    (navigator as unknown as { globalPrivacyControl?: boolean }).globalPrivacyControl === true
  );
}

export function readChoice(purpose: Purpose): Choice | null {
  return globalPrivacyControl() ? "denied" : storedChoice(purpose);
}

export async function canTrack(purpose: Purpose): Promise<boolean> {
  const choice = readChoice(purpose);
  if (choice !== null) return choice === "granted";
  const required = await isConsentRequiredRegion();
  const latest = readChoice(purpose);
  return latest !== null ? latest === "granted" : !required;
}

/** Persists only the purposes passed, so one answer never stands in for another. */
export function saveChoices(choices: Partial<Record<Purpose, Choice>>) {
  for (const [purpose, choice] of Object.entries(choices) as [Purpose, Choice][]) {
    if (!isPurpose(purpose)) continue;
    try {
      localStorage.setItem(keyOf(purpose), JSON.stringify({ choice, at: Date.now() }));
      // Code from before the per-purpose answers still reads the legacy key, so a refusal reaches it too.
      if (choice === "denied" && localStorage.getItem(LEGACY_KEY) !== null)
        localStorage.setItem(LEGACY_KEY, "denied");
      delete unsaved[purpose];
    } catch {
      unsaved[purpose] = choice;
    }
  }
  window.dispatchEvent(new Event(CHANGE_EVENT));
}

export async function needsAnswer(purposes: Purpose[]): Promise<boolean> {
  const required = await isConsentRequiredRegion();
  return (
    required &&
    !globalPrivacyControl() &&
    purposes.some((purpose) => storedAnswer(purpose)?.stale ?? true)
  );
}

/** Fires on changes from this tab and from other tabs. */
export function onConsentChange(listener: () => void): () => void {
  const onStorage = (event: StorageEvent) => {
    const changed = (Object.keys(PURPOSES) as Purpose[]).filter(
      (purpose) => event.key === null || keyOf(purpose) === event.key,
    );
    if (changed.length === 0) return;
    for (const purpose of changed) delete unsaved[purpose];
    listener();
  };
  window.addEventListener(CHANGE_EVENT, listener);
  window.addEventListener("storage", onStorage);
  return () => {
    window.removeEventListener(CHANGE_EVENT, listener);
    window.removeEventListener("storage", onStorage);
  };
}
