"use client";

import type { Map } from "maplibre-gl";
import {
  SegmentSwitcher,
  type MapSegmentId,
} from "./SegmentSwitcher";
import { cn } from "@/components/ui/cn";

const ZOOM_BTN =
  "map-chrome-zoom pointer-events-auto flex size-[52px] shrink-0 items-center justify-center rounded-[12px] transition-[background] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[rgba(84,92,100,0.4)]";

function ZoomIcon({ src, alt }: { src: string; alt: string }) {
  return (
    <span
      role="img"
      aria-label={alt}
      className="block size-[13px]"
      style={{
        backgroundColor: "currentColor",
        WebkitMask: `url(${src}) center / contain no-repeat`,
        mask: `url(${src}) center / contain no-repeat`,
      }}
    />
  );
}

/** Stub copy for modes without live panels yet (panoramas / tags / future filters·stats). */
export function ModeStubBanner({
  segment,
  className,
}: {
  segment: MapSegmentId;
  className?: string;
}) {
  const copy: Partial<Record<MapSegmentId, string>> = {
    panoramas: "Панорамы — скоро",
    tags: "Теги — панель скрыта",
    filters: "Фильтры — скоро",
    stats: "Статистика — скоро",
  };
  const text = copy[segment];
  if (!text) return null;
  return (
    <div
      className={cn(
        "pointer-events-none absolute bottom-[76px] left-1/2 z-10 -translate-x-1/2",
        className,
      )}
    >
      <p className="map-chrome-dark font-bbkv rounded-[8px] px-3 py-1.5 text-[12px] text-[#f8f8f7]">
        {text}
      </p>
    </div>
  );
}

export function MapBottomBar({
  map,
  segment,
  onSegmentChange,
  className,
}: {
  map: Map | null;
  segment: MapSegmentId;
  onSegmentChange: (id: MapSegmentId) => void;
  className?: string;
}) {
  const zoomBy = (delta: number) => {
    if (!map) return;
    map.easeTo({ zoom: map.getZoom() + delta, duration: 250 });
  };

  return (
    <div
      className={cn(
        "pointer-events-none absolute inset-x-0 bottom-4 z-10 flex items-end justify-between px-4",
        className,
      )}
      data-node-id="5605:3286"
    >
      <div
        className="map-chrome-attribution pointer-events-none flex items-center rounded-[2px] px-1.5 py-0.5"
        data-name="Attribution"
        title="© OpenStreetMap contributors"
      >
        <p className="font-bbkv whitespace-nowrap text-[11px] leading-normal text-white">
          © OpenStreetMap contributors
        </p>
      </div>

      <div className="pointer-events-auto" data-name="Segments">
        <SegmentSwitcher value={segment} onChange={onSegmentChange} />
      </div>

      <div
        className="flex w-[163px] items-start justify-end gap-[2.722px]"
        data-name="Zoom"
      >
        <button
          type="button"
          className={ZOOM_BTN}
          aria-label="Приблизить"
          onClick={() => zoomBy(1)}
        >
          <ZoomIcon src="/ui-kit/zoom/plus.svg" alt="" />
        </button>
        <button
          type="button"
          className={ZOOM_BTN}
          aria-label="Отдалить"
          onClick={() => zoomBy(-1)}
        >
          <ZoomIcon src="/ui-kit/zoom/minus.svg" alt="" />
        </button>
      </div>
    </div>
  );
}
