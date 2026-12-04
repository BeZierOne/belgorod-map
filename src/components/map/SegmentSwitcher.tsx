"use client";

import { flushSync } from "react-dom";
import { cn } from "@/components/ui/cn";

export type MapSegmentId =
  | "buildings"
  | "photos"
  | "panoramas"
  | "tags"
  | "filters"
  | "stats";

export type MapSegment = {
  id: MapSegmentId;
  label: string;
  iconSrc: string;
  /** When false, segment is reserved for upcoming panels and not selectable yet. */
  enabled?: boolean;
};

/** Designed Guest Map segments (Figma 5605:3289). Filters/stats stubbed for later. */
export const MAP_SEGMENTS: MapSegment[] = [
  {
    id: "buildings",
    label: "Здания",
    iconSrc: "/ui-kit/segments/buildings.svg",
  },
  {
    id: "photos",
    label: "Фотографии",
    iconSrc: "/ui-kit/segments/photos.svg",
  },
  {
    id: "panoramas",
    label: "Панорамы",
    iconSrc: "/ui-kit/segments/panoramas.svg",
  },
  {
    id: "tags",
    label: "Теги",
    iconSrc: "/ui-kit/segments/tags.svg",
  },
];

/** Upcoming modes — kept for wiring; not shown until design lands. */
export const UPCOMING_SEGMENTS: MapSegment[] = [
  {
    id: "filters",
    label: "Фильтры",
    iconSrc: "/ui-kit/segments/tags.svg",
    enabled: false,
  },
  {
    id: "stats",
    label: "Статистика",
    iconSrc: "/ui-kit/segments/buildings.svg",
    enabled: false,
  },
];

type Group =
  | { kind: "active"; item: MapSegment }
  | { kind: "dark"; items: MapSegment[] };

/** Build dark clusters around the lifted (active) chip — Figma Segments / Меню. */
function groupSegments(
  segments: MapSegment[],
  selectedId: MapSegmentId,
): Group[] {
  const groups: Group[] = [];
  let darkBuf: MapSegment[] = [];

  for (const segment of segments) {
    if (segment.id === selectedId) {
      if (darkBuf.length) {
        groups.push({ kind: "dark", items: darkBuf });
        darkBuf = [];
      }
      groups.push({ kind: "active", item: segment });
    } else {
      darkBuf.push(segment);
    }
  }
  if (darkBuf.length) groups.push({ kind: "dark", items: darkBuf });
  return groups;
}

function SegmentFace({
  segment,
  selected,
  showDivider,
}: {
  segment: MapSegment;
  selected: boolean;
  showDivider?: boolean;
}) {
  return (
    <span
      className={cn(
        /* Figma Segments/item Default+Active: pad 12/32/5/8, height 52 */
        "font-bbkv relative flex shrink-0 flex-col items-start justify-end text-left text-[14px] leading-none",
        selected ? "text-[#100f0e]" : "text-[#f8f8f7]",
      )}
      style={{
        boxSizing: "border-box",
        paddingLeft: 12,
        paddingRight: 32,
        paddingTop: 5,
        paddingBottom: 8,
        height: 52,
      }}
    >
      <span
        className="pointer-events-none absolute right-[7px] top-[6px] size-4"
        aria-hidden
      >
        <span
          className="block size-4"
          style={{
            backgroundColor: "currentColor",
            WebkitMask: `url(${segment.iconSrc}) center / contain no-repeat`,
            mask: `url(${segment.iconSrc}) center / contain no-repeat`,
          }}
        />
      </span>
      <span className="relative whitespace-nowrap">{segment.label}</span>
      {showDivider ? (
        <span
          aria-hidden
          className="map-segment-divider pointer-events-none absolute bottom-0 right-0 top-0 w-px"
        />
      ) : null}
    </span>
  );
}

export function SegmentSwitcher({
  segments = MAP_SEGMENTS,
  value,
  onChange,
  className,
}: {
  segments?: MapSegment[];
  value: MapSegmentId;
  onChange: (id: MapSegmentId) => void;
  className?: string;
}) {
  const visible = segments.filter((s) => s.enabled !== false);
  const groups = groupSegments(visible, value);

  const select = (id: MapSegmentId) => {
    if (id === value) return;
    const run = () => {
      flushSync(() => onChange(id));
    };
    const doc = document as Document & {
      startViewTransition?: (cb: () => void) => { finished: Promise<void> };
    };
    if (typeof doc.startViewTransition === "function") {
      doc.startViewTransition(run);
    } else {
      run();
    }
  };

  return (
    <div
      className={cn("flex items-center gap-3", className)}
      role="tablist"
      aria-label="Режим карты"
    >
      {groups.map((group, groupIndex) => {
        if (group.kind === "active") {
          const segment = group.item;
          return (
            <button
              key={`active-${segment.id}`}
              type="button"
              role="tab"
              aria-selected
              data-segment={segment.id}
              onClick={() => select(segment.id)}
              className="map-segment-active map-chrome-active relative z-[1] h-[52px] shrink-0 rounded-[8px]"
              style={{ viewTransitionName: `map-seg-${segment.id}` }}
            >
              <SegmentFace segment={segment} selected />
            </button>
          );
        }

        return (
          <div
            key={`dark-${group.items.map((i) => i.id).join("-")}-${groupIndex}`}
            className="map-segment-dark map-chrome-dark flex h-[52px] shrink-0 items-stretch overflow-hidden rounded-[10px]"
          >
            {group.items.map((segment, itemIndex) => (
              <button
                key={segment.id}
                type="button"
                role="tab"
                aria-selected={false}
                data-segment={segment.id}
                onClick={() => select(segment.id)}
                className="relative h-[52px] shrink-0"
                style={{ viewTransitionName: `map-seg-${segment.id}` }}
              >
                <SegmentFace
                  segment={segment}
                  selected={false}
                  showDivider={itemIndex < group.items.length - 1}
                />
              </button>
            ))}
          </div>
        );
      })}
    </div>
  );
}
