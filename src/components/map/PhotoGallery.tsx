"use client";

import {
  useCallback,
  useEffect,
  useState,
  type ReactNode,
} from "react";
import { cn } from "@/components/ui/cn";

export type GalleryPhoto = {
  id: string;
  url: string;
  caption?: string | null;
};

/**
 * Cover gallery: single image, minimal side arrows on hover,
 * dots as absolute bottom-center overlay on the photo. One photo → plain cover.
 */
export function PhotoGallery({
  photos,
  alt,
  className,
  index,
  onIndexChange,
  children,
  /** `cover` = legacy top-of-card; `inset` = tab media frame (Figma rounded 8–12). */
  frame = "cover",
}: {
  photos: GalleryPhoto[];
  alt: string;
  className?: string;
  /** Controlled index (optional). */
  index?: number;
  onIndexChange?: (i: number) => void;
  /** Overlay content (CloseButton, YearBadge) — stays above arrows. */
  children?: ReactNode;
  frame?: "cover" | "inset";
}) {
  const count = photos.length;
  const [internal, setInternal] = useState(0);
  const controlled = index != null;
  const current = controlled ? Math.min(index, Math.max(0, count - 1)) : internal;

  const setIndex = useCallback(
    (next: number) => {
      if (count < 1) return;
      const wrapped = ((next % count) + count) % count;
      if (!controlled) setInternal(wrapped);
      onIndexChange?.(wrapped);
    },
    [count, controlled, onIndexChange],
  );

  useEffect(() => {
    if (!controlled) setInternal(0);
  }, [photos, controlled]);

  const [loadedId, setLoadedId] = useState<string | null>(null);

  // Light prefetch of adjacent slides (no new deps) so next/prev feel instant
  // without loading every photo up front.
  useEffect(() => {
    if (count < 2) return;
    const urls = new Set<string>();
    const prev = photos[(current - 1 + count) % count]?.url;
    const next = photos[(current + 1) % count]?.url;
    if (prev) urls.add(prev);
    if (next) urls.add(next);
    for (const url of urls) {
      const img = new window.Image();
      img.decoding = "async";
      img.src = url;
    }
  }, [photos, current, count]);

  if (count === 0) return null;

  const photo = photos[current] ?? photos[0];
  const multi = count > 1;
  const imageReady = loadedId === photo.id;

  return (
    <div
      className={cn(
        // Fixed Figma cover height — img is absolute so decode never changes layout.
        "group/gallery relative w-full shrink-0 overflow-hidden bg-[#dbdbdb]",
        frame === "cover" && "h-[259px] rounded-t-[12px]",
        frame === "inset" && "aspect-[552/275] rounded-[8px]",
        multi && "bg-[#100f0e]",
        className,
      )}
    >
      {/* Active slide eager; non-active stay out of the DOM (lazy via prefetch only). */}
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        key={photo.id}
        src={photo.url}
        alt={photo.caption || alt}
        width={500}
        height={259}
        loading="eager"
        decoding="async"
        fetchPriority="high"
        onLoad={() => setLoadedId(photo.id)}
        className={cn(
          "absolute inset-0 size-full object-cover",
          multi && "gallery-slide",
          // Placeholder frame stays visible until decode; height never changes.
          !imageReady && "opacity-0",
        )}
      />

      {children}

      {/* Arrows only when photos.length > 1 */}
      {multi ? (
        <>
          <button
            type="button"
            aria-label="Предыдущее фото"
            onClick={(e) => {
              e.stopPropagation();
              setIndex(current - 1);
            }}
            className={cn(
              "absolute left-2 top-1/2 z-[1] flex size-8 -translate-y-1/2 items-center justify-center",
              "rounded-full bg-black/35 text-white backdrop-blur-[2px]",
              "opacity-0 transition-opacity duration-200",
              "hover:bg-black/50 focus-visible:opacity-100 focus-visible:outline focus-visible:outline-2 focus-visible:outline-white",
              "group-hover/gallery:opacity-100",
            )}
          >
            <Chevron dir="left" />
          </button>
          <button
            type="button"
            aria-label="Следующее фото"
            onClick={(e) => {
              e.stopPropagation();
              setIndex(current + 1);
            }}
            className={cn(
              "absolute right-2 top-1/2 z-[1] flex size-8 -translate-y-1/2 items-center justify-center",
              "rounded-full bg-black/35 text-white backdrop-blur-[2px]",
              "opacity-0 transition-opacity duration-200",
              "hover:bg-black/50 focus-visible:opacity-100 focus-visible:outline focus-visible:outline-2 focus-visible:outline-white",
              "group-hover/gallery:opacity-100",
            )}
          >
            <Chevron dir="right" />
          </button>

          {/* Dots: absolute bottom-center overlay on the photo */}
          <div
            className="absolute inset-x-0 bottom-3 z-[1] flex items-center justify-center gap-1.5"
            role="tablist"
            aria-label="Фотографии"
          >
            {photos.map((p, i) => {
              const active = i === current;
              return (
                <button
                  key={p.id}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  aria-label={`Фото ${i + 1} из ${count}`}
                  onClick={(e) => {
                    e.stopPropagation();
                    setIndex(i);
                  }}
                  className={cn(
                    "h-1.5 rounded-full shadow-[0_1px_2px_rgba(0,0,0,0.45)] transition-[width,background-color] duration-200",
                    active
                      ? "w-4 bg-white"
                      : "w-1.5 bg-white/45 hover:bg-white/70",
                  )}
                />
              );
            })}
          </div>
        </>
      ) : null}

      <style jsx>{`
        .gallery-slide {
          animation: gallery-fade 0.28s ease-out;
        }
        @keyframes gallery-fade {
          from {
            opacity: 0.55;
          }
          to {
            opacity: 1;
          }
        }
        @media (prefers-reduced-motion: reduce) {
          .gallery-slide {
            animation: none;
          }
        }
      `}</style>
    </div>
  );
}

function Chevron({ dir }: { dir: "left" | "right" }) {
  const d =
    dir === "left"
      ? "M14.5 5.5 9 11l5.5 5.5"
      : "M9.5 5.5 15 11l-5.5 5.5";
  return (
    <svg
      width="18"
      height="18"
      viewBox="0 0 22 22"
      fill="none"
      aria-hidden
      className="block"
    >
      <path
        d={d}
        stroke="currentColor"
        strokeWidth="1.75"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}
