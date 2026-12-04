import {
  BOOT_MAP_STYLE,
  DEFAULT_MAP_STYLE,
  resolveMapStyle,
} from "@/lib/default-style";

/** Bumped when default basemap schema changes so stale session cache is ignored. */
const STYLE_CACHE_KEY = "belgorod-map-style-m207-2d-v1";

/** First Map() call always uses the local boot style (no cache read on critical path). */
export function getBootMapStyle(): object {
  return BOOT_MAP_STYLE;
}

/** Optional cached server style — applied only after first map idle. */
export function getCachedMapStyle(): object | null {
  if (typeof window === "undefined") return null;
  try {
    const raw = sessionStorage.getItem(STYLE_CACHE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as unknown;
    if (parsed && typeof parsed === "object") {
      return resolveMapStyle(parsed);
    }
  } catch {
    /* ignore corrupt cache */
  }
  return null;
}

export function cacheMapStyle(style: object): void {
  if (typeof window === "undefined") return;
  try {
    sessionStorage.setItem(STYLE_CACHE_KEY, JSON.stringify(resolveMapStyle(style)));
  } catch {
    /* quota / private mode */
  }
}

/** Cheap structural compare so we skip expensive map.setStyle when identical. */
export function stylesEqual(a: object, b: object): boolean {
  try {
    return JSON.stringify(a) === JSON.stringify(b);
  } catch {
    return false;
  }
}

export { DEFAULT_MAP_STYLE, resolveMapStyle };
