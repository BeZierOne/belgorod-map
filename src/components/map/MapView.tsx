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
  BUILDING_AGE_LAYER_IDS,
  BUILDING_SELECTED_OUTLINE,
  buildingAgeFillColorExpression,
} from "@/lib/building-age-style";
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
  fetchPhotoMarkers,
  type PhotoMapMarker,
} from "@/lib/photos-api";
import { TagFilter } from "./TagFilter";
import { MapHeader } from "./MapHeader";
import { MapBottomBar, ModeStubBanner } from "./MapBottomBar";
import { type MapSegmentId } from "./SegmentSwitcher";
import { MapPalettePanel } from "./MapPalettePanel";
import { SiteLoadOverlay } from "./SiteLoadOverlay";
import { useSession } from "next-auth/react";

/** Layers that may carry a building under the cursor (basemap fill + age overlay). */
const BUILDING_HIT_LAYERS = [
  BUILDING_AGE_LAYER_IDS.fill,
  BUILDING_AGE_LAYER_IDS.outline,
  "building",
] as const;

/** Heavy panel — keep it out of the first JS work that delays Map(). */
const BuildingPanel = dynamic(
  () =>
    import("./BuildingPanel").then((m) => ({ default: m.BuildingPanel })),
  { ssr: false },
);

/** Temporary hide for «режим команды» hint under tags. Set true to restore. */
const SHOW_TEAM_MODE_HINT = false;

/**
 * Tag chip filter bar (bottom-left) — hidden while bottom chrome uses Figma
 * segments. Keep TagFilter mount path behind this flag for easy restore.
 */
const SHOW_TAGS_PANEL = false;

/** Max time the site load overlay may stay up before forced dismiss. */
const SITE_LOAD_MAX_MS = 8000;

type Tag = { id: string; slug: string; nameRu: string };

type MarkerEntry = {
  /** Photo id (bubble identity). */
  id: string;
  buildingId: string;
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
  photoId: string;
  buildingId: string;
  caption?: string | null;
  coverUrl: string;
  selected: boolean;
  onClick: (photo: { photoId: string; buildingId: string }) => void;
}): HTMLButtonElement {
  const el = document.createElement("button");
  el.type = "button";
  el.className = "belgorod-marker";
  el.dataset.photoId = opts.photoId;
  el.dataset.buildingId = opts.buildingId;
  el.title = opts.caption || "Фото";
  el.setAttribute(
    "aria-label",
    opts.caption?.trim() ? opts.caption : "Открыть фото",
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
    opts.onClick({ photoId: opts.photoId, buildingId: opts.buildingId });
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
  /** When opened from a photo bubble — gallery starts on this photo. */
  const [focusPhotoId, setFocusPhotoId] = useState<string | null>(null);
  const focusPhotoIdRef = useRef<string | null>(null);
  const [ready, setReady] = useState(false);
  const [mapInstance, setMapInstance] = useState<Map | null>(null);
  const [styleEpoch, setStyleEpoch] = useState(0);
  const [status, setStatus] = useState("Загрузка карты…");
  /** First buildings fetch finished (ok or error) — for load overlay. */
  const [buildingsSettled, setBuildingsSettled] = useState(false);
  const [bootTimedOut, setBootTimedOut] = useState(false);
  const [loadPhase, setLoadPhase] = useState<"loading" | "exiting" | "done">(
    "loading",
  );
  /** Bottom chrome content mode (Figma Segments). Default matches Guest Map. */
  const [mapSegment, setMapSegment] = useState<MapSegmentId>("panoramas");

  selectedIdRef.current = selectedId;
  focusPhotoIdRef.current = focusPhotoId;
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
    setFocusPhotoId(null);
    setSelectedId(id);
  }, []);

  const selectPhotoMarker = useCallback(
    (photo: { photoId: string; buildingId: string }) => {
      setFocusPhotoId(photo.photoId);
      setSelectedId(photo.buildingId);
    },
    [],
  );

  const ensureBuildingsLayers = useCallback(
    (map: Map, fc: GeoJSON.FeatureCollection) => {
      const source = map.getSource("buildings") as GeoJSONSource | undefined;
      if (source) {
        source.setData(fc);
      } else {
        map.addSource("buildings", {
          type: "geojson",
          data: fc,
          promoteId: "id",
        });
      }

      // Flat 2D age choropleth (m207 palette) over all DB footprints.
      // Future «возраст домов» filter: buildingAgeMaxYearFilter(year) on this layer.
      const ageFillColor = buildingAgeFillColorExpression();
      const fillId = BUILDING_AGE_LAYER_IDS.fill;
      const outlineId = BUILDING_AGE_LAYER_IDS.outline;

      if (map.getLayer(fillId)) {
        const existing = map.getLayer(fillId);
        if (existing && existing.type !== "fill") {
          map.removeLayer(fillId);
        }
      }

      if (map.getLayer(fillId)) {
        map.setFilter(fillId, null);
        map.setPaintProperty(fillId, "fill-color", ageFillColor);
        map.setPaintProperty(fillId, "fill-opacity", 0.92);
      } else {
        map.addLayer({
          id: fillId,
          type: "fill",
          source: "buildings",
          paint: {
            "fill-color": ageFillColor,
            "fill-opacity": 0.92,
            "fill-outline-color": "#1a1a1a",
          },
        });
      }

      if (!map.getLayer(outlineId)) {
        map.addLayer({
          id: outlineId,
          type: "line",
          source: "buildings",
          paint: {
            "line-color": BUILDING_SELECTED_OUTLINE,
            "line-width": 1.5,
            "line-opacity": 0.35,
          },
        });
      } else {
        map.setFilter(outlineId, null);
      }

      try {
        map.moveLayer(fillId);
        if (map.getLayer(outlineId)) map.moveLayer(outlineId);
      } catch {
        /* layer order best-effort */
      }
    },
    [],
  );

  /** Any OSM footprint (basemap fill or DB age overlay) opens the building card. */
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
    (map: Map, buildingFc: GeoJSON.FeatureCollection) => {
      clearMarkers();
      const visibleBuildingIds = new Set<string>();
      for (const feature of buildingFc.features ?? []) {
        const id = (feature.properties as { id?: string } | null)?.id;
        if (id) visibleBuildingIds.add(id);
      }

      const mountPhotoMarkers = async () => {
        markersIdleHandlerRef.current = null;
        if (mapRef.current !== map) return;

        let markers: PhotoMapMarker[] = [];
        try {
          markers = await fetchPhotoMarkers(selectedTags);
        } catch {
          setStatus("Карта без маркеров фото");
          return;
        }
        if (mapRef.current !== map) return;

        // Keep panel open only if its building is still on the map (or unfiltered).
        const currentBuilding = selectedIdRef.current;
        if (currentBuilding && visibleBuildingIds.size > 0 && !visibleBuildingIds.has(currentBuilding)) {
          setSelectedId(null);
          setFocusPhotoId(null);
        }

        for (const item of markers) {
          const el = createPhotoMarkerEl({
            photoId: item.id,
            buildingId: item.buildingId,
            caption: item.caption,
            coverUrl: item.url,
            selected: item.id === focusPhotoIdRef.current,
            onClick: selectPhotoMarker,
          });
          const marker = new maplibregl.Marker({ element: el })
            .setLngLat([item.lng, item.lat])
            .addTo(map);
          markersRef.current.push({
            id: item.id,
            buildingId: item.buildingId,
            marker,
            el,
            coverUrl: item.url,
          });
        }
        requestAnimationFrame(() => {
          revealMarkerPhotos(markersRef.current);
        });
      };

      markersIdleHandlerRef.current = () => {
        void mountPhotoMarkers();
      };
      map.once("idle", markersIdleHandlerRef.current);
    },
    [clearMarkers, selectPhotoMarker, selectedTags],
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

  // Sync selected ring on photo bubbles (by photo id when focused).
  useEffect(() => {
    for (const entry of markersRef.current) {
      const selected = focusPhotoId
        ? entry.id === focusPhotoId
        : entry.buildingId === selectedId;
      setMarkerSelected(entry.el, selected);
    }
  }, [selectedId, focusPhotoId]);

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
      maxPitch: 0,
      renderWorldCopies: false,
      fadeDuration: 0,
      // Custom attribution lives in MapBottomBar (Figma 5605:3287).
      attributionControl: false,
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

      // Zoom controls live in MapBottomBar (Figma Zoom buttons).
      bindBuildingInteraction(map);
      setMapInstance(map);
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
      setMapInstance(null);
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

        {SHOW_TAGS_PANEL ? (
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
        ) : null}

        <ModeStubBanner
          key={mapSegment}
          segment={mapSegment}
          className="map-mode-stub-enter"
        />

        <MapBottomBar
          map={mapInstance}
          segment={mapSegment}
          onSegmentChange={setMapSegment}
        />

        <MapPalettePanel map={mapInstance} styleEpoch={styleEpoch} />

        {selectedId && (
          <BuildingPanel
            buildingId={selectedId}
            tags={tags}
            focusPhotoId={focusPhotoId}
            coverHint={
              markersRef.current.find((m) =>
                focusPhotoId
                  ? m.id === focusPhotoId
                  : m.buildingId === selectedId,
              )?.coverUrl ?? null
            }
            onClose={() => {
              setSelectedId(null);
              setFocusPhotoId(null);
            }}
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
