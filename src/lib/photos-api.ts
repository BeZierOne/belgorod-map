export type PhotoMapMarker = {
  id: string;
  url: string;
  caption: string | null;
  lat: number;
  lng: number;
  buildingId: string;
  buildingIds: string[];
};

/** Fetch photo bubbles for the map (shoot coordinates). */
export async function fetchPhotoMarkers(
  tagSlugs: string[] = [],
): Promise<PhotoMapMarker[]> {
  const params = new URLSearchParams();
  if (tagSlugs.length > 0) params.set("tags", tagSlugs.join(","));
  const qs = params.toString();
  const res = await fetch(`/api/photos/markers${qs ? `?${qs}` : ""}`);
  if (!res.ok) throw new Error(`photo markers ${res.status}`);
  const data = (await res.json()) as { markers: PhotoMapMarker[] };
  return data.markers ?? [];
}
