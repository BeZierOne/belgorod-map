"use client";

import { useEffect } from "react";
import { cn } from "@/components/ui/cn";

export type SiteLoadOverlayProps = {
  /** When true, runs the exit fade then calls onExited */
  exiting?: boolean;
  onExited?: () => void;
  className?: string;
};

/**
 * Full-viewport load screen — Figma Load screen 70:1228.
 * Gray wordmark with white L→R fill reveal (motion node 71:1077, 2s loop).
 */
export function SiteLoadOverlay({
  exiting = false,
  onExited,
  className,
}: SiteLoadOverlayProps) {
  useEffect(() => {
    if (!exiting || !onExited) return;
    const reduce =
      typeof window !== "undefined" &&
      window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const ms = reduce ? 80 : 480;
    const t = window.setTimeout(onExited, ms);
    return () => window.clearTimeout(t);
  }, [exiting, onExited]);

  return (
    <div
      className={cn(
        "site-load-overlay",
        exiting && "is-exiting",
        className,
      )}
      role="status"
      aria-live="polite"
      aria-busy={!exiting}
      aria-label="Загрузка карты"
    >
      <div className="site-load-logo" aria-hidden>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src="/brand/privet-iz-belgoroda-base.svg"
          alt=""
          width={436}
          height={238}
          className="site-load-logo-base"
          draggable={false}
        />
        <div className="site-load-logo-fill-mask">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src="/brand/privet-iz-belgoroda-fill.svg"
            alt=""
            width={436}
            height={238}
            className="site-load-logo-fill"
            draggable={false}
          />
        </div>
      </div>
      <span className="sr-only">Загрузка…</span>
    </div>
  );
}
