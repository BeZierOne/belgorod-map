"use client";

import { useCallback, useEffect, useRef, useState } from "react";

type Tag = { id: string; slug: string; nameRu: string };

const DRAG_THRESHOLD_PX = 5;

export function TagFilter({
  tags,
  selected,
  onChange,
}: {
  tags: Tag[];
  selected: string[];
  onChange: (slugs: string[]) => void;
}) {
  const noneSelected = selected.length === 0;
  const scrollerRef = useRef<HTMLDivElement>(null);
  const dragRef = useRef({
    active: false,
    moved: false,
    suppressClick: false,
    startX: 0,
    startScroll: 0,
  });
  const [dragging, setDragging] = useState(false);
  const [showLeftFade, setShowLeftFade] = useState(false);
  const [showRightFade, setShowRightFade] = useState(false);

  const updateFades = useCallback(() => {
    const el = scrollerRef.current;
    if (!el) return;
    const max = el.scrollWidth - el.clientWidth;
    setShowLeftFade(el.scrollLeft > 1);
    setShowRightFade(max > 1 && el.scrollLeft < max - 1);
  }, []);

  useEffect(() => {
    updateFades();
    const el = scrollerRef.current;
    if (!el) return;

    const onScroll = () => updateFades();
    el.addEventListener("scroll", onScroll, { passive: true });

    const ro = new ResizeObserver(() => updateFades());
    ro.observe(el);

    return () => {
      el.removeEventListener("scroll", onScroll);
      ro.disconnect();
    };
  }, [updateFades, tags]);

  const onPointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (e.pointerType === "mouse" && e.button !== 0) return;
    const el = scrollerRef.current;
    if (!el) return;
    // Fresh gesture — don't inherit a stale suppress from a prior drag
    dragRef.current = {
      active: true,
      moved: false,
      suppressClick: false,
      startX: e.clientX,
      startScroll: el.scrollLeft,
    };
    el.setPointerCapture(e.pointerId);
    setDragging(true);
  };

  const onPointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const drag = dragRef.current;
    const el = scrollerRef.current;
    if (!drag.active || !el) return;
    const dx = e.clientX - drag.startX;
    if (!drag.moved && Math.abs(dx) >= DRAG_THRESHOLD_PX) {
      drag.moved = true;
    }
    if (drag.moved) {
      el.scrollLeft = drag.startScroll - dx;
      updateFades();
    }
  };

  const endDrag = (e: React.PointerEvent<HTMLDivElement>) => {
    const el = scrollerRef.current;
    if (el?.hasPointerCapture(e.pointerId)) {
      el.releasePointerCapture(e.pointerId);
    }
    const drag = dragRef.current;
    if (drag.moved) {
      // Swallow only the click that belongs to this drag gesture
      drag.suppressClick = true;
    }
    drag.active = false;
    drag.moved = false;
    setDragging(false);
  };

  /** Block the synthetic click that follows a drag so chips don't toggle. */
  const onClickCapture = (e: React.MouseEvent<HTMLDivElement>) => {
    if (dragRef.current.suppressClick) {
      e.preventDefault();
      e.stopPropagation();
      dragRef.current.suppressClick = false;
    }
  };

  const clearAll = () => onChange([]);

  const toggleTag = (slug: string) => {
    if (selected.includes(slug)) {
      onChange(selected.filter((s) => s !== slug));
    } else {
      onChange([...selected, slug]);
    }
  };

  return (
    /* Outer keeps overflow visible so multi-layer Shadow-popup is not clipped */
    <div className="shadow-popup pointer-events-auto relative w-[478px] max-w-[calc(100vw-2rem)] rounded-xl bg-white p-2.5">
      <div className="relative overflow-hidden">
        <div
          ref={scrollerRef}
          className={`chip-scroller flex cursor-grab items-center overflow-x-auto active:cursor-grabbing ${
            dragging ? "is-dragging cursor-grabbing" : ""
          }`}
          onPointerDown={onPointerDown}
          onPointerMove={onPointerMove}
          onPointerUp={endDrag}
          onPointerCancel={endDrag}
          onClickCapture={onClickCapture}
        >
          <button
            type="button"
            onClick={clearAll}
            className={`shrink-0 rounded-lg px-3 pb-[7px] pt-[5px] font-bbkv text-sm font-medium leading-normal ${
              noneSelected
                ? "bg-[#100f0e] text-white"
                : "bg-transparent text-[#100f0e]"
            }`}
          >
            Все теги
          </button>
          {tags.map((t) => {
            const active = selected.includes(t.slug);
            return (
              <button
                key={t.id}
                type="button"
                onClick={() => toggleTag(t.slug)}
                className={`shrink-0 rounded-lg px-3 pb-[7px] pt-[5px] font-bbkv text-sm font-medium leading-normal ${
                  active
                    ? "bg-[#100f0e] text-white"
                    : "bg-transparent text-[#100f0e]"
                }`}
              >
                {t.nameRu.charAt(0).toUpperCase() + t.nameRu.slice(1)}
              </button>
            );
          })}
        </div>
        {showLeftFade ? (
          <div
            className="pointer-events-none absolute left-0 top-1/2 z-[1] h-[49px] w-[22px] -translate-y-1/2 bg-gradient-to-r from-white to-transparent"
            aria-hidden
          />
        ) : null}
        {showRightFade ? (
          <div
            className="pointer-events-none absolute right-0 top-1/2 z-[1] h-[49px] w-[22px] -translate-y-1/2 bg-gradient-to-l from-white to-transparent"
            aria-hidden
          />
        ) : null}
      </div>
    </div>
  );
}
