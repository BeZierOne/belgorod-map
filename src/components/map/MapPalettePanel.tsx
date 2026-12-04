"use client";

import { useCallback, useEffect, useId, useMemo, useState } from "react";
import type { Map } from "maplibre-gl";
import { Button } from "@/components/ui";
import {
  PALETTE_CATEGORIES,
  type PaletteCategoryId,
  type PaletteOverrides,
  applyCategoryColor,
  applyPaletteOverrides,
  clearPaletteOverrides,
  defaultPaletteColors,
  loadPaletteOverrides,
  normalizeHex,
  resetCategoryToDefault,
  savePaletteOverrides,
} from "@/lib/map-palette";

type MapPalettePanelProps = {
  map: Map | null;
  /** Bumps when style reloads so overrides re-apply. */
  styleEpoch: number;
};

function mergeColors(overrides: PaletteOverrides): Record<PaletteCategoryId, string> {
  return { ...defaultPaletteColors(), ...overrides };
}

export function MapPalettePanel({ map, styleEpoch }: MapPalettePanelProps) {
  const panelId = useId();
  const [open, setOpen] = useState(false);
  const [colors, setColors] = useState<Record<PaletteCategoryId, string>>(() =>
    defaultPaletteColors(),
  );
  const [hydrated, setHydrated] = useState(false);

  // Load persisted overrides once on the client.
  useEffect(() => {
    const stored = loadPaletteOverrides();
    setColors(mergeColors(stored));
    setHydrated(true);
  }, []);

  // Re-apply persisted overrides after map ready / style swap (not on every keystroke).
  useEffect(() => {
    if (!map || !hydrated) return;
    const overrides = loadPaletteOverrides();
    const apply = () => applyPaletteOverrides(map, overrides);
    if (map.isStyleLoaded()) {
      apply();
    } else {
      map.once("style.load", apply);
      return () => {
        map.off("style.load", apply);
      };
    }
  }, [map, styleEpoch, hydrated]);

  const hasOverrides = useMemo(() => {
    const defaults = defaultPaletteColors();
    return PALETTE_CATEGORIES.some(
      (cat) => colors[cat.id].toLowerCase() !== defaults[cat.id].toLowerCase(),
    );
  }, [colors]);

  const setCategoryColor = useCallback(
    (id: PaletteCategoryId, next: string) => {
      const hex = normalizeHex(next);
      setColors((prev) => {
        const updated = { ...prev, [id]: hex };
        const overrides: PaletteOverrides = {};
        const defaults = defaultPaletteColors();
        for (const cat of PALETTE_CATEGORIES) {
          const value = updated[cat.id];
          if (value.toLowerCase() !== defaults[cat.id].toLowerCase()) {
            overrides[cat.id] = value;
          }
        }
        savePaletteOverrides(overrides);
        return updated;
      });
      if (map?.isStyleLoaded()) {
        applyCategoryColor(map, id, hex);
      }
    },
    [map],
  );

  const resetAll = useCallback(() => {
    clearPaletteOverrides();
    setColors(defaultPaletteColors());
    if (map?.isStyleLoaded()) {
      resetCategoryToDefault(map);
    }
  }, [map]);

  return (
    <div className="pointer-events-auto absolute bottom-[108px] right-2.5 z-20 flex flex-col items-end gap-2 sm:bottom-[116px]">
      {open && (
        <div
          id={panelId}
          role="dialog"
          aria-label="Палитра карты / Map palette"
          className="map-palette-panel shadow-popup w-[min(18.5rem,calc(100vw-1.25rem))] overflow-hidden rounded-[12px] border border-[rgba(42,38,33,0.08)] bg-[var(--bg-cream)]"
        >
          <div className="flex items-start justify-between gap-3 border-b border-[var(--border-divider)] px-3.5 py-3">
            <div className="min-w-0">
              <p className="font-bbkv text-[16px] font-bold leading-tight text-[var(--text-ink)]">
                Палитра карты
              </p>
              <p className="font-bbkv mt-0.5 text-[12px] leading-snug text-[var(--text-muted)]">
                Map colors · live preview
              </p>
            </div>
            <button
              type="button"
              className="font-bbkv rounded-[8px] px-2 py-1 text-[13px] text-[var(--text-secondary)] hover:bg-[var(--bg-chip)]"
              onClick={() => setOpen(false)}
              aria-label="Закрыть палитру"
            >
              ✕
            </button>
          </div>

          <ul className="max-h-[min(52vh,26rem)] space-y-2.5 overflow-y-auto px-3.5 py-3">
            {PALETTE_CATEGORIES.map((cat) => (
              <li key={cat.id} className="list-none">
                {cat.groupRu ? (
                  <p className="font-bbkv mb-2 mt-1 text-[11px] font-bold uppercase tracking-wide text-[var(--text-secondary)] first:mt-0">
                    {cat.groupRu}
                  </p>
                ) : null}
                <div className="flex items-center gap-3">
                  <label
                    className="relative h-9 w-9 shrink-0 cursor-pointer overflow-hidden rounded-[8px] border border-[rgba(16,15,14,0.18)] shadow-[inset_0_0_0_1px_rgba(255,255,255,0.35)]"
                    title={`${cat.labelRu} / ${cat.labelEn}`}
                  >
                    <span
                      className="pointer-events-none absolute inset-0"
                      style={{ background: colors[cat.id] }}
                      aria-hidden
                    />
                    <input
                      type="color"
                      value={colors[cat.id]}
                      onChange={(e) => setCategoryColor(cat.id, e.target.value)}
                      className="absolute inset-0 h-full w-full cursor-pointer opacity-0"
                      aria-label={`${cat.labelRu} / ${cat.labelEn}`}
                    />
                  </label>
                  <div className="min-w-0 flex-1">
                    <p className="font-bbkv truncate text-[14px] leading-tight text-[var(--text-ink)]">
                      {cat.labelRu}
                    </p>
                    <p className="font-bbkv truncate text-[11px] leading-tight text-[var(--text-muted)]">
                      {cat.labelEn}
                    </p>
                    {cat.noteRu ? (
                      <p className="font-bbkv mt-0.5 text-[10px] leading-snug text-[var(--text-muted)] opacity-80">
                        {cat.noteRu}
                      </p>
                    ) : null}
                  </div>
                  <input
                    type="text"
                    value={colors[cat.id]}
                    spellCheck={false}
                    onChange={(e) => {
                      const v = e.target.value.trim();
                      if (/^#[0-9a-fA-F]{6}$/.test(v)) {
                        setCategoryColor(cat.id, v);
                      } else {
                        setColors((prev) => ({ ...prev, [cat.id]: v }));
                      }
                    }}
                    onBlur={(e) => {
                      const v = e.target.value.trim();
                      if (/^#[0-9a-fA-F]{3,6}$/.test(v)) {
                        setCategoryColor(cat.id, v);
                      } else {
                        setColors((prev) => ({
                          ...prev,
                          [cat.id]: defaultPaletteColors()[cat.id],
                        }));
                      }
                    }}
                    className="font-bbkv w-[5.6rem] shrink-0 rounded-[8px] border border-[var(--border-input)] bg-white px-2 py-1.5 text-[12px] uppercase tracking-wide text-[var(--text-ink)] outline-none focus:border-[rgba(27,113,242,0.55)]"
                    aria-label={`HEX ${cat.labelRu}`}
                  />
                </div>
              </li>
            ))}
          </ul>

          <div className="border-t border-[var(--border-divider)] px-3.5 py-3">
            <Button
              type="button"
              variant="secondary"
              size="m"
              className="w-full items-center justify-center text-[14px]"
              onClick={resetAll}
              disabled={!hasOverrides}
            >
              Сбросить / Reset
            </Button>
          </div>
        </div>
      )}

      <button
        type="button"
        className="map-palette-toggle shadow-popup flex h-[29px] w-[29px] items-center justify-center rounded border-0 bg-white text-[var(--text-ink)] hover:bg-[#f2f2f2] focus-visible:outline focus-visible:outline-2 focus-visible:outline-[rgba(27,113,242,0.5)]"
        aria-expanded={open}
        aria-controls={open ? panelId : undefined}
        aria-label={open ? "Закрыть палитру карты" : "Открыть палитру карты"}
        title="Палитра карты / Map palette"
        onClick={() => setOpen((v) => !v)}
      >
        <PaletteIcon active={open} />
      </button>
    </div>
  );
}

function PaletteIcon({ active }: { active: boolean }) {
  return (
    <svg
      width="18"
      height="18"
      viewBox="0 0 18 18"
      fill="none"
      aria-hidden
      className={active ? "opacity-100" : "opacity-90"}
    >
      <circle cx="6.2" cy="6" r="2.15" fill="#1b71f2" />
      <circle cx="11.8" cy="6" r="2.15" fill="#2f9e44" />
      <circle cx="6.2" cy="11.6" r="2.15" fill="#e8590c" />
      <circle cx="11.8" cy="11.6" r="2.15" fill="#7048e8" />
    </svg>
  );
}
