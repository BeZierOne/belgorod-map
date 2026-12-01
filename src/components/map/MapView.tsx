"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import type { Map, GeoJSONSource, MapLayerMouseEvent } from "maplibre-gl";
import "maplibre-gl/dist/maplibre-gl.css";
import { ensureMapLibreWorker, maplibregl } from "@/lib/maplibre-setup";
import {
  BELGOROD_CENTER,
  BELGOROD_MAX_BOUNDS,
  BELGOROD_MIN_ZOOM,
  BELGOROD_ZOOM,
  DEFAULT_MAP_STYLE,
} from "@/lib/default-style";
import { TagFilter } from "./TagFilter";
import { MapHeader } from "./MapHeader";
import { BuildingPanel } from "./BuildingPanel";
import { useSession } from "next-auth/react";

/** Temporary hide for «режим команды» hint under tags. Set true to restore. */
const SHOW_TEAM_MODE_HINT = false;

type Tag = { id: string; slug: string; nameRu: string };

type MarkerEntry = {
  id: string;
  marker: maplibregl.Marker;
  el: HTMLButtonElement;
  coverUrl: string;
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
  // Outer gets MapLibre's inline translate — hover scale lives on .belgorod-marker-face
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
  img.decoding = "async";
  // Native lazy: off-viewport map pins skip the network until near view.
  img.loading = "lazy";
  img.width = 48;
  img.height = 48;
  img.src = opts.coverUrl;
  face.appendChild(img);
  el.appendChild(face);

  el.addEventListener("click", (ev) => {
    ev.stopPropagation();
    opts.onClick(opts.id);
  });
  return el;
}

export function MapView() {
  const mapContainer = useRef<HTMLDivElement>(null);
  const mapRef = useRef<Map | null>(null);
  const markersRef = useRef<MarkerEntry[]>([]);
  const selectedIdRef = useRef<string | null>(null);
  const { data: session } = useSession();
  const isTeam = Boolean((session?.user as { isTeam?: boolean })?.isTeam);

  const [tags, setTags] = useState<Tag[]>([]);
  const [selectedTags, setSelectedTags] = useState<string[]>([]);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [ready, setReady] = useState(false);
  const [status, setStatus] = useState("Загрузка карты…");

  selectedIdRef.current = selectedId;

  const clearMarkers = () => {
    markersRef.current.forEach((m) => m.marker.remove());
    markersRef.current = [];
  };

  const selectBuilding = useCallback((id: string) => {
    setSelectedId(id);
  }, []);

  const loadBuildings = useCallback(async () => {
    const map = mapRef.current;
    if (!map) return;
    setStatus("Загрузка зданий…");
    const q =
      selectedTags.length > 0
        ? `?tags=${encodeURIComponent(selectedTags.join(","))}`
        : "";
    let fc: GeoJSON.FeatureCollection;
    try {
      const res = await fetch(`/api/buildings${q}`);
      if (!res.ok) throw new Error(`buildings ${res.status}`);
      fc = (await res.json()) as GeoJSON.FeatureCollection;
    } catch {
      setStatus("Карта без данных зданий");
      return;
    }

    if (!map.isStyleLoaded()) {
      map.once("idle", () => {
        void loadBuildings();
      });
      return;
    }

    const source = map.getSource("buildings") as GeoJSONSource | undefined;
    if (source) {
      source.setData(fc);
    } else {
      map.addSource("buildings", {
        type: "geojson",
        data: fc,
        promoteId: "id",
      });
      map.addLayer({
        id: "buildings-fill",
        type: "fill",
        source: "buildings",
        paint: {
          "fill-color": "#c45c26",
          "fill-opacity": 0.55,
          "fill-outline-color": "#5c1a00",
        },
      });
      map.addLayer({
        id: "buildings-outline",
        type: "line",
        source: "buildings",
        paint: {
          "line-color": "#3b1408",
          "line-width": [
            "interpolate",
            ["linear"],
            ["zoom"],
            13,
            0.8,
            16,
            2.2,
          ],
          "line-opacity": 0.95,
        },
      });
      const openBuilding = (e: MapLayerMouseEvent) => {
        const f = e.features?.[0];
        const id = (f?.properties as { id?: string } | undefined)?.id;
        if (id) selectBuilding(id);
      };
      map.on("click", "buildings-fill", openBuilding);
      map.on("click", "buildings-outline", openBuilding);
      for (const layerId of ["buildings-fill", "buildings-outline"]) {
        map.on("mouseenter", layerId, () => {
          map.getCanvas().style.cursor = "pointer";
        });
        map.on("mouseleave", layerId, () => {
          map.getCanvas().style.cursor = "";
        });
      }
    }

    clearMarkers();
    const currentSelected = selectedIdRef.current;
    const visibleIds = new Set<string>();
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
      const el = createPhotoMarkerEl({
        id: props.id,
        name: props.name,
        coverUrl: props.coverUrl,
        photoCount: props.photoCount,
        selected: props.id === currentSelected,
        onClick: selectBuilding,
      });
      const marker = new maplibregl.Marker({ element: el })
        .setLngLat([props.centroidLng, props.centroidLat])
        .addTo(map);
      markersRef.current.push({
        id: props.id,
        marker,
        el,
        coverUrl: props.coverUrl,
      });
    }
    // Drop open card if tag filter removed that building from the map
    if (currentSelected && !visibleIds.has(currentSelected)) {
      setSelectedId(null);
    }
    const tagHint =
      selectedTags.length > 0
        ? ` · теги: ${selectedTags.join(", ")}`
        : "";
    setStatus(`${fc.features?.length ?? 0} зданий${tagHint}`);
  }, [selectedTags, selectBuilding]);

  // Sync selected ring without reloading GeoJSON
  useEffect(() => {
    for (const entry of markersRef.current) {
      setMarkerSelected(entry.el, entry.id === selectedId);
    }
  }, [selectedId]);

  useEffect(() => {
    void fetch("/api/tags")
      .then((r) => r.json())
      .then(setTags)
      .catch(() => undefined);
  }, []);

  useEffect(() => {
    if (!mapContainer.current || mapRef.current) return;
    let cancelled = false;

    async function init() {
      ensureMapLibreWorker();
      let style: object = DEFAULT_MAP_STYLE;
      try {
        const res = await fetch("/api/styles");
        const data = await res.json();
        if (data?.styleJson) style = data.styleJson;
      } catch {
        /* use default */
      }
      if (cancelled || !mapContainer.current) return;

      const map = new maplibregl.Map({
        container: mapContainer.current,
        style: style as maplibregl.StyleSpecification,
        center: BELGOROD_CENTER,
        zoom: BELGOROD_ZOOM,
        minZoom: BELGOROD_MIN_ZOOM,
        maxBounds: BELGOROD_MAX_BOUNDS,
        renderWorldCopies: false,
        attributionControl: { compact: true },
      });
      map.addControl(new maplibregl.NavigationControl(), "bottom-right");
      mapRef.current = map;
      if (process.env.NODE_ENV === "development") {
        (window as unknown as { __belgorodMap?: Map }).__belgorodMap = map;
      }
      map.on("load", () => {
        setReady(true);
      });
    }

    void init();
    return () => {
      cancelled = true;
      clearMarkers();
      mapRef.current?.remove();
      mapRef.current = null;
    };
  }, []);

  useEffect(() => {
    if (ready) void loadBuildings();
  }, [ready, loadBuildings]);

  return (
    <div className="relative h-[100dvh] w-full overflow-hidden bg-[#1a1610]">
      <div className="absolute inset-0">
        <div ref={mapContainer} className="h-full w-full" />
      </div>

      <MapHeader isTeam={isTeam} status={status} />

      <div className="pointer-events-none absolute bottom-4 left-4 z-10">
        <TagFilter
          tags={tags}
          selected={selectedTags}
          onChange={setSelectedTags}
        />
        {/* Temporary hide — restore by setting SHOW_TEAM_MODE_HINT = true */}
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
          onChanged={() => void loadBuildings()}
        />
      )}

      <style jsx global>{`
        /* Photo thumbnail markers — Figma Guest Map 33:3144
           MapLibre writes inline transform on the root; hover scale on inner face. */
        .belgorod-marker {
          width: 48px;
          height: 48px;
          padding: 0;
          border: none;
          background: transparent;
          cursor: pointer;
          display: inline-flex;
          align-items: center;
          justify-content: center;
          z-index: 1;
        }
        .belgorod-marker-face {
          width: 48px;
          height: 48px;
          border-radius: 9999px;
          overflow: hidden;
          background: #dbdbdb;
          box-shadow: var(--shadow-popup);
          outline: 2px solid #fff;
          outline-offset: 0;
          display: block;
          transform: scale(1);
          transition:
            transform 0.2s cubic-bezier(0.22, 1, 0.36, 1),
            outline-color 0.2s ease,
            box-shadow 0.2s ease,
            filter 0.2s ease;
          will-change: transform;
        }
        .belgorod-marker-face img {
          width: 100%;
          height: 100%;
          object-fit: cover;
          pointer-events: none;
          display: block;
        }
        .belgorod-marker:hover {
          z-index: 3;
        }
        .belgorod-marker:hover .belgorod-marker-face {
          transform: scale(1.12);
          filter: brightness(1.04);
        }
        .belgorod-marker:active .belgorod-marker-face {
          transform: scale(0.96);
          transition-duration: 0.08s;
        }
        .belgorod-marker.is-selected {
          z-index: 2;
        }
        .belgorod-marker.is-selected .belgorod-marker-face {
          outline: 3px solid #1b71f2;
          box-shadow:
            var(--shadow-popup),
            0 0 0 4px rgba(27, 113, 242, 0.35);
        }
        .belgorod-marker.is-selected:hover .belgorod-marker-face {
          transform: scale(1.1);
        }
        @media (prefers-reduced-motion: reduce) {
          .belgorod-marker-face,
          .belgorod-marker:hover .belgorod-marker-face,
          .belgorod-marker:active .belgorod-marker-face,
          .belgorod-marker.is-selected:hover .belgorod-marker-face {
            transition: none;
            transform: none;
            filter: none;
          }
        }
        .maplibregl-ctrl-attrib {
          font-size: 10px;
        }
      `}</style>
    </div>
  );
}
