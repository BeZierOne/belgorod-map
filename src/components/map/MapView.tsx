"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import type { Map, GeoJSONSource, MapLayerMouseEvent } from "maplibre-gl";
import "maplibre-gl/dist/maplibre-gl.css";
import { ensureMapLibreWorker, maplibregl } from "@/lib/maplibre-setup";
import { BELGOROD_CENTER, BELGOROD_ZOOM, DEFAULT_MAP_STYLE } from "@/lib/default-style";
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

  const img = document.createElement("img");
  img.src = opts.coverUrl;
  img.alt = "";
  img.draggable = false;
  el.appendChild(img);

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
    for (const feature of fc.features ?? []) {
      const props = feature.properties as {
        id: string;
        photoCount: number;
        centroidLng: number;
        centroidLat: number;
        name?: string;
        coverUrl?: string | null;
      };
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
      markersRef.current.push({ id: props.id, marker, el });
    }
    setStatus(`${fc.features?.length ?? 0} зданий`);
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
          onClose={() => setSelectedId(null)}
          onChanged={() => void loadBuildings()}
        />
      )}

      <style jsx global>{`
        /* Photo thumbnail markers — Figma Guest Map 33:3144 */
        .belgorod-marker {
          width: 48px;
          height: 48px;
          padding: 0;
          border: none;
          border-radius: 9999px;
          overflow: hidden;
          background: #dbdbdb;
          cursor: pointer;
          box-shadow: var(--shadow-popup);
          outline: 2px solid #fff;
          outline-offset: 0;
          display: inline-flex;
          align-items: center;
          justify-content: center;
          transition: transform 0.12s ease, outline-color 0.12s ease,
            box-shadow 0.12s ease;
        }
        .belgorod-marker img {
          width: 100%;
          height: 100%;
          object-fit: cover;
          pointer-events: none;
        }
        .belgorod-marker:hover {
          transform: scale(1.08);
        }
        .belgorod-marker.is-selected {
          outline: 3px solid #1b71f2;
          box-shadow:
            var(--shadow-popup),
            0 0 0 4px rgba(27, 113, 242, 0.35);
          z-index: 2;
        }
        .maplibregl-ctrl-attrib {
          font-size: 10px;
        }
      `}</style>
    </div>
  );
}
