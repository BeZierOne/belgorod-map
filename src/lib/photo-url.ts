import { photoMediaUrl } from "@/lib/storage";

/** Public URL for a photo: keep absolute/site paths, else media route by id. */
export function photoPublicUrl(photo: { id: string; url: string }): string {
  const u = photo.url?.trim() ?? "";
  if (u.startsWith("/") || u.startsWith("http://") || u.startsWith("https://")) {
    return u;
  }
  return photoMediaUrl(photo.id);
}
