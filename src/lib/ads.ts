// Public ExoClick zones; display tags stay in isolated documents.
export const AD_KINDS = ["feed", "shorts", "watch"] as const;
export type AdKind = (typeof AD_KINDS)[number];
export const AD_UNIT_NAMES = {
  feed: "Home & Explore ads",
  shorts: "Shorts video ads",
  watch: "Watch below-player ads",
} as const;
export const AD_KEYS = {
  feed: "6130188",
  shorts: "https://s.magsrv.com/v1/vast.php?idz=6130172",
  watch: "6130184",
} as const;
export type AdSettings = {
  adsOn: boolean;
  adFeedOn: boolean;
  adShortsOn: boolean;
  adWatchOn: boolean;
  adFeedKey: string;
  adShortsKey: string;
  adWatchKey: string;
};
export function validPlacement(kind: AdKind, key: string): boolean {
  if (/^[1-9]\d{0,11}$/.test(key)) return true;
  if (kind !== "shorts") return false;
  try {
    const url = new URL(key);
    return url.protocol === "https:" && url.hostname === "s.magsrv.com" &&
      url.pathname === "/v1/vast.php" && !url.username && !url.password && !url.port &&
      /^[1-9]\d{0,11}$/.test(url.searchParams.get("idz") ?? "");
  } catch { return false; }
}
/** Upgrade old provider keys without resetting saved switches or other settings. */
export function migratePlacement(kind: AdKind, value: unknown): unknown {
  return typeof value === "string" && /^[a-f0-9]{32}$/.test(value) ? AD_KEYS[kind] : value;
}
export function placementKey(kind: AdKind, settings: AdSettings): string {
  return kind === "feed" ? settings.adFeedKey : kind === "shorts" ? settings.adShortsKey : settings.adWatchKey;
}
export function resolveSlotNetwork(kind: AdKind, settings: AdSettings | null | undefined): "exoclick" | "none" {
  if (!settings?.adsOn) return "none";
  const on = kind === "feed" ? settings.adFeedOn : kind === "shorts" ? settings.adShortsOn : settings.adWatchOn;
  return on && validPlacement(kind, placementKey(kind, settings)) ? "exoclick" : "none";
}
export function vastUrl(key: string): string {
  if (!validPlacement("shorts", key)) return "";
  return key.startsWith("https://") ? key : `https://s.magsrv.com/v1/vast.php?idz=${key}`;
}
export function adPositions(count: number, every: number): number[] {
  if (every < 1) return [];
  const out: number[] = [];
  for (let i = every - 1; i < count - 1; i += every) out.push(i);
  return out;
}
/** Opaque frames keep provider cookies in frame memory, never the site session; only filled creatives occupy space. */
export function adDocument(kind: AdKind, key: string): string {
  if (kind === "shorts" || !validPlacement(kind, key)) return "";
  return `<!doctype html><html><head><meta name="viewport" content="width=device-width,initial-scale=1"><style>html,body{margin:0;padding:0;background:transparent;overflow:hidden}ins{display:block}iframe{max-width:100%}</style></head><body><script>try{void document.cookie}catch(e){var frameCookies={};Object.defineProperty(document,'cookie',{get:function(){return Object.keys(frameCookies).map(function(k){return k+'='+frameCookies[k]}).join('; ')},set:function(v){var pair=v.split(';')[0],at=pair.indexOf('=');if(at>0)frameCookies[pair.slice(0,at)]=pair.slice(at+1)}})}</script><script async type="application/javascript" src="https://a.magsrv.com/ad-provider.js"></script><ins class="eas6a97888e2" data-zoneid="${key}"></ins><script>(AdProvider=window.AdProvider||[]).push({serve:{}});var reported=0;function check(){var slot=document.querySelector('ins');var creative=slot&&slot.querySelector('iframe,img,video,a');if(!creative)return;var h=Math.ceil(slot.getBoundingClientRect().height);if(h>0&&h!==reported){reported=h;parent.postMessage({type:'exoclick-filled',key:'${key}',height:h},'*');}}new MutationObserver(check).observe(document.body,{childList:true,subtree:true});setInterval(check,300);</script></body></html>`;
}
