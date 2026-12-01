export type BuildingsQuery = {
  tagSlugs?: string[];
  /** west,south,east,north — first-paint viewport clip */
  bbox?: [number, number, number, number];
};

/** Shared client fetch for map GeoJSON (prefetch + reload). */
export async function fetchBuildingsFeatureCollection(
  tagSlugsOrQuery: string[] | BuildingsQuery = [],
): Promise<GeoJSON.FeatureCollection> {
  const query: BuildingsQuery = Array.isArray(tagSlugsOrQuery)
    ? { tagSlugs: tagSlugsOrQuery }
    : tagSlugsOrQuery;
  const params = new URLSearchParams();
  if (query.tagSlugs && query.tagSlugs.length > 0) {
    params.set("tags", query.tagSlugs.join(","));
  }
  if (query.bbox) {
    params.set("bbox", query.bbox.join(","));
  }
  const qs = params.toString();
  const res = await fetch(`/api/buildings${qs ? `?${qs}` : ""}`);
  if (!res.ok) throw new Error(`buildings ${res.status}`);
  return (await res.json()) as GeoJSON.FeatureCollection;
}

/** Click on any footprint → existing Building id or newly created empty shell. */
export async function resolveBuildingAt(opts: {
  lng: number;
  lat: number;
  geometry?: GeoJSON.Geometry | null;
}): Promise<{ id: string; created: boolean }> {
  const res = await fetch("/api/buildings/resolve", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      lng: opts.lng,
      lat: opts.lat,
      geometry: opts.geometry ?? undefined,
    }),
  });
  if (!res.ok) {
    const err = (await res.json().catch(() => null)) as { error?: string } | null;
    throw new Error(err?.error || `resolve ${res.status}`);
  }
  return (await res.json()) as { id: string; created: boolean };
}
