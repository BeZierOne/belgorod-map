"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import type { Map, GeoJSONSource, MapLayerMouseEvent } from "maplibre-gl";
import "maplibre-gl/dist/maplibre-gl.css";
import { ensureMapLibreWorker, maplibregl } from "@/lib/maplibre-setup";
import { BELGOROD_CENTER, BELGOROD_ZOOM, DEFAULT_MAP_STYLE } from "@/lib/default-style";
import { TagFilter } from "./TagFilter";
import { BuildingPanel } from "./BuildingPanel";
import { signOut, useSession } from "next-auth/react";
import Link from "next/link";

type Tag = { id: string; slug: string; nameRu: string };

export function MapView() {
  const mapContainer = useRef<HTMLDivElement>(null);
  const mapRef = useRef<Map | null>(null);
  const markersRef = useRef<maplibregl.Marker[]>([]);
  const { data: session } = useSession();
  const isTeam = Boolean((session?.user as { isTeam?: boolean })?.isTeam);

  const [tags, setTags] = useState<Tag[]>([]);
  const [activeTag, setActiveTag] = useState<string | null>(null);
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
    const q = activeTag ? `?tag=${encodeURIComponent(activeTag)}` : "";
    const res = await fetch(`/api/buildings${q}`);
    const fc = await res.json();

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
      const el = document.createElement("button");
      el.type = "button";
      el.className = "belgorod-marker";
      el.title = props.name || "Здание с фото";
      el.innerHTML = `<span>${props.photoCount}</span>`;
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
  }, [activeTag]);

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

      <header className="pointer-events-none absolute left-0 right-0 top-0 z-10 p-3 sm:p-4">
        <div className="pointer-events-auto mx-auto flex max-w-6xl flex-col gap-3">
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg bg-[#f7f1e6]/92 px-3 py-2 shadow backdrop-blur">
            <div>
              <p className="font-serif text-lg leading-tight text-[#2c2416] sm:text-xl">
                Привѣтъ изъ Бѣлгорода
              </p>
              <p className="text-xs text-[#5c4f3a]">Интерактивная карта · архивные фото</p>
            </div>
            <nav className="flex flex-wrap items-center gap-2 text-sm">
              <span className="hidden text-xs text-[#8b7355] sm:inline">{status}</span>
              {isTeam ? (
                <>
                  <Link href="/style" className="rounded px-2 py-1 hover:bg-[#2c2416]/10">
                    Стиль
                  </Link>
                  <Link
                    href="/corrections"
                    className="rounded px-2 py-1 hover:bg-[#2c2416]/10"
                  >
                    Заявки
                  </Link>
                  <span className="rounded bg-[#2c2416] px-2 py-1 text-[11px] text-[#f3e9d7]">
                    команда
                  </span>
                  <button
                    type="button"
                    onClick={() => void signOut({ callbackUrl: "/" })}
                    className="rounded px-2 py-1 text-xs text-[#5c4f3a] hover:bg-[#2c2416]/10"
                  >
                    Выйти
                  </button>
                </>
              ) : (
                <Link
                  href="/login"
                  className="rounded bg-[#2c2416] px-2.5 py-1 text-[#f3e9d7]"
                >
                  Вход команды
                </Link>
              )}
            </nav>
          </div>
          <div className="pointer-events-auto rounded-lg bg-[#f7f1e6]/85 p-2 shadow backdrop-blur">
            <TagFilter tags={tags} active={activeTag} onChange={setActiveTag} />
          </div>
          {isTeam && (
            <p className="pointer-events-none text-xs text-[#f3e9d7]/90 drop-shadow">
              Режим команды: клик по контуру здания → загрузка фото и тегов
            </p>
          )}
        </div>
      </header>

      {selectedId && (
        <BuildingPanel
          buildingId={selectedId}
          tags={tags}
          onClose={() => setSelectedId(null)}
          onChanged={() => void loadBuildings()}
        />
      )}

      <style jsx global>{`
        .belgorod-marker {
          width: 28px;
          height: 28px;
          border-radius: 9999px;
          border: 2px solid #f3e9d7;
          background: #8b4513;
          color: #f3e9d7;
          font-size: 11px;
          font-weight: 600;
          display: flex;
          align-items: center;
          justify-content: center;
          box-shadow: 0 2px 8px rgba(0, 0, 0, 0.35);
          cursor: pointer;
        }
        .belgorod-marker:hover {
          transform: scale(1.08);
          background: #2c2416;
        }
        .maplibregl-ctrl-attrib {
          font-size: 10px;
        }
      `}</style>
    </div>
  );
}
