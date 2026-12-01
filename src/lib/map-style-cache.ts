import { DEFAULT_MAP_STYLE } from "@/lib/default-style";

const STYLE_CACHE_KEY = "belgorod-map-style-v1";

/** Prefer session cache, else bundled default — never block first paint on /api/styles. */
export function getBootMapStyle(): object {
  if (typeof window === "undefined") return DEFAULT_MAP_STYLE;
  try {
    const raw = sessionStorage.getItem(STYLE_CACHE_KEY);
    if (!raw) return DEFAULT_MAP_STYLE;
    const parsed = JSON.parse(raw) as unknown;
    if (parsed && typeof parsed === "object") return parsed as object;
  } catch {
    /* ignore corrupt cache */
  }
  return DEFAULT_MAP_STYLE;
}

export function cacheMapStyle(style: object): void {
  if (typeof window === "undefined") return;
  try {
    sessionStorage.setItem(STYLE_CACHE_KEY, JSON.stringify(style));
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
