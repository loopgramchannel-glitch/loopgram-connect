// Public browser settings only (VITE_ values are shipped to every visitor; never put a secret here).
const raw = (import.meta.env["VITE_MEDIA_BASE"] as string | undefined)?.trim();

/** Where the published feed files and media live (static files behind the CDN). */
export const MEDIA_BASE = (raw || "https://media.loopgramchannel.com").replace(/\/+$/, "");
