import type {
  ExpressionSpecification,
  FilterSpecification,
} from "maplibre-gl";

/**
 * Building-age choropleth — colors from https://belgorod.m207.ru ColorScheme.
 * Hook for a future «возраст домов» year filter / timeline UI (design TBD).
 */

export type BuildingAgeCategory = {
  /** Inclusive year domain [start, end] */
  domain: [number, number];
  color: string;
  /** Short RU label for a future legend */
  labelRu: string;
};

/** Exact bands + hex from belgorod.m207.ru `ColorScheme.categories`. */
export const BUILDING_AGE_CATEGORIES: BuildingAgeCategory[] = [
  { domain: [1917, 1944], color: "#D93227", labelRu: "1917–1944" },
  { domain: [1945, 1963], color: "#FF9551", labelRu: "1945–1963" },
  { domain: [1964, 1981], color: "#FFE08B", labelRu: "1964–1981" },
  { domain: [1982, 1990], color: "#E1F3FD", labelRu: "1982–1990" },
  { domain: [1991, 2008], color: "#95C1DE", labelRu: "1991–2008" },
  { domain: [2009, 2020], color: "#3976C4", labelRu: "2009–2020" },
];

/** Unknown / missing year — muted like m207 unlabelled stock. */
export const BUILDING_AGE_UNKNOWN_COLOR = "#2a2c2e";

/** Selected building outline (flat 2D). */
export const BUILDING_SELECTED_OUTLINE = "#FFFFFF";

/**
 * Layer ids for the GeoJSON age choropleth.
 * Future filter: `map.setFilter('buildings-fill', buildingAgeMaxYearFilter(year))`
 * (same idea as m207 `filterMap` on layer `osm ages`).
 */
export const BUILDING_AGE_LAYER_IDS = {
  fill: "buildings-fill",
  outline: "buildings-outline",
} as const;

export function buildingAgeColor(year: number | null | undefined): string {
  if (year == null || !Number.isFinite(year)) return BUILDING_AGE_UNKNOWN_COLOR;
  for (const cat of BUILDING_AGE_CATEGORIES) {
    if (year >= cat.domain[0] && year <= cat.domain[1]) return cat.color;
  }
  if (year < BUILDING_AGE_CATEGORIES[0].domain[0]) {
    return BUILDING_AGE_CATEGORIES[0].color;
  }
  return BUILDING_AGE_CATEGORIES[BUILDING_AGE_CATEGORIES.length - 1].color;
}

/** MapLibre data-driven fill-color on feature property `year`. */
export function buildingAgeFillColorExpression(): ExpressionSpecification {
  const cases: unknown[] = [];
  for (const cat of BUILDING_AGE_CATEGORIES) {
    cases.push(
      [
        "all",
        [">=", ["to-number", ["coalesce", ["get", "year"], -1]], cat.domain[0]],
        ["<=", ["to-number", ["coalesce", ["get", "year"], -1]], cat.domain[1]],
      ],
      cat.color,
    );
  }
  return ["case", ...cases, BUILDING_AGE_UNKNOWN_COLOR] as ExpressionSpecification;
}

/**
 * Optional max-year filter for the future age slider.
 * `null` / undefined → show all footprints (caller skips setFilter).
 */
export function buildingAgeMaxYearFilter(
  maxYear: number | null | undefined,
): FilterSpecification | null {
  if (maxYear == null || !Number.isFinite(maxYear)) return null;
  return [
    "any",
    ["!", ["has", "year"]],
    ["<=", ["to-number", ["get", "year"]], maxYear],
  ];
}
