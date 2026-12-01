"use client";

import dynamic from "next/dynamic";
import { useCallback, useEffect, useRef, useState } from "react";
import type { Map, GeoJSONSource } from "maplibre-gl";
import "maplibre-gl/dist/maplibre-gl.css";
import { ensureMapLibreWorker, maplibregl } from "@/lib/maplibre-setup";
import {
  BELGOROD_BEARING,
  BELGOROD_CENTER,
  BELGOROD_INITIAL_BUILDINGS_BBOX,
  BELGOROD_MAX_BOUNDS,
  BELGOROD_MIN_ZOOM,
  BELGOROD_PITCH,
  BELGOROD_ZOOM,
  BOOT_MAP_STYLE,
} from "@/lib/default-style";
import {
  cacheMapStyle,
  getCachedMapStyle,
  resolveMapStyle,
  stylesEqual,
} from "@/lib/map-style-cache";
import {
  fetchBuildingsFeatureCollection,
  resolveBuildingAt,
} from "@/lib/buildings-api";
import {
  clipTransportFeatureCollection,
  contiguousFootprintUnderPoint,
  explodeBuildingPolygons,
  inflatePolygon,
  preferBasemapFootprint,
  type BuildingGeom,
} from "@/lib/geo";
import { TagFilter } from "./TagFilter";
import { MapHeader } from "./MapHeader";
import { SiteLoadOverlay } from "./SiteLoadOverlay";
import { useSession } from "next-auth/react";

/** Layers that may carry a building under the cursor (3D basemap + DB overlay). */
const BUILDING_HIT_LAYERS = [
  "buildings-fill",
  "buildings-outline",
  "building",
  "building-ground",
] as const;

/** Heavy panel — keep it out of the first JS work that delays Map(). */
const BuildingPanel = dynamic(
  () =>
    import("./BuildingPanel").then((m) => ({ default: m.BuildingPanel })),
  { ssr: false },
);

/** Temporary hide for «режим команды» hint under tags. Set true to restore. */
const SHOW_TEAM_MODE_HINT = false;

/** Max time the site load overlay may stay up before forced dismiss. */
const SITE_LOAD_MAX_MS = 8000;

type Tag = { id: string; slug: string; nameRu: string };

type MarkerEntry = {
  id: string;
  marker: maplibregl.Marker;
  el: HTMLButtonElement;
  coverUrl: string;
};

export type MapViewProps = {
  /** Site-loader / BM-20 hook — fires once when MapLibre `load` has fired. */
  onMapReady?: (map: Map) => void;
};

function setMarkerSelected(el: HTMLButtonElement, selected: boolean) {
  el.classList.toggle("is-selected", selected);
  el.setAttribute("aria-pressed", selected ? "true" : "false");
}

/** DOM twin of kit `Marker` photo variant (React can't mount into MapLibre el). */
function createPhotoMarkerEl(opts: {
  id: string;
  name?: string;
  coverUrl: string;
  photoCount: number;
  selected: boolean;
  onClick: (id: string) => void;
}): HTMLButtonElement {
  const el = document.createElement("button");
  el.type = "button";
  el.className = "belgorod-marker";
  el.dataset.buildingId = opts.id;
  el.title = opts.name || "Здание с фото";
  el.setAttribute(
    "aria-label",
    opts.name
      ? `${opts.name}, ${opts.photoCount} фото`
      : `${opts.photoCount} фото`,
  );
  setMarkerSelected(el, opts.selected);

  const face = document.createElement("span");
  face.className = "belgorod-marker-face";
  face.setAttribute("aria-hidden", "true");

  const img = document.createElement("img");
  img.alt = "";
  img.draggable = false;
  img.width = 48;
  img.height = 48;
  img.decoding = "async";
  img.loading = "lazy";
  // Defer network until revealMarkerPhotos (after map idle); lazy as backup.
  img.dataset.src = opts.coverUrl;
  face.appendChild(img);
  el.appendChild(face);

  el.addEventListener("click", (ev) => {
    ev.stopPropagation();
    opts.onClick(opts.id);
  });
  return el;
}

function revealMarkerPhotos(entries: MarkerEntry[]) {
  for (const { el } of entries) {
    const img = el.querySelector("img");
    if (!img) continue;
    const pending = img.dataset.src;
    if (pending && !img.getAttribute("src")) {
      img.src = pending;
      delete img.dataset.src;
    }
  }
}

function prefetchKey(tagSlugs: string[], bbox?: [number, number, number, number]) {
  return `${tagSlugs.join(",")}|${bbox ? bbox.join(",") : "full"}`;
}

export function MapView({ onMapReady }: MapViewProps = {}) {
  const mapContainer = useRef<HTMLDivElement>(null);
  const mapRef = useRef<Map | null>(null);
  const markersRef = useRef<MarkerEntry[]>([]);
  const selectedIdRef = useRef<string | null>(null);
  const onMapReadyRef = useRef(onMapReady);
  const bootStyleRef = useRef<object>(BOOT_MAP_STYLE);
  const buildingsPrefetchRef = useRef<{
    key: string;
    promise: Promise<GeoJSON.FeatureCollection>;
  } | null>(null);
  const markersIdleHandlerRef = useRef<(() => void) | null>(null);
  const fullCityLoadedRef = useRef(false);
  const styleRefreshDoneRef = useRef(false);
  const clickBoundRef = useRef(false);
  const initialBuildingsDone = useRef(false);
  const { data: session } = useSession();
  const isTeam = Boolean((session?.user as { isTeam?: boolean })?.isTeam);

  const [tags, setTags] = useState<Tag[]>([]);
  const [selectedTags, setSelectedTags] = useState<string[]>([]);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [ready, setReady] = useState(false);
  const [styleEpoch, setStyleEpoch] = useState(0);
  const [status, setStatus] = useState("Загрузка карты…");
  /** First buildings fetch finished (ok or error) — for load overlay. */
  const [buildingsSettled, setBuildingsSettled] = useState(false);
  const [bootTimedOut, setBootTimedOut] = useState(false);
  const [loadPhase, setLoadPhase] = useState<"loading" | "exiting" | "done">(
    "loading",
  );

  selectedIdRef.current = selectedId;
  onMapReadyRef.current = onMapReady;

  const markBuildingsSettled = useCallback(() => {
    if (initialBuildingsDone.current) return;
    initialBuildingsDone.current = true;
    setBuildingsSettled(true);
  }, []);

  const clearMarkers = useCallback(() => {
    if (markersIdleHandlerRef.current && mapRef.current) {
      mapRef.current.off("idle", markersIdleHandlerRef.current);
      markersIdleHandlerRef.current = null;
    }
    markersRef.current.forEach((m) => m.marker.remove());
    markersRef.current = [];
  }, []);

  const selectBuilding = useCallback((id: string) => {
    setSelectedId(id);
  }, []);

  /** Last buildings FeatureCollection — re-aligned when vector tiles finish loading. */
  const buildingsFcRef = useRef<GeoJSON.FeatureCollection | null>(null);
  /** Avoid re-entry loops while waiting for OpenMapTiles building features. */
  const basemapAlignRetryRef = useRef(false);

  /**
   * Force every transportation line/fill under the building stack, then park
   * building fills/extrusions just below place/road name symbols.
   */
  const stackBuildingsAboveRoads = useCallback((map: Map) => {
    const style = map.getStyle();
    const layers = style?.layers ?? [];
    const roadIds = layers
      .filter((l) => {
        if (l.type !== "line" && l.type !== "fill") return false;
        if (l.id.includes("name") || l.id.includes("label")) return false;
        if (l.id.startsWith("building")) return false;
        if (l.id.startsWith("roads-clipped")) return false;
        return (
          l.id.includes("highway") ||
          l.id.includes("road") ||
          l.id.includes("railway") ||
          l.id.includes("tunnel") ||
          l.id.includes("bridge")
        );
      })
      .map((l) => l.id);

    // Street-name symbols stay UNDER buildings (style v8); only place labels above.
    const labelBefore =
      (map.getLayer("label_other") && "label_other") ||
      (map.getLayer("water_name_line_label") && "water_name_line_label") ||
      undefined;

    try {
      // Building stack first (top of roads).
      if (map.getLayer("building-road-mask")) {
        map.moveLayer("building-road-mask", labelBefore);
      }
      if (map.getLayer("building-ground")) {
        map.moveLayer("building-ground", labelBefore);
      }
      if (map.getLayer("building")) {
        map.moveLayer("building", labelBefore);
      }
      const roadBefore =
        (map.getLayer("building-road-mask") && "building-road-mask") ||
        (map.getLayer("building-ground") && "building-ground") ||
        (map.getLayer("building") && "building") ||
        labelBefore;
      for (const id of roadIds) {
        if (!map.getLayer(id) || !roadBefore) continue;
        map.moveLayer(id, roadBefore);
      }
      // Park clipped roads under the building stack (and keep them visible).
      for (const id of ["roads-clipped-casing", "roads-clipped-inner"]) {
        if (!map.getLayer(id) || !roadBefore) continue;
        try {
          map.setLayoutProperty(id, "visibility", "visible");
          map.moveLayer(id, roadBefore);
        } catch {
          /* ignore */
        }
      }
    } catch {
      /* best-effort */
    }
  }, []);

  /** Hide stock highway line layers once we draw clipped replacements. */
  const hideStockRoadLines = useCallback((map: Map) => {
    const style = map.getStyle();
    for (const l of style?.layers ?? []) {
      if (l.type !== "line") continue;
      if (l.id.includes("name") || l.id.includes("label")) continue;
      // Keep our clipped replacements visible.
      if (l.id.startsWith("roads-clipped")) continue;
      if (
        l.id.includes("highway") ||
        l.id.includes("road") ||
        l.id.includes("tunnel") ||
        (l.id.includes("bridge") && l.id.includes("highway"))
      ) {
        try {
          map.setLayoutProperty(l.id, "visibility", "none");
        } catch {
          /* ignore */
        }
      }
    }
  }, []);

  /**
   * Clip transportation centerlines against building footprints and redraw
   * them so no segment can run through an extrusion.
   */
  const ensureClippedRoads = useCallback(
    (map: Map) => {
      let buildingGeoms: unknown[] = [];
      let transport: Array<{
        geometry?: GeoJSON.Geometry | null;
        properties?: GeoJSON.GeoJsonProperties;
      }> = [];
      try {
        buildingGeoms = map
          .querySourceFeatures("openmaptiles", { sourceLayer: "building" })
          .map((f) => f.geometry);
        transport = map.querySourceFeatures("openmaptiles", {
          sourceLayer: "transportation",
        });
        // Fallback: harvest still-visible stock highway layers if source query is empty.
        if (transport.length === 0) {
          const style = map.getStyle();
          const highwayIds = (style?.layers ?? [])
            .filter(
              (l) =>
                l.type === "line" &&
                (l.id.includes("highway") || l.id.includes("tunnel")) &&
                !l.id.includes("name"),
            )
            .map((l) => l.id)
            .filter((id) => map.getLayer(id));
          if (highwayIds.length > 0) {
            const canvas = map.getCanvas();
            transport = map.queryRenderedFeatures(
              [
                [0, 0],
                [canvas.width, canvas.height],
              ],
              { layers: highwayIds },
            );
          }
        }
      } catch {
        return;
      }
      const parts = explodeBuildingPolygons(buildingGeoms);
      if (parts.length === 0) return;

      // Prefer full transport layer; fall back to rendering stock roads if empty.
      const clipped =
        transport.length > 0
          ? clipTransportFeatureCollection(transport, parts)
          : { type: "FeatureCollection" as const, features: [] };
      const haveClipped = clipped.features.length > 0;

      if (haveClipped) {
        const existing = map.getSource("roads-clipped") as
          | GeoJSONSource
          | undefined;
        if (existing) {
          existing.setData(clipped);
        } else {
          map.addSource("roads-clipped", { type: "geojson", data: clipped });
          const before =
            (map.getLayer("building-ground") && "building-ground") ||
            (map.getLayer("building") && "building") ||
            (map.getLayer("building-road-mask") && "building-road-mask") ||
            undefined;
          map.addLayer(
            {
              id: "roads-clipped-casing",
              type: "line",
              source: "roads-clipped",
              layout: {
                "line-cap": "round",
                "line-join": "round",
                visibility: "visible",
              },
              paint: {
                "line-color": "#d4d0c8",
                "line-width": [
                  "interpolate",
                  ["exponential", 1.4],
                  ["zoom"],
                  13,
                  2,
                  18,
                  10,
                ],
                "line-opacity": 0.95,
              },
            },
            before,
          );
          map.addLayer(
            {
              id: "roads-clipped-inner",
              type: "line",
              source: "roads-clipped",
              layout: {
                "line-cap": "round",
                "line-join": "round",
                visibility: "visible",
              },
              paint: {
                "line-color": "#c4c0b8",
                "line-width": [
                  "interpolate",
                  ["exponential", 1.4],
                  ["zoom"],
                  13,
                  1,
                  18,
                  6,
                ],
                "line-opacity": 1,
              },
            },
            before,
          );
        }
        hideStockRoadLines(map);
      } else {
        // Clipping produced nothing — show stock highways rather than a blank map.
        const style = map.getStyle();
        for (const l of style?.layers ?? []) {
          if (l.type !== "line") continue;
          if (
            l.id.includes("highway") ||
            l.id.includes("road_pier") ||
            l.id.includes("tunnel")
          ) {
            try {
              map.setLayoutProperty(l.id, "visibility", "visible");
            } catch {
              /* ignore */
            }
          }
        }
      }

      // Flat extrusion mask as a second line of defense for any leftover strokes.
      const maskFc: GeoJSON.FeatureCollection = {
        type: "FeatureCollection",
        features: parts.map((geometry, i) => ({
          type: "Feature",
          id: i,
          properties: {},
          geometry,
        })),
      };
      const maskSrc = map.getSource("building-road-mask") as
        | GeoJSONSource
        | undefined;
      if (maskSrc) {
        maskSrc.setData(maskFc);
      } else {
        map.addSource("building-road-mask", {
          type: "geojson",
          data: maskFc,
        });
        map.addLayer(
          {
            id: "building-road-mask",
            type: "fill-extrusion",
            source: "building-road-mask",
            paint: {
              "fill-extrusion-color": "#ebe8e1",
              "fill-extrusion-height": 1.25,
              "fill-extrusion-base": 0,
              "fill-extrusion-opacity": 1,
              "fill-extrusion-vertical-gradient": false,
            },
          },
          map.getLayer("building-ground")
            ? "building-ground"
            : map.getLayer("building")
              ? "building"
              : undefined,
        );
      }

      stackBuildingsAboveRoads(map);
    },
    [hideStockRoadLines, stackBuildingsAboveRoads],
  );

  /**
   * Expand each marked DB footprint to the contiguous basemap building under
   * the pin (flood-fill touching OSM/OMT parts — full visual footprint).
   */
  const alignMarkedFootprints = useCallback(
    (map: Map, fc: GeoJSON.FeatureCollection): GeoJSON.FeatureCollection => {
      let basemapGeoms: unknown[] = [];
      try {
        basemapGeoms = map
          .querySourceFeatures("openmaptiles", { sourceLayer: "building" })
          .map((f) => f.geometry);
      } catch {
        /* empty until tiles load */
      }
      // Include every DB footprint so contiguous neighbors (even unmarked) join.
      const dbGeoms = fc.features.map((f) => f.geometry as unknown);
      const poolGeoms = [...basemapGeoms, ...dbGeoms];

      const features = fc.features.map((feature) => {
        const props = (feature.properties ?? {}) as {
          hasMarker?: boolean;
          photoCount?: number;
          centroidLng?: number;
          centroidLat?: number;
        };
        const marked =
          props.hasMarker === true ||
          (typeof props.photoCount === "number" && props.photoCount > 0);
        if (!marked) return feature;

        const lng = props.centroidLng;
        const lat = props.centroidLat;
        if (
          typeof lng !== "number" ||
          typeof lat !== "number" ||
          !Number.isFinite(lng) ||
          !Number.isFinite(lat)
        ) {
          return feature;
        }

        let footprint: BuildingGeom | null = contiguousFootprintUnderPoint(
          lng,
          lat,
          poolGeoms,
        );

        // Enrich with any rendered hit under the pin (tile may lag source query).
        if (!footprint) {
          try {
            const screen = map.project([lng, lat]);
            const hits = map.queryRenderedFeatures([screen.x, screen.y], {
              layers: ["building", "building-ground", "building-road-mask"],
            });
            footprint = contiguousFootprintUnderPoint(lng, lat, [
              ...hits.map((h) => h.geometry as unknown),
              ...poolGeoms,
            ]);
          } catch {
            /* ignore */
          }
        }

        if (!footprint) {
          return preferBasemapFootprint(feature, poolGeoms);
        }

        let height: number | undefined;
        try {
          const screen = map.project([lng, lat]);
          const hits = map.queryRenderedFeatures([screen.x, screen.y], {
            layers: ["building", "building-ground"],
          });
          for (const hit of hits) {
            const h = (hit.properties as { render_height?: number } | null)
              ?.render_height;
            if (typeof h === "number" && Number.isFinite(h)) {
              height = h;
              break;
            }
          }
        } catch {
          /* ignore */
        }

        const nextProps = { ...(feature.properties ?? {}) };
        if (height != null) {
          (nextProps as { render_height?: number }).render_height = height;
        }

        const geom: BuildingGeom =
          footprint.type === "Polygon"
            ? inflatePolygon(footprint, 1.4)
            : {
                type: "MultiPolygon",
                coordinates: footprint.coordinates.map((poly) => {
                  const inflated = inflatePolygon(
                    { type: "Polygon", coordinates: poly },
                    1.4,
                  );
                  return inflated.coordinates;
                }),
              };

        return {
          ...feature,
          geometry: geom,
          properties: nextProps,
        };
      });

      return { type: "FeatureCollection", features };
    },
    [],
  );

  const ensureBuildingsLayers = useCallback(
    (map: Map, fc: GeoJSON.FeatureCollection) => {
      buildingsFcRef.current = fc;
      ensureClippedRoads(map);
      stackBuildingsAboveRoads(map);
      const aligned = alignMarkedFootprints(map, fc);

      const source = map.getSource("buildings") as GeoJSONSource | undefined;
      if (source) {
        source.setData(aligned);
      } else {
        map.addSource("buildings", {
          type: "geojson",
          data: aligned,
          promoteId: "id",
        });
      }

      // Solid black extrusion ONLY for buildings with a photo marker.
      // Unmarked footprints stay the light basemap gray (no orange/peach overlay).
      const markedFilter: maplibregl.FilterSpecification = [
        "any",
        ["==", ["get", "hasMarker"], true],
        [">", ["to-number", ["coalesce", ["get", "photoCount"], 0]], 0],
      ];
      // Slightly taller than the basemap extrusion so coplanar roofs don't
      // z-fight (gray patches peeking through solid black).
      const markedHeight: maplibregl.DataDrivenPropertyValueSpecification<number> =
        [
          "+",
          ["coalesce", ["to-number", ["get", "render_height"]], 22],
          3,
        ];
      const markedPaint: maplibregl.FillExtrusionLayerSpecification["paint"] = {
        "fill-extrusion-color": "#000000",
        "fill-extrusion-height": markedHeight,
        "fill-extrusion-base": 0,
        "fill-extrusion-opacity": 1,
        // Gradient washes roofs toward gray — keep solid black.
        "fill-extrusion-vertical-gradient": false,
      };

      if (map.getLayer("buildings-fill")) {
        map.setFilter("buildings-fill", markedFilter);
        map.setPaintProperty(
          "buildings-fill",
          "fill-extrusion-color",
          markedPaint["fill-extrusion-color"]!,
        );
        map.setPaintProperty(
          "buildings-fill",
          "fill-extrusion-height",
          markedPaint["fill-extrusion-height"]!,
        );
        map.setPaintProperty(
          "buildings-fill",
          "fill-extrusion-base",
          markedPaint["fill-extrusion-base"]!,
        );
        map.setPaintProperty(
          "buildings-fill",
          "fill-extrusion-opacity",
          markedPaint["fill-extrusion-opacity"]!,
        );
        map.setPaintProperty(
          "buildings-fill",
          "fill-extrusion-vertical-gradient",
          markedPaint["fill-extrusion-vertical-gradient"]!,
        );
      } else {
        map.addLayer({
          id: "buildings-fill",
          type: "fill-extrusion",
          source: "buildings",
          filter: markedFilter,
          paint: markedPaint,
        });
      }

      // Keep id for hit-layer list; never paint unmarked buildings.
      if (!map.getLayer("buildings-outline")) {
        map.addLayer({
          id: "buildings-outline",
          type: "line",
          source: "buildings",
          filter: markedFilter,
          layout: { visibility: "none" },
          paint: {
            "line-color": "#000000",
            "line-width": 1,
            "line-opacity": 0,
          },
        });
      } else {
        map.setFilter("buildings-outline", markedFilter);
      }

      // Sit above basemap buildings, under road/place labels when present.
      try {
        if (map.getLayer("label_other")) {
          map.moveLayer("buildings-fill", "label_other");
          if (map.getLayer("buildings-outline")) {
            map.moveLayer("buildings-outline", "label_other");
          }
        } else {
          map.moveLayer("buildings-fill");
          if (map.getLayer("buildings-outline")) {
            map.moveLayer("buildings-outline");
          }
        }
      } catch {
        /* layer order best-effort */
      }

      // First pass often runs before vector buildings are in the source cache.
      const hasMarked = aligned.features.some((f) => {
        const p = f.properties as {
          hasMarker?: boolean;
          photoCount?: number;
        } | null;
        return (
          p?.hasMarker === true ||
          (typeof p?.photoCount === "number" && p.photoCount > 0)
        );
      });
      if (hasMarked && !basemapAlignRetryRef.current) {
        basemapAlignRetryRef.current = true;
        map.once("idle", () => {
          ensureClippedRoads(map);
          stackBuildingsAboveRoads(map);
          const latest = buildingsFcRef.current;
          if (!latest) return;
          const realigned = alignMarkedFootprints(map, latest);
          const src = map.getSource("buildings") as GeoJSONSource | undefined;
          src?.setData(realigned);
        });
      }
    },
    [
      alignMarkedFootprints,
      ensureClippedRoads,
      stackBuildingsAboveRoads,
    ],
  );

  /** Any OSM footprint (basemap extrusion or DB highlight) opens the building card. */
  const bindBuildingInteraction = useCallback(
    (map: Map) => {
      if (clickBoundRef.current) return;
      clickBoundRef.current = true;

      const existingHitLayers = () =>
        BUILDING_HIT_LAYERS.filter((id) => Boolean(map.getLayer(id)));

      map.on("click", (e) => {
        const layers = existingHitLayers();
        if (layers.length === 0) return;
        const hits = map.queryRenderedFeatures(e.point, { layers: [...layers] });
        if (!hits.length) return;

        void (async () => {
          const dbHit = hits.find(
            (f) =>
              f.source === "buildings" &&
              typeof (f.properties as { id?: string } | null)?.id === "string",
          );
          if (dbHit) {
            selectBuilding(String((dbHit.properties as { id: string }).id));
            return;
          }

          const baseHit = hits.find(
            (f) => f.sourceLayer === "building" || f.layer?.id === "building",
          );
          const geom = (baseHit?.geometry ?? null) as GeoJSON.Geometry | null;
          try {
            const { id, created } = await resolveBuildingAt({
              lng: e.lngLat.lng,
              lat: e.lngLat.lat,
              geometry: geom,
            });
            selectBuilding(id);
            if (created) fullCityLoadedRef.current = false;
          } catch {
            setStatus("Не удалось открыть здание");
          }
        })();
      });

      map.on("mousemove", (e) => {
        const layers = existingHitLayers();
        if (layers.length === 0) {
          map.getCanvas().style.cursor = "";
          return;
        }
        const hits = map.queryRenderedFeatures(e.point, { layers: [...layers] });
        map.getCanvas().style.cursor = hits.length ? "pointer" : "";
      });
    },
    [selectBuilding],
  );

  const schedulePhotoMarkers = useCallback(
    (map: Map, fc: GeoJSON.FeatureCollection) => {
      clearMarkers();
      const currentSelected = selectedIdRef.current;
      const visibleIds = new Set<string>();
      const pending: Array<{
        id: string;
        name?: string;
        coverUrl: string;
        photoCount: number;
        lng: number;
        lat: number;
      }> = [];

      for (const feature of fc.features ?? []) {
        const props = feature.properties as {
          id: string;
          photoCount: number;
          centroidLng: number;
          centroidLat: number;
          name?: string;
          coverUrl?: string | null;
        };
        if (props.id) visibleIds.add(props.id);
        if (!props.photoCount || props.photoCount < 1 || !props.coverUrl) continue;
        pending.push({
          id: props.id,
          name: props.name,
          coverUrl: props.coverUrl,
          photoCount: props.photoCount,
          lng: props.centroidLng,
          lat: props.centroidLat,
        });
      }

      if (currentSelected && !visibleIds.has(currentSelected)) {
        setSelectedId(null);
      }

      const mountPhotoMarkers = () => {
        markersIdleHandlerRef.current = null;
        if (mapRef.current !== map) return;
        for (const item of pending) {
          const el = createPhotoMarkerEl({
            id: item.id,
            name: item.name,
            coverUrl: item.coverUrl,
            photoCount: item.photoCount,
            selected: item.id === selectedIdRef.current,
            onClick: selectBuilding,
          });
          const marker = new maplibregl.Marker({ element: el })
            .setLngLat([item.lng, item.lat])
            .addTo(map);
          markersRef.current.push({
            id: item.id,
            marker,
            el,
            coverUrl: item.coverUrl,
          });
        }
        requestAnimationFrame(() => {
          revealMarkerPhotos(markersRef.current);
        });
      };

      markersIdleHandlerRef.current = mountPhotoMarkers;
      map.once("idle", mountPhotoMarkers);
    },
    [clearMarkers, selectBuilding],
  );

  const loadBuildings = useCallback(
    async (opts?: { bbox?: [number, number, number, number]; full?: boolean }) => {
      const map = mapRef.current;
      if (!map) return;
      setStatus("Загрузка зданий…");

      // Tag filters and explicit full loads skip bbox; first paint uses viewport bbox.
      const bbox =
        selectedTags.length > 0 || opts?.full
          ? undefined
          : (opts?.bbox ?? BELGOROD_INITIAL_BUILDINGS_BBOX);

      const key = prefetchKey(selectedTags, bbox);
      let fc: GeoJSON.FeatureCollection;
      try {
        const cached = buildingsPrefetchRef.current;
        if (cached && cached.key === key) {
          fc = await cached.promise;
        } else {
          const promise = fetchBuildingsFeatureCollection({
            tagSlugs: selectedTags,
            bbox,
          });
          buildingsPrefetchRef.current = { key, promise };
          fc = await promise;
        }
      } catch {
        setStatus("Карта без данных зданий");
        markBuildingsSettled();
        return;
      }

      if (!map.isStyleLoaded()) {
        map.once("idle", () => {
          void loadBuildings(opts);
        });
        return;
      }

      ensureBuildingsLayers(map, fc);

      if (opts?.full || selectedTags.length > 0) {
        fullCityLoadedRef.current = selectedTags.length === 0;
        schedulePhotoMarkers(map, fc);
      } else {
        // Viewport clip: outlines first; markers wait for full-city pass after idle.
        clearMarkers();
      }

      const tagHint =
        selectedTags.length > 0
          ? ` · теги: ${selectedTags.join(", ")}`
          : "";
      setStatus(`${fc.features?.length ?? 0} зданий${tagHint}`);
      markBuildingsSettled();
    },
    [
      selectedTags,
      ensureBuildingsLayers,
      schedulePhotoMarkers,
      clearMarkers,
      markBuildingsSettled,
    ],
  );

  const refreshStyleAfterIdle = useCallback((map: Map) => {
    if (styleRefreshDoneRef.current) return;
    styleRefreshDoneRef.current = true;

    const applyIfDifferent = (rawStyle: object) => {
      const styleJson = resolveMapStyle(rawStyle);
      cacheMapStyle(styleJson);
      if (stylesEqual(bootStyleRef.current, styleJson)) return;
      bootStyleRef.current = styleJson;
      // Keep map-level click/mousemove handlers; only GeoJSON overlay must rebuild.
      fullCityLoadedRef.current = false;
      map.once("style.load", () => {
        setReady(true);
        setStyleEpoch((n) => n + 1);
      });
      map.setStyle(styleJson as maplibregl.StyleSpecification);
    };

    const cached = getCachedMapStyle();
    if (cached && !stylesEqual(bootStyleRef.current, cached)) {
      // Warm from cache only after idle — never on the Map() critical path.
      applyIfDifferent(cached);
    }

    void fetch("/api/styles")
      .then((res) => res.json())
      .then((data: { styleJson?: object }) => {
        if (!data?.styleJson || !mapRef.current) return;
        applyIfDifferent(data.styleJson);
      })
      .catch(() => {
        /* keep boot style */
      });
  }, []);

  // Sync selected ring without reloading GeoJSON
  useEffect(() => {
    for (const entry of markersRef.current) {
      setMarkerSelected(entry.el, entry.id === selectedId);
    }
  }, [selectedId]);

  useEffect(() => {
    if (!mapContainer.current || mapRef.current) return;
    let cancelled = false;
    const t0 =
      typeof performance !== "undefined" ? performance.now() : Date.now();

    // Critical path: worker URL + local style + Map() — nothing else.
    ensureMapLibreWorker();
    if (typeof performance !== "undefined") {
      performance.mark("belgorod-map-init");
    }

    const map = new maplibregl.Map({
      container: mapContainer.current,
      style: BOOT_MAP_STYLE as maplibregl.StyleSpecification,
      center: BELGOROD_CENTER,
      zoom: BELGOROD_ZOOM,
      pitch: BELGOROD_PITCH,
      bearing: BELGOROD_BEARING,
      minZoom: BELGOROD_MIN_ZOOM,
      maxBounds: BELGOROD_MAX_BOUNDS,
      maxPitch: 60,
      renderWorldCopies: false,
      fadeDuration: 0,
      attributionControl: { compact: true },
    });
    mapRef.current = map;
    bootStyleRef.current = BOOT_MAP_STYLE;

    map.on("load", () => {
      const ms =
        (typeof performance !== "undefined" ? performance.now() : Date.now()) -
        t0;
      if (typeof performance !== "undefined") {
        performance.mark("belgorod-map-load");
        try {
          performance.measure(
            "belgorod-map-to-load",
            "belgorod-map-init",
            "belgorod-map-load",
          );
        } catch {
          /* ignore */
        }
      }
      (
        window as unknown as { __belgorodMapLoadMs?: number }
      ).__belgorodMapLoadMs = ms;
      if (process.env.NODE_ENV === "development") {
        (window as unknown as { __belgorodMap?: Map }).__belgorodMap = map;
        console.info(`[belgorod-map] load event in ${Math.round(ms)}ms`);
      }

      // Controls / secondary fetches only after tiles have won the first race.
      map.addControl(new maplibregl.NavigationControl(), "bottom-right");
      bindBuildingInteraction(map);
      setReady(true);
      onMapReadyRef.current?.(map);

      void fetch("/api/tags")
        .then((r) => r.json())
        .then((data) => {
          if (!cancelled) setTags(data);
        })
        .catch(() => undefined);
    });

    return () => {
      cancelled = true;
      clearMarkers();
      mapRef.current?.remove();
      mapRef.current = null;
      clickBoundRef.current = false;
    };
  }, [clearMarkers, bindBuildingInteraction]);

  // After map load: viewport buildings first, then full city + markers + style refresh.
  useEffect(() => {
    if (!ready) return;
    const map = mapRef.current;
    if (!map) return;

    let cancelled = false;

    void (async () => {
      // Tag filter or post-setStyle rebuild: load the full (filtered) set once.
      if (selectedTags.length > 0 || styleEpoch > 0) {
        fullCityLoadedRef.current = selectedTags.length === 0;
        await loadBuildings({ full: true });
        return;
      }

      if (fullCityLoadedRef.current) {
        await loadBuildings({ full: true });
        return;
      }

      await loadBuildings({ bbox: BELGOROD_INITIAL_BUILDINGS_BBOX });
      if (cancelled || !mapRef.current) return;

      map.once("idle", () => {
        if (cancelled || !mapRef.current) return;
        void (async () => {
          await loadBuildings({ full: true });
          if (!cancelled && mapRef.current) {
            refreshStyleAfterIdle(mapRef.current);
          }
        })();
      });
    })();

    return () => {
      cancelled = true;
    };
  }, [ready, loadBuildings, selectedTags, styleEpoch, refreshStyleAfterIdle]);

  // Safety: never leave the load overlay up forever
  useEffect(() => {
    const t = window.setTimeout(() => setBootTimedOut(true), SITE_LOAD_MAX_MS);
    return () => window.clearTimeout(t);
  }, []);

  const bootReady = bootTimedOut || (ready && buildingsSettled);

  useEffect(() => {
    if (loadPhase !== "loading" || !bootReady) return;
    setLoadPhase("exiting");
  }, [bootReady, loadPhase]);

  const shellRevealed = loadPhase === "exiting" || loadPhase === "done";

  return (
    <div className="relative h-[100dvh] w-full overflow-hidden bg-[#1a1610]">
      <div
        className={`site-shell-map absolute inset-0 ${shellRevealed ? "is-revealed" : ""}`}
      >
        <div ref={mapContainer} className="h-full w-full" />
      </div>

      <div
        className={`site-shell-chrome pointer-events-none absolute inset-0 z-10 ${shellRevealed ? "is-revealed" : ""}`}
      >
        <MapHeader isTeam={isTeam} status={status} />

        <div className="pointer-events-none absolute bottom-4 left-4">
          <TagFilter
            tags={tags}
            selected={selectedTags}
            onChange={setSelectedTags}
          />
          {SHOW_TEAM_MODE_HINT && isTeam && (
            <p className="pointer-events-none mt-2 text-xs text-[#100f0e]/80 drop-shadow-[0_1px_2px_rgba(255,255,255,0.8)]">
              Режим команды: клик по контуру здания → загрузка фото и тегов
            </p>
          )}
        </div>

        {selectedId && (
          <BuildingPanel
            buildingId={selectedId}
            tags={tags}
            coverHint={
              markersRef.current.find((m) => m.id === selectedId)?.coverUrl ??
              null
            }
            onClose={() => setSelectedId(null)}
            onChanged={() => {
              fullCityLoadedRef.current = false;
              void loadBuildings({ full: true });
            }}
          />
        )}
      </div>

      {loadPhase !== "done" && (
        <SiteLoadOverlay
          exiting={loadPhase === "exiting"}
          onExited={() => setLoadPhase("done")}
        />
      )}
    </div>
  );
}
