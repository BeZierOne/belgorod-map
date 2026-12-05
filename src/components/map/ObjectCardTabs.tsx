"use client";

import { useState, type ReactNode } from "react";
import { YearBadge } from "@/components/ui";
import { cn } from "@/components/ui/cn";
import { PhotoGallery, type GalleryPhoto } from "./PhotoGallery";

export type ObjectCardTabId = "photos" | "video" | "viz3d" | "panorama";

export const OBJECT_CARD_TABS: {
  id: ObjectCardTabId;
  label: string;
}[] = [
  { id: "photos", label: "Фотографии" },
  { id: "video", label: "Видео" },
  { id: "viz3d", label: "3D визуализация" },
  { id: "panorama", label: "Панорама" },
];

type PhotoItem = GalleryPhoto & {
  year?: number | null;
};

function MediaEmpty({
  title,
  hint,
}: {
  title: string;
  hint: string;
}) {
  return (
    <div
      className="relative flex aspect-[552/275] w-full flex-col items-center justify-center gap-2 overflow-hidden rounded-[8px] border border-[#3a3a3a] bg-[#141414] px-6 text-center"
      role="status"
    >
      <div
        aria-hidden
        className="pointer-events-none absolute inset-0 opacity-40"
        style={{
          background:
            "radial-gradient(ellipse at 30% 20%, rgba(248,248,247,0.08), transparent 55%), radial-gradient(ellipse at 80% 90%, rgba(64,140,255,0.08), transparent 50%)",
        }}
      />
      <p className="font-bbkv relative text-[16px] leading-normal text-[#f8f8f7]">
        {title}
      </p>
      <p className="font-bbkv relative text-[14px] leading-normal text-[#727a90]">
        {hint}
      </p>
    </div>
  );
}

function PhotoGrid({
  photos,
  alt,
  activeIndex,
  onSelect,
}: {
  photos: PhotoItem[];
  alt: string;
  activeIndex: number;
  onSelect: (i: number) => void;
}) {
  if (photos.length === 0) {
    return (
      <MediaEmpty
        title="Архивных фото пока нет"
        hint="Можно предложить снимок или подпись к зданию"
      />
    );
  }

  // Single photo → full-bleed gallery (keeps arrows/dots when multi arrives).
  if (photos.length === 1) {
    return (
      <PhotoGallery
        photos={photos}
        alt={alt}
        index={0}
        onIndexChange={onSelect}
        frame="inset"
      >
        {photos[0]?.year != null ? (
          <YearBadge
            year={photos[0].year}
            className="absolute left-3 top-3 z-[2]"
          />
        ) : null}
      </PhotoGallery>
    );
  }

  return (
    <div className="flex w-full flex-col gap-2" data-name="photo-grid">
      {/* Featured gallery preserves M2M / marker focus behavior from #23 */}
      <PhotoGallery
        photos={photos}
        alt={alt}
        index={activeIndex}
        onIndexChange={onSelect}
        frame="inset"
      >
        {photos[activeIndex]?.year != null ? (
          <YearBadge
            year={photos[activeIndex]!.year!}
            className="absolute left-3 top-3 z-[2]"
          />
        ) : null}
      </PhotoGallery>
      <div className="grid grid-cols-2 gap-2">
        {photos.map((p, i) => {
          const active = i === activeIndex;
          return (
            <button
              key={p.id}
              type="button"
              onClick={() => onSelect(i)}
              aria-label={p.caption || `Фото ${i + 1}`}
              aria-pressed={active}
              className={cn(
                "relative aspect-[452/259] overflow-hidden rounded-[12px] outline-none",
                "focus-visible:ring-2 focus-visible:ring-[rgba(248,248,247,0.55)]",
                active && "ring-2 ring-[#f8f8f7]/80",
              )}
            >
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={p.url}
                alt=""
                className="absolute inset-0 size-full object-cover"
                loading={i < 4 ? "eager" : "lazy"}
                decoding="async"
                draggable={false}
              />
              {p.year != null ? (
                <YearBadge
                  year={p.year}
                  className="absolute left-3 top-3 z-[1]"
                />
              ) : null}
            </button>
          );
        })}
      </div>
    </div>
  );
}

function StubMedia({
  kind,
}: {
  kind: Exclude<ObjectCardTabId, "photos">;
}) {
  const copy: Record<
    Exclude<ObjectCardTabId, "photos">,
    { title: string; hint: string }
  > = {
    video: {
      title: "Видео скоро",
      hint: "Здесь появятся ролики об объекте",
    },
    viz3d: {
      title: "3D визуализация скоро",
      hint: "Интерактивная модель здания появится позже",
    },
    panorama: {
      title: "Панорама скоро",
      hint: "360° вид интерьера или фасада появится здесь",
    },
  };
  const c = copy[kind];
  return <MediaEmpty title={c.title} hint={c.hint} />;
}

export function ObjectCardTabs({
  photos,
  alt,
  photoIndex,
  onPhotoIndexChange,
  initialTab = "photos",
  className,
}: {
  photos: PhotoItem[];
  alt: string;
  photoIndex: number;
  onPhotoIndexChange: (i: number) => void;
  initialTab?: ObjectCardTabId;
  className?: string;
}) {
  const [tab, setTab] = useState<ObjectCardTabId>(initialTab);

  let content: ReactNode;
  if (tab === "photos") {
    content = (
      <PhotoGrid
        photos={photos}
        alt={alt}
        activeIndex={photoIndex}
        onSelect={onPhotoIndexChange}
      />
    );
  } else {
    content = <StubMedia kind={tab} />;
  }

  return (
    <div
      className={cn("flex min-h-0 w-full flex-1 flex-col items-start", className)}
      data-name="tabs"
    >
      <div
        className="flex w-full shrink-0 items-center overflow-x-auto border-b border-[#3c3c3c]"
        role="tablist"
        aria-label="Медиа объекта"
      >
        {OBJECT_CARD_TABS.map((t, i) => {
          const active = t.id === tab;
          return (
            <button
              key={t.id}
              type="button"
              role="tab"
              aria-selected={active}
              onClick={() => setTab(t.id)}
              className={cn(
                /* First tab: no left pad so label shares the card’s px-6 edge with title/CTA */
                "font-bbkv shrink-0 whitespace-nowrap pb-[7px] pt-[5px] text-[14px] leading-normal text-[#f8f8f7] transition-[border-color,font-weight]",
                i === 0 ? "pr-3" : "px-3",
                active
                  ? "border-b border-[#f8f8f7] font-medium"
                  : "border-b border-transparent hover:border-[#5a5a5a]",
              )}
            >
              {t.label}
            </button>
          );
        })}
      </div>
      <div className="flex w-full flex-col items-start overflow-hidden pt-3">
        {content}
      </div>
    </div>
  );
}
