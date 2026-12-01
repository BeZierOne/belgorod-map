/** Shared client fetch for map GeoJSON (prefetch + reload). */
export async function fetchBuildingsFeatureCollection(
  tagSlugs: string[],
): Promise<GeoJSON.FeatureCollection> {
  const q =
    tagSlugs.length > 0
      ? `?tags=${encodeURIComponent(tagSlugs.join(","))}`
      : "";
  const res = await fetch(`/api/buildings${q}`);
  if (!res.ok) throw new Error(`buildings ${res.status}`);
  return (await res.json()) as GeoJSON.FeatureCollection;
}
