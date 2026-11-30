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

type Tag = { id: string; slug: string; nameRu: string };

export function MapView() {
  const mapContainer = useRef<HTMLDivElement>(null);
  const mapRef = useRef<Map | null>(null);
  const markersRef = useRef<maplibregl.Marker[]>([]);
  const { data: session } = useSession();
  const isTeam = Boolean((session?.user as { isTeam?: boolean })?.isTeam);

  const [tags, setTags] = useState<Tag[]>([]);
  const [selectedTags, setSelectedTags] = useState<string[]>([]);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [ready, setReady] = useState(false);
  const [status, setStatus] = useState("Загрузка карты…");

  const clearMarkers = () => {
    markersRef.current.forEach((m) => m.remove());
    markersRef.current = [];
  };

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
      // High-contrast fill so footprints read on OSM beige buildings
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
        if (id) setSelectedId(id);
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
    for (const feature of fc.features ?? []) {
      const props = feature.properties as {
        id: string;
        photoCount: number;
        centroidLng: number;
        centroidLat: number;
        name?: string;
      };
      if (!props.photoCount || props.photoCount < 1) continue;
      // DOM twin of kit `Marker` (React can't mount into MapLibre marker el)
      const el = document.createElement("button");
      el.type = "button";
      el.className = "belgorod-marker";
      el.title = props.name || "Здание с фото";
      el.setAttribute("aria-label", `${props.photoCount} фото`);
      el.textContent = String(props.photoCount);
      el.addEventListener("click", (ev) => {
        ev.stopPropagation();
        setSelectedId(props.id);
      });
      const marker = new maplibregl.Marker({ element: el })
        .setLngLat([props.centroidLng, props.centroidLat])
        .addTo(map);
      markersRef.current.push(marker);
    }
    setStatus(`${fc.features?.length ?? 0} зданий`);
  }, [selectedTags]);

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
      {/* Wrapper keeps absolute fill; MapLibre sets position:relative on the canvas host */}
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
        {isTeam && (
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
        /* Matches src/components/ui/Marker.tsx (Figma 24:981) */
        .belgorod-marker {
          width: 36px;
          height: 36px;
          border-radius: 9999px;
          border: none;
          background: #100f0e;
          color: #fff;
          font-family: var(--font-bbkv, "BBKV Sans", sans-serif);
          font-size: 14px;
          font-weight: 500;
          display: inline-flex;
          align-items: center;
          justify-content: center;
          box-shadow: var(--shadow-popup);
          cursor: pointer;
          padding: 0;
        }
        .belgorod-marker:hover {
          transform: scale(1.08);
        }
        .maplibregl-ctrl-attrib {
          font-size: 10px;
        }
      `}</style>
    </div>
  );
}
